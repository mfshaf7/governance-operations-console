import { isGitHubRepositoryCoordinate, isGitHubRepositoryName } from "../../../../operation-contracts/repository-provider-reference.ts";
import type { TerasMetadataItem } from "@/teras";
import {isRepositoryUse} from "../../../domain/repository-use.ts";
import { repositoryWorkspaceName } from "../../../domain/repository-workspace-reference.ts";

import type {
  RepositoryCustodyWorkflowResult,
  RepositoryProvisionIntent,
} from "../../../live-runtime/repository-custody-live-types.ts";
import type { RepositoryRequestDraft } from "../../../work-model/request/repository-request-model.ts";
import { emptyRepositoryRequestDraft } from "../../../work-model/request/repository-request-model.ts";

export function repositoryRequestBoundaryMetadata(): TerasMetadataItem[] {
  return [
    { label: "README", value: "Initialize" },
    { label: "Features", value: "Issues only" },
    { label: "Merge", value: "Squash only" },
    { label: "Branches", value: "Delete after merge" },
  ];
}

export function repositoryRequestDraftDirty(draft: RepositoryRequestDraft, baseline: RepositoryRequestDraft = emptyRepositoryRequestDraft) {
  return Object.entries(draft).some(
    ([key, value]) =>
      value !== baseline[key as keyof RepositoryRequestDraft],
  );
}

export function repositoryRequestDraftComplete(draft: RepositoryRequestDraft) {
  return (
    isRepositoryUse(draft.custodyKind) && isGitHubRepositoryName(draft.name) &&
    isGitHubRepositoryCoordinate(draft.ownerDomain) &&
    draft.purpose.trim().length > 0 &&
    draft.purpose.trim().length <= 350 &&
    repositoryWorkspaceName(draft.workspaceOwnerRef) !== null &&
    draft.approvalNote.trim().length >= 12 &&
    draft.templateReviewed
  );
}

export function repositoryProvisionIntentFromDraft(
  draft: RepositoryRequestDraft,
  request: { requestedAt: string; requestId: string; correctionOfRequestId?: string; proposalId?: string },
): RepositoryProvisionIntent {
  if (!repositoryRequestDraftComplete(draft)) {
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
    templateReviewed: true,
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

export function repositoryRequestHistoryLabel(result: RepositoryCustodyWorkflowResult) {
  const statuses = { succeeded: "Completed", failed: "Failed", denied: "Not approved", applying: "In progress" };
  const state = statuses[result.status as keyof typeof statuses] ?? result.status;
  const time = new Date(result.request.requested_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  return `${result.request.target.owner}/${result.request.target.name} · ${state} · ${time}`;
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

export function repositoryProvisioningChecks(
  draft: RepositoryRequestDraft,
  result?: RepositoryCustodyWorkflowResult,
  resume = false,
) {
  const coordinatesReady = Boolean(
    isGitHubRepositoryCoordinate(draft.ownerDomain) && isGitHubRepositoryName(draft.name) && draft.purpose.trim(),
  );
  const custodyReady = repositoryWorkspaceName(draft.workspaceOwnerRef) !== null;
  const approvalReady = resume || draft.approvalNote.trim().length >= 12;
  return [
    {
      detail: "A connected GitHub account, repository name, and purpose are required.",
      label: "Choose a GitHub account and provide a valid repository name and purpose.",
      status: coordinatesReady ? "ready" : "required",
      tone: coordinatesReady ? ("ok" as const) : ("warn" as const),
    },
    {
      detail: resume ? "Continue with the repository use already saved on this request." : "Choose Dedicated for one project or Shared for several projects.",
      label: "Repository use",
      status: resume || isRepositoryUse(draft.custodyKind) ? "ready" : "required",
      tone: resume || isRepositoryUse(draft.custodyKind) ? ("ok" as const) : ("warn" as const),
    },
    {
      detail: "The generated workspace identifier must use the supported repository format.",
      label: "Review the generated workspace identifier.",
      status: custodyReady ? "ready" : "required",
      tone: custodyReady ? ("ok" as const) : ("warn" as const),
    },
    {
      detail: "The fixed README, feature, and merge controls were reviewed.",
      label: "Review the repository defaults.",
      status: draft.templateReviewed || resume ? "reviewed" : "required",
      tone: draft.templateReviewed || resume ? ("ok" as const) : ("warn" as const),
    },
    {
      detail: resume ? "Continue with the approval already saved on this request." : "Explain why you’re creating this repository.",
      label: "Enter an approval note.",
      status: approvalReady ? "ready" : "required",
      tone: approvalReady ? ("ok" as const) : ("warn" as const),
    },
    {
      detail: "Only OOS can return the terminal provisioning receipt.",
      label: "Workflow result",
      status: result?.status ?? "waiting",
      tone:
        result?.status === "succeeded"
          ? ("ok" as const)
          : result?.retryable || result?.status === "applying"
            ? ("warn" as const)
            : result
              ? ("danger" as const)
              : ("info" as const),
    },
  ];
}
