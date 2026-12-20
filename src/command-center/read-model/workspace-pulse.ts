import { deferredReviews, priorityPages } from "./attention-window.ts";
import { attentionCandidateTone, attentionClassTone } from "./attention-tone.ts";
import type { ConsoleEntryIntent, ConsoleNavigationTarget } from "../../console-architecture";
import type {
  CommandCenterAttentionCandidate,
  CommandCenterAttentionSnapshot,
} from "./command-center-attention.ts";

export type WorkspacePulseTone =
  | "danger"
  | "info"
  | "muted"
  | "ok"
  | "stale"
  | "warn";

export type WorkspacePulseDesignScenario = Readonly<{
  description: string;
  id: string;
  label: string;
  tone: WorkspacePulseTone;
}>;

export type WorkspacePulseSignalId =
  | "active-operations"
  | "blocked-operations"
  | "required-decisions"
  | "source-coverage";

export type WorkspacePulseProjectionMode = "cached" | "live" | "synthetic";

export type WorkspacePulseSourceState =
  | "loading"
  | "current"
  | "stale"
  | "unavailable"
  | "unverified";

export type WorkspacePulseSource = Readonly<{
  authority: string;
  id: string;
  intendedAuthority: string;
  label: string;
  mode: WorkspacePulseProjectionMode;
  observedAt: string | null;
  reference: string;
  route: WorkspacePulseRoute | null;
  state: WorkspacePulseSourceState;
}>;

export type WorkspacePulseRoute = Readonly<{
  entryIntent?: ConsoleEntryIntent;
  label: string;
  target: ConsoleNavigationTarget;
}>;

export type WorkspacePulseRecord = Readonly<{
  id: string;
  owner: string;
  route: WorkspacePulseRoute | null;
  signalId: Exclude<WorkspacePulseSignalId, "source-coverage">;
  sourceId: string;
  stateLabel: string;
  summary: string;
  timingLabel: string;
  title: string;
  tone: WorkspacePulseTone;
}>;

export type WorkspacePulseSignal = Readonly<{
  reviewQueue?: CommandCenterAttentionSnapshot;
  recordCount?: number;
  description: string;
  detail: string;
  id: WorkspacePulseSignalId;
  label: string;
  projectionAuthority: string;
  projectionLabel: string;
  projectionMode: WorkspacePulseProjectionMode;
  records: readonly WorkspacePulseRecord[];
  sourceSummary: string;
  stateLabel: string;
  tone: WorkspacePulseTone;
  value: string;
}>;

export type WorkspacePostureId =
  | "loading"
  | "attention"
  | "blocked"
  | "clear"
  | "stale"
  | "unavailable";

export type WorkspacePosture = Readonly<{
  detail: string;
  id: WorkspacePostureId;
  label: string;
  projectionAuthority: string;
  projectionLabel: string;
  projectionMode: WorkspacePulseProjectionMode;
  sourceSummary: string;
  tone: WorkspacePulseTone;
}>;

export type WorkspacePulseSnapshotInput = Readonly<{
  reviewQueue?: CommandCenterAttentionSnapshot;
  projectionAuthority: string;
  projectedAt: string | null;
  projectionMode: WorkspacePulseProjectionMode;
  records: readonly WorkspacePulseRecord[];
  schemaVersion: 1;
  sources: readonly WorkspacePulseSource[];
}>;

export type WorkspacePulseSnapshot = Readonly<{
  posture: WorkspacePosture;
  projectionAuthority: string;
  projectedAt: string | null;
  projectionLabel: string;
  projectionMode: WorkspacePulseProjectionMode;
  schemaVersion: 1;
  signals: readonly WorkspacePulseSignal[];
  sourceSummary: string;
  sources: readonly WorkspacePulseSource[];
}>;

const signalDefinitions = {
  "active-operations": {
    description: "Source-issued actions and follow-ups in the attention projection.",
    label: "Required actions",
  },
  "blocked-operations": {
    description: "Work that cannot progress without intervention.",
    label: "Blocked operations",
  },
  "required-decisions": {
    description: "Operator choices or reviews waiting for a decision.",
    label: "Required decisions",
  },
  "source-coverage": {
    description: "Whether expected source projections can be trusted.",
    label: "Source coverage",
  },
} as const satisfies Record<
  WorkspacePulseSignalId,
  Readonly<{ description: string; label: string }>
>;

function projectionLabelFor(input: WorkspacePulseSnapshotInput) {
  if (input.projectionMode === "synthetic") {
    return "Prototype-local snapshot";
  }

  if (!input.projectedAt) {
    return input.projectionMode === "live"
      ? "Live projection time unavailable"
      : "Cached projection time unavailable";
  }

  return `${input.projectionMode === "live" ? "Live" : "Cached"} projection · ${input.projectedAt}`;
}

function sourceSummaryFor(input: WorkspacePulseSnapshotInput) {
  const representedCount = input.sources.filter(
    ({ state }) => state !== "unavailable" && state !== "loading",
  ).length;
  const noun = input.projectionMode === "synthetic" ? "fixture sources" : "sources";

  return `${representedCount}/${input.sources.length} ${noun} represented`;
}

function recordsFor(
  input: WorkspacePulseSnapshotInput,
  signalId: WorkspacePulseRecord["signalId"],
) {
  return input.records.filter((record) => record.signalId === signalId);
}

function operationalSignal(
  input: WorkspacePulseSnapshotInput,
  signalId: WorkspacePulseRecord["signalId"],
  projectionLabel: string,
  sourceSummary: string,
): WorkspacePulseSignal {
  const records = recordsFor(input, signalId);
  const definition = signalDefinitions[signalId];
  const recordWarning = records.some(record => record.tone === "stale") ? "stale"
    : signalId !== "blocked-operations" && records.some(record => record.tone === "danger") ? "danger" : null;
  const incomplete = input.sources.some((source) => source.state !== "current");
  const coverage = incomplete ? " Source coverage is incomplete or still loading; this is not a workspace total." : "";
  const group=signalId==="required-decisions"?"review":signalId==="blocked-operations"?"confirmation":"repository";
  const remote=input.reviewQueue && priorityPages(input.reviewQueue);
  const extended=remote?.counts[group]??0;
  const queue = (extended || (group==="review" && !remote)) ? input.reviewQueue : undefined;
  const count = records.length + extended + (queue && group==="review" ? deferredReviews(queue).reduce((n,source)=>n+source.ids.length,0) : 0);
  const value = `${count}${incomplete ? "+" : ""}`;

  if (signalId === "required-decisions") {
    return {
      ...definition,
      ...(queue ? {reviewQueue:queue,recordCount:count} : {}),
      detail:
        count === 0
          ? `No decision is projected by current sources.${coverage}`
          : `${count} projected operator ${count === 1 ? "decision needs" : "decisions need"} review.${coverage}`,
      id: signalId,
      projectionAuthority: input.projectionAuthority,
      projectionLabel,
      projectionMode: input.projectionMode,
      records,
      sourceSummary,
      stateLabel: incomplete ? "INCOMPLETE" : count === 0 ? "CLEAR" : "WAITING",
      tone: recordWarning ?? (incomplete || count > 0 ? attentionClassTone("decision") : "ok"),
      value,
    };
  }

  if (signalId === "blocked-operations") {
    return {
      ...definition,
      ...(queue ? {reviewQueue:queue,recordCount:count} : {}),
      detail:
        count === 0
          ? `No blocker is projected by current sources.${coverage}`
          : `${count} projected ${count === 1 ? "operation cannot" : "operations cannot"} progress.${coverage}`,
      id: signalId,
      projectionAuthority: input.projectionAuthority,
      projectionLabel,
      projectionMode: input.projectionMode,
      records,
      sourceSummary,
      stateLabel: count > 0 ? "BLOCKED" : incomplete ? "INCOMPLETE" : "CLEAR",
      tone: recordWarning ?? (count > 0 ? attentionClassTone("recovery") : incomplete ? "warn" : "ok"),
      value,
    };
  }

  return {
    ...definition,
      ...(queue ? {reviewQueue:queue,recordCount:count} : {}),
    detail:
      count === 0
        ? `No required action is projected by current sources.${coverage}`
        : `${count} projected ${count === 1 ? "action needs" : "actions need"} attention.${coverage}`,
    id: signalId,
    projectionAuthority: input.projectionAuthority,
    projectionLabel,
    projectionMode: input.projectionMode,
    records,
    sourceSummary,
    stateLabel: incomplete ? "INCOMPLETE" : count === 0 ? "QUIET" : "ACTION NEEDED",
    tone: recordWarning ?? (count > 0 ? attentionClassTone("required-action") : incomplete ? "warn" : "muted"),
    value,
  };
}

function sourceCoverageSignal(
  input: WorkspacePulseSnapshotInput,
  projectionLabel: string,
  sourceSummary: string,
): WorkspacePulseSignal {
  const unavailable = input.sources.filter(
    ({ state }) => state === "unavailable",
  );
  const uncertain = input.sources.filter(
    ({ state }) => state === "stale" || state === "unverified",
  );
  const loading = input.sources.filter(({ state }) => state === "loading");
  const representedCount = input.sources.length - unavailable.length - loading.length;

  if (unavailable.length > 0) {
    return {
      ...signalDefinitions["source-coverage"],
      detail: `${unavailable.length} expected ${unavailable.length === 1 ? "source is" : "sources are"} unavailable.`,
      id: "source-coverage",
      projectionAuthority: input.projectionAuthority,
      projectionLabel,
      projectionMode: input.projectionMode,
      records: [],
      sourceSummary,
      stateLabel: "INCOMPLETE",
      tone: "danger",
      value: `${representedCount}/${input.sources.length}`,
    };
  }

  if (loading.length > 0) {
    return {
      ...signalDefinitions["source-coverage"],
      detail: `${loading.length} source ${loading.length === 1 ? "read is" : "reads are"} still loading. Counts remain partial.`,
      id: "source-coverage", projectionAuthority: input.projectionAuthority,
      projectionLabel, projectionMode: input.projectionMode, records: [], sourceSummary,
      stateLabel: "LOADING", tone: "info", value: `${representedCount}/${input.sources.length}`,
    };
  }

  if (uncertain.length > 0) {
    return {
      ...signalDefinitions["source-coverage"],
      detail: `${uncertain.length} represented ${uncertain.length === 1 ? "source needs" : "sources need"} refresh or verification.`,
      id: "source-coverage",
      projectionAuthority: input.projectionAuthority,
      projectionLabel,
      projectionMode: input.projectionMode,
      records: [],
      sourceSummary,
      stateLabel: "STALE",
      tone: "stale",
      value: `${representedCount}/${input.sources.length}`,
    };
  }

  return {
    ...signalDefinitions["source-coverage"],
    detail:
      input.projectionMode === "synthetic"
        ? "All expected fixture sources are represented."
        : "All expected sources are current.",
    id: "source-coverage",
    projectionAuthority: input.projectionAuthority,
    projectionLabel,
    projectionMode: input.projectionMode,
    records: [],
    sourceSummary,
    stateLabel: input.projectionMode === "synthetic" ? "SYNTHETIC" : "CURRENT",
    tone: input.projectionMode === "synthetic" ? "info" : "ok",
    value: `${representedCount}/${input.sources.length}`,
  };
}

function postureFor(
  input: WorkspacePulseSnapshotInput,
  signals: readonly WorkspacePulseSignal[],
  projectionLabel: string,
  sourceSummary: string,
): WorkspacePosture {
  const sourceCoverage = signals.find(
    ({ id }) => id === "source-coverage",
  ) as WorkspacePulseSignal;
  const blockedCount = Number(
    signals.find(({ id }) => id === "blocked-operations")?.value ?? 0,
  );
  const decisionCount = Number(
    signals.find(({ id }) => id === "required-decisions")?.value ?? 0,
  );

  if (sourceCoverage.stateLabel === "INCOMPLETE") {
    return {
      detail:
        "An expected source is unavailable, so the aggregate cannot claim a complete workspace state.",
      id: "unavailable",
      label: "SIGNAL LOST",
      projectionAuthority: input.projectionAuthority,
      projectionLabel,
      projectionMode: input.projectionMode,
      sourceSummary,
      tone: "danger",
    };
  }

  if (sourceCoverage.stateLabel === "LOADING") {
    return { detail: "Source reads are still loading. No complete workspace state is asserted yet.",
      id: "loading", label: "LOADING SOURCES", projectionAuthority: input.projectionAuthority,
      projectionLabel, projectionMode: input.projectionMode, sourceSummary, tone: "info" };
  }

  if (sourceCoverage.stateLabel === "STALE") {
    return {
      detail:
        "A represented source is stale or unverified. Refresh source truth before relying on the aggregate.",
      id: "stale",
      label: "STALE SIGNALS",
      projectionAuthority: input.projectionAuthority,
      projectionLabel,
      projectionMode: input.projectionMode,
      sourceSummary,
      tone: "stale",
    };
  }

  if (blockedCount > 0) {
    return {
      detail: `${blockedCount} retained ${blockedCount === 1 ? "operation needs" : "operations need"} service attention. This is work status, not a Console-wide availability assessment.`,
      id: "blocked",
      label: "BLOCKED WORK",
      projectionAuthority: input.projectionAuthority,
      projectionLabel,
      projectionMode: input.projectionMode,
      sourceSummary,
      tone: "danger",
    };
  }

  if (decisionCount > 0) {
    return {
      detail: `${decisionCount} operator ${decisionCount === 1 ? "decision needs" : "decisions need"} review; no operation is blocked.`,
      id: "attention",
      label: "HEADS UP",
      projectionAuthority: input.projectionAuthority,
      projectionLabel,
      projectionMode: input.projectionMode,
      sourceSummary,
      tone: "warn",
    };
  }

  return {
    detail:
      input.projectionMode === "synthetic"
        ? "The prototype snapshot contains no blocker or waiting operator decision."
        : "No blocker or waiting operator decision is present in the current workspace snapshot.",
    id: "clear",
    label: "CALM / NO FIRE",
    projectionAuthority: input.projectionAuthority,
    projectionLabel,
    projectionMode: input.projectionMode,
    sourceSummary,
    tone: "ok",
  };
}

export function projectWorkspacePulseSnapshot(
  input: WorkspacePulseSnapshotInput,
): WorkspacePulseSnapshot {
  const projectionLabel = projectionLabelFor(input);
  const sourceSummary = sourceSummaryFor(input);
  const signals = [
    operationalSignal(
      input,
      "required-decisions",
      projectionLabel,
      sourceSummary,
    ),
    operationalSignal(
      input,
      "blocked-operations",
      projectionLabel,
      sourceSummary,
    ),
    operationalSignal(
      input,
      "active-operations",
      projectionLabel,
      sourceSummary,
    ),
    sourceCoverageSignal(input, projectionLabel, sourceSummary),
  ] as const;

  return {
    posture: postureFor(input, signals, projectionLabel, sourceSummary),
    projectionAuthority: input.projectionAuthority,
    projectedAt: input.projectedAt,
    projectionLabel,
    projectionMode: input.projectionMode,
    schemaVersion: input.schemaVersion,
    signals,
    sourceSummary,
    sources: input.sources,
  };
}

export function projectWorkspacePulseFromAttention(
  attention: CommandCenterAttentionSnapshot,
): WorkspacePulseSnapshot {
  const sourceIdByCandidateId = new Map<string, string>();
  for (const source of attention.sources) {
    for (const candidate of source.candidates) {
      if (!sourceIdByCandidateId.has(candidate.candidateId)) {
        sourceIdByCandidateId.set(
          candidate.candidateId,
          source.registration.id,
        );
      }
    }
  }

  const issueSourceIds = new Set(
    attention.issues.map((issue) => issue.sourceId),
  );
  const sources = attention.sources.map((source) => {
    const candidate = attention.candidates.find(
      (item) =>
        sourceIdByCandidateId.get(item.candidateId) === source.registration.id &&
        item.route.availability === "available" &&
        item.route.entryIntent,
    );
    return {
      authority: source.source.authority,
      id: source.registration.id,
      intendedAuthority: source.source.authority,
      label: source.registration.label,
      mode: pulseProjectionMode(source.source.mode),
      observedAt: source.source.observedAt,
      reference: source.source.ref,
      route: candidate?.route.entryIntent
        ? {
            label: candidate.route.label,
            target: candidate.route.entryIntent.target,
            entryIntent: candidate.route.entryIntent,
          }
        : null,
      state: issueSourceIds.has(source.registration.id)
        ? ("unverified" as const)
        : source.source.freshness,
    };
  });
  const records = attention.candidates.map((candidate) =>
    attentionCandidatePulseRecord(
      candidate,
      sourceIdByCandidateId.get(candidate.candidateId) ?? "unknown-source",
    ),
  );
  const projectionMode = attentionProjectionMode(attention);

  return projectWorkspacePulseSnapshot({
    ...(priorityPages(attention)||deferredReviews(attention).length ? {reviewQueue:attention} : {}),
    projectionAuthority: "command-center-attention-composition",
    projectedAt: attention.projectedAt,
    projectionMode,
    records,
    schemaVersion: 1,
    sources,
  });
}

function pulseProjectionMode(
  mode: CommandCenterAttentionCandidate["source"]["mode"],
): WorkspacePulseProjectionMode {
  switch (mode) {
    case "live":
    case "source-projected":
      return "live";
    case "prototype-local":
      return "cached";
    case "synthetic":
      return "synthetic";
  }
}

function attentionProjectionMode(
  attention: CommandCenterAttentionSnapshot,
): WorkspacePulseProjectionMode {
  const modes = attention.sources.map((source) =>
    pulseProjectionMode(source.source.mode),
  );
  if (modes.includes("live")) return "live";
  if (modes.includes("cached")) return "cached";
  return "synthetic";
}

export function attentionCandidatePulseRecord(
  candidate: CommandCenterAttentionCandidate,
  sourceId: string,
): WorkspacePulseRecord {
  const signalId = candidatePulseSignal(candidate);
  return {
    id: `attention:${candidate.candidateId}`,
    owner: candidate.owner.label,
    route: candidate.route.entryIntent
      ? {
          label: candidate.route.label,
          target: candidate.route.entryIntent.target,
          entryIntent: candidate.route.entryIntent,
        }
      : null,
    signalId,
    sourceId,
    stateLabel: candidatePulseState(candidate),
    summary: candidate.reason,
    timingLabel: candidatePulseTiming(candidate),
    title: candidate.subject.title,
    tone: attentionCandidateTone(candidate),
  };
}

function candidatePulseSignal(
  candidate: CommandCenterAttentionCandidate,
): WorkspacePulseRecord["signalId"] {
  switch (candidate.attentionClass) {
    case "recovery":
      return "blocked-operations";
    case "decision":
    case "review":
      return "required-decisions";
    case "external-follow-up":
    case "required-action":
      return "active-operations";
  }
}

function candidatePulseState(candidate: CommandCenterAttentionCandidate) {
  switch (candidate.attentionClass) {
    case "recovery":
      return "BLOCKED";
    case "decision":
    case "review":
      return "DECISION";
    case "external-follow-up":
      return "FOLLOW UP";
    case "required-action":
      return "ACTION NEEDED";
  }
}

function candidatePulseTiming(candidate: CommandCenterAttentionCandidate) {
  if (candidate.dueAt) return `Due ${candidate.dueAt}`;
  if (candidate.reviewAt) return `Review ${candidate.reviewAt}`;
  if (candidate.route.availability !== "available") {
    return "Route unavailable";
  }
  return "Service action available";
}
