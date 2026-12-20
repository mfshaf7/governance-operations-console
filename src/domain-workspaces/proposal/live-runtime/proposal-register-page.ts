import {readRegisterWindow, RegisterWindowPositionError} from "../../../console-integration/registers/read-register-window.ts";
import {isRegisterSummaryCounts} from "../../../console-integration/registers/register-summary-counts.ts";
import {proposalRegisterStatuses} from "../domain/proposal-types.ts";
import {assertProposalLiveSnapshot, isProposalLiveApiError} from "./proposal-live-contract.ts";
import type {ProposalLiveRecord, ProposalLiveSnapshot, ProposalRegisterSelection} from "./proposal-live-types.ts";

type Counts = Record<string, number>;
type Native = {tag: string; value: ProposalLiveSnapshot};

export function searchesWithCounts(q: ProposalRegisterSelection) {
  return Boolean(q.query.trim()) || q.ingress !== "all";
}

// One reader per selection. Retain only the visible page's native responses.
// Page navigation, explicit retries and writes always ask for a fresh result.
export function proposalPageReader() {
  let saved = new Map<string, Native>();
  let active: AbortController | undefined;
  let completed: { scope:string; tag:string; at:number; page:ProposalLiveSnapshot; counts:Counts } | undefined;
  function clear() { active?.abort(); saved.clear(); completed = undefined; }
  async function read(q: ProposalRegisterSelection, pageSize: number, cursor: string | null,
    lifetime: AbortSignal, force: boolean, onCounts: (value: Counts | null) => void,
    onDenied: () => void, fetchImpl: typeof fetch = fetch, includeCounts = false) {
    const combined = searchesWithCounts(q);
    const initial = combined && !cursor;
    const scope = JSON.stringify([q,pageSize]);
    const elapsed = completed ? Date.now() - completed.at : -1;
    const previousSearch = initial && !force && completed?.scope === scope &&
      elapsed >= 0 && elapsed < 300_000 ? completed : undefined;
    completed = undefined;
    if (initial || force) active?.abort();
    const controller = new AbortController();
    if (initial) active = controller;
    const signal = AbortSignal.any([controller.signal, lifetime, AbortSignal.timeout(80_000)]);
    const previous = saved;
    const visible = new Map<string, Native>();
    saved = visible;
    const counts: Counts = Object.fromEntries(proposalRegisterStatuses.map(status=>[status,0]));
    const visited = new Set<string | null>();
    let last: ProposalLiveSnapshot | undefined;
    let tag: string | null = null;
    let countable = initial;
    let reusable = initial;
    let unchanged: typeof previousSearch;
    const sameSearch = new Error("Search unchanged");
    let total: number | undefined;
    let matches = 0;
    async function take(native: string | null, collecting = false) {
      signal.throwIfAborted();
      if (visited.has(native)) throw new RegisterWindowPositionError("The list did not advance. Refresh the first page.");
      visited.add(native);
      const params = new URLSearchParams();
      const first = !combined && q.status === "all" && !native;
      if (first) params.set("first", String(pageSize));
      if (combined) params.set("view", "search");
      if (q.query.trim()) params.set("query", q.query);
      if (q.status !== "all") params.set("status", q.status);
      if (q.ingress !== "all") params.set("ingress", q.ingress);
      if (native) params.set("cursor", native);
      const url = "/api/proposals" + (params.size ? "?" + params : "");
      const prior = !combined && !force ? previous.get(url) : undefined;
      const headers = new Headers();
      if (first && includeCounts) headers.set("X-Proposal-Counts","include");
      if (collecting) headers.set("X-Proposal-Counts", "only");
      if (!combined || initial) headers.set("X-Proposal-Version",prior?.tag ?? tag ?? previousSearch?.tag ?? "check");
      const response = await fetchImpl(url, {headers, cache:"no-store", signal});
      signal.throwIfAborted();
      const version = response.headers.get("X-Proposal-Version");
      if (response.headers.get("X-Proposal-Recheck") === "required") reusable = false;
      if (!native && response.status === 204 && previousSearch && version === previousSearch.tag) {
        unchanged = previousSearch;
        throw sameSearch;
      }
      if (response.status === 204 && prior && version === prior.tag && !(first && includeCounts)) {
        visible.set(url, prior);
        last = prior.value;
        return prior.value;
      }
      const body:unknown = await response.json().catch(()=>null);
      signal.throwIfAborted();
      if (!response.ok) {
        const message = isProposalLiveApiError(body) ? body.error : "Proposal source is unavailable.";
        if (response.status === 409 || (native && isProposalLiveApiError(body) && body.code === "proposal_register_query_invalid")) {
          throw new RegisterWindowPositionError(message);
        }
        throw Object.assign(new Error(message),{status:response.status});
      }
      const next = assertProposalLiveSnapshot(body);
      const page = next.page;
      if (page && (page.selector.query !== q.query.trim().toLowerCase() || page.selector.status !== q.status ||
          page.selector.ingress !== q.ingress || total !== undefined && total !== page.source_total)) {
        throw new RegisterWindowPositionError("Proposal results changed. Refresh the first page.");
      }
      if (combined && !native) tag = version;
      if (!combined && version && /^sha256:[a-f0-9]{64}$/.test(version) &&
          next.status === "current" && response.headers.get("X-Proposal-Recheck") !== "required" && visible.size < 6) {
        // Row validators say nothing about totals outside the visible page.
        const {openingSummary, ...rows} = next;
        visible.set(url, {tag:version,value:rows});
      }
      if (countable && next.mode === "live" && page) {
        total = page.source_total;
        if (!isRegisterSummaryCounts(next.counts,proposalRegisterStatuses)) {
          if (next.counts !== undefined || collecting) throw Error("Unable to verify the Proposal counts.");
          countable = false;
        } else {
          const n = Object.values(next.counts).reduce((a,b)=>a+b,0);
          matches += n;
          if (n > 100 || next.records.length > n || matches > total ||
              (collecting ? next.records.length !== 0 : q.status === "all" && next.records.length !== n)) throw Error("Proposal counts disagree with the search results.");
          for (const state of proposalRegisterStatuses) counts[state] += next.counts[state];
        }
      }
      last = next;
      return next;
    }
    const result = await readRegisterWindow({
      cursor, pageSize, scope: JSON.stringify(q), signal, skipEmptyPages:true,
      continueSearch:combined || q.status !== "all",
      identity:(row:ProposalLiveRecord)=>row.projection.proposal_id,
      readPage:async native => {
        const next = await take(native);
        return {rows:next.records,nextCursor:next.page?.next_cursor ?? null};
      },
    }).catch(error => {
      if (error !== sameSearch) throw error;
      return null;
    });
    if (!result && unchanged) {
      completed = unchanged;
      onCounts(unchanged.counts);
      return unchanged.page;
    }
    if (!result) throw sameSearch;
    const meta = last!;
    const page = {...meta,records:result.rows,page:{selector:{...q,query:q.query.trim().toLowerCase()},
      source_total:meta.page?.source_total ?? meta.records.length,next_cursor:result.nextCursor}};
    if (initial && meta.mode === "live") {
      // Once the first page is full, continue counting independently. Never
      // retain the remaining rows or let a late search replace newer totals.
      const finish = async () => {
        let continuation = meta.page?.next_cursor;
        try {
          while (countable && continuation) continuation = (await take(continuation,true)).page?.next_cursor;
          signal.throwIfAborted();
          if (countable && reusable && tag && /^sha256:[a-f0-9]{64}$/.test(tag) && active === controller && saved === visible) {
            completed = { scope,tag,at:Date.now(),page,counts };
          }
          onCounts(countable ? counts : null);
        } catch(error) {
          if (controller.signal.aborted || lifetime.aborted) return;
          if ([401,403].includes(Number((error as {status?:number}).status))) onDenied();
          else onCounts(null);
        }
      };
      void finish();
    }
    return page;
  }
  return { read, clear };
}
