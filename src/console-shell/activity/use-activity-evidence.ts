"use client";

import { useEffect, useRef, useState } from "react";
import type { ConsoleActivityEvent } from "../../console-integration/activity-contract.ts";

type Evidence = Pick<ConsoleActivityEvent, "receiptRef" | "correlationId" | "causationId" | "evidenceRefs">;

export function useActivityEvidence(event: ConsoleActivityEvent, deferred?: boolean, onDenied?: () => void) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<Evidence | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const denied = useRef(onDenied);
  denied.current = onDenied;
  const id = event.eventId, source = event.source.owner;
  useEffect(() => {
    if (!open || !deferred) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ view: "detail", id, source });
    setFailed(false);
    async function read() {
      const response = await fetch("/api/governance-activity?" + params, {
        cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      });
      if (controller.signal.aborted) return;
      if ([401, 403].includes(response.status)) {
        denied.current?.();
        return;
      }
      if (!response.ok) throw new Error("Evidence unavailable");
      const body = await response.json();
      if (body.id !== id || body.owner !== source || !Array.isArray(body.evidenceRefs) ||
          body.evidenceRefs.some((ref: unknown) => typeof ref !== "string") ||
          [body.correlationId, body.causationId, body.receiptRef].some(ref => ref !== null && typeof ref !== "string")) {
        throw new Error("Invalid evidence");
      }
      if (!controller.signal.aborted) setResult(body);
    }
    void read().catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [open, deferred, id, source, attempt]);
  return { evidence: deferred ? result : event, failed, retry: () => setAttempt(value => value + 1),
    setOpen: (value: boolean) => { setOpen(value); if (!value) { setResult(null); setFailed(false); } } };
}
