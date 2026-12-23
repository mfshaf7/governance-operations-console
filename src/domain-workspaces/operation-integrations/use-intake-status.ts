"use client";
import { useEffect, useState } from "react";
import { latestRequest, type IntakeRequest } from "../operation-contracts/delivery-request.ts";

// The sender can reopen a saved handoff on a different device. A prepared
// packet alone is never proof that Delivery has received or accepted it.
export function useIntakeStatus(source: string | null, refreshKey: unknown) {
  const [attempt, retry] = useState(0);
  const [read, record] = useState<{ source: string; row?: IntakeRequest | null; failed?: boolean }>();
  useEffect(() => {
    if (!source) {
      record(undefined);
      return;
    }
    const controller = new AbortController();
    let busy = false;
    async function load() {
      if (!source || document.hidden || busy || controller.signal.aborted) return;
      busy = true;
      try {
        const row = await latestRequest(source, AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]));
        if (!controller.signal.aborted) record({ source, row });
      } catch {
        if (!controller.signal.aborted) record({ source, failed: true });
      } finally {
        busy = false;
      }
    }
    void load();
    document.addEventListener("visibilitychange", load);
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", load);
    };
  }, [source, attempt, refreshKey]);
  const current = source && read?.source === source ? read : null;
  const row = current?.row;
  const previous = row && (row.status === "declined" || row.status === "withdrawn") ? row.id : undefined;
  return {
    row,
    previous,
    pending: Boolean(source && !current),
    failed: Boolean(current?.failed),
    locked: Boolean(source && (!current || current.failed || (row && !previous))),
    refresh: () => {
      record(undefined);
      retry((n) => n + 1);
    },
  };
}
