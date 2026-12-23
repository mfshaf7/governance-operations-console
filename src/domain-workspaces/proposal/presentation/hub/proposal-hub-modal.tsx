"use client";

import {useIntakeStatus} from "../../../operation-integrations/use-intake-status.ts";
import { IntakeSubmissionDialog } from "../../../operation-integrations/intake-submission-dialog.tsx";
import { requestMessage, type IntakeRequest } from "../../../operation-contracts/delivery-request.ts";
import type { TargetCheck } from "../../live-runtime/use-proposal-target-read.ts";
import { TerasReadFailure } from "@/teras";
import { TerasModalShell, TerasLoadingState, TerasContentTray, TerasActionButton, TerasDialog, TerasDialogMetadata, TerasReadoutField } from "@/teras";

import type {
  ProposalDecisionDraft,
  ProposalRouteSelectionDraft,
} from "../../work-model/proposal-disposition-model.ts";
import type { ProposalHandoffDraft } from "../../work-model/proposal-handoff-model.ts";
import type { ProposalTriageDraft } from "../../work-model/proposal-triage-model.ts";
import type { ProposalWorkspaceScenario } from "../../read-model/proposal-workspace-read-model.ts";
import type { ProposalWorkflowLocalReceipt } from "../../local-runtime/proposal-runtime.ts";
import type { ConfirmedProposalHandoff, PreparedProposalHandoff, ProposalTargetApplicationResult } from "../../live-runtime/proposal-live-types.ts";
import { ProposalWorkflowFooter } from "../workflows/session/proposal-workflow-footer.tsx";
import { useProposalWorkflowSessionController } from "../workflows/session/proposal-workflow-session-controller.ts";
import { ProposalDispositionStep } from "../workflows/steps/disposition/proposal-disposition-step.tsx";
import { ProposalHandoffStep } from "../workflows/steps/handoff/proposal-handoff-step.tsx";
import { ProposalHistoryStep } from "../workflows/steps/history/proposal-history-step.tsx";
import { ProposalTriageStep } from "../workflows/steps/triage/proposal-triage-step.tsx";
import type { ProposalRepositoryGateResolution } from "../../../operation-integrations/proposal-repository-request-projection.ts";
import { ProposalHubHome } from "./proposal-hub-home.tsx";

export function ProposalHubModal({
  previewMode = true, sourceLoading = false, sourceError = null, onRetrySource,
  sourceHistory = null, historyPending = false, historyError = null, onLoadHistory,
  decisionDraft,
  confirmedHandoff = null,
  preparedHandoff = null,
  handoffDraft,
  initialStep = "hub",
  onCancelTargetApplication,
  onApplyDispositionDraft,
  onApplyHandoffDraft,
  onApplyTriageDraft,
  onChangeDecisionDraft,
  onChangeHandoffDraft,
  onChangeRouteSelectionDraft,
  onChangeTriageDraft,
  onClose,
  onInspectProposal,
  onOpenRepositorySurface,
  onOpenHandoffDestination,
  proposal,
  repositoryGateResolution,
  routeSelectionDraft,
  triageDraft,
  targetApplication,
  targetCheck,
  targetApplicationError,
  targetApplicationPending,
  workflowReceipts,
}: {
  previewMode?:boolean;sourceLoading?:boolean;sourceError?:string|null;onRetrySource?:()=>void;
  sourceHistory?:import("../../live-runtime/proposal-live-types.ts").ProposalOosHistory|null;
  historyPending?:boolean;historyError?:string|null;onLoadHistory?:()=>Promise<void>;
  decisionDraft: ProposalDecisionDraft | null;
  handoffDraft: ProposalHandoffDraft | null;
  confirmedHandoff?: ConfirmedProposalHandoff | null;
  preparedHandoff?: PreparedProposalHandoff | null;
  initialStep?: "hub" | "history" | "handoff";
  onApplyDispositionDraft: (drafts: {
    decisionDraft: ProposalDecisionDraft;
    routeSelectionDraft: ProposalRouteSelectionDraft | null;
  }) => Promise<void>;
  onApplyHandoffDraft: (
    draft: ProposalHandoffDraft, previous?:string,
  ) => Promise<{ complete: boolean; intakeRequest?: IntakeRequest }>;
  onCancelTargetApplication: () => Promise<void>;
  onApplyTriageDraft: (draft: ProposalTriageDraft) => Promise<void>;
  onChangeDecisionDraft: (draft: ProposalDecisionDraft) => void;
  onChangeHandoffDraft: (draft: ProposalHandoffDraft) => void;
  onChangeRouteSelectionDraft: (draft: ProposalRouteSelectionDraft) => void;
  onChangeTriageDraft: (draft: ProposalTriageDraft) => void;
  onClose: () => void;
  onInspectProposal: (proposal: ProposalWorkspaceScenario) => void;
  onOpenHandoffDestination?: (handoff: ConfirmedProposalHandoff, view?: "intake") => void;
  onOpenRepositorySurface?: (proposalId: string, notes?: string) => void;
  proposal: ProposalWorkspaceScenario | null;
  repositoryGateResolution: ProposalRepositoryGateResolution | null;
  routeSelectionDraft: ProposalRouteSelectionDraft | null;
  triageDraft: ProposalTriageDraft | null;
  targetApplication: ProposalTargetApplicationResult | null;
  targetCheck?: TargetCheck | null;
  targetApplicationError: string | null;
  targetApplicationPending: boolean;
  workflowReceipts: ProposalWorkflowLocalReceipt[];
}) {
  const controller = useProposalWorkflowSessionController({
    decisionDraft,
    handoffDraft,
    initialStep,
    onApplyDispositionDraft,
    onApplyHandoffDraft,
    onApplyTriageDraft,
    onClose,
    onInspectProposal,
    proposal,
    repositoryGateResolution,
    routeSelectionDraft,
    triageDraft,
  });

  const intake=useIntakeStatus(!previewMode&&proposal&&routeSelectionDraft?.routeTarget==="Delivery"&&
    !confirmedHandoff&&!handoffDraft?.appliedAt&&preparedHandoff?"proposal:"+proposal.id:null, controller?.operation.intakeRequest ?? controller?.operation.result);
  if (!proposal || !controller) {
    return sourceLoading || sourceError ? (
      <TerasModalShell surfaceId="proposal-workflow-source" title="Proposal Hub" kicker="Selected Proposal"
        width="medium" height="content" bodyLayout="scroll" onClose={onClose}>
        {sourceError ? <TerasReadFailure label="Proposal details unavailable" detail={sourceError} onRetry={onRetrySource}
          retryLabel={sourceError === "Check your sign-in or permissions." ? "Check access again" : "Retry"} />
          : <TerasLoadingState fill label="Loading current proposal…" skeleton="details" />}
      </TerasModalShell>
    ) : null;
  }

  const {
    activeDecisionDraft,
    activeHandoffDraft,
    activeRouteSelectionDraft,
    activeTriageDraft,
    activeWorkflowStep,
    setDispositionInputReady,
    applyHandoffDraft,
    dispositionReadOnly,
    footerMove,
    handoffReadOnly,
    handoffStepAvailable,
    hubProjection:baseHub,
    progressSteps,
    requestClose,
    requestWorkflowStep,
    returnToRegister,
    returnToHub,
    runFooterMove,
    runCurrentMove:runDefaultMove,
    shellDescription,
    shellTitle,
    triageReadOnly,
  } = controller;
  const hubProjection={...baseHub};
  if (intake.row) {
    hubProjection.currentMove = {...hubProjection.currentMove, buttonLabel:"Review handoff",target:"handoff",
      title:intake.previous?"Previous handoff closed":"Delivery Intake",description:requestMessage(intake.row),tone:"info"};
  }
  const { currentMove } = hubProjection;
  const runCurrentMove=intake.row?()=>requestWorkflowStep("handoff"):runDefaultMove;
  const handoffOutcome = controller.operation.handoffResult ? confirmedHandoff : null;
  const workItem = handoffOutcome?.target === "delivery"
    ? /^openproject:\/\/work_packages\/([1-9][0-9]*)$/.exec(handoffOutcome.recordRef)?.[1] : null;
  const canOpenTarget = Boolean(handoffOutcome && onOpenHandoffDestination &&
    (workItem || handoffOutcome.target === "prototype"));
  const operation = controller.operation;
  const failure = operation.failure;
  const recoveryTitle = failure?.outcome === "source-changed" ? "Proposal changed" :
    failure?.outcome === "unconfirmed" ? "Check the original update" :
    operation.retry ? "Original update awaiting confirmation" : "Update rejected";
  const returnLabel = activeWorkflowStep === "disposition" ? "Open disposition"
    : activeWorkflowStep === "history" ? "Open history"
    : activeWorkflowStep === "handoff" ? "View handoff"
    : activeWorkflowStep === "triage" ? "Back to triage" : "Back to hub";
  const feedback = operation.intakeRequest && !operation.dismissed ? (
    <IntakeSubmissionDialog request={operation.intakeRequest} onClose={controller.dismissOperation} />
  ) : (
    <TerasDialog
      open={!operation.dismissed && Boolean(operation.pending || operation.error || operation.result)}
      busy={operation.pending}
      busyLabel={operation.label}
      closeDisabled={operation.pending}
      height="content"
      width={operation.error || handoffOutcome ? "standard" : "compact"}
      contentOverflow="auto"
      kicker="Proposals"
      title={operation.pending ? "Updating proposal" : operation.error ? recoveryTitle :
        handoffOutcome?.target === "delivery" ? "Handed off to Delivery" :
        handoffOutcome?.target === "prototype" ? "Handed off to Prototype Studio" : operation.outcomeTitle}
      description={operation.pending ? undefined :
        failure?.outcome === "source-changed" ? "This proposal changed while you were working. Check the latest version before saving." :
        operation.error ?? (workItem ? `Delivery recorded the handoff to Epic #${workItem}. Continue in Work Design.` :
          handoffOutcome ? "Prototype Studio confirmed the new entry." : operation.result)}
      onClose={operation.pending ? undefined : controller.dismissOperation}
      actions={operation.pending ? undefined : <>
        {canOpenTarget && handoffOutcome ? <>
          {workItem ? <TerasActionButton emphasis="secondary" onClick={() => onOpenHandoffDestination?.(handoffOutcome, "intake")}>Intake History</TerasActionButton> : null}
          <TerasActionButton onClick={() => onOpenHandoffDestination?.(handoffOutcome)}>
            {workItem ? "Open Work Design" : "Open Prototype"}
          </TerasActionButton>
        </> : <>
          {failure?.checkOriginal ? <TerasActionButton onClick={() => void controller.checkOriginal()}>Check original update</TerasActionButton> :
            operation.retry ? <TerasActionButton onClick={operation.retry}>Retry original update</TerasActionButton> :
            failure?.outcome === "source-changed" ?
              <TerasActionButton onClick={() => { onRetrySource?.(); onInspectProposal(proposal); }}>Review current proposal</TerasActionButton> :
              <TerasActionButton onClick={controller.dismissOperation}>{operation.error ? "Back to draft" : returnLabel}</TerasActionButton>}
        </>}
      </>}
    >
      {operation.result && !operation.error && !operation.pending ?
        <TerasDialogMetadata ariaLabel="Updated proposal" items={[{label: "Proposal", value: proposal.title}]} /> : null}
      {failure?.outcome === "source-changed" && operation.originalInput ?
        <TerasReadoutField label="Your original input" value={operation.originalInput} scrollHeight="medium" surface="field" format="literal" /> : null}
    </TerasDialog>
  );
  if(sourceLoading || sourceError) return <><TerasModalShell surfaceId="proposal-workflow-source" title="Proposal Hub" kicker="Selected Proposal" width="medium" height="content" bodyLayout="scroll" onClose={onClose}>
    {sourceError ? <TerasReadFailure label="Proposal details unavailable" detail={sourceError} onRetry={onRetrySource}
          retryLabel={sourceError === "Check your sign-in or permissions." ? "Check access again" : "Retry"} /> : <TerasLoadingState fill label="Loading current proposal…" skeleton="details" />}
  </TerasModalShell>{feedback}</>;


  return (
    <>
    <TerasModalShell
      busy={controller.operation.pending} busyLabel={controller.operation.label}
      height={activeWorkflowStep === "hub" ? "content" : "fill"}
      description={shellDescription}
      footer={
        <ProposalWorkflowFooter
          activeStep={activeWorkflowStep}
          currentMove={currentMove}
          footerMove={footerMove}
          onBackToHub={returnToHub}
          onBackToRegister={returnToRegister}
          onRunFooterMove={runFooterMove}
          onRunCurrentMove={runCurrentMove}
        />
      }
      kicker="Proposal Workflow"
      bodyLayout="fill"
      modalAttributes={{ "data-teras-active-step": activeWorkflowStep }}
      onClose={requestClose}
      surfaceId="proposal-workflow"
      title={shellTitle}
      width={activeWorkflowStep === "hub" ? "medium" : "large"}
    >

      {activeWorkflowStep === "disposition" ? (
        <>
          <ProposalDispositionStep
            decisionDraft={activeDecisionDraft}
            onReadinessChange={setDispositionInputReady}
            onChangeDecisionDraft={onChangeDecisionDraft}
            onChangeRouteSelectionDraft={onChangeRouteSelectionDraft}
            onOpenDetails={() => onInspectProposal(proposal)}
            onSelectStep={requestWorkflowStep}
            proposal={proposal}
            progressSteps={progressSteps}
            readOnly={dispositionReadOnly}
            routeSelectionDraft={activeRouteSelectionDraft}
          />
        </>
      ) : activeWorkflowStep === "handoff" ? (
        <>
          <ProposalHandoffStep
            previewMode={previewMode}
            confirmedHandoff={confirmedHandoff}
            decisionDraft={activeDecisionDraft}
            draft={activeHandoffDraft}
            intake={intake}
            onApplyDraft={()=>void applyHandoffDraft(intake.previous)}
            onChangeDraft={onChangeHandoffDraft}
            onOpenDetails={() => onInspectProposal(proposal)}
            onOpenRepositorySurface={onOpenRepositorySurface}
            onOpenHandoffDestination={onOpenHandoffDestination}
            onSelectStep={requestWorkflowStep}
            proposal={proposal}
            progressSteps={progressSteps}
            preparedHandoff={preparedHandoff}
            readOnly={handoffReadOnly}
            workflowReady={handoffStepAvailable}
            repositoryGateResolution={repositoryGateResolution}
            routeSelectionDraft={activeRouteSelectionDraft}
            onCancelTargetApplication={()=>void controller.runOperation("Checking cancellation…", "Handoff status updated", onCancelTargetApplication, "Review the handoff to see whether cancellation took effect.")}
            targetApplication={targetApplication}
            targetCheck={targetCheck}
            targetApplicationError={targetApplicationError}
            targetApplicationPending={targetApplicationPending}
            triageDraft={activeTriageDraft}
          />
        </>
      ) : activeWorkflowStep === "history" ? (
        <ProposalHistoryStep
          sourceHistory={sourceHistory} historyPending={historyPending} historyError={historyError} onLoadHistory={onLoadHistory}
          onOpenDetails={() => onInspectProposal(proposal)}
          onSelectStep={requestWorkflowStep}
          proposal={proposal}
          progressSteps={progressSteps}
          workflowReceipts={workflowReceipts}
        />
      ) : activeWorkflowStep === "triage" ? (
        <>
          <ProposalTriageStep
            draft={activeTriageDraft}
            onChangeDraft={onChangeTriageDraft}
            onOpenDetails={() => onInspectProposal(proposal)}
            onSelectStep={requestWorkflowStep}
            proposal={proposal}
            progressSteps={progressSteps}
            readOnly={triageReadOnly}
          />
        </>
      ) : (
        <ProposalHubHome
          hubProjection={hubProjection}
          onOpenHistory={() => requestWorkflowStep("history")}
          onRunCurrentMove={runCurrentMove}
          onSelectStep={requestWorkflowStep}
          proposal={proposal}
        />
      )}
    </TerasModalShell>
    {feedback}
    </>
  );
}
