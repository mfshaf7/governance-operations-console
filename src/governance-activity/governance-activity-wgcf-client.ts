import {
  consoleWgcfModeSelected,
  resolveConsoleWgcfConnection,
} from "../console-integration/configuration/console-runtime-configuration.ts";
import type {
  ConsoleActivityCategory,
  ConsoleActivityEvent,
  ConsoleActivityOutcome,
} from "../console-integration/activity-contract.ts";
import type { GovernanceActivitySource } from "./governance-activity-types.ts";
import {
  array,
  boolean,
  GovernanceActivityValidationError,
  integer,
  invalid,
  parsePositions, validPosition,
  nullableText,
  oneOf,
  record,
  text,
  timestamp,
} from "./governance-activity-validation.ts";

const requestTimeoutMs = 8_000;

export type WgcfGovernanceActivityProjection = Readonly<{
  events: readonly ConsoleActivityEvent[];
  observedAt: string;
  sources: readonly GovernanceActivitySource[];
  status: "current" | "partial";
  truncated: boolean;
  nextCursor: string | null;
  positions: readonly string[];
}>;

export function governanceActivityWgcfConfigured(
  env: NodeJS.ProcessEnv = process.env,
) {
  return consoleWgcfModeSelected(env);
}

export async function listWgcfGovernanceActivity({
  env = process.env,
  fetchImpl = fetch,
  now = new Date(),
  literal, cursor, limit = 100, start, end, window = false, focused = false, summary = false, signal,
}: {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  now?: Date;
  literal?: string;
  cursor?: string | null;
  start?: string; end?: string; window?: boolean; focused?: boolean; summary?: boolean; limit?: number; signal?: AbortSignal;
} = {}): Promise<WgcfGovernanceActivityProjection> {
  const config = resolveConsoleWgcfConnection(env);
  const query = new URLSearchParams({ limit: String(limit) });
  if (window) query.set("window", "true");
  if (cursor) query.set("cursor", cursor);
  if (start) query.set("start", start);
  if (end) query.set("end", end);
  if (summary) query.set("summary", "true");
  if (focused) query.set("focused", "true");
  const payload = await wgcfRequest(config, `/v1/governance-history?${query}`, fetchImpl, signal, literal);
  const page = parseWgcfPage(payload, now.toISOString());
  if (page.events.length > limit || (window && (!page.positions ||
      page.positions.length !== page.events.length || new Set(page.positions).size !== page.events.length))) {
    invalid("Invalid activity window.");
  }
  if (page.nextCursor && (page.nextCursor === cursor || !validPosition(page.nextCursor))) {
    invalid("Activity position did not advance.");
  }
  return { ...page, positions: page.positions ?? [], truncated: page.sources.some(row => row.truncated) };
}

function parseWgcfPage(value: unknown, observedAt: string) {
  const page = record(value, "WGCF governance history page", [
    "schema_version",
    "projection_state",
    "authority_boundary",
    "filters",
    "page",
    "sources",
    "records",
  ]);
  if (page.schema_version !== 1) invalid("WGCF returned an unsupported history contract.");
  parseAuthorityBoundary(page.authority_boundary);
  record(page.filters, "WGCF governance history filters", ["category", "outcome", "subject", "start", "end", "focused", "summary"]);
  const pagination = record(page.page, "WGCF governance history pagination", [
    "limit",
    "returned",
    "has_more",
    "next_cursor",
    "positions",
  ]);
  integer(pagination.limit, "WGCF governance history page limit");
  integer(pagination.returned, "WGCF governance history returned count");
  const hasMore = boolean(pagination.has_more, "WGCF governance history has_more");
  const nextCursor = nullableText(pagination.next_cursor, "WGCF governance history cursor");
  if (hasMore !== Boolean(nextCursor)) {
    invalid("WGCF governance history cursor does not match has_more.");
  }
  const events = array(page.records, "WGCF governance history records").map(parseWgcfRecord);
  if (events.length !== pagination.returned) {
    invalid("WGCF governance history returned count is inconsistent.");
  }
  return {
    positions: parsePositions(pagination.positions),
    events,
    observedAt,
    nextCursor,
    sources: array(page.sources, "WGCF governance history sources").map((source) =>
      parseWgcfSource(source, observedAt),
    ),
    status:
      oneOf(page.projection_state, ["complete", "partial"] as const, "WGCF projection state") === "complete"
        ? "current" as const
        : "partial" as const,
  };
}

function parseWgcfRecord(value: unknown): ConsoleActivityEvent {
  const entry = record(value, "WGCF governance history record", [
    "history_id",
    "source",
    "category",
    "occurred_at",
    "actor",
    "action",
    "subject",
    "outcome",
    "freshness",
    "summary",
    "authority_boundary",
    "evidence_routes",
    "next_action",
    "metadata",
  ]);
  parseAuthorityBoundary(entry.authority_boundary);
  const historyId = text(entry.history_id, "WGCF history id");
  if (!historyId.startsWith("wgh_")) invalid("WGCF history id is invalid.");
  const category = oneOf(
    entry.category,
    ["readiness", "escalation", "ledger", "receipt"] as const,
    "WGCF history category",
  );
  const freshness = oneOf(
    entry.freshness,
    ["current", "stale", "unknown", "not-applicable"] as const,
    "WGCF history freshness",
  );
  const action = text(entry.action, "WGCF history action");
  const subject = text(entry.subject, "WGCF history subject");
  const actor = entry.actor === null ? "workspace-governance-control-fabric" : text(entry.actor, "WGCF history actor");
  const metadata = parseMetadata(entry.metadata);
  const evidenceRoutes = array(entry.evidence_routes, "WGCF history evidence routes").map((route) => {
    const item = record(route, "WGCF history evidence route", ["ref", "route_type"]);
    return {
      ref: text(item.ref, "WGCF history evidence ref"),
      routeType: text(item.route_type, "WGCF history evidence route type"),
    };
  });
  const nextActions = parseNextAction(entry.next_action);
  const receiptRef = evidenceRoutes.find((route) => route.routeType.includes("receipt"))?.ref ?? null;

  return {
    action: { id: `wgcf.${category}.${slug(action)}`, label: humanize(action) },
    actor: { kind: actorKind(actor), ref: actor },
    causationId: metadataText(metadata, ["causation_id", "causation_ref"]),
    category: consoleCategory(category),
    correlationId: metadataText(metadata, ["correlation_id", "run_ref"]),
    durability: "source-projected",
    eventId: `wgcf:${historyId}`,
    evidenceRefs: evidenceRoutes.map((route) => route.ref),
    nextActions,
    occurredAt: timestamp(entry.occurred_at, "WGCF history occurred_at"),
    outcome: consoleOutcome(text(entry.outcome, "WGCF history outcome"), freshness),
    receiptRef,
    source: {
      authority: "workspace-governance-control-fabric",
      label: "WGCF governance",
      mode: "source-projected",
      owner: "workspace-governance-control-fabric",
      ref: `wgcf://governance-history/${historyId}`,
    },
    subject: { kind: category, label: subject, ref: subject },
    summary: text(entry.summary, "WGCF history summary"),
  };
}

function parseWgcfSource(value: unknown, observedAt: string): GovernanceActivitySource {
  const source = record(value, "WGCF governance history source", [
    "id",
    "category",
    "state",
    "scanned",
    "truncated",
    "reason_code",
  ]);
  const sourceId = text(source.id, "WGCF history source id");
  const category = oneOf(
    source.category,
    ["readiness", "escalation", "ledger", "receipt"] as const,
    "WGCF history source category",
  );
  const state = oneOf(source.state, ["available", "unavailable"] as const, "WGCF history source state");
  return {
    authority: "workspace-governance-control-fabric",
    errorCode: nullableText(source.reason_code ?? null, "WGCF history source reason code"),
    eventCount: integer(source.scanned ?? 0, "WGCF history source scanned count"),
    label: `WGCF ${humanize(category)}`,
    observedAt,
    owner: "workspace-governance-control-fabric",
    sourceId: `wgcf:${sourceId}`,
    state: state === "available" ? "current" : "unavailable",
    truncated: boolean(source.truncated ?? false, "WGCF history source truncation"),
  };
}

function parseAuthorityBoundary(value: unknown) {
  const boundary = record(value, "WGCF authority boundary", ["owner_repo", "role", "approval_source"]);
  if (
    boundary.owner_repo !== "workspace-governance-control-fabric" ||
    boundary.role !== "runtime-evidence-projection" ||
    boundary.approval_source !== false
  ) {
    invalid("WGCF authority boundary is invalid.");
  }
}

function parseMetadata(value: unknown) {
  const metadata = record(value, "WGCF history metadata");
  for (const [key, item] of Object.entries(metadata)) {
    if (!["string", "number", "boolean"].includes(typeof item) && item !== null) {
      invalid(`WGCF history metadata ${key} is invalid.`);
    }
  }
  return metadata;
}

function parseNextAction(value: unknown) {
  if (value === null) return [];
  const next = record(value, "WGCF history next action", [
    "authority",
    "code",
    "route",
    "owner_repo",
    "action",
    "reason",
  ]);
  const action = firstText(next, ["action", "code", "route"]);
  const ownerRef = firstText(next, ["owner_repo", "authority"]);
  if (!action || !ownerRef) return [];
  return [{ action, ownerRef, reviewAt: null }];
}

async function wgcfRequest(
  config: ReturnType<typeof resolveConsoleWgcfConnection>,
  path: string,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
  literal?: string,
) {
  let response: Response;
  try {
    response = await fetchImpl(`${config.baseUrl}${path}`, {
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...(literal ? { "x-activity-contains": literal } : {}),
        "x-wgcf-caller-id": config.callerId,
        "x-wgcf-caller-secret": config.callerSecret,
      },
      method: "GET",
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(requestTimeoutMs)]) : AbortSignal.timeout(requestTimeoutMs),
    });
  } catch (error) {
    throw new GovernanceActivityValidationError(
      error instanceof Error ? error.message : "WGCF history request failed.",
      "governance_activity_wgcf_unavailable",
      502,
    );
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const failure = typeof body === "object" && body !== null ? body as Record<string, unknown> : {};
    throw new GovernanceActivityValidationError(
      typeof failure.detail === "string" ? failure.detail : "WGCF rejected the history read.",
      typeof failure.code === "string" ? failure.code : "governance_activity_wgcf_rejected",
      response.status,
    );
  }
  return body;
}

function actorKind(value: string) {
  const normalized = value.toLowerCase();
  if (normalized.includes("agent")) return "agent" as const;
  if (normalized.includes("operator") || normalized.includes("user")) return "operator" as const;
  return "system" as const;
}

function consoleCategory(category: "readiness" | "escalation" | "ledger" | "receipt"): ConsoleActivityCategory {
  if (category === "escalation") return "blocker";
  if (category === "receipt") return "receipt";
  return "state-change";
}

function consoleOutcome(value: string, freshness: string): ConsoleActivityOutcome {
  if (freshness === "stale") return "stale";
  const normalized = value.toLowerCase();
  if (/blocked|denied|rejected/.test(normalized)) return "blocked";
  if (/failed|error|invalid/.test(normalized)) return "failed";
  if (/waiting|pending|queued/.test(normalized)) return "waiting";
  if (/started|running|in-progress/.test(normalized)) return "started";
  if (/succeeded|success|approved|ready|passed|complete|completed/.test(normalized)) return "succeeded";
  return "informational";
}

function firstText(value: Record<string, unknown>, keys: readonly string[]) {
  for (const key of keys) {
    if (typeof value[key] === "string" && value[key].trim()) return value[key].trim();
  }
  return null;
}

function metadataText(value: Record<string, unknown>, keys: readonly string[]) {
  return firstText(value, keys);
}

function humanize(value: string) {
  return value.replaceAll("_", " ").replaceAll("-", " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

function slug(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export async function wgcfActivityDetail(id: string, env: NodeJS.ProcessEnv, fetchImpl: typeof fetch, signal?: AbortSignal) {
  const payload = await wgcfRequest(resolveConsoleWgcfConnection(env),
    "/v1/governance-history/" + encodeURIComponent(id), fetchImpl, signal);
  const detail = record(payload, "WGCF history detail",
    ["schema_version", "projection_state", "authority_boundary", "source", "record"]);
  if (detail.schema_version !== 1 || detail.projection_state !== "complete") invalid("Incomplete governance detail.");
  parseAuthorityBoundary(detail.authority_boundary);
  return parseWgcfRecord(detail.record);
}
