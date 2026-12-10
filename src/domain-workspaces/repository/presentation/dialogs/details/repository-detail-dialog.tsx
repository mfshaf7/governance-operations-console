"use client";

import { TerasDialog, TerasActionButton, TerasContentTray } from "@/teras";

import type { RepositoryWorkspaceRecord } from "../../../read-model/repository-workspace-read-model.ts";
import { repositoryCanResolveProposalGate } from "../../shared/repository-control-projection.ts";
import { repositoryDetailDialogProjection } from "./repository-detail-view-model.ts";
import { RepositoryReviewContent } from "./repository-review-content.tsx";

export function RepositoryDetailDialog({
  onClose,
  onOpenHistory,
  onOpenLifecycle,
  onResolveProposalGate,
  repository,
}: {
  onClose: () => void;
  onOpenHistory: (repository: RepositoryWorkspaceRecord, focus?: "github") => void;
  onOpenLifecycle: (repository: RepositoryWorkspaceRecord) => void;
  onResolveProposalGate: (repository: RepositoryWorkspaceRecord) => void;
  repository: RepositoryWorkspaceRecord | null;
}) {
  const isRetiredRecord = repository?.admissionState === "retired";
  const isBlockedRecord = repository?.admissionState === "blocked";
  const canResolveProposalGate = Boolean(
    repository && repositoryCanResolveProposalGate(repository),
  );
  const detailProjection = repositoryDetailDialogProjection(repository);

  return (
    <TerasDialog
      contentOverflow="auto"
      height="content"
      width="large"
      actions={
        repository ? (
          <>
            <TerasActionButton
              onClick={() => onOpenHistory(repository)}
              emphasis="secondary"
            >
              View History
            </TerasActionButton>

          </>
        ) : undefined
      }
      closeLabel={detailProjection.closeLabel}
      description={detailProjection.description}
      kicker="Repository review"
      onClose={onClose}
      open={Boolean(repository)}
      title={detailProjection.title}
    >
      {repository ? (
        <div data-repository-detail-modal="true">
          <RepositoryReviewContent key={repository.id} repository={repository}
            onCheckGitHub={repository.providerIdentity ? () => onOpenHistory(repository, "github") : undefined}
            actions={<>
            {isRetiredRecord && repository.providerIdentity ? (
              <TerasContentTray kicker="Restore workspace record" actionsLayout="inline"
                description="Review restoration of this workspace record. GitHub archive status is managed separately."
                actions={<TerasActionButton
                data-repository-lifecycle-open="true"
                onClick={() => onOpenLifecycle(repository)}
              >
                Manage Lifecycle
              </TerasActionButton>} />
            ) : null}
            {isBlockedRecord && canResolveProposalGate ? (
              <TerasContentTray kicker="Repository request" actionsLayout="inline"
                description="Review the repository association requested by the linked Proposal."
                actions={<TerasActionButton
                data-repository-gate-resolution-open="true"
                onClick={() => onResolveProposalGate(repository)}
              >
                Resolve repository request
              </TerasActionButton>} />
            ) : null}
            {!(isRetiredRecord && repository.providerIdentity) && !(isBlockedRecord && canResolveProposalGate)
              ? <TerasContentTray kicker="Read-only inspection" description={repository.nextAction} /> : null}
            </>} />
        </div>
      ) : null}
    </TerasDialog>
  );
}
