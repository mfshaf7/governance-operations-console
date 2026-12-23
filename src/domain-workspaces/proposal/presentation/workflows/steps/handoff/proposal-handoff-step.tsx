"use client";

import type {useIntakeStatus} from "../../../../../operation-integrations/use-intake-status.ts";
import {requestMessage} from "../../../../../operation-contracts/delivery-request.ts";
import type { TargetCheck } from "../../../../live-runtime/use-proposal-target-read.ts";
import {
  TerasActionButton,
  TerasActionRow,
  TerasContentFrame,
  TerasSubjectHero,
  TerasZone,
  TerasZoneLayout,
} from "@/teras";

import type { ProposalRepositoryGateResolution } from "../../../../../operation-integrations/proposal-repository-request-projection.ts";
import { useProposalRepositoryFulfilment } from "../../../../../operation-integrations/use-proposal-repository-fulfilment.ts";
import type { ProposalHandoffDraft } from "../../../../work-model/proposal-handoff-model.ts";
import type { ProposalDecisionDraft, ProposalRouteSelectionDraft } from "../../../../work-model/proposal-disposition-model.ts";
import type { ProposalTriageDraft } from "../../../../work-model/proposal-triage-model.ts";
import type { ProposalWorkflowNavigationTarget } from "../../../../work-model/proposal-workflow-navigation.ts";
import type { ProposalWorkflowStepProjection } from "../../../../work-model/proposal-workflow-step-model.ts";
import type { ConfirmedProposalHandoff, PreparedProposalHandoff, ProposalTargetApplicationResult } from "../../../../live-runtime/proposal-live-types.ts";
import type { ProposalWorkspaceScenario } from "../../../../read-model/proposal-workspace-read-model.ts";
import { ProposalWorkflowProgressPanel } from "../../session/proposal-workflow-progress-panel.tsx";
import { ProposalWorkflowConfirmationPanel } from "../../session/proposal-workflow-confirmation-panel.tsx";
import { proposalSubjectMetadata } from "../../../shared/proposal-display-model.ts";
import { ProposalHandoffApplyPanel } from "./proposal-handoff-apply-panel.tsx";
import { ProposalHandoffSummaryPanel } from "./proposal-handoff-summary-panel.tsx";
import { proposalHandoffReceivedRecord, proposalHandoffStepProjection } from "./proposal-handoff-step-view-model.ts";

export function ProposalHandoffStep({
  intake,
  confirmedHandoff,
  decisionDraft,
  previewMode = true,
  draft,
  onApplyDraft,
  onCancelTargetApplication,
  onChangeDraft,
  onOpenDetails,
  onOpenHandoffDestination,
  onOpenRepositorySurface,
  onSelectStep,
  proposal,
  progressSteps,
  preparedHandoff,
  readOnly = false,
  repositoryGateResolution,
  routeSelectionDraft,
  targetApplication,
  targetCheck,
  targetApplicationError,
  targetApplicationPending = false,
  triageDraft,
  workflowReady = true,
}: {
  intake:ReturnType<typeof useIntakeStatus>;
  previewMode?:boolean;
  confirmedHandoff: ConfirmedProposalHandoff | null;
  decisionDraft: ProposalDecisionDraft;
  draft: ProposalHandoffDraft;
  onApplyDraft: () => void;
  onCancelTargetApplication: () => void;
  onChangeDraft: (draft: ProposalHandoffDraft) => void;
  onOpenDetails: () => void;
  onOpenHandoffDestination?: (handoff: ConfirmedProposalHandoff,view?:"intake") => void;
  onOpenRepositorySurface?: (proposalId: string, notes?: string) => void;
  onSelectStep: (step: ProposalWorkflowNavigationTarget) => void;
  proposal: ProposalWorkspaceScenario;
  progressSteps: ProposalWorkflowStepProjection[];
  preparedHandoff: PreparedProposalHandoff | null;
  readOnly?: boolean;
  repositoryGateResolution?: ProposalRepositoryGateResolution | null;
  routeSelectionDraft: ProposalRouteSelectionDraft;
  targetApplication?: ProposalTargetApplicationResult | null;
  targetCheck?: TargetCheck | null;
  targetApplicationError?: string | null;
  targetApplicationPending?: boolean;
  triageDraft: ProposalTriageDraft;
  workflowReady?: boolean;
}) {
  const waitingForRepository = !draft.appliedAt && routeSelectionDraft.repoMode === "new" && !repositoryGateResolution;
  const repositoryFulfilment = useProposalRepositoryFulfilment(!previewMode && workflowReady && !readOnly && waitingForRepository ? proposal.id : undefined);
  const projection = proposalHandoffStepProjection({
    draft,
    readOnly,
    repositoryGateResolution,
    repositoryFulfilment,
    routeSelectionDraft,
    targetApplication,
    targetCheck,
    targetApplicationError,
    targetApplicationPending,
    workflowReady,
  });
  if(!waitingForRepository && !confirmedHandoff && (intake.failed||intake.pending||intake.row)){
    projection.canApply &&= !intake.locked;
    projection.primaryActionLabel=intake.failed?"Check unavailable":intake.pending?"Checking…":intake.previous?"Send again for review":"Sent to Intake";
    projection.confirmation={title:"Delivery Intake",checking:intake.pending,
      description:intake.row?requestMessage(intake.row):intake.failed?"Check the previous handoff before sending another.":"Checking for an existing handoff…",
      statusLabel:intake.pending?"Checking":intake.failed?"Unavailable":intake.previous?"Closed":"Sent",tone:intake.failed?"warn":"info"};
  }
  const {
    confirmation,
    handoffRecorded,
    repositoryGateBlocked,
    workflowBlocked,
  } = projection;
  const receivedRecord = proposalHandoffReceivedRecord(confirmedHandoff);
  const triageSummary = proposal.recordedTriage?.summary ?? (triageDraft.appliedAt ? triageDraft.summary : "");
  const gateAction = intake.failed?<TerasActionButton onClick={intake.refresh}>Retry</TerasActionButton>:waitingForRepository && onOpenRepositorySurface ? (
    <TerasActionButton
      data-proposal-open-repository-control-action="true"
      onClick={() => onOpenRepositorySurface(proposal.id, draft.savedAt ? draft.notes : undefined)}
    >
      Open repository request
    </TerasActionButton>
  ) : targetCheck && targetCheck.state !== "checking" && !handoffRecorded && !workflowBlocked ? (
    <TerasActionButton onClick={targetCheck.retry}>Retry</TerasActionButton>
  ) : confirmedHandoff && receivedRecord && onOpenHandoffDestination ? (
    <TerasActionRow>
    {confirmedHandoff.target==="delivery"?<TerasActionButton emphasis="secondary" onClick={()=>onOpenHandoffDestination(confirmedHandoff,"intake")}>Intake History</TerasActionButton>:null}
    <TerasActionButton onClick={() => onOpenHandoffDestination(confirmedHandoff)}>
      {receivedRecord.actionLabel}
    </TerasActionButton></TerasActionRow>
  ) : undefined;

  function updateDraft(patch: Partial<ProposalHandoffDraft>) {
    if (handoffRecorded || workflowBlocked || repositoryGateBlocked || preparedHandoff) {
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
        description={handoffRecorded ? "Read the recorded handoff and its notes." : "Review what was agreed before handing the proposal over."}
        onSelectStep={onSelectStep}
        statusLabel={confirmation.statusLabel}
        statusTone={confirmation.tone}
        steps={progressSteps}
        title="Review handoff"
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
          <ProposalHandoffSummaryPanel
            decisionDraft={decisionDraft}
            handoffRecorded={handoffRecorded}
            receivedRecord={receivedRecord}
            repositoryFulfilment={repositoryFulfilment}
            repositoryGateResolution={repositoryGateResolution}
            routeSelectionDraft={routeSelectionDraft}
            triageSummary={triageSummary}
          />
        </TerasZone>

        <TerasZone fit={waitingForRepository ? "content" : "fill"}>
          <ProposalWorkflowConfirmationPanel action={gateAction} confirmation={confirmation} kicker={waitingForRepository ? "Before handing off" : "Handoff confirmation"} />
          {waitingForRepository ? null : (
            <ProposalHandoffApplyPanel
              intakeLocked={intake.locked}
              draft={draft}
              onCancelTargetApplication={onCancelTargetApplication}
              onApplyDraft={onApplyDraft}
              onNotesChange={(value) => updateDraft({ notes: value })}
              previewMode={previewMode}
              preparedHandoff={preparedHandoff}
              projection={projection}
              routeSelectionDraft={routeSelectionDraft}
              targetApplication={targetApplication}
            />
          )}
        </TerasZone>
      </TerasZoneLayout>
    </TerasContentFrame>
  );
}
