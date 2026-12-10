"use client";

import { useEffect, useState } from "react";
import { isRegisterSummaryCounts } from "./register-summary-counts.ts";

async function readSummary(url: string, statuses: readonly string[], signal: AbortSignal) {
  const request = new URL(url, window.location.origin);
  const totals = Object.fromEntries(statuses.map(status => [status, 0]));
  const seen = new Set<string>();
  do {
    const response = await fetch(request, { cache: "no-store", signal });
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

export function useRegisterSummary(url: string | null, statuses: readonly string[]) {
  const [snapshot, setSnapshot] = useState<{ url: string; counts: Record<string, number> | null } | null>(null);
  useEffect(() => {
    if (!url) return;
    const source = url;
    const lifetime = new AbortController();
    let timer: number;
    async function refresh() {
      if (!document.hidden) {
        try {
          const counts = await readSummary(source, statuses, AbortSignal.any([lifetime.signal, AbortSignal.timeout(80_000)]));
          if (!lifetime.signal.aborted) setSnapshot({ url: source, counts });
        } catch {
          if (!lifetime.signal.aborted) setSnapshot({ url: source, counts: null });
        }
      }
      if (!lifetime.signal.aborted) timer = window.setTimeout(refresh, 60_000);
    }
    timer = window.setTimeout(refresh, 350);
    return () => {
      window.clearTimeout(timer);
      lifetime.abort();
    };
  }, [url, statuses]);
  return url && snapshot?.url === url ? snapshot.counts : undefined;
}
