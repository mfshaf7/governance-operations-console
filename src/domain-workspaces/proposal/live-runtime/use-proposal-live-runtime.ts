"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  assertProposalOosHistory,
  assertProposalOosProjection,
  assertProposalOosCommandResult,
  assertProposalOosHandoffApplicationResult,
  assertProposalTargetApplicationResult,
  isProposalLiveApiError,
} from "./proposal-live-contract.ts";
import type {
  ProposalLiveCaptureRequest,
  ProposalRegisterSelection,
  ProposalLiveCommandRequest,
  ProposalLiveHandoffApplicationRequest,
  ProposalLiveSnapshot,
  ProposalOosCommandResult,
  ProposalOosHandoffApplicationResult,
  ProposalLiveTargetApplicationRequest,
  ProposalTargetApplicationResult,
} from "./proposal-live-types.ts";

import { ProposalUpdateFailure } from "./proposal-update-failure.ts";
import { useProposalSourceRead } from "./use-proposal-source-read.ts";

function targetApplicationPath(proposalId: string) {
  return `/api/proposals/${encodeURIComponent(proposalId)}/target-application`;
}

async function checkTargetApplication(proposalId: string, signal?: AbortSignal) {
  const response = await fetch(targetApplicationPath(proposalId), { cache: "no-store", signal });
  if (!response.ok) return null;
  const result = assertProposalTargetApplicationResult(await response.json());
  return result.proposal_id === proposalId ? result : null;
}

export function useProposalLiveRuntime(selection: ProposalRegisterSelection = {query:"",status:"all",ingress:"all"}, selectedId = "", pinnedId: string | null = null) {
  const source = useProposalSourceRead(selection, selectedId, pinnedId);
  const {refresh,refreshSelected} = source;
  const [targetApplications, setTargetApplications] = useState<
    Record<string, ProposalTargetApplicationResult>
  >({});
  const [targetApplicationErrors, setTargetApplicationErrors] = useState<
    Record<string, string | null>
  >({});
  const [targetApplicationPending, setTargetApplicationPending] = useState<
    Record<string, boolean>
  >({});
  const retainTargetApplication = useCallback((proposalId: string, result: ProposalTargetApplicationResult) => {
    setTargetApplications(current => current[proposalId]?.revision >= result.revision
      ? current : { ...current, [proposalId]: result });
  }, []);
  const prototypeHandoffId = source.snapshot?.records.find(record =>
    record.projection.proposal_id === pinnedId && record.projection.route?.target === "prototype" &&
    Boolean(record.projection.handoff.packet_ref))?.projection.proposal_id;
  useEffect(() => {
    if (!prototypeHandoffId) return;
    const request = new AbortController();
    void checkTargetApplication(prototypeHandoffId, request.signal).then(result => {
      if (result && !request.signal.aborted) retainTargetApplication(prototypeHandoffId, result);
    }).catch(() => {});
    return () => request.abort();
  }, [prototypeHandoffId, retainTargetApplication]);
  const checkCapture = useCallback(async (request:ProposalLiveCaptureRequest):Promise<{status:"found"|"not-found";proposalId:string|null}> => {
    const response=await fetch("/api/proposals/capture-result",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(request)});
    const value=await response.json();
    if(!response.ok || !["found","not-found"].includes(value.status) || (value.status === "found" && typeof value.proposalId !== "string"))throw proposalClientError(value);
    if(value.status === "found")await refresh(true);
    return value;
  },[refresh]);
  const recoverCapture = useCallback(async (request:ProposalLiveCaptureRequest):Promise<string|null> => {
    try {return (await checkCapture(request)).proposalId;} catch{return null;}
  },[checkCapture]);

  const capture = useCallback(
    async (request: ProposalLiveCaptureRequest) => {
      let response: Response;
      try { response = await fetch("/api/proposals", {
        body: JSON.stringify(request),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      } catch(error) {
        const recovered = await recoverCapture(request);
        if(recovered)return recovered;
        throw Object.assign(new Error("Capture was not confirmed. Check its result before sending again."),{outcomeUnknown:true});
      }
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const recovered = await recoverCapture(request);
        if(recovered)return recovered;
        const error = proposalClientError(body) as Error & {outcomeUnknown?:boolean};
        error.outcomeUnknown = ![400,401,403,422].includes(response.status) && !(body && typeof body === "object" && "code" in body && body.code === "proposal_capture_not_submitted");
        throw error;
      }
      const result = body as { proposalId?: unknown };
      if (typeof result.proposalId !== "string") {
        const recovered=await recoverCapture(request);
        if(recovered)return recovered;
        throw Object.assign(new Error("Capture was not confirmed. Check its original result before sending again."),{outcomeUnknown:true});
      }
      await refresh(true);
      return result.proposalId;
    },
    [refresh,recoverCapture],
  );

  const command = useCallback(
    async (request: ProposalLiveCommandRequest): Promise<ProposalOosCommandResult> => {
      const path = `/api/proposals/${encodeURIComponent(request.proposalId)}`;
      const checkOriginal = async () => {
        const record = await readExactProposal(path, request.proposalId, request.source.recordRef);
        let history = assertProposalOosHistory(record.history);
        const seen = new Set<string>();
        for (;;) {
          if (history.proposal_id !== request.proposalId ||
            history.record_version !== record.projection.record_version) {
            throw new Error("The proposal changed while its history was checked. Check again.");
          }
          if (history.events.some(event => event.command_id === request.commandId && event.receipt_refs.length > 0)) {
            await refreshSelected();
            await refresh();
            return true;
          }
          if (!history.next_cursor) break;
          if (seen.has(history.next_cursor)) throw new Error("The original update could not be checked in the complete history.");
          seen.add(history.next_cursor);
          const query = new URLSearchParams({ cursor: history.next_cursor });
          const response = await fetch(`${path}/history?${query}`, { cache: "no-store" });
          if (!response.ok) throw new Error("The original update could not be checked in the complete history.");
          history = assertProposalOosHistory(await response.json());
        }
        if (record.projection.record_version !== request.source.recordVersion) {
          await refreshSelected();
          await refresh();
          throw new ProposalUpdateFailure(
            "The source has changed. Review the current proposal and compare your original input before sending another update.",
            "source-changed",
          );
        }
        return false;
      };
      const result = await submitProposalUpdate(`${path}/commands`, request, assertProposalOosCommandResult, checkOriginal);
      await refreshSelected();
      await refresh();
      return result;
    },
    [refresh,refreshSelected],
  );

  const applyDeliveryHandoff = useCallback(
    async (request: ProposalLiveHandoffApplicationRequest): Promise<ProposalOosHandoffApplicationResult> => {
      const path = `/api/proposals/${encodeURIComponent(request.proposalId)}`;
      const checkOriginal = async () => {
        const { projection } = await readExactProposal(path, request.proposalId, request.source.recordRef);
        if (projection.route?.target !== "delivery" || projection.handoff.packet_ref !== request.source.handoffPacketRef) {
          throw new ProposalUpdateFailure("The handoff changed. Review the current proposal before continuing.", "source-changed");
        }
        if (projection.handoff.state !== "applied" || !projection.handoff.target_receipt_ref || !projection.handoff.target_record_ref) {
          return false;
        }
        await refreshSelected();
        await refresh();
        return true;
      };
      const result = await submitProposalUpdate(`${path}/handoff/apply`, request, assertProposalOosHandoffApplicationResult, checkOriginal);
      await refreshSelected();
      await refresh();
      return result;
    },
    [refresh,refreshSelected],
  );

  const targetApplicationCommand = useCallback(
    async (
      proposalId: string,
      method: "DELETE" | "POST",
      input?:
        | (ProposalLiveTargetApplicationRequest & { action: "start" })
        | { action: "continue" },
    ) => {
      setTargetApplicationPending((current) => ({
        ...current,
        [proposalId]: true,
      }));
      let recoverable = true;
      try {
        const response = await fetch(
          targetApplicationPath(proposalId),
          {
            ...(input ? { body: JSON.stringify(input) } : {}),
            headers: { "Content-Type": "application/json" },
            method,
          },
        );
        const body: unknown = await response.json().catch(() => null);
        recoverable = response.ok || response.status >= 500 || [408, 409, 429].includes(response.status);
        if (!response.ok) throw proposalClientError(body);
        const result = assertProposalTargetApplicationResult(body);
        retainTargetApplication(proposalId, result);
        setTargetApplicationErrors((current) => ({
          ...current,
          [proposalId]: null,
        }));
        if (result.status === "succeeded") {await refreshSelected();await refresh();}
        return result;
      } catch (error) {
        if (recoverable) {
          const recovered = await checkTargetApplication(proposalId).catch(() => null);
          if (recovered && (input?.action !== "start" ||
            recovered.execution_ref === `console:proposal-target:${proposalId}:${input.source.recordVersion}`)) {
            retainTargetApplication(proposalId, recovered);
            if (recovered.status === "succeeded") { await refreshSelected(); await refresh(); }
            if (method !== "DELETE" || ["cancelled", "cancelling", "succeeded"].includes(recovered.status)) {
              setTargetApplicationErrors(current => ({ ...current, [proposalId]: null }));
              return recovered;
            }
          }
        }
        const message =
          error instanceof Error ? error.message : "Target application failed.";
        setTargetApplicationErrors((current) => ({
          ...current,
          [proposalId]: message,
        }));
        if (!recoverable) {
          throw new ProposalUpdateFailure(message, "rejected");
        }
        throw new ProposalUpdateFailure(message, "unconfirmed", async () => {
          const result = await checkTargetApplication(proposalId);
          if (!result) throw new Error("The original Prototype handoff could not be checked.");
          retainTargetApplication(proposalId, result);
          if (result.status === "succeeded") {
            await refreshSelected();
            await refresh();
          }
          return result.status === "succeeded";
        });
      } finally {
        setTargetApplicationPending((current) => ({
          ...current,
          [proposalId]: false,
        }));
      }
    },
    [refresh,refreshSelected,retainTargetApplication],
  );

  const startTargetApplication = useCallback(
    (request: ProposalLiveTargetApplicationRequest) =>
      targetApplicationCommand(request.proposalId, "POST", {
        ...request,
        action: "start",
      }),
    [targetApplicationCommand],
  );
  const continueTargetApplication = useCallback(
    (proposalId: string) =>
      targetApplicationCommand(proposalId, "POST", { action: "continue" }),
    [targetApplicationCommand],
  );
  const cancelTargetApplication = useCallback(
    (proposalId: string) => targetApplicationCommand(proposalId, "DELETE"),
    [targetApplicationCommand],
  );
  return {
    checkCapture,recoverCapture,
    applyDeliveryHandoff,
    cancelTargetApplication,
    capture,
    command,
    continueTargetApplication,
    ...source,
    startTargetApplication,
    targetApplicationErrors,
    targetApplicationPending,
    targetApplications,
  };
}

function proposalClientError(value: unknown) {
  return new Error(
    isProposalLiveApiError(value) ? value.error : "Proposal command failed.",
  );
}

async function readExactProposal(path: string, proposalId: string, recordRef: string) {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) throw new Error("The current proposal could not be checked.");
  const record = await response.json();
  const projection = assertProposalOosProjection(record.projection);
  if (projection.proposal_id !== proposalId || projection.record_ref !== recordRef ||
    projection.projection_state !== "current" || record.summaryOnly) {
    throw new Error("The owner did not return the current original proposal.");
  }
  return { history: record.history as unknown, projection };
}

async function submitProposalUpdate<T>(
  path: string,
  request: ProposalLiveCommandRequest | ProposalLiveHandoffApplicationRequest,
  verify: (value: unknown) => T,
  checkOriginal: () => Promise<boolean>,
) {
  const unconfirmed = () => new ProposalUpdateFailure(
    "The owner has not confirmed this update. Check the original request before retrying.", "unconfirmed", checkOriginal,
  );
  let response: Response;
  try {
    response = await fetch(path, {
      body: JSON.stringify(request),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
  } catch {
    throw unconfirmed();
  }
  const value: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (!isProposalLiveApiError(value) || response.status >= 500 || [408, 429].includes(response.status)) {
      throw unconfirmed();
    }
    const changed = /version_stale|application_stale|source_stale|handoff_(source|route)_changed/.test(value.code);
    throw new ProposalUpdateFailure(value.error, changed ? "source-changed" : "rejected");
  }
  try { return verify(value); } catch { throw unconfirmed(); }
}
