"use client";

import { useCallback, useEffect, useState } from "react";
import type { ProposalLiveSnapshot, ProposalOosProjection, ProposalTargetApplicationResult } from "./proposal-live-types.ts";
import { readTargetResult, targetSource, type TargetSource } from "./proposal-target-read.ts";

export function targetApplicationPath(id: string) {
  return "/api/proposals/" + encodeURIComponent(id) + "/target-application";
}

export type TargetCheck = { state: "checking" | "unavailable" | "denied"; retry: () => void };
type Read = { key: string; state: "available" | "unavailable" | "denied"; result: ProposalTargetApplicationResult | null };

export async function checkTargetApplication(id: string, expected?: TargetSource, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(12_000);
  const response = await fetch(targetApplicationPath(id), {
    cache: "no-store", signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) throw Object.assign(new Error("Unable to check the Prototype handoff."), { status: response.status });
  const result = readTargetResult(await response.json(), id, expected);
  return result.status === "not-started" ? null : result;
}

export function useProposalTargetRead(snapshot: ProposalLiveSnapshot | null, pinnedId: string | null) {
  const [read, setRead] = useState<Read | null>(null);
  const [attempt, retry] = useState(0);
  const row = snapshot?.mode === "live" && snapshot.status === "current"
    ? snapshot.records.find(record => record.projection.proposal_id === pinnedId) : null;
  const p = row?.projection;
  const ready = p?.projection_state === "current" && p.status === "accepted" && p.route?.target === "prototype" &&
    p.route.source_custody.repository_gate_state === "resolved" && !p.repository_resolution_history_pending &&
    p.handoff.state === "ready" && p.handoff.packet_ref;
  const source = ready && !row?.summaryOnly ? JSON.stringify(targetSource(p)) : null;
  const key = source ? JSON.stringify([source, attempt]) : null;
  useEffect(() => {
    if (!key || !source) { setRead(null); return; }
    const binding: TargetSource = JSON.parse(source);
    const request = new AbortController();
    void checkTargetApplication(binding.proposal_id, binding, request.signal).then(result => {
      if (!request.signal.aborted) setRead({ key, result, state: "available" });
    }).catch(error => {
      if (!request.signal.aborted) setRead({ key, result: null, state: [401, 403].includes(error?.status) ? "denied" : "unavailable" });
    });
    return () => request.abort();
  }, [key, source]);
  const active = key && read?.key === key ? read : null;
  const targetCheck: TargetCheck | null = ready && active?.state !== "available"
    ? {state: active?.state ?? "checking", retry: () => retry(n => n + 1)} : null;
  const retainTargetApplication = useCallback((id: string, result: ProposalTargetApplicationResult) => {
    if (!source || !key) return;
    readTargetResult(result, id, JSON.parse(source));
    setRead(previous => !previous || previous.key !== key || (previous.result && previous.result.revision > result.revision)
      ? previous : {key, state: "available", result});
  }, [key, source]);
  const verifyTargetApplication = useCallback(async (projection: ProposalOosProjection) => {
    const binding = targetSource(projection);
    const expected = source === JSON.stringify(binding) ? active?.result : null;
    try {
      const result = await checkTargetApplication(binding.proposal_id, binding);
      if (result?.revision !== expected?.revision || result?.status !== expected?.status ||
          (result && ["cancelled", "rejected", "requires-action", "succeeded"].includes(result.status))) {
        throw new Error("The handoff changed. Review the latest status before continuing.");
      }
      return result;
    } catch (error) {
      retry(n => n + 1);
      throw error;
    }
  }, [source, active]);
  return { targetCheck, targetApplication: active?.result ?? null, retainTargetApplication, verifyTargetApplication };
}
