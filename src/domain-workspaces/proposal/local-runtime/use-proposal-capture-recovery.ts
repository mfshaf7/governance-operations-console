"use client";

import { useEffect, useState } from "react";

import type { ProposalLiveCaptureRequest } from "../live-runtime/proposal-live-types.ts";

type Recovery = {
  key: string;
  request: ProposalLiveCaptureRequest | null;
};

function readCaptureRecovery(key: string): ProposalLiveCaptureRequest | null {
  const raw = window.sessionStorage.getItem(key);
  if (!raw) return null;
  const request: unknown = JSON.parse(raw);
  if (!request || typeof request !== "object" ||
    !("requestId" in request) || typeof request.requestId !== "string" || !request.requestId ||
    !("title" in request) || typeof request.title !== "string" || !request.title ||
    !("body" in request) || typeof request.body !== "string" || !request.body) {
    throw new Error("The original capture recovery could not be read.");
  }
  return { requestId: request.requestId, body: request.body, title: request.title };
}

export function useProposalCaptureRecovery(active: boolean) {
  const [recovery, setRecovery] = useState<Recovery | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/console/operator-identity", {
          cache: "no-store",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]),
        });
        if (!response.ok) throw new Error();
        const { mode, identity } = await response.json();
        if (mode !== "live" || identity?.source?.freshness !== "current" ||
          identity.session?.authenticationState !== "authenticated" ||
          typeof identity.principal?.reference !== "string" || !identity.principal.reference) {
          throw new Error();
        }
        const key = `console:proposal:capture-recovery:${identity.principal.reference}`;
        const request = readCaptureRecovery(key);
        if (!controller.signal.aborted) setRecovery({ key, request });
      } catch {
        if (!controller.signal.aborted) {
          setFailure("Capture recovery is unavailable. Reopen Proposals after the Console session is restored.");
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [active]);

  function retain(request: ProposalLiveCaptureRequest) {
    if (!recovery) throw new Error("Wait for capture recovery to become available.");
    const original = readCaptureRecovery(recovery.key);
    if (original && (original.requestId !== request.requestId || original.body !== request.body || original.title !== request.title)) {
      throw new Error("Check the earlier capture before sending another proposal.");
    }
    window.sessionStorage.setItem(recovery.key, JSON.stringify(request));
  }

  function clear(requestId: string) {
    if (recovery && readCaptureRecovery(recovery.key)?.requestId === requestId) {
      window.sessionStorage.removeItem(recovery.key);
      setRecovery({ ...recovery, request: null });
    }
  }

  return { initialRequest: recovery?.request ?? null, ready: Boolean(recovery), failure, retain, clear };
}
