import { projectCanonicalRepositoryGateRequests, repositoryRequestState } from "../../operation-integrations/proposal-repository-live-projection.ts";
import type {
  ConsoleAttentionCandidate,
  ConsoleAttentionFreshness,
  ConsoleAttentionSource,
  ConsoleAttentionSourceSnapshot,
} from "../../../console-integration/attention-contract.ts";
import { ownerAttentionSnapshot, type ConsoleOwnerRead } from "../../../console-integration/live-attention.ts";
import { assertProposalLiveSnapshot } from "../live-runtime/proposal-live-contract.ts";
import { proposalWorkflowClosed } from "../domain/proposal-types.ts";
import { projectProposalLiveRecords } from "../live-runtime/proposal-live-projection.ts";
import type { NativeLifecycleOutcome } from "../../../console-integration/native-lifecycle-outcome.ts";
import { proposalCollectionComplete } from "../live-runtime/proposal-collection-read.ts";

export function projectProposalLifecycleOutcomes(payload: unknown): NativeLifecycleOutcome[] {
  const snapshot = assertProposalLiveSnapshot(payload);
  if (snapshot.mode !== "live" || snapshot.status !== "current") throw new Error("Proposal unavailable");
  return snapshot.records.flatMap(({ projection, history }) => {
    const handoff = projection.handoff;
    const target = projection.route?.target;
    if (handoff.state !== "applied" || (target !== "prototype" && target !== "delivery")) return [];
    const event = history.events.find(event => event.event_type === "handoff-applied" && Boolean(handoff.target_receipt_ref && event.receipt_refs.includes(handoff.target_receipt_ref)));
    return [{ id: `native:${target}:${projection.proposal_id}:${handoff.packet_ref ?? handoff.target_receipt_ref ?? "source-report"}`,
      routeId: target === "prototype" ? "proposal-to-prototype" as const : "proposal-to-delivery" as const,
      sourceId: projection.proposal_id, sourceVersion: handoff.packet_ref ?? projection.record_version,
      title: projection.title, owner: "workspace-proposals", sourceRef: projection.record_ref,
      targetRef: handoff.target_record_ref, receiptRef: handoff.target_receipt_ref,
      recordedAt: event?.occurred_at ?? projection.updated_at,
      observationKind: "source-acknowledgement" as const,
      evidenceRefs: [projection.record_ref, ...(handoff.target_receipt_ref ? [handoff.target_receipt_ref] : [])],
      detail: "Current Proposal source readback reports the handoff applied. Original target receipt and journal validation/admission phases are not independently projected by this source acknowledgement.",
    }];
  });
}

export function projectProposalOwnerAttention(read: ConsoleOwnerRead | undefined) {
  const projected=ownerAttentionSnapshot(registration, read, "workspace-proposals", (payload, observedAt) => {
    const snapshot = assertProposalLiveSnapshot(payload);
    if (snapshot.mode !== "live" || snapshot.status !== "current") throw new Error("Proposal unavailable");
    const repositoryRequests = new Map(projectCanonicalRepositoryGateRequests(snapshot)
      .filter(request => repositoryRequestState(request) !== "resolved").map(request => [request.proposalId, request]));
    return projectProposalLiveRecords(snapshot.records)
      .filter(record => repositoryRequests.has(record.id) ||
        (!proposalWorkflowClosed(record) && record.status !== "parked" && record.status !== "waiting-on-repository"))
      .map(record => {
        const request = repositoryRequests.get(record.id);
        const candidate = proposalAttentionCandidate(record, observedAt, false);
        if (!request) return candidate;
        const move = "repository.resolve-proposal-gate";
        return {...candidate, candidateId: `proposal:${record.id}:${move}`, dedupeKey: `${record.id}:${move}`,
          attentionClass: request.recovery ? "recovery" as const : "required-action" as const,
          reason: request.recovery ? "Repository confirmation was interrupted. Finish using the original receipt." : "This Proposal needs a verified repository before handoff can continue.",
          requiredMove: {id: move, label: request.recovery ? "Finish repository confirmation" : "Review repository request"},
          route: {...candidate.route, label: "Open Repository requests", entryIntent: {
            mode: "resolve" as const, requiredMoveRef: move, subjectRef: record.id,
            target: {id: "workbench:repository", kind: "workbench-domain" as const, surfaceLabel: "REPOSITORY"},
          }},
        };
      });
  });
  if(projected.source.freshness === "current" && !proposalCollectionComplete(assertProposalLiveSnapshot(read!.payload)))
    return {...projected,source:{...projected.source,freshness:"unverified" as const,version:"partial-collection"}};
  return projected;
}
import { consoleAttentionSourceRegistrations } from "../../../console-integration/attention-source-registry.ts";
import {
  getProposalRepositoryGateResolutions,
  subscribeProposalRepositoryRequestPacketProjections,
} from "../../operation-integrations/proposal-repository-request-projection.ts";
import {
  getProposalPrototypeEntryPacketProjections,
  subscribeProposalPrototypeEntryPacketProjections,
} from "../../operation-integrations/proposal-prototype-entry-projection.ts";
import {
  getProposalDeliveryEntryPacketProjections,
  subscribeProposalDeliveryEntryPacketProjections,
} from "../../operation-integrations/proposal-delivery-entry-projection.ts";
import {
  getProposalRuntimeProjectionSnapshot,
  subscribeProposalRuntimeProjection,
} from "../local-runtime/proposal-runtime.ts";
import { projectProposalEffectiveProjection } from "../local-runtime/proposal-effective-projection.ts";
import { proposalRequiredMove } from "./proposal-required-move.ts";
import {
  proposalWorkspaceReadModel,
  type ProposalWorkspaceScenario,
} from "./proposal-workspace-read-model.ts";

const registration = consoleAttentionSourceRegistrations.proposal;
let cachedRuntime = getProposalRuntimeProjectionSnapshot();
let cachedRepositoryResolutions = getProposalRepositoryGateResolutions();
let cachedPrototypeEntryPackets = getProposalPrototypeEntryPacketProjections();
let cachedDeliveryEntryPackets = getProposalDeliveryEntryPacketProjections();
let cachedSnapshot = projectProposalAttentionSnapshot(
  cachedRuntime,
  cachedRepositoryResolutions,
  [...cachedPrototypeEntryPackets, ...cachedDeliveryEntryPackets],
);

export const proposalAttentionSource: ConsoleAttentionSource = {
  getSnapshot() {
    const runtime = getProposalRuntimeProjectionSnapshot();
    const repositoryResolutions = getProposalRepositoryGateResolutions();
    const prototypeEntryPackets = getProposalPrototypeEntryPacketProjections();
    const deliveryEntryPackets = getProposalDeliveryEntryPacketProjections();

    if (
      runtime !== cachedRuntime ||
      repositoryResolutions !== cachedRepositoryResolutions ||
      prototypeEntryPackets !== cachedPrototypeEntryPackets ||
      deliveryEntryPackets !== cachedDeliveryEntryPackets
    ) {
      cachedRuntime = runtime;
      cachedRepositoryResolutions = repositoryResolutions;
      cachedPrototypeEntryPackets = prototypeEntryPackets;
      cachedDeliveryEntryPackets = deliveryEntryPackets;
      cachedSnapshot = projectProposalAttentionSnapshot(
        runtime,
        repositoryResolutions,
        [...prototypeEntryPackets, ...deliveryEntryPackets],
      );
    }

    return cachedSnapshot;
  },
  registration,
  subscribe(listener) {
    const unsubscribeRuntime = subscribeProposalRuntimeProjection(listener);
    const unsubscribeRepository =
      subscribeProposalRepositoryRequestPacketProjections(listener);
    const unsubscribePrototype =
      subscribeProposalPrototypeEntryPacketProjections(listener);
    const unsubscribeDelivery =
      subscribeProposalDeliveryEntryPacketProjections(listener);

    return () => {
      unsubscribeRuntime();
      unsubscribeRepository();
      unsubscribePrototype();
      unsubscribeDelivery();
    };
  },
};

function projectProposalAttentionSnapshot(
  runtime: ReturnType<typeof getProposalRuntimeProjectionSnapshot>,
  repositoryResolutions: ReturnType<
    typeof getProposalRepositoryGateResolutions
  >,
  handoffPacketProjections = [
    ...getProposalPrototypeEntryPacketProjections(),
    ...getProposalDeliveryEntryPacketProjections(),
  ],
): ConsoleAttentionSourceSnapshot {
  const projection = projectProposalEffectiveProjection({
    handoffPacketProjections,
    repositoryGateResolutions: repositoryResolutions,
    runtimeProjection: runtime,
    sourceRecords: proposalWorkspaceReadModel.proposals,
  });
  const records = projection.records;
  const projectedAt = latestProposalTimestamp(records);
  const candidates = records.flatMap((proposal) => {
    if (
      proposalWorkflowClosed(proposal) ||
      proposal.status === "parked" ||
      proposal.status === "waiting-on-repository"
    ) {
      return [];
    }

    return [
      proposalAttentionCandidate(
        proposal,
        projectedAt,
        Boolean(projection.workflowReceiptsByProposal[proposal.id]?.length) ||
          runtime.capturedProposals.some(
            (candidate) => candidate.id === proposal.id,
          ),
      ),
    ];
  });

  return {
    candidates,
    registration,
    schemaVersion: 1,
    source: {
      authority: "workspace-proposals",
      freshness: "current",
      mode: "prototype-local",
      observedAt: projectedAt,
      projectedAt,
      ref: "proposal://attention-projection",
      version: proposalAttentionVersion(
        records,
        projection.workflowReceiptsByProposal,
      ),
    },
  };
}

function proposalAttentionCandidate(
  proposal: ProposalWorkspaceScenario,
  projectedAt: string,
  local: boolean,
): ConsoleAttentionCandidate {
  const move = proposalRequiredMove(proposal);
  const requiredMoveId = proposalRequiredMoveId(proposal);
  const freshness = proposalFreshness(proposal);

  return {
    attentionClass:
      proposal.status === "waiting-on-source" ? "recovery" : "review",
    candidateId: `proposal:${proposal.id}:${requiredMoveId}`,
    correlationRef: proposal.backendRecordId,
    dedupeKey: `${proposal.id}:${requiredMoveId}`,
    dueAt: null,
    evidenceRefs: proposal.evidence.map(
      (evidence) => evidence.source.ref ?? `proposal-evidence://${evidence.id}`,
    ),
    owner: {
      label: proposal.owner,
      ref: `owner://${proposal.owner}`,
    },
    ownerRank: proposal.status === "waiting-on-source" ? 10 : 40,
    reason: move.description,
    receiptRefs: [],
    requiredMove: {
      id: requiredMoveId,
      label: move.title,
    },
    reviewAt: null,
    route: {
      availability: "available",
      entryIntent: {
        mode: proposal.status === "captured" ? "resume" : "review",
        requiredMoveRef: requiredMoveId,
        subjectRef: proposal.id,
        target: {
          id: "workbench:proposal",
          kind: "workbench-domain",
          surfaceLabel: "PROPOSAL",
        },
      },
      externalHref: null,
      label: "Open Proposal",
      unavailableReason: null,
    },
    schemaVersion: 1,
    source: {
      authority: "workspace-proposals",
      freshness,
      mode: local ? "prototype-local" : "synthetic",
      observedAt: proposalTimestamp(proposal.lastProjectionUpdate),
      projectedAt,
      ref: proposal.backendRecordId,
      version: proposal.recordVersion,
    },
    subject: {
      kind: "proposal",
      ref: proposal.id,
      title: proposal.title,
    },
    urgency: proposal.status === "waiting-on-source" ? "high" : "normal",
  };
}

function proposalRequiredMoveId(proposal: ProposalWorkspaceScenario) {
  switch (proposal.status) {
    case "captured":
      return "proposal.triage";
    case "triaged":
      return "proposal.disposition";
    case "ready-to-route":
      return "proposal.handoff-review";
    case "waiting-on-source":
      return "proposal.source-review";
    case "waiting-on-repository":
      return "repository.resolve-proposal-gate";
    case "parked":
      return "proposal.revisit-disposition";
    case "done":
    case "retired":
      return "proposal.history";
  }
}

function proposalFreshness(
  proposal: ProposalWorkspaceScenario,
): ConsoleAttentionFreshness {
  switch (proposal.projectionState) {
    case "current":
      return "current";
    case "stale":
      return "stale";
    case "offline":
      return "unavailable";
    case "error":
    case "syncing":
      return "unverified";
  }
}

function latestProposalTimestamp(
  records: readonly ProposalWorkspaceScenario[],
) {
  return (
    records
      .map((record) => proposalTimestamp(record.lastProjectionUpdate))
      .sort()
      .at(-1) ?? "2026-06-21T00:00:00.000Z"
  );
}

function proposalTimestamp(timestamp: string) {
  const parsed = Date.parse(timestamp);

  return Number.isNaN(parsed)
    ? "2026-06-21T00:00:00.000Z"
    : new Date(parsed).toISOString();
}

function proposalAttentionVersion(
  records: readonly ProposalWorkspaceScenario[],
  workflowReceiptsByProposal: Record<string, readonly { receiptId: string }[]>,
) {
  const receiptCount = Object.values(workflowReceiptsByProposal).reduce(
    (count, receipts) => count + receipts.length,
    0,
  );

  return `proposal-attention-v1:${records.length}:${receiptCount}`;
}
