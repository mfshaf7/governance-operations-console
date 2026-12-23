import type {TerasMetadataItem} from "@/teras";
import { formatTimelineTimestamp } from "../../../../../teras/timeline-timestamp.ts";
import { isGitHubRepositoryCoordinate, isGitHubRepositoryName } from "../../../../operation-contracts/repository-provider-reference.ts";
import {minimumRepositoryApprovalLength, repositoryProvisioningSettings} from "../../../domain/repository-provisioning-settings.ts";
import {isRepositoryUse} from "../../../domain/repository-use.ts";
import { repositoryWorkspaceName } from "../../../domain/repository-workspace-reference.ts";

import type {
  RepositoryCustodyWorkflowResult,
  RepositoryProvisionIntent,
} from "../../../live-runtime/repository-custody-live-types.ts";
import type { RepositoryRequestDraft } from "../../../work-model/request/repository-request-model.ts";
import { emptyRepositoryRequestDraft } from "../../../work-model/request/repository-request-model.ts";

export function repositoryRequestBoundaryMetadata(draft: RepositoryRequestDraft, correction: boolean) {
  const settings = repositoryProvisioningSettings({repositoryDescription: draft.purpose, visibility: draft.visibility});
  const features = Object.entries(settings.features).map(([key, enabled]) => ({
    name: key[0].toUpperCase() + key.slice(1), enabled,
  }));
  const policy = settings.merge_policy;
  const methods = [
    policy.allow_squash_merge && "Squash", policy.allow_merge_commit && "Merge commit", policy.allow_rebase_merge && "Rebase",
  ].filter(Boolean);
  return [
    ...(!correction && settings.initialize_with_readme ? [{label: "Initial file", value: "README"}] : []),
    { label: "Enabled", value: features.filter(item => item.enabled).map(item => item.name).join(", ") },
    { label: "Disabled", value: features.filter(item => !item.enabled).map(item => item.name).join(", ") },
    { label: "Merge method", value: methods.join(", ") + (methods.length === 1 ? " only" : "") },
    { label: "After merge", value: policy.delete_branch_on_merge ? "Delete the merged branch" : "Keep the merged branch" },
  ];
}

export function repositoryRequestDraftDirty(draft: RepositoryRequestDraft, baseline: RepositoryRequestDraft = emptyRepositoryRequestDraft) {
  return Object.entries(draft).some(
    ([key, value]) =>
      value !== baseline[key as keyof RepositoryRequestDraft],
  );
}

export function repositoryDetailsComplete(draft: RepositoryRequestDraft) {
  return (
    isRepositoryUse(draft.custodyKind) && isGitHubRepositoryName(draft.name) &&
    isGitHubRepositoryCoordinate(draft.ownerDomain) &&
    draft.purpose.trim().length > 0 &&
    draft.purpose.trim().length <= 350 &&
    repositoryWorkspaceName(draft.workspaceOwnerRef) !== null
  );
}

export function repositoryRequestDraftComplete(draft: RepositoryRequestDraft) {
  return repositoryDetailsComplete(draft) && draft.approvalNote.trim().length >= minimumRepositoryApprovalLength;
}

export function repositoryProvisionIntentFromDraft(
  draft: RepositoryRequestDraft,
  request: { requestedAt: string; requestId: string; templateReviewed: true; correctionOfRequestId?: string; proposalId?: string },
): RepositoryProvisionIntent {
  if (!repositoryRequestDraftComplete(draft) || request.templateReviewed !== true) {
    throw new Error("Repository provisioning draft is incomplete.");
  }
  return {
    approvalNote: draft.approvalNote,
    ...(request.proposalId ? { proposalId: request.proposalId } : {}),
    ...(request.correctionOfRequestId ? { correctionOfRequestId: request.correctionOfRequestId } : {}),
    custodyKind: draft.custodyKind,
    repositoryDescription: draft.purpose,
    repositoryName: draft.name,
    repositoryOwner: draft.ownerDomain,
    requestedAt: request.requestedAt,
    requestId: request.requestId,
    templateReviewed: request.templateReviewed,
    visibility: draft.visibility,
    workspaceOwnerRef: draft.workspaceOwnerRef,
  };
}

export function repositoryProvisioningCanCorrect(result?: RepositoryCustodyWorkflowResult) {
  return Boolean(result?.request.action === "provision-new" &&
    result.status === "failed" && !result.retryable &&
    ["provider-acknowledged", "recovery-required"].includes(result.provider_operation.state) &&
    result.provider_operation.attempt_count > 0 &&
    result.provider_operation.provider_repository_id &&
    (!result.provider_readback || result.provider_operation.provider_repository_id ===
      result.provider_readback.repository_identity.provider_repository_id));
}

export function repositoryRequestDraftFromResult(result: RepositoryCustodyWorkflowResult): RepositoryRequestDraft {
  if (result.request.action !== "provision-new") throw new Error("Provisioning request required.");
  return {
    ...emptyRepositoryRequestDraft,
    custodyKind: result.request.requested_custody.custody_kind,
    name: result.request.target.name,
    ownerDomain: result.request.target.owner,
    purpose: result.request.provisioning.description ?? "",
    visibility: result.request.provisioning.visibility,
    workspaceOwnerRef: result.request.requested_custody.workspace_owner_ref,
  };
}

export function repositoryCreationHistoryEntry(result: RepositoryCustodyWorkflowResult) {
  const statuses = { succeeded: "Completed", failed: "Failed", denied: "Not approved", applying: "In progress" };
  const status = statuses[result.status];
  const label = `${result.request.target.owner}/${result.request.target.name}`;
  const time = formatTimelineTimestamp(result.request.requested_at);
  return {
    label, status, selectionLabel: `${label} · ${status} · ${time}`,
    tone: repositoryProvisioningResultProjection(result).tone,
    detail: result.status === "succeeded" ? "View the original request and creation receipt."
      : result.retryable || result.status === "applying" ? "Check progress or resume the original request."
      : repositoryProvisioningCanCorrect(result) ? "Review the settings that need correction."
      : "See why the request did not complete.",
  };
}

export function repositoryResultDetails(result: RepositoryCustodyWorkflowResult, fromHistory: boolean, proposal?: string): TerasMetadataItem[] {
  const { request, receipt } = result;
  const details: TerasMetadataItem[] = [];
  if (result.status === "succeeded" || request.action === "link-existing") {
    const ref = request.requested_custody.workspace_owner_ref;
    details.push({ label: "Workspace repository", value: repositoryWorkspaceName(ref) ?? ref });
  }
  if (result.status === "succeeded" && request.action === "provision-new") {
    const { visibility, description } = request.provisioning;
    const label = { private: "Private", internal: "Internal", public: "Public" }[visibility];
    details.push({ label: "Requested visibility", value: label });
    if (proposal) details.push({ label: "Requested by Proposal", value: proposal });
    if (fromHistory && description?.trim()) details.push({ label: "Original purpose", value: description });
  }
  if (receipt) details.push({ label: "Recorded", value: formatTimelineTimestamp(receipt.completed_at) });
  return details;
}

export function repositoryProvisioningResultMetadata(
  result: RepositoryCustodyWorkflowResult,
): TerasMetadataItem[] {
  return [
    { label: "Workspace repository reference", value: result.request.requested_custody.workspace_owner_ref },
    { label: "Request", value: result.request.request_id },
    { label: "Decision", value: result.decision.outcome },
    {
      label: "Provider ID",
      value:
        result.provider_readback?.repository_identity.provider_repository_id ??
        result.provider_operation.provider_repository_id ??
        "Not returned",
    },
    { label: "Receipt", value: result.receipt?.receipt_id ?? "Pending" },
  ];
}

export function repositoryProvisioningResultProjection(
  result?: RepositoryCustodyWorkflowResult,
  error?: { message: string; retryable: boolean },
) {
  if (result?.status === "succeeded") {
    return {
      description:
        "Provider readback matches the approved repository baseline. Workspace admission remains a separate action.",
      statusLabel: result.replayed ? "Replayed" : "Provisioned",
      title: "Repository provisioned",
      tone: "ok" as const,
    };
  }
  if (error) {
    return {
      description: error.message,
      statusLabel: error.retryable ? "Retry available" : "Unavailable",
      title: "Live workflow unavailable",
      tone: error.retryable ? ("warn" as const) : ("danger" as const),
    };
  }
  if (result?.status === "applying") {
    return {
      description:
        "OOS retained the provider-operation checkpoint. Read the same request again before retrying or changing it.",
      statusLabel: "Applying",
      title: "Provider operation running",
      tone: "warn" as const,
    };
  }
  if (result) {
    return {
      description:
        result.failure?.message ??
        "OOS returned a terminal result without provisioning the repository.",
      statusLabel: result.retryable ? "Retry available" : "Correction required",
      title: result.provider_operation.provider_repository_id
        ? "Repository exists; custody incomplete"
        : "Repository not provisioned",
      tone: result.retryable ? ("warn" as const) : ("danger" as const),
    };
  }
  return {
    description:
      "OOS obtains the exact WGCF decision, creates at most once, and returns provider readback plus a terminal receipt.",
    statusLabel: "Not started",
    title: "Authoritative provisioning result",
    tone: "info" as const,
  };
}
