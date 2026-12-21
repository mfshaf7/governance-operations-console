"use client";

import {onboardingAction} from "../../../read-model/repository-register-selection.ts";
import { TerasActionButton, TerasContentTray, TerasModalShell } from "@/teras";

import type { RepositoryWorkspaceRecord } from "../../../read-model/repository-workspace-read-model.ts";
import { RepositoryReviewContent } from "../details/repository-review-content.tsx";

export function RepositoryAdmissionDialog({
  catalogUnavailableReason,
  registration,
  onOpenRegistration,
  onClose,
  onOpenDeliveryCatalog,
  onOpenHistory,
  onOpenLifecycle,
  repository,
}: {
  catalogUnavailableReason: string | null;
  registration: { required: boolean; available: boolean; unavailableReason: string | null };
  onOpenRegistration: (repository: RepositoryWorkspaceRecord) => void;
  onClose: () => void;
  onOpenDeliveryCatalog: (repository: RepositoryWorkspaceRecord) => void;
  onOpenHistory: (repository: RepositoryWorkspaceRecord, focus?: "github") => void;
  onOpenLifecycle: (repository: RepositoryWorkspaceRecord) => void;
  repository: RepositoryWorkspaceRecord | null;
}) {
  const canManageLifecycle = Boolean(
    repository && repository.admissionState === "admitted",
  );

  if (!repository) {
    return null;
  }

  return (
    <TerasModalShell
      bodyLayout="scroll"
      height="content"
      width="standard"
      footer={
        <>
          <TerasActionButton
            onClick={onClose}
            emphasis="secondary"
          >
            Back to Register
          </TerasActionButton>
          <TerasActionButton
            onClick={() => onOpenHistory(repository)}
            emphasis="secondary"
          >
            View History
          </TerasActionButton>

        </>
      }
      kicker="Repository review"
      onClose={onClose}
      surfaceId="repository-admission"
      title="Repository details"
    >
      <div data-repository-admission-modal="true">
        <RepositoryReviewContent key={repository.id} repository={repository}
          onCheckGitHub={repository.providerIdentity ? () => onOpenHistory(repository, "github") : undefined}
          actions={<>
          {canManageLifecycle ? (
            <>
              <TerasContentTray kicker="Use in Delivery" actionsLayout="inline"
                description={catalogUnavailableReason ?? "Add this repository to Delivery or review its Catalog entry."}
                actions={<TerasActionButton data-repository-catalog-reconcile="true" disabled={Boolean(catalogUnavailableReason)}
                  onClick={() => onOpenDeliveryCatalog(repository)} emphasis="secondary">Open Delivery Catalog</TerasActionButton>} />
              <TerasContentTray kicker="Repository changes" actionsLayout="inline"
                description="Review GitHub archive status or workspace registration."
                actions={<TerasActionButton data-repository-lifecycle-open="true"
                  onClick={() => onOpenLifecycle(repository)} emphasis="secondary">Manage Lifecycle</TerasActionButton>} />
            </>
          ) : registration.required ? (
            <TerasContentTray kicker="Workspace registration" actionsLayout="inline"
              description={registration.unavailableReason ?? (repository.registrationReview ? repository.nextAction : "Finish registration before using this repository in managed projects.")}
              actions={<TerasActionButton disabled={!registration.available} data-repository-intake-open="true"
                onClick={() => onOpenRegistration(repository)}>{onboardingAction(repository)}</TerasActionButton>} />
          ) : <TerasContentTray kicker="Read-only inspection" description={repository.nextAction} />}
          </>} />
      </div>
    </TerasModalShell>
  );
}
