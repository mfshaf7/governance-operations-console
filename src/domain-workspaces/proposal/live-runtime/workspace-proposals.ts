import { assertProposalLiveSnapshot } from "./proposal-live-contract.ts";
import type { ProposalLiveSnapshot, ProposalSummary } from "./proposal-live-types.ts";

export function validTotals<K extends string>(
  input: unknown,
  keys: readonly K[],
): input is Record<K, number> {
  if (!input || typeof input !== "object" || Object.keys(input).length !== keys.length) return false;
  return keys.every(
    (key) =>
      Object.hasOwn(input, key) &&
      Number.isSafeInteger((input as Record<K, number>)[key]) &&
      (input as Record<K, number>)[key] >= 0,
  );
}
const invalid = () => Error("Proposal summaries could not be verified. Refresh to retry.");

export async function readWorkspaceProposals(
  transport: typeof fetch,
  signal: AbortSignal,
): Promise<ProposalLiveSnapshot> {
  const get = async (params: URLSearchParams, lifetime: AbortSignal) => {
    const response = await transport("/api/proposals?" + params, {
      cache: "no-store",
      signal: AbortSignal.any([lifetime, AbortSignal.timeout(80_000)]),
    });
    if (!response.ok) {
      const code = response.status === 409 ? (await response.json().catch(() => null))?.code : undefined;
      throw Object.assign(invalid(), { status: response.status, code });
    }
    const value: unknown = await response.json();
    if (!value || typeof value !== "object") throw invalid();
    return value as Record<string, unknown>;
  };
  const data = await get(new URLSearchParams({ view: "workspace" }), signal);
  if (data.mode) {
    const current = assertProposalLiveSnapshot(data);
    if (current.page?.next_cursor) throw invalid();
    return current;
  }
  const { counts, handoffs, revision, total, lifecycle, examples } = data;
  if (
    data.schema_version !== 1 ||
    data.view !== "workspace" ||
    typeof revision !== "string" ||
    !/^[a-f0-9-]{36}$/.test(revision) ||
    !validTotals(counts, ["confirmation", "repository", "review"] as const) ||
    !validTotals(handoffs, ["delivery", "prototype"] as const) ||
    !validTotals(lifecycle, [
      "captured",
      "triaged",
      "accepted",
      "implemented",
      "rejected",
      "parked",
    ] as const) ||
    typeof total !== "number" ||
    !Number.isSafeInteger(total) ||
    Object.values(lifecycle).reduce((n, k) => n + k, 0) !== total ||
    counts.confirmation + counts.repository + counts.review > total ||
    handoffs.delivery + handoffs.prototype > total ||
    !Array.isArray(examples) ||
    examples.length !== Math.min(total, 2) ||
    examples.some(
      (row) =>
        !/^idea-[1-9]\d*$/.test(row?.proposal_id) || typeof row.title !== "string" || !row.title.trim(),
    )
  )
    throw invalid();
  const read: ProposalSummary["read"] = async (params, lifetime) => {
    const query = new URLSearchParams(params);
    query.set("revision", revision);
    const page = await get(query, lifetime);
    if (
      page.schema_version !== 1 ||
      page.view !== query.get("view") ||
      page.revision !== revision ||
      !Array.isArray(page.rows)
    )
      throw invalid();
    return page;
  };
  return {
    mode: "live",
    status: "current",
    error: null,
    observedAt: new Date().toISOString(),
    records: [],
    lifecycle,
    indexed: { counts, handoffs, examples, revision, read },
    coverage: { complete: true, loaded: total, total, next_cursor: null, detail: null },
  };
}
