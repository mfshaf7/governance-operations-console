"use client";

import {onboardingAction, repositoryStage} from "../../read-model/repository-register-selection.ts";
import {
  TerasActionButton,
  TerasActionRow,
  TerasEmptyState,
  TerasLoadingState,
  TerasFilterBar,
  TerasRecordControlLayout,
  TerasRegisterPanel,
  TerasRegisterPagination, registerReadRecovery,
  TerasSelectedPanel,
  TerasTechnicalDetails,
  useRegisterPage,
} from "@/teras";
import type { ConsoleSurfaceEntryIntent } from "../../../../console-architecture.ts";

import { RepositoryControlOverviewPanel } from "./repository-control-overview-panel.tsx";
import { RepositoryWorkspaceRegisterTable } from "./repository-workspace-register-table.tsx";
import {
  repositoryRecordStatusLabel,
  repositoryRecordTone,
  repositorySelectedPanelMetadata,
} from "../shared/repository-display-model.ts";
import {
  repositorySelectedActionLabel,
  repositorySelectedActionTitle,
} from "../shared/repository-control-projection.ts";
import type { RepositoryControlController } from "./use-repository-control-controller.ts";

export function RepositoryControlSurface({
  entryIntent = null,
  controller,
}: {
  entryIntent?: ConsoleSurfaceEntryIntent | null;
  controller: RepositoryControlController;
}) {
  const selectedRepository = controller.selectedRepository;
  const queryPage = controller.register.queryPage;
  const local = useRegisterPage(controller.records.filtered,
    JSON.stringify([controller.filters.search, controller.filters.status, controller.filters.account]), "Repository");
  const page = controller.register.live
    ? { ...queryPage, page: queryPage.pageNumber, rows: controller.records.filtered, hasNext: Boolean(queryPage.nextCursor) }
    : local;
  const { error, loading, retained, retry } = controller.sourceAvailability;
  const recovery = registerReadRecovery(page.rows.length, error ? {
    label: queryPage.retryLabel,
    message: retained && page.rows.length ? `Showing the last verified repositories. ${error}` : error,
    onRetry: () => void retry(),
  } : undefined, { title: "Repository register", denied: queryPage.accessDenied, pending: loading });
  const overview =
    <RepositoryControlOverviewPanel
      canOpenRepositoryRequest={controller.overview.canOpenRepositoryRequest}
      summaryConflict={controller.overview.summaryConflict}
      opening={loading && !page.rows.length}
      summaryLoading={controller.overview.summaryLoading}
      statusFilter={controller.filters.status}
      onStatusChange={controller.filters.onStatusChange}
      canLinkRepository={controller.standaloneLink.enabled}
      preview={controller.overview.preview}
      dataDiagnostic={controller.overview.dataDiagnostic}
      creationDiagnostic={controller.overview.creationDiagnostic}
      retryData={controller.overview.retryData}
      creationUnavailableReason={controller.overview.creationUnavailableReason}
      linkUnavailableReason={controller.overview.linkUnavailableReason}
      onOpenExistingRepositoryLink={controller.standaloneLink.show}
      onOpenCreationHistory={controller.overview.onOpenCreationHistory}
      onOpenRepositoryRequestDraft={controller.overview.onOpenRepositoryRequestDraft}
      requestSubmittedAt={controller.overview.requestSubmittedAt}
      summary={controller.overview.summary} workspaceStatus={controller.overview.workspaceStatus} />;

  return (
    <>
      <TerasRecordControlLayout
        composition="compact-control"
        data-repository-control-entry-subject={entryIntent?.subjectRef ?? ""}
        data-repository-control-surface="true"
        mode="overview-register-selected"
        overview={overview}
        register={
          <TerasRegisterPanel
            bodyProps={{
              "data-repository-register": "standard",
            }}
            density="compact-control"
            description="Search repositories and review their workspace setup."
            footer={recovery.body ? null : <TerasRegisterPagination density="compact" label="Repository"
              offset={page.offset} count={page.rows.length} page={page.page}
              pending={loading} showProgress={page.rows.length > 0} unavailable={Boolean(error)} recovery={recovery.footer}
              hasPrevious={page.hasPrevious} hasNext={page.hasNext}
              onPrevious={page.previous} onNext={page.next} nextLabel="Next" />}
            filterBar={<RepositoryFilters controller={controller} />}
            kicker="Sources"
            statusLabel={loading ? "Loading" : error ? retained ? "Read-only" : "Unavailable" : `${page.rows.length} shown`}
            statusTone="info"
            title="Repository register"
          >
            {loading && !page.rows.length ? <TerasLoadingState fill label="Loading matching repositories…" /> : recovery.body ? recovery.body : page.rows.length ? (
              <RepositoryWorkspaceRegisterTable
                onInspectRepository={controller.register.inspect}
                onSelectRepository={controller.register.select}
                rowOffset={page.offset}
                readOnly={retained}
                records={[...page.rows]}
                selectedRepositoryId={selectedRepository?.id ?? null}
              />
            ) : (
              <TerasEmptyState fill>
                {page.hasNext
                  ? "More results may be available. Select Next to continue searching."
                  : "No repositories match this search and filters."}
              </TerasEmptyState>
            )}
          </TerasRegisterPanel>
        }
        selected={selectedRepository ? (
          <TerasSelectedPanel
            action={retained ? null : {
              description: controller.intake.required
                ? controller.intake.unavailableReason ?? (selectedRepository.registrationReview ? selectedRepository.nextAction : "Register and activate this repository in Workspace Registry to use it in managed work.")
                : selectedRepository.nextAction,
              kicker: selectedRepository.blockers.length ? "Needs attention" : "Available actions",
              node: (<TerasActionRow>
                {controller.intake.required ? <>
                  <TerasActionButton emphasis="primary"
                    data-repository-selected-action="true" data-repository-intake-open="true"
                    disabled={!controller.intake.canPrepare} onClick={controller.intake.open}>
                    {onboardingAction(selectedRepository)}
                  </TerasActionButton>
                  <TerasActionButton emphasis="secondary" onClick={controller.selectedRepositoryAction.open}>
                    Inspect Repository
                  </TerasActionButton>
                </> : <TerasActionButton
                  data-repository-selected-action="true"
                  onClick={controller.selectedRepositoryAction.open}
                  emphasis="primary"
                >
                  {repositorySelectedActionLabel(selectedRepository)}
                </TerasActionButton>}
                {controller.verification.available ? <TerasActionButton emphasis="secondary" onClick={controller.verification.show}>Verification plan</TerasActionButton> : null}
              </TerasActionRow>),
              title: controller.intake.required ? repositoryStage(selectedRepository) : selectedRepository.admissionState === "admitted" ? "Workspace registration complete" : repositorySelectedActionTitle(selectedRepository),
            }}
            description={selectedRepository.purpose}
            kicker="Repository Context"
            meta={[{ label: "Visibility", value: selectedRepository.visibility
              ? selectedRepository.visibility[0].toUpperCase() + selectedRepository.visibility.slice(1)
              : "Unknown" }]}
            selected
            status={{
              label: retained ? "Read-only" : repositoryRecordStatusLabel(selectedRepository),
              tone: retained ? "muted" : repositoryRecordTone(selectedRepository),
            }}
            title={selectedRepository.name}
            tone={repositoryRecordTone(selectedRepository)}
            variant="compact"
          >
            <TerasTechnicalDetails items={repositorySelectedPanelMetadata(selectedRepository)} />
          </TerasSelectedPanel>
        ) : controller.sourceAvailability.loading ? <TerasLoadingState fill placeholderOnly label="Preparing repository details…" skeleton="details" /> : <TerasEmptyState fill>Select a repository to inspect its details.</TerasEmptyState>}
        selectedProps={{
          "data-repository-selected-launcher": "true",
        }}
      />
    </>
  );
}

function RepositoryFilters({controller}: {controller: RepositoryControlController}) {
  const status = {label: "Filter repository status", onValueChange: controller.filters.onStatusChange,
    options: controller.filters.statusOptions, value: controller.filters.status};
  const account = {label: "Filter GitHub account", onValueChange: controller.filters.onAccountChange,
    options: controller.filters.accountOptions, value: controller.filters.account};
  const search = {ariaLabel: "Search repositories", maxLength: 128, onValueChange: controller.filters.onSearchChange,
    placeholder: "Search repositories", value: controller.filters.search};
  return controller.filters.accountOptions.length > 2 || controller.filters.account !== "all"
    ? <TerasFilterBar data-repository-filter-bar="true" filters={[account, status]} search={search} />
    : <TerasFilterBar data-repository-filter-bar="true" filters={[status]} search={search} />;
}
