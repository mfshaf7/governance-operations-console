"use client";

import { useEffect, useState } from "react";
import { conditionalRegisterRead } from "./conditional-register-read.ts";
import { isRegisterSummaryCounts } from "./register-summary-counts.ts";

class SummaryAccessDenied extends Error {}

type Counts = Record<string, number>;
type OpeningWindow =
  | {counts: Counts; next_cursor: string | null; total: number}
  | {kind: "filtered"; counts: Counts; next_cursor: string};

function validWindow(window: OpeningWindow, statuses: readonly string[], url: string | null) {
  if (typeof window !== "object") return false;
  // Filtered counts cover complete source pages, with no known match total.
  if ("kind" in window) return url?.startsWith("/api/repositories/register?") && window.kind === "filtered" &&
    isRegisterSummaryCounts(window.counts, statuses) &&
    typeof window.next_cursor === "string" && /^[A-Za-z0-9_-]{1,1400}$/.test(window.next_cursor);
  const {counts, next_cursor, total} = window;
  return Number.isSafeInteger(total) && total >= 0 && isRegisterSummaryCounts(counts, statuses) &&
    Object.values(counts).reduce((sum, n) => sum + n, 0) === Math.min(100, total) &&
    (total > 100 ? typeof next_cursor === "string" && /^[A-Za-z0-9_-]{1,600}$/.test(next_cursor) : next_cursor === null);
}

async function readSummary(url: string, statuses: readonly string[], signal: AbortSignal, fetchImpl: typeof fetch,
  opening?: OpeningWindow) {
  const request = new URL(url, window.location.origin);
  const totals = opening ? {...opening.counts} : Object.fromEntries(statuses.map(status => [status, 0]));
  const seen = new Set<string>();
  if (opening?.next_cursor) {
    seen.add(opening.next_cursor);
    request.searchParams.set("cursor", opening.next_cursor);
  }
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
    if (opening && "total" in opening) {
      const seenCount = Object.values(totals).reduce((sum, n) => sum + n, 0);
      if (seenCount !== Math.min(opening.total, (seen.size + 1) * 100) ||
          (cursor === null) !== (seenCount === opening.total)) throw new Error("Register totals are incomplete.");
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
  initialDelayMs = 350, first?: OpeningWindow | null,
) {
  // Undefined means a separate summary is required. Null means the owner
  // already checked the opening window and could not establish totals.
  const opening = first && !validWindow(first, statuses, url) ? null : first;
  const immediate = opening === null ? null : opening?.next_cursor === null ? opening.counts : undefined;
  const [snapshot, setSnapshot] = useState<{ url: string; revision: number; opening?: OpeningWindow | null; counts: Counts | null } | null>(null);
  useEffect(() => {
    if (!url) { setSnapshot(null); return; }
    const source = url;
    const check = conditionalRegisterRead<Record<string, number>>();
    const lifetime = new AbortController();
    let timer: number;
    let pending: AbortController | null = null;
    let partial = opening?.next_cursor ? opening : undefined;
    let due = Date.now() + (immediate === undefined ? initialDelayMs : 60_000);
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
        // Do not save a continuation as if it were a complete conditional read.
        const counts = partial ? await readSummary(source, statuses, signal, fetch, partial)
          : source.startsWith("/api/proposals?")
          ? await check(fetch, signal, transport => readSummary(source, statuses, signal, transport), () => true)
          : await readSummary(source, statuses, signal, fetch);
        if (!signal.aborted) setSnapshot({ url: source, revision, opening, counts });
      } catch (error) {
        if (!lifetime.signal.aborted && !pending.signal.aborted) {
          setSnapshot({ url: source, revision, opening, counts: null });
          if (error instanceof SummaryAccessDenied) onAccessDenied?.();
        }
      } finally {
        if (!pending.signal.aborted) {
          partial = undefined;
          due = Date.now() + 60_000;
        }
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
  }, [url, statuses, revision, onAccessDenied, initialDelayMs, opening, immediate]);
  if (!url) return undefined;
  return snapshot?.url === url && snapshot.revision === revision && snapshot.opening === opening
    ? snapshot.counts : immediate;
}
