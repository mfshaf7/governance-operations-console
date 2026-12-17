import { createHash } from "node:crypto";
import { activityOwners, type ActivityQuery } from "./governance-activity-types.ts";
import { GovernanceActivityValidationError, validPosition } from "./governance-activity-validation.ts";
import { consoleActivityOutcomeLabels } from "../console-shell/activity/console-activity-model.ts";

export type Owner = keyof typeof activityOwners;
export type Positions = Record<Owner, string | null | false> & {
  missing?: boolean;
  partial?: Partial<Record<Owner, string>>;
};
export type Selection = ActivityQuery & { history: boolean; cursor?: string };

function reject(): never {
  throw new GovernanceActivityValidationError("Invalid activity selection.", "governance_activity_query_invalid", 400);
}

export function activitySelection(params: URLSearchParams): Selection {
  const history = params.get("view") === "history";
  const keys = history ? ["view", "source", "outcome", "routine", "q", "start", "end", "cursor"] : ["routine"];
  for (const key of params.keys()) {
    if (!keys.includes(key) || params.getAll(key).length !== 1) reject();
  }
  const source = params.get("source") ?? "all", outcome = params.get("outcome") ?? "all";
  const query = params.get("q")?.trim() ?? "";
  if (!["all", ...Object.values(activityOwners)].includes(source) ||
      (outcome !== "all" && !Object.hasOwn(consoleActivityOutcomeLabels, outcome)) ||
      query.length > 128 || (params.has("routine") && params.get("routine") !== "1")) reject();
  function time(name: string) {
    const text = params.get(name);
    if (text === null) return;
    if (text.length !== 24 || !Number.isFinite(Date.parse(text)) || new Date(text).toISOString() !== text) reject();
    return text;
  }
  const start = time("start"), end = time("end");
  if (start && end && start >= end) reject();
  const cursor = params.get("cursor") ?? undefined;
  if (cursor !== undefined && (!cursor || cursor.length > 8192 || !/^[A-Za-z0-9_-]+$/.test(cursor))) reject();
  return { history, source, outcome: outcome as Selection["outcome"], query, includeRoutine: params.has("routine"), start, end, cursor };
}

function fingerprint(s: Selection) {
  return createHash("sha256").update(JSON.stringify([
    s.source, s.outcome, s.includeRoutine, s.query, s.start, s.end,
  ])).digest("base64url");
}

// Positions are opaque paging hints only. Every read still authenticates at the owner.
export function resume(s: Selection): Positions {
  const allowed: Positions = {
    oos: s.source === activityOwners.wgcf || s.outcome === "stale" ? false : null,
    wgcf: s.source === activityOwners.oos ? false : null,
  };
  if (!s.cursor) return allowed;
  try {
    const value = JSON.parse(Buffer.from(s.cursor, "base64url").toString("utf8"));
    if (Array.isArray(value) && value.length === 5 && value[0] === fingerprint(s) &&
        (allowed.oos !== false || value[1] === false) && (allowed.wgcf !== false || value[2] === false) &&
        typeof value[3] === "boolean" && value[4] && typeof value[4] === "object" &&
        !Array.isArray(value[4]) && Object.entries(value[4]).every(([key, digest]) =>
          ["oos", "wgcf"].includes(key) && validPosition(digest) && digest.length === 43) &&
        value.slice(1, 3).every(token => token === null || token === false || validPosition(token))) {
      return { oos: value[1], wgcf: value[2], missing: value[3], partial: value[4] };
    }
  } catch { /* invalid cursor */ }
  reject();
}

export function continuation(s: Selection, p: Positions) {
  if (p.oos === false && p.wgcf === false) return null;
  const token = Buffer.from(JSON.stringify([fingerprint(s), p.oos, p.wgcf, !!p.missing, p.partial ?? {}])).toString("base64url");
  if (token === s.cursor || token.length > 8192) throw new GovernanceActivityValidationError("Invalid history progress.");
  return token;
}
