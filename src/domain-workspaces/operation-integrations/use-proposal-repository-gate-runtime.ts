"use client";

import { useRef, useState } from "react";
import type { ProposalCollectionRead } from "../proposal/live-runtime/use-proposal-collection-read.ts";
export type { ProposalCollectionRead } from "../proposal/live-runtime/use-proposal-collection-read.ts";
import { assertProposalOosCommandResult } from "../proposal/live-runtime/proposal-live-contract.ts";
import type { ProposalRepositoryResolutionIntent } from "../operation-contracts/proposal-repository-live.ts";
import { projectCanonicalRepositoryGateRequests, repositoryRequestAttentionCount, repositoryRequestState } from "./proposal-repository-live-projection.ts";

export function useProposalRepositoryGateRuntime(runtime: ProposalCollectionRead) {
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acknowledgementRevision, setAcknowledgementRevision] = useState(0);
  const [unconfirmed, setUnconfirmed] = useState<ProposalRepositoryResolutionIntent | null>(null);
  const [checking, setChecking] = useState(false);
  async function checkConfirmation(proposalId: string) {
    if (checking || pending) return;
    setChecking(true);
    setError(null);
    try {
      const record = await runtime.inspect(proposalId, true);
      if (!record || record.projection.projection_state !== "current") {
        setError("The original confirmation could not be checked. Try again when the Proposal is available.");
        return;
      }
      const resolution = record.projection.repository_resolution;
      if (unconfirmed?.proposalId !== proposalId) return;
      if (resolution && (resolution.custody_request_id !== unconfirmed.custodyRequestId ||
          resolution.custody_receipt_ref.digest !== unconfirmed.custodyReceiptRef.digest ||
          resolution.notes !== unconfirmed.notes)) {
        setError("The original request records a different confirmation. Review its recorded result before continuing.");
      }
      setUnconfirmed(null);
      setAcknowledgementRevision(revision => revision + 1);
    } finally {
      setChecking(false);
    }
  }
  async function resolve(intent: ProposalRepositoryResolutionIntent) {
    if (submitting.current || unconfirmed?.proposalId === intent.proposalId) return;
    const current = projectCanonicalRepositoryGateRequests(runtime.snapshot).find(request => request.proposalId === intent.proposalId);
    if (!current?.sourceCurrent || repositoryRequestState(current) === "resolved" ||
        runtime.inspection?.state !== "current" || runtime.inspection.id !== intent.proposalId ||
        runtime.inspection.version !== current.recordVersion) return;
    submitting.current = true;
    setPending(true); setError(null);
    try {
      const response = await fetch(`/api/proposals/${encodeURIComponent(intent.proposalId)}/repository-resolution`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(intent),
      });
      const value: unknown = await response.json().catch(() => null);
      if (!response.ok) throw Object.assign(new Error(
        typeof value === "object" && value && "error" in value ? String(value.error) : "Repository confirmation could not be verified."
      ), { status: response.status });
      assertProposalOosCommandResult(value);
      setAcknowledgementRevision(revision=>revision+1);
      await runtime.inspect(intent.proposalId, true);
      await runtime.refresh(true);
    } catch (failure) {
      const status = (failure as { status?: number }).status;
      if (!status || status >= 500) setUnconfirmed(intent);
      setError(failure instanceof Error ? failure.message : "Repository confirmation could not be verified.");
      await runtime.refresh(true).catch(() => undefined);
    } finally { submitting.current = false; setPending(false); }
  }
  return { mode: runtime.snapshot?.mode, status: runtime.snapshot?.status ?? "loading", error: error ?? runtime.snapshot?.error, acknowledgementRevision,
    indexed:runtime.collection?.indexed,
    reading:runtime.reading,coverage:runtime.snapshot?.coverage,
    inspect:runtime.inspect,inspection:runtime.inspection,observedAt:runtime.collection?.observedAt,
    unconfirmed, checking, checkConfirmation,
    requests: projectCanonicalRepositoryGateRequests(runtime.snapshot, { retainStale: true }),
    attentionCount: repositoryRequestAttentionCount(runtime.collection), refresh: runtime.refresh, pending, resolve };
}
