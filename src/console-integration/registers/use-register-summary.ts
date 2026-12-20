"use client";

import { useEffect, useState } from "react";
import { conditionalRegisterRead } from "./conditional-register-read.ts";
import { isRegisterSummaryCounts } from "./register-summary-counts.ts";

class SummaryAccessDenied extends Error {}

async function readSummary(url: string, statuses: readonly string[], signal: AbortSignal, fetchImpl: typeof fetch) {
  const request = new URL(url, window.location.origin);
  const totals = Object.fromEntries(statuses.map(status => [status, 0]));
  const seen = new Set<string>();
  do {
    const response = await fetchImpl(request, { cache: "no-store", signal });
    if (response.status === 401 || response.status === 403) throw new SummaryAccessDenied();
    if (!response.ok) throw new Error("Register counts are unavailable.");
    const { counts, next_cursor: cursor } = await response.json();
    if (!isRegisterSummaryCounts(counts, statuses) ||
        cursor !== null && (typeof cursor !== "string" || !cursor || seen.has(cursor))) {
      throw new Error("Register count continuation is invalid.");
    }
    for (const status of statuses) {
      totals[status] += counts[status];
      if (!Number.isSafeInteger(totals[status])) throw new Error("Register count is invalid.");
    }
    if (cursor === null) return totals;
    seen.add(cursor);
    request.searchParams.set("cursor", cursor);
  } while (!signal.aborted);
  signal.throwIfAborted();
  throw new Error("Register counts were interrupted.");
}

export function useRegisterSummary(
  url: string | null, statuses: readonly string[], revision = 0, onAccessDenied?: () => void,
  initialDelayMs = 350,
) {
  const [snapshot, setSnapshot] = useState<{ url: string; revision: number; counts: Record<string, number> | null } | null>(null);
  useEffect(() => {
    if (!url) { setSnapshot(null); return; }
    const source = url;
    const check = conditionalRegisterRead<Record<string, number>>();
    const lifetime = new AbortController();
    let timer: number;
    let pending: AbortController | null = null;
    let due = Date.now() + initialDelayMs;
    function schedule() {
      window.clearTimeout(timer);
      if (document.hidden) {
        pending?.abort();
        return;
      }
      if (!lifetime.signal.aborted && !pending) timer = window.setTimeout(refresh, Math.max(0, due - Date.now()));
    }
    async function refresh() {
      if (document.hidden || lifetime.signal.aborted || pending) return;
      pending = new AbortController();
      const signal = AbortSignal.any([lifetime.signal, pending.signal, AbortSignal.timeout(80_000)]);
      try {
        const counts = source.startsWith("/api/proposals?")
          ? await check(fetch, signal, transport => readSummary(source, statuses, signal, transport), () => true)
          : await readSummary(source, statuses, signal, fetch);
        if (!signal.aborted) setSnapshot({ url: source, revision, counts });
      } catch (error) {
        if (!lifetime.signal.aborted && !pending.signal.aborted) {
          setSnapshot({ url: source, revision, counts: null });
          if (error instanceof SummaryAccessDenied) onAccessDenied?.();
        }
      } finally {
        if (!pending.signal.aborted) due = Date.now() + 60_000;
        pending = null;
        schedule();
      }
    }
    document.addEventListener("visibilitychange", schedule);
    schedule();
    return () => {
      document.removeEventListener("visibilitychange", schedule);
      window.clearTimeout(timer);
      lifetime.abort();
    };
  }, [url, statuses, revision, onAccessDenied, initialDelayMs]);
  return url && snapshot?.url === url && snapshot.revision === revision ? snapshot.counts : undefined;
}
