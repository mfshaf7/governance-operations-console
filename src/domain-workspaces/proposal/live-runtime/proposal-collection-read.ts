import { actionDigest, proposalActionPages, type ActionPage } from "./proposal-action-pages.ts";
import { assertProposalLiveSnapshot } from "./proposal-live-contract.ts";
import type { ProposalAction, ProposalLiveRecord, ProposalLiveSnapshot } from "./proposal-live-types.ts";

// Collection consumers need continuation; the visible register still reads one
// page. Summaries never load every record's journal or authorize a command.
const collectionByteBudget = 2_097_152;
export function proposalCollectionComplete(snapshot: ProposalLiveSnapshot | null) {
  if (!snapshot || snapshot.status !== "current") return false;
  if (snapshot.coverage) return snapshot.coverage.complete;
  return !snapshot.page || !snapshot.page.next_cursor && snapshot.page.source_total === snapshot.records.length;
}

export async function readProposalCollection(fetchImpl: typeof fetch = fetch, options: {
  signal?: AbortSignal; onProgress?: (snapshot: ProposalLiveSnapshot) => void; overview?: boolean;
} = {}): Promise<ProposalLiveSnapshot> {
  const signal = options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(80_000)]) : AbortSignal.timeout(80_000);
  const rows: ProposalLiveRecord[] = [], ids = new Set<string>(), cursors = new Set<string>();
  const actions: ProposalAction[] = [];
  const pages: ActionPage[] = [];
  const index: Pick<ProposalAction, "id"|"status">[] = [];
  let lifecycle: Record<string, number> | undefined;
  let revision: string | null = null;
  let scanned = 0;
  let cursor: string | null = null, total: number | null = null, first: ProposalLiveSnapshot | null = null, bytes = 0;
  const projection = (complete: boolean, detail: string | null): ProposalLiveSnapshot => ({
    mode: "live", status: "current", error: null, observedAt: first!.observedAt, records: [...rows],
    ...(lifecycle ? { lifecycle: {...lifecycle}, actions: [...actions] } : {}),
    ...(pages.length > 1 ? {actionPages: proposalActionPages([...index], [...pages], total!, actions, complete ? revision : null)} : {}),
    coverage: { complete, loaded: scanned, total: total!, next_cursor: cursor, detail },
  });
  while (true) {
    let response: Response;
    try {
      const query = new URLSearchParams();
      if (options.overview) query.set("view", "digest");
      if (cursor) query.set("cursor", cursor);
      response = await fetchImpl(`/api/proposals${query.size ? `?${query}` : ""}`, {
        cache:"no-store", signal,
        ...(options.overview && pages.length ? {headers:{"X-Proposal-Actions":"index"}} : {}),
      });
    } catch (error) {
      if (!first) throw error;
      return projection(false, "The remaining proposals could not be read. Counts and required moves are incomplete; refresh to retry.");
    }
    if (!response.ok) {
      if (first && ![401,403,409].includes(response.status)) return projection(false, "The remaining proposals could not be read. Counts and required moves are incomplete; refresh to retry.");
      throw Object.assign(new Error("Proposal collection could not be confirmed. Refresh its source before continuing."), {status:response.status});
    }
    if (options.overview && !cursor) revision = response.headers.get("X-Proposal-Version");
    if (response.headers.get("X-Proposal-Recheck") === "required") revision = null;
    const page = assertProposalLiveSnapshot(await response.json());
    if (page.mode !== "live" || page.status !== "current") return page;
    if (!page.page) {
      if (cursor) throw new Error("Proposal continuation lost its page metadata.");
      return page;
    }
    if(page.records.some(row=>row.projection.projection_state!=="current" || row.selectedOnly))throw Error("Proposal source rows are not current collection summaries.");
    const selected = page.page.selector;
    const counts = page.lifecycle;
    const size = counts ? Object.values(counts).reduce((a,b)=>a+b,0) : page.records.length;
    if (counts && (!options.overview || size > 100 || page.page.next_cursor && size !== 100) ||
        first && Boolean(counts) !== Boolean(lifecycle)) throw Error("Proposal coverage changed during this read.");
    if (selected.query !== "" || selected.status !== "all" || selected.ingress !== "all" || page.records.length > (counts ? 100 : 25) ||
        total !== null && total !== page.page.source_total || scanned+size>page.page.source_total ||
        page.page.next_cursor !== null && (page.page.next_cursor === cursor || cursors.has(page.page.next_cursor))) {
      throw new Error("The Proposal collection changed or its continuation is invalid. Refresh from the first page.");
    }
    first ??= page; total = page.page.source_total;
    const retained = page.records;
    const compact = page.actions ?? [];
    if (page.actionIndex && !pages.length) throw Error("Proposal actions need a verified opening page.");
    const keys = page.actionIndex?.items ?? compact.map(({id,status}) => ({id,status}));
    const pageIds = [...retained.map(row => row.projection.proposal_id), ...keys.map(action => action.id)];
    if (new Set(pageIds).size !== pageIds.length || pageIds.some(id => ids.has(id))) {
      throw new Error("The Proposal list changed and returned a duplicate. Refresh from the first page.");
    }
    const descriptor = keys.length
      ? { cursor, start:index.length, digest:page.actionIndex?.digest ?? await actionDigest(compact) } : null;
    const firstActions = pages.length ? [] : compact;
    const pageBytes = new TextEncoder().encode(JSON.stringify([retained, firstActions, keys, descriptor])).byteLength;
    if (bytes + pageBytes > collectionByteBudget) return projection(false, "This overview reached its read budget. Coverage is incomplete; use Proposal search to inspect other records.");
    bytes += pageBytes;
    for (const id of pageIds) ids.add(id);
    if (counts) {
      lifecycle ??= {};
      for (const [key,n] of Object.entries(counts)) lifecycle[key]=(lifecycle[key]??0)+n;
    }
    scanned += size;
    rows.push(...retained);
    if (descriptor) {
      pages.push(descriptor);
      index.push(...keys);
      actions.push(...firstActions);
    }
    cursor = page.page.next_cursor;
    if (cursor) cursors.add(cursor);
    if (!cursor) {
      if (scanned !== total) throw new Error("The Proposal collection does not cover the reported backlog. Refresh its source.");
      return projection(true, null);
    }
    options.onProgress?.(projection(false, "Reading remaining Proposal pages…"));
  }
}
