import type { TerasDialogMetadataFact, TerasTone } from "@/teras";
import type {
  OperationSourceCustodyClass,
  OperationSourceCustodyGateState,
} from "@/domain-workspaces/operation-projections";

import type {
  DeliveryIntakeSource,
  DeliveryIntakeSourceStatus,
  DeliveryReadModel,
} from "../../../read-model/index.ts";

export const intakeStatusFilterOptions: Array<{
  label: string;
  value: DeliveryIntakeSourceStatus | "all";
}> = [
  { label: "Needs consume", value: "needs_consume" },
  { label: "Consume failed", value: "consume_failed" },
  { label: "Consumed", value: "consumed" },
  { label: "All intake", value: "all" },
];

export function intakeOwnerFilterOptions(sources: DeliveryIntakeSource[]) {
  return ["all", ...Array.from(new Set(sources.map((source) => source.owner)))];
}

export function intakeActionLabel(source: DeliveryIntakeSource) {
  switch (source.intake_status) {
    case "consume_failed":
      return "Repair";
    case "consumed":
      return "View history";
    case "needs_consume":
      return "Consume";
  }
}

export function intakeActionTitle(source: DeliveryIntakeSource) {
  switch (source.intake_status) {
    case "consume_failed":
      return "Repair or retry the failed consume attempt.";
    case "consumed":
      return "Review transfer to Delivery.";
    case "needs_consume":
      return "Create one Delivery shell.";
  }
}

export function intakeSelectedSourceFacts(
  source: DeliveryIntakeSource | null,
): TerasDialogMetadataFact[] {
  if (!source) {
    return [];
  }

  return [
    { label: "Source", value: source.source_kind === "prototype" ? "Prototype" : "Proposal" },
    { label: "Repository", value: source.owner },
    {
      label: "Repository setup",
      value: intakeSourceCustodyClassLabel(
        source.source_custody.classification,
      ),
    },
    {
      label: "Repository check",
      value: intakeSourceCustodyGateLabel(
        source.source_custody.repository_gate_state,
      ),
    },
    {
      label: "Delivery item",
      value: source.delivery_package_id?.startsWith("delivery-") ? `#${source.delivery_package_id.slice(9)}` : source.delivery_package_id ?? "Not created",
    },
  ];
}

export function intakeSelectedSourceProjection(
  source: DeliveryIntakeSource | null,
) {
  return {
    description: source
      ? source.intake_status === "consumed"
        ? "Delivery has received this source. No further Intake approval is needed."
        : source.summary
      : "Select a source to review its transfer to Delivery.",
    statusLabel: source?.status_label,
    statusTone: source?.tone ?? ("info" as TerasTone),
    title: source?.title ?? "No source selected",
    tone: source?.tone ?? ("warn" as TerasTone),
  };
}

export function intakeSelectedSourceActionEmphasis(
  source: DeliveryIntakeSource,
) {
  return source.intake_status === "consumed" ? "secondary" : "primary";
}

export function intakeModalStatusTitle(source: DeliveryIntakeSource) {
  switch (source.intake_status) {
    case "consume_failed":
      return "Consume Retry Needed";
    case "consumed":
      return "Review consumed handoff.";
    case "needs_consume":
      return "Create one Delivery shell.";
  }
}

export function intakeModalStatusDescription(source: DeliveryIntakeSource) {
  switch (source.intake_status) {
    case "consume_failed":
      return "The accepted source is valid, but the consume operation needs a retry or link repair.";
    case "consumed":
      return "The consume receipt is recorded and Intake is read-only for this item.";
    case "needs_consume":
      return "The accepted source becomes the delivery-of-record anchor.";
  }
}

export function intakeOperatorActionTitle(source: DeliveryIntakeSource) {
  switch (source.intake_status) {
    case "consume_failed":
      return "What failed";
    case "consumed":
      return "Recorded handoff";
    case "needs_consume":
      return "Approve shell creation or reuse.";
  }
}

export function intakeOperatorActionDetail(source: DeliveryIntakeSource) {
  switch (source.intake_status) {
    case "consume_failed":
      return source.gate_summary;
    case "consumed":
      return "The Delivery shell already exists or was linked by the consume workflow.";
    case "needs_consume":
      return "Intake never creates Features, User stories, execution metadata, blockers, closeout records, or landing units.";
  }
}

export function intakeRequiredFixTitle(source: DeliveryIntakeSource) {
  switch (source.intake_status) {
    case "consume_failed":
      return "Repair path";
    case "consumed":
      return "Next surface";
    case "needs_consume":
      return "Creates";
  }
}

export function intakeRequiredFixDetail(source: DeliveryIntakeSource) {
  switch (source.intake_status) {
    case "consume_failed":
      return `Retry consume or repair the Delivery backlink for ${source.source_ref}; keep the source in Intake until the receipt links cleanly.`;
    case "consumed":
      return "Use Work Design or the consumed package surface for any follow-on work.";
    case "needs_consume":
      return "One top-level Delivery Package shell.";
  }
}

export function intakeReviewRequestActionLabel(source: DeliveryIntakeSource) {
  switch (source.intake_status) {
    case "consume_failed":
      return "Retry Consume";
    case "consumed":
      return "View Receipt";
    case "needs_consume":
      return "Consume Source";
  }
}

export function intakeReviewRequestReceiptTitle(source: DeliveryIntakeSource) {
  switch (source.intake_status) {
    case "consume_failed":
      return "Consume retry staged";
    case "consumed":
      return "Consume receipt available";
    case "needs_consume":
      return "Consume request ready";
  }
}

export function intakeReviewRequestReceiptDetail(source: DeliveryIntakeSource) {
  switch (source.intake_status) {
    case "consume_failed":
      return `Retry ${source.source_ref} through OOS consume or reconcile the existing Delivery backlink.`;
    case "consumed":
      return "The recorded consume receipt is the source of truth for this Intake item.";
    case "needs_consume":
      return "The source can proceed through the consume handoff.";
  }
}

export function intakeConsumeModalProjection(source: DeliveryIntakeSource) {
  const canConsume = source.intake_status === "needs_consume";
  const needsRepair = source.intake_status === "consume_failed";

  return {
    canConsume,
    needsRepair,
    ownerRouteDescription: canConsume
      ? "Child tree, execution readiness, source work, or closeout."
      : "Retry consume through OOS, or repair the source-to-Delivery backlink when a shell already exists.",
    ownerRouteKicker: canConsume ? "Does Not Create" : "Workflow route",
    statusLabel: canConsume ? "operator review" : source.status_label,
    statusTone: canConsume ? ("warn" as TerasTone) : source.tone,
    tone: canConsume ? ("warn" as TerasTone) : source.tone,
  };
}

export function intakeReviewRequestButtonLabel({
  reviewRequestRecorded,
  source,
}: {
  reviewRequestRecorded: boolean;
  source: DeliveryIntakeSource;
}) {
  return reviewRequestRecorded
    ? "Request Staged"
    : intakeReviewRequestActionLabel(source);
}

export function formatIntakeTimestamp(value: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) {
    return "Not recorded";
  }

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
    timeZone: "UTC",
    timeZoneName: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function intakeSourceHandoffMetadata(
  source: DeliveryIntakeSource,
): TerasDialogMetadataFact[] {
  return [
    { label: "Source record", value: source.source_ref },
    { label: "Source workspace", value: source.owner },
    {
      label: "Delivery item",
      value: source.delivery_package_id ?? "Created on acceptance",
    },
    {
      label: "Design session",
      value:
        source.work_design_session_ref ?? "Assigned after acceptance",
    },
  ];
}

export function intakeConsumedHandoffMetadata(
  source: DeliveryIntakeSource,
): TerasDialogMetadataFact[] {
  return [
    { label: "Source record", value: source.source_ref },
    { label: "Source workspace", value: source.owner },
    {
      label: "Delivery item",
      value: source.delivery_package_id ?? "Not recorded",
    },
    {
      label: "Design session",
      value: source.work_design_session_ref ?? "Not recorded",
    },
  ];
}

export function intakeSourceCustodyMetadata(
  source: DeliveryIntakeSource,
): TerasDialogMetadataFact[] {
  return [
    {
      label: "Class",
      value: intakeSourceCustodyClassLabel(
        source.source_custody.classification,
      ),
    },
    { label: "Source workspace", value: source.source_custody.owner },
    {
      label: "Repository",
      value: source.source_custody.repo_ref ?? "Not required",
    },
    {
      label: "Repository check",
      value: intakeSourceCustodyGateLabel(
        source.source_custody.repository_gate_state,
      ),
    },
  ];
}

export function intakeSourceCustodyTitle(source: DeliveryIntakeSource) {
  return intakeSourceCustodyClassLabel(source.source_custody.classification);
}

export function intakeSourceCustodyDescription(source: DeliveryIntakeSource) {
  return source.source_custody.rationale;
}

export function intakeEvidenceMetadata(
  source: DeliveryIntakeSource,
): TerasDialogMetadataFact[] {
  return source.evidence_refs.map((evidenceRef, index) => ({
    label: `Evidence ${index + 1}`,
    value: evidenceRef,
  }));
}

export function intakeReviewRequestReceiptMetadata(
  source: DeliveryIntakeSource,
): TerasDialogMetadataFact[] {
  return [
    { label: "Workflow route", value: source.owner },
    { label: "Source record", value: source.source_ref },
    { label: "Request Type", value: "Consume retry" },
    {
      label: "Status",
      value: "Staged in this preview",
    },
  ];
}

export function intakeConsumeReceiptMetadata(
  source: DeliveryIntakeSource,
): TerasDialogMetadataFact[] {
  return [
    {
      label: "Recorded",
      value: formatIntakeTimestamp(source.consumed_at),
    },
    {
      label: "Recorded by",
      value: source.consumed_by ?? "Not recorded",
    },
    {
      label: "Environment",
      value: "Preview only",
    },
    { label: "Receipt status", value: "Read-only in Intake" },
  ];
}

export function intakeSourceCustodyClassLabel(
  classification: OperationSourceCustodyClass,
) {
  switch (classification) {
    case "existing-repo":
      return "Existing repo";
    case "new-repo-required":
      return "New repo required";
    case "non-source-work":
      return "Non-source work";
    case "platform-internal":
      return "Platform internal";
  }
}

function intakeSourceCustodyGateLabel(
  gateState: OperationSourceCustodyGateState,
) {
  switch (gateState) {
    case "blocked":
      return "Blocked";
    case "not-required":
      return "Not required";
    case "pending":
      return "Pending";
    case "resolved":
      return "Resolved";
  }
}


// Unverified bindings have no proved source owner or consumption state. They
// must not masquerade as matches for those filters or for another record scope.
export function intakeEvidenceIssuesForView(
  model: DeliveryReadModel,
  search: string,
  ownerFilter = "all",
  statusFilter: DeliveryIntakeSourceStatus | "all" = "all",
) {
  if (ownerFilter !== "all" || statusFilter !== "all") return [];
  const refs = new Set(model.packages.map(p => p.source_ref));
  const query = search.trim().toLowerCase();
  return (model.evidence_coverage?.intake.issues ?? []).filter(issue =>
    (model.history_scope !== "current" || refs.has(issue.target_ref)) &&
    (!query || `${issue.target_ref} ${issue.detail}`.toLowerCase().includes(query)),
  );
}

export function intakeLocalReferences(source: DeliveryIntakeSource): TerasDialogMetadataFact[] {
  return [
    { label: "Source record", value: source.source_ref },
    { label: "Accepted source", value: source.accepted_source_id },
    ...(source.delivery_package_id ? [{ label: "Delivery reference", value: source.delivery_package_id }] : []),
    ...[...new Set(source.evidence_refs)].map((value, index) => ({ label: "Evidence " + (index+1), value })),
    ...(source.work_design_session_ref ? [{ label: "Design session", value: source.work_design_session_ref }] : []),
    ...(source.consumed_at ? [{ label: "Transferred at", value: formatIntakeTimestamp(source.consumed_at) }] : []),
  ];
}

export function intakeIssueFacts(model: DeliveryReadModel, issues: ReturnType<typeof intakeEvidenceIssuesForView>): TerasDialogMetadataFact[] {
  return issues.map(issue => ({
    label: model.packages.find(item => item.source_ref === issue.target_ref)?.display_name ?? "Delivery item #" + issue.target_ref.split("/").at(-1),
    value: issue.target_ref, detail: issue.detail,
  }));
}
