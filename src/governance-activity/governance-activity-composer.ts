import { createHash } from "node:crypto";
import type { ConsoleActivityEvent } from "../console-integration/activity-contract.ts";
import type {
  GovernanceActivitySnapshot,
  GovernanceActivitySource,
} from "./governance-activity-types.ts";
import {
  governanceActivityOosConfigured,
  listOosGovernanceActivity,
} from "./governance-activity-oos-client.ts";
import {
  governanceActivityWgcfConfigured,
  listWgcfGovernanceActivity,
} from "./governance-activity-wgcf-client.ts";
import { GovernanceActivityValidationError } from "./governance-activity-validation.ts";

import { continuation, resume, type Owner, type Selection } from "./governance-activity-query.ts";
import { consoleActivityOutcomeLabels, filterConsoleActivity } from "../console-shell/activity/console-activity-model.ts";
import { activitySearchLiteral, isRoutineActivityRead } from "../console-shell/activity/console-activity-view-model.ts";

type Stream = {
  owner: Owner;
  events: readonly ConsoleActivityEvent[];
  positions: readonly string[];
  nextCursor: string | null;
  index: number;
};

type Options = { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch; now?: Date; selection?: Selection; signal?: AbortSignal };

// Preserve each owner's deterministic tie order. WGCF uses microseconds, while
// the workflow owner uses milliseconds. Do not sort variable precision ISO text.
function timeKey(text: string) {
  return Date.parse(text) * 1000 + Number(((text.match(/\.(\d+)/)?.[1] ?? "") + "000000").slice(3, 6));
}

export async function composeGovernanceActivity({
  env = process.env, fetchImpl = fetch, now = new Date(), selection, signal,
}: Options = {}): Promise<GovernanceActivitySnapshot> {
  const s = selection ?? { history: false, source: "all", query: "", outcome: "all", includeRoutine: false };
  const configured = { oos: governanceActivityOosConfigured(env), wgcf: governanceActivityWgcfConfigured(env) };
  const observedAt = now.toISOString();
  if (!configured.oos && !configured.wgcf) {
    return { error: null, events: [], mode: "disconnected-preview", observedAt, sources: [], status: "current", truncated: false };
  }

  const positions = resume(s);
  const matches = new Map<string, ConsoleActivityEvent>();
  const sources = new Map<string, GovernanceActivitySource>();
  const streams = new Map<Owner, Stream>();
  const capacity = s.history ? 25 : 8;
  const literal = s.history && s.query ? activitySearchLiteral(s.query, Object.values(consoleActivityOutcomeLabels)) : undefined;
  // A literal lets each owner narrow its bounded scan to candidates.
  // Existing services may ignore it, so retain
  // the same page request and exact local selection in either case.
  const size = s.history && (s.query || s.outcome !== "all") ? 100 : capacity;
  const owners = Object.keys(configured) as Owner[];
  let partial = Boolean(positions.missing || Object.keys(positions.partial ?? {}).length), truncated = false, available = false;
  const started = Date.now();
  // A scan stops at either owner's unknown frontier. No event below that
  // frontier can safely be returned before the next page from that owner.
  for (let round = 0; round < (s.history ? 4 : 2) && matches.size < capacity; round++) {
    const pending = owners.filter(owner => positions[owner] !== false && !streams.has(owner));
    if (!pending.length || (round && Date.now() - started > 3000)) break;
    const results = await Promise.allSettled(pending.map(async owner => {
      if (!configured[owner]) throw configurationMissing(owner);
      const options = { env, fetchImpl, now, literal, cursor: positions[owner] || null,
        limit: size, start: s.start, end: s.end, window: true, summary: !s.history, outcome: s.outcome, focused: !s.includeRoutine, signal };
      return owner === "oos" ? listOosGovernanceActivity(options) : listWgcfGovernanceActivity(options);
    }));
    for (const result of results) {
      if (result.status === "rejected" && result.reason instanceof GovernanceActivityValidationError &&
          [401, 403].includes(result.reason.status)) throw result.reason;
    }
    for (const [i, result] of results.entries()) {
      const owner = pending[i];
      if (result.status === "rejected") {
        if (s.cursor || round) throw result.reason;
        const source = unavailableOwnerSource(owner, result.reason, observedAt);
        sources.set(source.sourceId, source);
        positions[owner] = false;
        positions.missing = true;
        partial = true;
        continue;
      }
      const page = result.value;
      available = true;
      const coverage = page.status === "current" && !page.truncated ? undefined :
        createHash("sha256").update(JSON.stringify(page.sources
          .filter(row => row.state !== "current" || row.truncated)
          .map(row => [row.sourceId, row.state, row.truncated]).sort())).digest("base64url");
      if ((s.cursor || round) && coverage !== positions.partial?.[owner]) {
        throw new GovernanceActivityValidationError("History coverage changed. Reopen history to refresh.");
      }
      if (coverage) (positions.partial ??= {})[owner] = coverage;
      partial ||= page.status !== "current";
      truncated ||= page.truncated;
      for (const source of page.sources) sources.set(source.sourceId, source);
      const stream = { ...page, owner, index: 0 };
      if (stream.events.length) streams.set(owner, stream);
      else positions[owner] = stream.nextCursor ?? false;
    }

    while (matches.size < capacity && streams.size &&
           owners.every(owner => positions[owner] === false || streams.has(owner))) {
      const [stream] = [...streams.values()].sort((a, b) =>
        timeKey(b.events[b.index].occurredAt) - timeKey(a.events[a.index].occurredAt) ||
        a.owner.localeCompare(b.owner));
      const event = stream.events[stream.index];
      const existing = matches.get(event.eventId);
      if (existing && JSON.stringify(existing) !== JSON.stringify(event)) {
        throw new GovernanceActivityValidationError("Conflicting owner projections.", "governance_activity_identity_conflict");
      }
      if ((s.includeRoutine || !isRoutineActivityRead(event)) &&
          filterConsoleActivity([event], s).length) matches.set(event.eventId, event);
      positions[stream.owner] = stream.positions[stream.index++];
      if (stream.index === stream.events.length) {
        positions[stream.owner] = stream.nextCursor ?? false;
        streams.delete(stream.owner);
      }
    }
  }
  // Keep incomplete coverage visible across pages. An interrupted scan cannot
  // safely advance across a truncated source.
  const limited = partial || truncated;
  const nextCursor = s.history && !truncated ? continuation(s, positions) : null;
  return {
    nextCursor,
    evidenceDeferred: !s.history,
    moreRecent: !s.history && owners.some(owner => positions[owner] !== false),
    error: limited ? "Some activity sources are incomplete." : null,
    events: [...matches.values()],
    mode: "live", observedAt, sources: [...sources.values()],
    status: !available && partial ? "offline" : limited ? "partial" : "current", truncated,
  };
}

function configurationMissing(owner: "oos" | "wgcf") {
  return new GovernanceActivityValidationError(
    `${owner.toUpperCase()} activity source is not configured.`,
    `governance_activity_${owner}_configuration_missing`,
    503,
  );
}

function unavailableOwnerSource(
  owner: "oos" | "wgcf",
  error: unknown,
  observedAt: string,
): GovernanceActivitySource {
  const normalized = error instanceof GovernanceActivityValidationError
    ? error
    : new GovernanceActivityValidationError(
        `${owner.toUpperCase()} activity source is unavailable.`,
        `governance_activity_${owner}_unavailable`,
      );
  return {
    authority: owner === "oos" ? "operator-orchestration-service" : "workspace-governance-control-fabric",
    errorCode: normalized.code,
    eventCount: 0,
    label: owner === "oos" ? "OOS workflow activity" : "WGCF governance history",
    observedAt,
    owner: owner === "oos" ? "operator-orchestration-service" : "workspace-governance-control-fabric",
    sourceId: `${owner}:owner-projection`,
    state: "unavailable",
    truncated: false,
  };
}
