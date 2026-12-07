"use client";

import {
  TerasActionButton,
  TerasContentFrame,
  TerasContentRegion,
  TerasPanel,
  TerasPanelHeader,
  TerasSubjectHero,
  TerasZone,
  TerasZoneLayout,
} from "@/teras";

import type { ProposalRepositoryGateResolution } from "../../../../../operation-integrations/proposal-repository-request-projection.ts";
import type { ProposalHandoffDraft } from "../../../../work-model/proposal-handoff-model.ts";
import type { ProposalRouteSelectionDraft } from "../../../../work-model/proposal-disposition-model.ts";
import type { ProposalWorkflowNavigationTarget } from "../../../../work-model/proposal-workflow-navigation.ts";
import type { ProposalWorkflowStepProjection } from "../../../../work-model/proposal-workflow-step-model.ts";
import type { ProposalTargetApplicationResult } from "../../../../live-runtime/proposal-live-types.ts";
import type { ProposalWorkspaceScenario } from "../../../../read-model/proposal-workspace-read-model.ts";
import { ProposalWorkflowProgressPanel } from "../../session/proposal-workflow-progress-panel.tsx";
import { proposalSubjectMetadata } from "../../../shared/proposal-display-model.ts";
import { ProposalHandoffApplyPanel } from "./proposal-handoff-apply-panel.tsx";
import { ProposalHandoffRouteStatePanel } from "./proposal-handoff-route-state-panel.tsx";
import { proposalHandoffStepProjection } from "./proposal-handoff-step-view-model.ts";

export function ProposalHandoffStep({
  previewMode = true,
  draft,
  onApplyDraft,
  onCancelTargetApplication,
  onChangeDraft,
  onOpenDetails,
  onOpenRepositorySurface,
  onSelectStep,
  proposal,
  progressSteps,
  readOnly = false,
  repositoryGateResolution,
  routeSelectionDraft,
  targetApplication,
  targetApplicationError,
  targetApplicationPending = false,
  workflowReady = true,
}: {
  previewMode?:boolean;
  draft: ProposalHandoffDraft;
  onApplyDraft: () => void;
  onCancelTargetApplication: () => void;
  onChangeDraft: (draft: ProposalHandoffDraft) => void;
  onOpenDetails: () => void;
  onOpenRepositorySurface?: (proposalId: string, notes?: string) => void;
  onSelectStep: (step: ProposalWorkflowNavigationTarget) => void;
  proposal: ProposalWorkspaceScenario;
  progressSteps: ProposalWorkflowStepProjection[];
  readOnly?: boolean;
  repositoryGateResolution?: ProposalRepositoryGateResolution | null;
  routeSelectionDraft: ProposalRouteSelectionDraft;
  targetApplication?: ProposalTargetApplicationResult | null;
  targetApplicationError?: string | null;
  targetApplicationPending?: boolean;
  workflowReady?: boolean;
}) {
  const projection = proposalHandoffStepProjection({
    draft,
    readOnly,
    repositoryGateResolution,
    routeSelectionDraft,
    targetApplication,
    targetApplicationPending,
    workflowReady,
  });
  const {
    handoffPanelTitle,
    handoffRecorded,
    handoffStatusLabel,
    handoffTone,
    repositoryGateBlocked,
    repositoryGateRef,
    repositoryGateResolved,
    workflowBlocked,
  } = projection;
  const waitingForRepository = !handoffRecorded && repositoryGateBlocked && routeSelectionDraft.repoMode === "new";

  function updateDraft(patch: Partial<ProposalHandoffDraft>) {
    if (handoffRecorded || workflowBlocked || repositoryGateBlocked) {
      return;
    }

    onChangeDraft({
      ...draft,
      ...patch,
    });
  }

  return (
    <TerasContentFrame
      fill
      variant="standard"
      data-proposal-handoff-modal="true"
    >
      <ProposalWorkflowProgressPanel
        description={handoffRecorded ? "Read the recorded handoff and its notes." : "Review the destination and source before handing the proposal over."}
        onSelectStep={onSelectStep}
        statusLabel={handoffStatusLabel}
        statusTone={handoffTone}
        steps={progressSteps}
        title={handoffPanelTitle}
      />

      <TerasZoneLayout variant="main-aside">
        <TerasZone fit="fill">
          <TerasSubjectHero
            actionDetail="Brief and source facts"
            actionLabel="Open Proposal Record"
            onAction={onOpenDetails}
            subject={{
              eyebrow: "Selected Proposal",
              meta: proposalSubjectMetadata(proposal),
              title: proposal.title,
            }}
          />
          <TerasContentRegion fill gap="normal" scroll>
            {waitingForRepository ? (
              <TerasPanel density="compact" frame="padded" treatment="state" tone="info" fit="content" spacing="normal">
                <TerasPanelHeader
                  actions={onOpenRepositorySurface ? (
                    <TerasActionButton
                      data-proposal-open-repository-control-action="true"
                      onClick={() => onOpenRepositorySurface(proposal.id, draft.savedAt ? draft.notes : undefined)}
                    >
                      Open repository request
                    </TerasActionButton>
                  ) : undefined}
                  actionsLayout="inline"
                  description="Open the request to check progress, create or attach a repository, and confirm it."
                  kicker="Repository setup"
                  title="Repository request"
                />
              </TerasPanel>
            ) : null}
            <ProposalHandoffRouteStatePanel
              repositoryGateRef={repositoryGateRef}
              repositoryGateResolved={repositoryGateResolved}
              routeSelectionDraft={routeSelectionDraft}
            />
          </TerasContentRegion>
        </TerasZone>

        <TerasZone fit={waitingForRepository ? "content" : "fill"}>
          <ProposalHandoffApplyPanel
            draft={draft}
            onCancelTargetApplication={onCancelTargetApplication}
            onApplyDraft={onApplyDraft}
            onNotesChange={(value) => updateDraft({ notes: value })}
            previewMode={previewMode}
            projection={projection}
            routeSelectionDraft={routeSelectionDraft}
            targetApplication={targetApplication}
            targetApplicationError={targetApplicationError}
            waitingForRepository={waitingForRepository}
          />
        </TerasZone>
      </TerasZoneLayout>
    </TerasContentFrame>
  );
}
