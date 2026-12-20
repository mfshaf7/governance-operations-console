import { assertProposalLiveSnapshot, isProposalActionList } from "./proposal-live-contract.ts";
import type { ProposalAction, ProposalActionPages } from "./proposal-live-types.ts";

export type ActionPage = { cursor: string | null; start: number; digest: string };

export async function actionDigest(actions: ProposalAction[] | string[]) {
  const bytes = new TextEncoder().encode(JSON.stringify(actions));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

// Keep page boundaries and identities, not a second copy of every title.
// Reopen only pages needed for the current view under current authorization.
export function proposalActionPages(index: ProposalActionPages["index"], pages: ActionPage[],
  total: number, first: ProposalAction[], revision: string | null = null): ProposalActionPages {
  let signature: Promise<string> | undefined;
  const changed = () => Object.assign(Error("Proposal priorities changed. Refresh the overview."),{status:409});
  const lookup = async (headers: Record<string,string>, signal: AbortSignal, fetchImpl: typeof fetch) => {
    signal.throwIfAborted();
    signature ??= actionDigest(pages.map(page => page.digest));
    const digest = await signature;
    signal.throwIfAborted();
    const response = await fetchImpl("/api/proposals?view=priorities", {cache:"no-store", signal,
      headers:{...headers, "X-Proposal-Version":revision!, "X-Proposal-Index":digest}});
    if (!response.ok) throw Object.assign(Error("Proposal priorities could not be read."),{status:response.status});
    if (response.headers.get("X-Proposal-Version") !== revision || response.headers.get("X-Proposal-Index") !== digest)
      throw changed();
    const data = await response.json();
    signal.throwIfAborted();
    if (data?.available === false) return null;
    if (data?.size !== index.length) throw changed();
    return data as Record<string,unknown>;
  };
  const indexed = revision && /^sha256:[a-f0-9]{64}$/.test(revision);
  return {
    search: indexed ? async (query,signal,fetchImpl=fetch) => {
      let encoded: string;
      try { encoded = encodeURIComponent(query); } catch { return null; }
      if (!query || encoded.length > 6000) return null;
      const data = await lookup({"X-Proposal-Query":encoded},signal,fetchImpl);
      if (!data) return null;
      const positions = data.matches;
      if (!Array.isArray(positions) || positions.length !== data.total || positions.length > index.length ||
          positions.some(i => !Number.isSafeInteger(i) || i < 0 || i >= index.length) ||
          new Set(positions).size !== positions.length) throw changed();
      return positions;
    } : undefined,
    select: indexed ? async (positions,signal,fetchImpl=fetch) => {
      const data = await lookup({"X-Proposal-Positions":positions.join(",")},signal,fetchImpl);
      if (!data) return null;
      const rows = data.actions;
      if (!isProposalActionList(rows) || rows.length !== positions.length ||
          rows.some((row,i) => row.id !== index[positions[i]]?.id || row.status !== index[positions[i]].status))
        throw changed();
      return rows;
    } : undefined,
    total: index.length, index, starts: pages.map(page => page.start),
    async read(number, signal, fetchImpl = fetch) {
      signal.throwIfAborted();
      const ref = pages[number];
      if (!ref) throw Error("This proposal page is unavailable.");
      if (number === 0) return first;
      const query = new URLSearchParams({view:"digest"});
      if (ref.cursor) query.set("cursor", ref.cursor);
      const response = await fetchImpl("/api/proposals?" + query, {cache:"no-store",signal});
      if (!response.ok) throw Object.assign(Error("Proposal actions could not be read."), {status:response.status});
      const page = assertProposalLiveSnapshot(await response.json());
      const selector = page.page?.selector;
      if (page.mode !== "live" || page.status !== "current" || page.page?.source_total !== total ||
          !selector || selector.query || selector.status !== "all" || selector.ingress !== "all" ||
          !page.actions || await actionDigest(page.actions) !== ref.digest) {
        throw Object.assign(Error("Proposal actions changed. Refresh the overview."), { status:409 });
      }
      signal.throwIfAborted();
      return page.actions;
    },
  };
}
