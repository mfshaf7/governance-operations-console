"use client";

import { useEffect } from "react";

import {
  TerasActionButton,
  TerasActionRow,
  TerasDialog,
  TerasDialogMetadata,
  TerasEmptyState,
  TerasLoadingState,
  TerasFilterBar,
  TerasRecordControlLayout,
  TerasRecordMetaText,
  TerasRegisterPanel,
  TerasRegisterPagination, registerReadRecovery,
  useRegisterPage,
  TerasSelectedPanel,
} from "@/teras";
import type { ConfirmedProposalHandoff } from "../../live-runtime/proposal-live-types.ts";
import type { ConsoleSurfaceEntryIntent } from "../../../../console-architecture.ts";
import { proposalWorkflowClosed } from "../../domain/proposal-types.ts";
import { proposalSearchLimit } from "../../work-model/proposal-text-limits.ts";
import { ProposalCaptureModal } from "../dialogs/capture/proposal-capture-modal.tsx";
import { ProposalDetailModal } from "../dialogs/details/proposal-detail-modal.tsx";
import { ProposalHubModal } from "../hub/proposal-hub-modal.tsx";
import { ProposalControlOverviewPanel } from "./proposal-control-overview-panel.tsx";
import { ProposalWorkspaceRegisterTable } from "./proposal-workspace-register-table.tsx";
import {
  proposalIngressFilterOptions,
  proposalOverviewContext,
  proposalSelectedPanelMetadata,
} from "../shared/proposal-display-model.ts";
import { useProposalControlController } from "./use-proposal-control-controller.ts";
import { useProjectContextChoices } from "@/agent-console";

export function ProposalControlSurface({
  entryIntent = null,
  returningHandoffNotes,
  onOpenRepositorySurface,
  onOpenHandoffDestination,
  onDraftStateChange,
}: {
  entryIntent?: ConsoleSurfaceEntryIntent | null;
  returningHandoffNotes?: string;
  onOpenHandoffDestination?: (handoff: ConfirmedProposalHandoff, view?: "intake") => void;
  onOpenRepositorySurface?: (proposalId: string, notes?: string) => void;
  onDraftStateChange: (state: "clean" | "edited" | "pending") => void;
}) {
  const controller = useProposalControlController({ entryIntent, returningHandoffNotes });
  useEffect(() => onDraftStateChange(controller.draftState), [controller.draftState, onDraftStateChange]);
  const selectedProposal = controller.selectedProposal;
  useProjectContextChoices(selectedProposal?.projectionState === "current" && !controller.source.loading && !controller.capture.previewMode
    ? [{ kind: "proposal", id: selectedProposal.id, title: selectedProposal.title }] : []);
  const selectedProposalHubProjection =
    controller.selectedProposalHubProjection;
  const selectedProposalMove = selectedProposalHubProjection?.currentMove;
  const viewingHistory = selectedProposal ? proposalWorkflowClosed(selectedProposal) : false;

  const preview = controller.capture.previewMode;
  const localPage = useRegisterPage(preview ? controller.proposals.filtered : [],
    JSON.stringify([controller.filters.search, controller.filters.status, controller.filters.ingress]), "Proposal");
  const rows = preview ? localPage.rows : controller.proposals.filtered;
  const offset = preview ? localPage.offset : controller.source.pageOffset;
  const sourceFailure = controller.source.pageError ?? controller.source.error;
  const recovery = controller.source.pageError ? controller.source.pageRecovery : null;
  const retryRead = recovery === "next"
    ? controller.source.onNext
    : recovery === "previous" ? controller.source.onPrevious : () => controller.source.onRefresh(recovery === "refresh");
  const failure = registerReadRecovery(rows.length, sourceFailure ? {
    label: recovery === "refresh" ? "Refresh first page" : "Retry",
    message: sourceFailure,
    onRetry: () => void retryRead(),
  } : undefined, { title: "Proposal register", denied: controller.source.accessDenied, pending: controller.source.pagePending });

  return (
    <>
      <TerasRecordControlLayout
        composition="compact-control"
        data-proposal-control-surface="true"
        mode="overview-register-selected"
        overview={
          <ProposalControlOverviewPanel
            canCapture={controller.capture.available}
            onCaptureProposal={controller.capture.openModal}
            previewMode={controller.capture.previewMode}
            summary={controller.summary}
            opening={controller.source.loading}
      summaryLoading={controller.summaryLoading}
            statusFilter={controller.filters.status}
            onStatusChange={controller.filters.onStatusChange}
            workspaceStatus={controller.workspaceStatus}
          />
        }
        register={
          <TerasRegisterPanel
            bodyProps={{
              "data-proposal-register": "standard",
            }}
            density="compact-control"
            footer={!failure.body && (preview || controller.source.page || failure.footer) ? (
              <div data-proposal-pagination="true">
                <TerasRegisterPagination
                  density="compact" label="Proposal" nextLabel="Next"
                  offset={offset} count={rows.length}
                  page={preview ? localPage.page : controller.source.pageNumber}
                  pending={controller.source.pagePending} showProgress={rows.length > 0} unavailable={Boolean(failure.footer)} recovery={failure.footer}
                  hasPrevious={preview ? localPage.hasPrevious : controller.source.hasPrevious}
                  hasNext={preview ? localPage.hasNext : Boolean(controller.source.page?.next_cursor)}
                  onPrevious={preview ? localPage.previous : controller.source.onPrevious}
                  onNext={preview ? localPage.next : controller.source.onNext}
                />
              </div>
            ) : undefined}
            description={preview ? `Search all ${controller.proposals.all.length} proposals in this preview.`
              : controller.source.page ? `Search covers all proposals. ${controller.source.page.source_total} ${controller.source.page.source_total === 1 ? "proposal" : "proposals"} in the backlog; this page shows ${rows.length}.`
              : "Review ideas, decide a direction and follow their handoff."}
            filterBar={
              <TerasFilterBar
                data-proposal-filter-bar="true"
                filters={[
                  {
                    label: "Filter proposal status",
                    onValueChange: controller.filters.onStatusChange,
                    options: controller.filters.statusOptions,
                    value: controller.filters.status,
                  },
                  {
                    label: "Filter proposal source",
                    onValueChange: controller.filters.onIngressChange,
                    options: proposalIngressFilterOptions,
                    value: controller.filters.ingress,
                  },
                ]}
                search={{
                  ariaLabel: "Search proposals",
                  maxLength: proposalSearchLimit,
                  onValueChange: controller.filters.onSearchChange,
                  placeholder: "Search ideas, routes or repositories…",
                  value: controller.filters.search,
                }}
              />
            }
            kicker="Proposal Register"
            statusLabel={controller.source.loading ? "Loading" : sourceFailure && !rows.length ? "Unavailable" : `${rows.length} shown`}
            statusTone="info"
            title="Proposal register"
          >

            {controller.source.loading ? <TerasLoadingState fill label="Loading proposals…" /> : failure.body ? failure.body : rows.length > 0 ? (
              <ProposalWorkspaceRegisterTable
                onInspectProposal={controller.register.inspect}
                onSelectProposal={controller.register.select}
                proposals={rows}
                rowOffset={offset}
                selectedProposalId={selectedProposal?.id ?? ""}
              />
            ) : (
              <TerasEmptyState fill>
                {controller.source.page?.next_cursor
                  ? "More results may be available. Select Next to continue searching."
                  : "No proposal records match the current search and filters."}
              </TerasEmptyState>
            )}
          </TerasRegisterPanel>
        }
        selected={selectedProposal && selectedProposalHubProjection && selectedProposalMove ? (
          <TerasSelectedPanel
            action={{
              description: selectedProposalMove.description,
              kicker: viewingHistory ? "History" : "Next step",
              node: (
                <TerasActionButton
                  data-proposal-open-hub-action="true"
                  disabled={controller.source.loading}
                  onClick={() => controller.hub.openSelected(viewingHistory ? "history" : "hub")}
                  emphasis="primary"
                >
                  {viewingHistory ? "View History" : "Open Proposal Hub"}
                </TerasActionButton>
              ),
              title: selectedProposalMove.title,
            }}
            description={proposalOverviewContext(selectedProposal.bodyPreview)}
            kicker="Selected Proposal"
            meta={proposalSelectedPanelMetadata(selectedProposal)}
            selected
            status={{
              label: selectedProposalHubProjection.status.pillLabel,
              tone: selectedProposalHubProjection.status.tone,
            }}
            title={selectedProposal.title}
            tone={selectedProposalHubProjection.status.tone}
            variant="compact"
          />
        ) : controller.source.loading && !controller.source.hasRead ? <TerasLoadingState fill placeholderOnly label="Preparing proposal details…" skeleton="details" /> : (
          <TerasEmptyState fill>
            No proposal is available to select. Load the register or adjust your search.
          </TerasEmptyState>
        )}
        selectedProps={{
          "data-proposal-selected-launcher": "true",
        }}
      />
      <ProposalHubModal
        initialStep={controller.hub.initialStep}
        confirmedHandoff={controller.hub.confirmedHandoff}
        preparedHandoff={controller.hub.preparedHandoff}
        previewMode={controller.hub.previewMode}
        sourceLoading={controller.hub.sourceLoading} sourceError={controller.hub.sourceError} onRetrySource={controller.hub.onRetrySource}
        sourceHistory={controller.hub.sourceHistory} historyPending={controller.hub.historyPending} historyError={controller.hub.historyError} onLoadHistory={controller.hub.onLoadHistory}
        decisionDraft={controller.hub.decisionDraft}
        onApplyDispositionDraft={controller.hub.onApplyDispositionDraft}
        onApplyHandoffDraft={controller.hub.onApplyHandoffDraft}
        onCancelTargetApplication={controller.hub.onCancelTargetApplication}
        onApplyTriageDraft={controller.hub.onApplyTriageDraft}
        onClose={controller.hub.close}
        onChangeDecisionDraft={controller.hub.onChangeDecisionDraft}
        onChangeHandoffDraft={controller.hub.onChangeHandoffDraft}
        onChangeRouteSelectionDraft={controller.hub.onChangeRouteSelectionDraft}
        onChangeTriageDraft={controller.hub.onChangeTriageDraft}
        onInspectProposal={controller.details.inspect}
        onOpenRepositorySurface={onOpenRepositorySurface}
        onOpenHandoffDestination={onOpenHandoffDestination}
        proposal={controller.hub.proposal}
        repositoryGateResolution={controller.hub.repositoryGateResolution}
        handoffDraft={controller.hub.handoffDraft}
        routeSelectionDraft={controller.hub.routeSelectionDraft}
        triageDraft={controller.hub.triageDraft}
        targetApplication={controller.hub.targetApplication}
        targetCheck={controller.hub.targetCheck}
        targetApplicationError={controller.hub.targetApplicationError}
        targetApplicationPending={controller.hub.targetApplicationPending}
        workflowReceipts={controller.hub.workflowReceipts}
      />
      <ProposalDetailModal
        onClose={controller.details.close}
        proposal={controller.details.proposal}
        open={controller.details.open}
        loading={controller.details.loading}
        error={controller.details.error}
        onRetry={controller.details.onRetry}
      />
      <TerasDialog
        open={Boolean(controller.capture.result)}
        kicker="Proposals"
        title="Proposal saved"
        description="Your idea is now in the proposal register."
        width="compact"
        height="content"
        contentOverflow="auto"
        onClose={controller.capture.dismissResult}
        actions={(
          <TerasActionRow>
            <TerasActionButton emphasis="secondary" onClick={controller.capture.dismissResult}>Back to Register</TerasActionButton>
            <TerasActionButton onClick={controller.capture.openResultHub}>Open Proposal Hub</TerasActionButton>
          </TerasActionRow>
        )}
      >
        {controller.capture.result ? (
          <TerasDialogMetadata ariaLabel="Saved proposal" items={[
            { label: "Proposal", value: controller.capture.result.title },
            { label: "Proposal ID", value: controller.capture.result.id },
          ]} />
        ) : null}
      </TerasDialog>
      <ProposalCaptureModal
        pending={controller.capture.pending} checking={controller.capture.checking}
        outcomeUnknown={controller.capture.outcomeUnknown} canRetry={controller.capture.canRetry}
        error={controller.capture.error}
        previewMode={controller.capture.previewMode}
        canSubmit={controller.capture.canSubmit}
        context={controller.capture.context}
        onClose={controller.capture.close}
        onContextChange={controller.capture.onContextChange}
        onSubmit={controller.capture.submit}
        onTitleChange={controller.capture.onTitleChange}
        open={controller.capture.open}
        title={controller.capture.title}
      />
    </>
  );
}
