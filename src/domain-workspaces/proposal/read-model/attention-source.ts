import {proposalReviewLabels} from "./proposal-required-move.ts";
import type {PriorityPages} from "../../../console-integration/attention-contract.ts";
import type {ProposalSummary} from "../live-runtime/proposal-live-types.ts";
import {validTotals} from "../live-runtime/workspace-proposals.ts";
import type { ProposalAction } from "../live-runtime/proposal-live-types.ts";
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
import type { NativeLifecycleOutcome, NativeProposalPages } from "../../../console-integration/native-lifecycle-outcome.ts";
import { proposalCollectionComplete } from "../live-runtime/proposal-collection-read.ts";

export function projectProposalLifecycleOutcomes(payload: unknown): NativeLifecycleOutcome[] {
  const snapshot = assertProposalLiveSnapshot(payload);
  if (snapshot.mode !== "live" || snapshot.status !== "current") throw new Error("Proposal unavailable");
  return snapshot.records.flatMap(({ projection, history }) => {
    const handoff = projection.handoff;
    const target = projection.route?.target;
    if (handoff.state !== "applied" || (target !== "prototype" && target !== "delivery")) return [];
    const event = history.events.find(event => event.event_type === "handoff-applied" && Boolean(handoff.target_receipt_ref && event.receipt_refs.includes(handoff.target_receipt_ref)));
    return [nativeOutcome(projection, target,event?.occurred_at ?? projection.updated_at)];
  });
}

function nativeOutcome(projection:Pick<import("../live-runtime/proposal-live-types.ts").ProposalOosProjection,
  "proposal_id"|"title"|"record_version"|"record_ref"|"handoff">,target:"prototype"|"delivery",recordedAt:string):NativeLifecycleOutcome {
  const handoff=projection.handoff;
  return { id: `native:${target}:${projection.proposal_id}:${handoff.packet_ref ?? handoff.target_receipt_ref ?? "source-report"}`,
      routeId: target === "prototype" ? "proposal-to-prototype" as const : "proposal-to-delivery" as const,
      sourceId: projection.proposal_id, sourceVersion: handoff.packet_ref ?? projection.record_version,
      title: projection.title, owner: "workspace-proposals", sourceRef: projection.record_ref,
      targetRef: handoff.target_record_ref, receiptRef: handoff.target_receipt_ref,
      recordedAt: recordedAt,
      observationKind: "source-acknowledgement" as const,
      evidenceRefs: [projection.record_ref, ...(handoff.target_receipt_ref ? [handoff.target_receipt_ref] : [])],
      detail: "Current Proposal source readback reports the handoff applied. Original target receipt and journal validation/admission phases are not independently projected by this source acknowledgement.",
    };
}
export function proposalHandoffPages(payload:unknown):NativeProposalPages|undefined {
  const snapshot=assertProposalLiveSnapshot(payload);
  const summary=snapshot.indexed;
  if(!summary||!proposalCollectionComplete(snapshot))return;
  return {revision:summary.revision,counts:summary.handoffs,async read(options,signal){
    const params=new URLSearchParams({view:"handoffs"});
    for(const [key,value] of Object.entries(options)) if(value!==undefined)params.set(key,String(value));
    const {rows,counts,total}=await summary.read(params,signal);
    if(!validTotals(counts,["prototype","delivery"] as const)||!Array.isArray(rows)||
        typeof total!=="number"||!Number.isSafeInteger(total)||total<0||total>counts[options.target]||
        counts.delivery>summary.handoffs.delivery||counts.prototype>summary.handoffs.prototype||
        rows.length!==Math.min(options.limit,Math.max(0,total-options.offset)))throw Error("Incomplete handoff page.");
    return {total,counts,rows:rows.map(row=>{
      if(!/^idea-[1-9]\d*$/.test(row.id)||row.target!==options.target||typeof row.title!=="string"||!row.title.trim()||
          !/^version-\d+$/.test(row.version)||!Number.isFinite(Date.parse(row.updatedAt))||
          [row.packet,row.receipt,row.reference].some(v=>v!==null&&typeof v!=="string"))throw Error("Invalid handoff.");
      return nativeOutcome({proposal_id:row.id,title:row.title,record_ref:"openproject://work_packages/"+row.id.slice(5),
        record_version:row.version,handoff:{state:"applied",packet_ref:row.packet,target_receipt_ref:row.receipt,target_record_ref:row.reference}},
        row.target,row.updatedAt);
    })};
  }};
}

const reviewIds = new WeakMap<object, string[]>();

function proposalReview(action: ProposalAction, observedAt: string) {
  const ref = "openproject://work_packages/" + action.id.slice(5);
  return proposalAttentionCandidate({
    id:action.id, title:action.title, status:action.status, recordVersion:action.version,
    projectionState:"current", owner:proposalReviewOwner, lastProjectionUpdate:action.updatedAt,
    backendRecordId:ref, repoGate:{}, evidence:[{source:{ref}}],
  },observedAt,false);
}

function requestCandidate(candidate:ConsoleAttentionCandidate, id:string,recovery:boolean):ConsoleAttentionCandidate {
  const move = "repository.resolve-proposal-gate";
        return {...candidate, candidateId: `proposal:${id}:${move}`, dedupeKey: `${id}:${move}`,
          attentionClass: recovery ? "recovery" as const : "required-action" as const,
          reason: recovery ? "Repository confirmation was interrupted. Finish using the original receipt." : "This Proposal needs a verified repository before handoff can continue.",
          requiredMove: {id: move, label: recovery ? "Finish repository confirmation" : "Review repository request"},
          route: {...candidate.route, label: "Open Repository requests", entryIntent: {
            mode: "resolve" as const, requiredMoveRef: move, subjectRef: id,
            target: {id: "workbench:repository", kind: "workbench-domain" as const, surfaceLabel: "REPOSITORY"},
          }},
        };
}

function priorityPages(index:ProposalSummary, at:string):PriorityPages {
  const match=(query:string)=>{
    const labels=Object.fromEntries((["captured","triaged","ready-to-route"] as const).map(status=>[status,proposalReviewLabels(status)]));
    for (const name of ["confirmation","repository"]) {
      const recovery=name==="confirmation";
      labels[name]=[proposalReviewOwner,proposalReviewAuthority,recovery?"recovery":"required-action",
        recovery?"Finish repository confirmation":"Review repository request"];
    }
    return Object.keys(labels).filter(key=>labels[key].some(value=>value.toLowerCase().includes(query))).join(",");
  };
  return {identity:index,counts:index.counts,async read(query,offset,limit,signal) {
    const params=new URLSearchParams({view:"moves",query,labels:query?match(query):"",offset:String(offset),limit:String(limit)});
    const {counts,rows}=await index.read(params,signal);
    if (!validTotals(counts,["review","repository","confirmation"] as const)||
      (!query && (counts.review!==index.counts.review||counts.repository!==index.counts.repository||counts.confirmation!==index.counts.confirmation))||
      Object.keys(counts).some(key=>counts[key as keyof typeof counts]>index.counts[key as keyof typeof counts])||
      !Array.isArray(rows)||rows.length!==Math.min(limit,Math.max(0,counts.review+counts.repository+counts.confirmation-offset))||
      new Set(rows.map(r=>r.id)).size!==rows.length)throw Error("Proposal counts changed.");
    return {counts,rows:rows.map(row=>{
      if (!/^idea-[1-9]\d*$/.test(row.id)||typeof row.title!=="string"||!row.title.trim()||
          !/^version-\d+$/.test(row.version)||!Number.isFinite(Date.parse(row.updatedAt))||
          !["captured","triaged","ready-to-route","confirmation","repository"].includes(row.status))throw Error("Invalid Proposal action.");
      const gate=row.status==="confirmation"||row.status==="repository";
      const base=proposalReview(gate?{...row,status:"ready-to-route"}:row,at);
      const item=gate?requestCandidate(base,row.id,row.status==="confirmation"):base;
      return {...item,source:{...item.source,mode:"live" as const,observedAt:at,projectedAt:at}};
    })};
  }};
}

export function projectProposalOwnerAttention(read: ConsoleOwnerRead | undefined): ConsoleAttentionSourceSnapshot {
  const projected=ownerAttentionSnapshot(registration, read, proposalReviewAuthority, (payload, observedAt) => {
    const snapshot = assertProposalLiveSnapshot(payload);
    if (snapshot.mode !== "live" || snapshot.status !== "current") throw new Error("Proposal unavailable");
    const repositoryRequests = new Map(projectCanonicalRepositoryGateRequests(snapshot)
      .filter(request => repositoryRequestState(request) !== "resolved").map(request => [request.proposalId, request]));
    const candidates = projectProposalLiveRecords(snapshot.records)
      .filter(record => repositoryRequests.has(record.id) ||
        (!proposalWorkflowClosed(record) && record.status !== "parked" && record.status !== "waiting-on-repository"))
      .map((record): ConsoleAttentionCandidate => {
        const request = repositoryRequests.get(record.id);
        const candidate = proposalAttentionCandidate(record, observedAt, false);
        if (!request) return candidate;
        return requestCandidate(candidate,record.id,Boolean(request.recovery));
      });
    if (!snapshot.actionPages || !proposalCollectionComplete(snapshot)) {
      for (const action of snapshot.actions ?? []) candidates.push(proposalReview(action, observedAt));
    }
    return candidates;
  });
  if (projected.source.freshness === "current" && read) {
    const snapshot = assertProposalLiveSnapshot(read.payload);
    if (!proposalCollectionComplete(snapshot))
      return {...projected,source:{...projected.source,freshness:"unverified",version:"partial-collection"}};
    if(snapshot.indexed)return {...projected,priorities:priorityPages(snapshot.indexed,read.capturedAt)};
    const pages = snapshot.actionPages;
    if (pages) {
      const at = read.capturedAt;
      const ids = reviewIds.get(pages) ?? pages.index.map(action => "proposal:" + action.id + ":" + proposalRequiredMoveId(action));
      reviewIds.set(pages,ids);
      const liveReview = (action: ProposalAction) => {
        const item = proposalReview(action, at);
        return {...item, source:{...item.source,mode:"live" as const,observedAt:at,projectedAt:at}};
      };
      const {select} = pages;
      return {...projected, reviews: {
        identity: pages, ids, starts: pages.starts, search: pages.search,
        select: select && (async (positions, signal) => (await select(positions, signal))?.map(liveReview) ?? null),
        read: async (page, signal) => (await pages.read(page, signal)).map(liveReview),
      }};
    }
  }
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
import { proposalRequiredMove, proposalReviewOwner, proposalReviewAuthority } from "./proposal-required-move.ts";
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
      authority: proposalReviewAuthority,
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

type ActionSource = Parameters<typeof proposalRequiredMove>[0] & Pick<ProposalWorkspaceScenario,
  "id" | "title" | "backendRecordId" | "owner" | "lastProjectionUpdate" | "recordVersion"> & {
    evidence: {id?:string;source:{ref?:string | null}}[];
  };

function proposalAttentionCandidate(
  proposal: ActionSource,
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
      authority: proposalReviewAuthority,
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

function proposalRequiredMoveId(proposal: Pick<ActionSource, "status">) {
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
  proposal: ActionSource,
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
