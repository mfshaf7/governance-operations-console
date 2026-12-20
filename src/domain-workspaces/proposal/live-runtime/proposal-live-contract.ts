import type {
  ProposalAction,
  ProposalLiveApiError,
  ProposalLiveSnapshot,
  ProposalOosCommandResult,
  ProposalOosEvent,
  ProposalOosHandoffApplicationResult,
  ProposalOosHistory,
  ProposalOosProjection,
  ProposalTargetApplicationResult,
} from "./proposal-live-types.ts";
import { isRegisterSummaryCounts } from "../../../console-integration/registers/register-summary-counts.ts";
import type { ProposalRepositoryResolutionRecord } from "../../operation-contracts/proposal-repository-live.ts";

export function assertProposalRepositoryResolutionRecord(value: unknown): ProposalRepositoryResolutionRecord {
  if (!isRecord(value) ||
      !["resolution_id", "custody_request_id", "receipt_ref", "proposal_id", "source_version", "repository_request_ref", "resolved_owner", "resolved_repo_ref", "recorded_at", "notes"].every((key) => typeof value[key] === "string" && Boolean(value[key])) ||
      !isRecord(value.custody_receipt_ref) || typeof value.custody_receipt_ref.uri !== "string" ||
      typeof value.custody_receipt_ref.digest !== "string" || !/^sha256:[a-f0-9]{64}$/.test(value.custody_receipt_ref.digest) ||
      value.repository_request_ref !== `repo-request://proposal/${value.proposal_id}` ||
      !Number.isFinite(Date.parse(String(value.recorded_at)))) {
    throw new Error("Repository resolution receipt does not satisfy the owner contract.");
  }
  return value as unknown as ProposalRepositoryResolutionRecord;
}

export function isProposalActionList(actions: unknown): actions is ProposalAction[] {
  return Array.isArray(actions) && !actions.some(action => !isRecord(action) || typeof action.id !== "string" || !/^idea-[1-9][0-9]*$/.test(action.id) ||
        typeof action.version !== "string" || !/^version-[0-9]+$/.test(action.version) ||
        typeof action.title !== "string" || !action.title.trim() || typeof action.updatedAt !== "string" || !Number.isFinite(Date.parse(action.updatedAt)) ||
        !["captured", "triaged", "ready-to-route"].includes(String(action.status)));
}

export function assertProposalLiveSnapshot(value: unknown): ProposalLiveSnapshot {
  if (!isRecord(value)) {
    throw new Error("Proposal live response is not an object.");
  }
  if (value.mode !== "disconnected-preview" && value.mode !== "live") {
    throw new Error("Proposal live response has an unknown mode.");
  }
  if (value.status !== "current" && value.status !== "offline") {
    throw new Error("Proposal live response has an unknown status.");
  }
  if (!Array.isArray(value.records)) {
    throw new Error("Proposal live response does not contain records.");
  }

  if (value.lifecycle !== undefined && !isRegisterSummaryCounts(value.lifecycle,
      ["captured","accepted","implemented","triaged","parked","rejected"])) throw Error("Proposal counts are incomplete.");
  const scanned = value.lifecycle ? Object.values(value.lifecycle).reduce((sum, n) => sum+n, 0) : null;
  if (value.actions !== undefined && (scanned === null || !isProposalActionList(value.actions))) {
    throw Error("Proposal actions are invalid.");
  }
  const index = value.actionIndex;
  if (index !== undefined && (scanned === null || value.actions !== undefined || !isRecord(index) ||
      typeof index.digest !== "string" || !/^[a-f0-9]{64}$/.test(index.digest) || !Array.isArray(index.items) ||
      !index.items.length || index.items.length + value.records.length > scanned ||
      index.items.some(item => !isRecord(item) || typeof item.id !== "string" || !/^idea-[1-9][0-9]*$/.test(item.id) ||
        !["captured","triaged","ready-to-route"].includes(String(item.status))))) {
    throw Error("Proposal action index is invalid.");
  }
  if (value.actionPages !== undefined && (!isRecord(value.actionPages) || typeof value.actionPages.read !== "function" ||
      !Array.isArray(value.actionPages.index) || value.actionPages.index.length !== value.actionPages.total ||
      !Array.isArray(value.actionPages.starts) || scanned === null || value.actionPages.total + value.records.length > scanned)) {
    throw Error("Proposal review pages are invalid.");
  }
  const rows = value.records.filter(row=>!isRecord(row)||row.selectedOnly!==true).length;
  if (scanned !== null && (scanned < rows + (Array.isArray(value.actions) ? value.actions.length : 0) ||
      !Number.isSafeInteger(scanned))) throw Error("Proposal totals do not cover the supplied records.");
  if (value.coverage !== undefined && (!isRecord(value.coverage) || typeof value.coverage.complete !== "boolean" ||
      !Number.isSafeInteger(value.coverage.loaded) || Number(value.coverage.loaded) !== (scanned ?? rows) ||
      !Number.isSafeInteger(value.coverage.total) || Number(value.coverage.total) < Number(value.coverage.loaded) ||
      (value.coverage.next_cursor !== null && (typeof value.coverage.next_cursor !== "string" || value.coverage.next_cursor.length > 600)) ||
      (value.coverage.detail !== null && typeof value.coverage.detail !== "string") ||
      (value.coverage.complete && (value.coverage.next_cursor !== null || value.coverage.loaded !== value.coverage.total)))) {
    throw new Error("Proposal collection coverage is invalid.");
  }

  if (value.page !== undefined && (!isRecord(value.page) || !isRecord(value.page.selector) ||
      typeof value.page.selector.query !== "string" || typeof value.page.selector.status !== "string" || typeof value.page.selector.ingress !== "string" ||
      !Number.isSafeInteger(value.page.source_total) || Number(value.page.source_total) < 0 ||
      (value.page.next_cursor !== null && (typeof value.page.next_cursor !== "string" || value.page.next_cursor.length > 600)))) {
    throw new Error("Proposal page metadata is invalid.");
  }
  for (const record of value.records) {
    if (!isRecord(record) || typeof record.createdAt !== "string") {
      throw new Error("Proposal live record metadata is invalid.");
    }
    assertProposalOosProjection(record.projection);
    assertProposalOosHistory(record.history);
    if (record.deliveryLink !== undefined) {
      const link = record.deliveryLink;
      if (!isRecord(link) || !isRecord(record.projection) || link.recordRef !== record.projection.delivery_ref ||
          !["current", "unavailable"].includes(String(link.sourceState)) || typeof link.observedAt !== "string" ||
          !Number.isFinite(Date.parse(link.observedAt)) ||
          (link.sourceState === "unavailable" ? link.status !== null :
            !["new", "ready", "in-progress", "blocked", "done", "parked", "retired"].includes(String(link.status)))) {
        throw new Error("Proposal Delivery link is missing, foreign or unavailable without an explicit state.");
      }
    }
  }

  return value as unknown as ProposalLiveSnapshot;
}

export function assertProposalOosCommandResult(
  value: unknown,
): ProposalOosCommandResult {
  if (!isRecord(value) || value.schema_version !== 1) {
    throw new Error("Proposal command result is invalid.");
  }
  assertProposalOosProjection(value.projection);
  assertProposalOosHistory(value.history);
  assertProposalOosEvent(value.event);
  if (!isRecord(value.receipt) || typeof value.receipt.receipt_ref !== "string") {
    throw new Error("Proposal command receipt is invalid.");
  }
  return value as unknown as ProposalOosCommandResult;
}

export function assertProposalOosHandoffApplicationResult(
  value: unknown,
): ProposalOosHandoffApplicationResult {
  if (
    !isRecord(value) ||
    value.schema_version !== 1 ||
    typeof value.application_id !== "string" ||
    typeof value.replayed !== "boolean" ||
    !isRecord(value.receipt) ||
    value.receipt.owner !== "operator-orchestration-service" ||
    typeof value.receipt.receipt_ref !== "string" ||
    typeof value.receipt.recorded_at !== "string" ||
    typeof value.receipt.source_record_ref !== "string" ||
    typeof value.receipt.source_record_version !== "string" ||
    typeof value.receipt.target_record_ref !== "string" ||
    value.receipt.target_record_system !== "openproject" ||
    !isRecord(value.projection) ||
    !isRecord(value.projection.handoff) ||
    value.projection.handoff.state !== "applied" ||
    value.projection.handoff.target_receipt_ref !==
      value.receipt.receipt_ref ||
    value.projection.handoff.target_record_ref !==
      value.receipt.target_record_ref ||
    !isRecord(value.event) ||
    value.event.event_type !== "handoff-applied"
  ) {
    throw new Error("Proposal handoff application result is invalid.");
  }
  assertProposalOosProjection(value.projection);
  assertProposalOosHistory(value.history);
  assertProposalOosEvent(value.event);
  return value as unknown as ProposalOosHandoffApplicationResult;
}

export function assertProposalTargetApplicationResult(
  value: unknown,
): ProposalTargetApplicationResult {
  const statuses = new Set([
    "accepted",
    "cancelled",
    "cancelling",
    "preparing",
    "rejected",
    "requires-action",
    "review-required",
    "succeeded",
  ]);
  if (
    !isRecord(value) ||
    value.schema_version !== 1 ||
    value.workflow_id !== "proposal-target-application" ||
    typeof value.application_id !== "string" ||
    typeof value.proposal_id !== "string" ||
    typeof value.prototype_id !== "string" ||
    typeof value.session_ref !== "string" ||
    typeof value.execution_ref !== "string" ||
    typeof value.status !== "string" ||
    !statuses.has(value.status) ||
    typeof value.next_action !== "string" ||
    typeof value.revision !== "number" ||
    !Array.isArray(value.history) ||
    typeof value.canonical_target_mutation !== "boolean" ||
    typeof value.proposal_mutation !== "boolean" ||
    value.runtime_activation !== false
  ) {
    throw new Error("Proposal target application projection is invalid.");
  }

  if (value.status === "review-required") {
    if (
      !isRecord(value.review) ||
      value.review.repository !== "workspace-prototype-studio" ||
      typeof value.review.number !== "number" ||
      value.review.state !== "open" ||
      typeof value.review.head_commit !== "string" ||
      value.review.merged !== false ||
      value.canonical_target_mutation ||
      value.proposal_mutation
    ) {
      throw new Error("Proposal target review projection is invalid.");
    }
  }

  if (value.status === "succeeded") {
    if (
      !value.canonical_target_mutation ||
      !value.proposal_mutation ||
      !isRecord(value.target_result) ||
      !isRecord(value.target_result.receipt) ||
      value.target_result.receipt.owner !== "workspace-prototype-studio" ||
      typeof value.target_result.receipt.receipt_ref !== "string" ||
      typeof value.target_result.receipt.recorded_at !== "string" ||
      !isRecord(value.proposal_acknowledgement) ||
      !isRecord(value.proposal_acknowledgement.projection) ||
      !isRecord(value.proposal_acknowledgement.projection.handoff) ||
      value.proposal_acknowledgement.projection.handoff.state !== "applied" ||
      value.proposal_acknowledgement.projection.handoff.target_receipt_ref !==
        value.target_result.receipt.receipt_ref ||
      value.proposal_acknowledgement.projection.handoff.target_record_ref !==
        value.target_result.receipt.target_record_ref
    ) {
      throw new Error("Proposal target success evidence is incomplete.");
    }
    assertProposalOosProjection(value.proposal_acknowledgement.projection);
  } else if (value.canonical_target_mutation || value.proposal_mutation) {
    throw new Error("Incomplete Proposal target application claimed mutation.");
  }

  for (const entry of value.history) {
    if (
      !isRecord(entry) ||
      typeof entry.sequence !== "number" ||
      typeof entry.at !== "string" ||
      typeof entry.status !== "string" ||
      !statuses.has(entry.status)
    ) {
      throw new Error("Proposal target application history is invalid.");
    }
  }

  return value as unknown as ProposalTargetApplicationResult;
}

export function isProposalLiveApiError(value: unknown): value is ProposalLiveApiError {
  return (
    isRecord(value) &&
    value.mode === "live" &&
    value.status === "offline" &&
    typeof value.code === "string" &&
    typeof value.error === "string"
  );
}

export function assertProposalOosProjection(
  value: unknown,
): ProposalOosProjection {
  if (
    !isRecord(value) ||
    value.schema_version !== 1 ||
    typeof value.proposal_id !== "string" ||
    typeof value.record_ref !== "string" ||
    typeof value.record_version !== "string" ||
    typeof value.title !== "string" ||
    typeof value.updated_at !== "string" ||
    !isRecord(value.source) ||
    !isRecord(value.handoff)
  ) {
    throw new Error("Proposal projection does not satisfy the live contract.");
  }
  if (value.repository_resolution !== undefined) {
    const resolution = assertProposalRepositoryResolutionRecord(value.repository_resolution);
    if (resolution.proposal_id !== value.proposal_id || !isRecord(value.route) || !isRecord(value.route.source_custody) ||
        value.route.source_custody.repository_gate_state !== "resolved" ||
        value.route.source_custody.owner !== resolution.resolved_owner ||
        value.route.source_custody.source_ref !== resolution.resolved_repo_ref ||
        typeof value.repository_resolution_history_pending !== "boolean") {
      throw new Error("Repository resolution does not match canonical Proposal custody.");
    }
  }
  if (value.delivery_ref !== undefined && value.delivery_ref !== null &&
      (typeof value.delivery_ref !== "string" || !/^openproject:\/\/work_packages\/[1-9][0-9]*$/.test(value.delivery_ref))) {
    throw new Error("Proposal Delivery reference is invalid.");
  }
  return value as unknown as ProposalOosProjection;
}

export function assertProposalOosHistory(value: unknown): ProposalOosHistory {
  if (
    !isRecord(value) ||
    value.schema_version !== 1 ||
    typeof value.proposal_id !== "string" ||
    typeof value.record_version !== "string" || !value.record_version ||
    (value.next_cursor !== null && (typeof value.next_cursor !== "string" || !/^activity-page:[1-9][0-9]*(?::[a-f0-9]{64})?$/.test(value.next_cursor))) ||
    !Array.isArray(value.events)
  ) {
    throw new Error("Proposal history does not satisfy the live contract.");
  }
  const ids = new Set<string>();
  value.events.forEach((item:unknown) => {
    const event = assertProposalOosEvent(item);
    if (event.proposal_id !== value.proposal_id || ids.has(event.event_id)) throw new Error("Proposal history contains conflicting event identities.");
    ids.add(event.event_id);
  });
  return value as unknown as ProposalOosHistory;
}

function assertProposalOosEvent(value: unknown): ProposalOosEvent {
  if (
    !isRecord(value) ||
    value.schema_version !== 1 ||
    typeof value.event_id !== "string" ||
    typeof value.proposal_id !== "string" ||
    typeof value.summary !== "string" ||
    typeof value.occurred_at !== "string" || !Number.isFinite(Date.parse(value.occurred_at)) ||
    !isRecord(value.actor) || typeof value.actor.id !== "string" || !["operator","system","target"].includes(String(value.actor.kind)) ||
    !Array.isArray(value.receipt_refs) || !value.receipt_refs.every((ref:unknown)=>typeof ref === "string")
  ) {
    throw new Error("Proposal event does not satisfy the live contract.");
  }
  if(value.decision !== undefined && (!isRecord(value.decision) || value.event_type!=="disposition-recorded" || value.decision.type!=="disposition" ||
      !["accepted","parked","rejected"].includes(String(value.decision.outcome)) || typeof value.decision.notes!=="string" || Array.from(value.decision.notes).length>2000 ||
      value.decision.outcome!==value.status_after || (value.decision.outcome==="accepted" ? (!isRecord(value.decision.route) || !["delivery","prototype"].includes(String(value.decision.route.target)) || typeof value.decision.route.rationale!=="string" || !isRecord(value.decision.route.source_custody)) : value.decision.route!==null)))throw new Error("Original decision evidence is invalid.");
  if (value.event_type === "repository-gate-resolved") {
    const resolution = assertProposalRepositoryResolutionRecord(value.repository_resolution);
    if (resolution.proposal_id !== value.proposal_id || resolution.resolution_id !== value.command_id ||
        resolution.recorded_at !== value.occurred_at || !Array.isArray(value.receipt_refs) ||
        !value.receipt_refs.includes(resolution.receipt_ref)) throw new Error("Repository resolution event binding is invalid.");
  }
  return value as unknown as ProposalOosEvent;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
