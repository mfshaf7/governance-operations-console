import type {
  TerasTone,
  TerasWizardStep,
} from "@/teras";

import type {
  RepositoryLifecycleAction,
  RepositoryLifecycleLiveSnapshot,
  RepositoryLifecycleWorkflowResult,
} from "../../../live-runtime/repository-lifecycle-live-types.ts";
import type { RepositoryWorkspaceRecord } from "../../../read-model/repository-workspace-read-model.ts";
import type { RepositoryCustodyWorkflowResult } from "../../../live-runtime/repository-custody-live-types.ts";

export function repositoryLifecycleExecutionAvailable(
  repository: RepositoryWorkspaceRecord,
  snapshot: RepositoryLifecycleLiveSnapshot | undefined,
  custodyResult: RepositoryCustodyWorkflowResult | undefined,
  configured: boolean,
  error: boolean,
) {
  if (!configured || error || snapshot?.mode !== "live") return false;
  if (snapshot.status === "current") return true;
  const identity = repository.providerIdentity;
  return Boolean(snapshot.status === "not-initialized" && identity &&
    custodyResult?.status === "succeeded" && custodyResult.receipt_ref &&
    custodyResult.receipt?.outcome === "succeeded" &&
    custodyResult.receipt.repository_identity?.provider === identity.provider &&
    custodyResult.receipt.repository_identity.provider_repository_id === identity.repositoryId &&
    custodyResult.provider_readback?.repository_identity.provider === identity.provider &&
    custodyResult.provider_readback.repository_identity.provider_repository_id === identity.repositoryId &&
    custodyResult.request.requested_custody.workspace_owner_ref === repository.custody?.workspaceOwnerRef);
}

export type RepositoryLifecycleStep = "action" | "review" | "result";

type GitHubAction = Extract<RepositoryLifecycleAction, "archive-provider" | "unarchive-provider">;

export const repositoryLifecycleActionLabels: Record<GitHubAction, string> = {
  "archive-provider": "Archive on GitHub",
  "unarchive-provider": "Unarchive on GitHub",
};

export const repositoryLifecycleActionDescriptions: Record<GitHubAction, string> = {
  "archive-provider": "Make the GitHub repository read-only. Its files and workspace registration are kept.",
  "unarchive-provider": "Make an archived GitHub repository writable again. Workspace registration is unchanged.",
};

export function repositoryLifecycleSteps(
  activeStep: RepositoryLifecycleStep,
  actionComplete: boolean,
  result?: RepositoryLifecycleWorkflowResult,
): TerasWizardStep[] {
  return [
    {
      available: activeStep !== "result",
      connectsToNext: true,
      id: "action",
      label: "Action",
      stateLabel: activeStep === "action" ? "current" : "done",
      tone: activeStep === "action" ? "warn" : "ok",
    },
    {
      available: activeStep !== "result" && actionComplete,
      connectsToNext: false,
      id: "review",
      label: "Review",
      stateLabel:
        activeStep === "review" ? "current" : result ? "done" : "next",
      tone: activeStep === "review" ? "warn" : result ? "ok" : "muted",
    },
    {
      available: activeStep === "result",
      connectsToNext: false,
      id: "result",
      label: "Result",
      stateLabel: result ? result.status : activeStep === "result" ? "current" : "next",
      tone: result ? repositoryLifecycleResultTone(result) : activeStep === "result" ? "info" : "muted",
    },
  ];
}

export function repositoryLifecycleResultTone(
  result: RepositoryLifecycleWorkflowResult,
): TerasTone {
  if (result.status === "succeeded") return "ok";
  if (result.status === "applying") return "info";
  if (result.retryable) return "warn";
  return "danger";
}
