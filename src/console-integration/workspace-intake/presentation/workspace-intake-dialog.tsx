"use client";

import { useEffect, useMemo, useState } from "react";

import {
  TerasActionButton,
  TerasActionRow,
  TerasChoiceGroup,
  TerasContentTray,
  TerasEmptyState,
  TerasLoadingState,
  TerasDraftCloseGuardDialog,
  TerasList,
  TerasMetadataList,
  TerasModalShell,
  TerasDialog,
  TerasDialogMetadata,
  TerasFieldStack,
  TerasTechnicalDetails,
  TerasSignalItem,
  TerasWizardFooter,
  TerasWizardModal,
  TerasWizardPanel,
} from "@/teras";

import { useWorkspaceIntakeLiveRuntime } from "../live-runtime/use-workspace-intake-live-runtime.ts";
import { validationApproachLabel, validationRoleLabel, deliveryTargetLabel, intakeSourceLabel } from "../workspace-intake-display-options";
import {onboardingDecisionLabel, onboardingResultGuidance, onboardingStatusLabel} from "../repository-onboarding-display.ts";
import { classificationResultGuidance, classificationNextAction, classificationResultTitle } from "../workspace-intake-classification-display.ts";
import { componentClassLabel } from "../workspace-intake-display-options";
import { workspaceIntakeRecordForDecision } from "../workspace-intake-live-contract.ts";
import type {
  WorkspaceIntakeCandidate,
  WorkspaceIntakeDecision,
  WorkspaceIntakeCustodyPreparation,
  WorkspaceIntakeResult,
} from "../workspace-intake-live-types.ts";

type IntakeStep = "decision" | "review" | "result";
type IntakeDecisionSelection = WorkspaceIntakeDecision | "unselected";

export function WorkspaceIntakeDialog({
  candidate,
  repositoryCustody,
  returnLabel = "Back to Delivery",
  initialRequestId,
  initialDecision,
  onRepositoryNextAction,
  onReviewRepositorySetup,
  onClassificationNextAction,
  hasLocalDraft = false,
  singleReview = false,
  preview = false,
  onEditCandidate,
  onNewCandidate,
  onRequestRecorded,
  onClose,
}: {
  candidate: WorkspaceIntakeCandidate;
  repositoryCustody?: WorkspaceIntakeCustodyPreparation;
  returnLabel?: string;
  initialRequestId?: string;
  initialDecision?: WorkspaceIntakeDecision;
  onRepositoryNextAction?: (decision: WorkspaceIntakeDecision) => void;
  onReviewRepositorySetup?: () => void;
  onClassificationNextAction?: () => void;
  hasLocalDraft?: boolean;
  singleReview?: boolean;
  preview?: boolean;
  onEditCandidate?: () => void;
  onNewCandidate?: () => void;
  onRequestRecorded?: (result: WorkspaceIntakeResult) => void;
  onClose: () => void;
}) {
  const runtime = useWorkspaceIntakeLiveRuntime();
  const [activeStep, setActiveStep] = useState<IntakeStep>(initialRequestId ? "result" : "decision");
  const [decision, setDecision] =
    useState<IntakeDecisionSelection>(initialDecision ?? "unselected");
  const [confirmed, setConfirmed] = useState(false);
  const [submissionAttempted, setSubmissionAttempted] = useState(false);
  const [checkingOriginal, setCheckingOriginal] = useState(false);
  const [originalAbsent, setOriginalAbsent] = useState(false);
  const [requestId, setRequestId] = useState(() => initialRequestId ?? createRequestId());
  const [checkingControls, setCheckingControls] = useState(false);
  const [ownerControls, setOwnerControls] = useState<{ key: string; ready: boolean; error?: string }>();

  const selectedCustody = useMemo(() => {
    if (!repositoryCustody) return undefined;
    const requested = workspaceIntakeRecordForDecision(repositoryCustody.requested_record,
      decision === "unselected" ? "proposed" : decision);
    if (requested.kind !== "repo") return undefined;
    return { request_id: repositoryCustody.request_id, requested_record: requested };
  }, [repositoryCustody, decision]);
  const sourceCandidate = runtime.preparation?.source_candidate;
  const reviewedCandidate: WorkspaceIntakeCandidate = sourceCandidate ? {
    label: candidate.label, target: { kind: sourceCandidate.target.kind, name: sourceCandidate.target.name },
    source: sourceCandidate.source, requested_record: sourceCandidate.requested_record,
    evidence_refs: sourceCandidate.evidence_refs,
  } : candidate;

  useEffect(() => {
    if (preview) return;
    if (initialRequestId) {
      void runtime.read(initialRequestId).catch(() => undefined);
      return;
    }
    setConfirmed(false);
    void runtime.prepare(candidate, selectedCustody).catch(() => undefined);
  }, [preview, candidate, selectedCustody, initialRequestId, runtime.read, runtime.prepare]);

  const decisionRecord = workspaceIntakeRecordForDecision(reviewedCandidate.requested_record,
    decision === "unselected" ? "proposed" : decision);
  const repositoryReview = candidate.target.kind === "repo";
  const repositoryRecord = repositoryCustody?.requested_record;
  const needsControls = Boolean(repositoryReview && repositoryRecord && (runtime.preparation?.authority_kind === "internal-instance-record" ||
    (repositoryRecord.provider_repository && repositoryRecord.requires_security_bindings === false &&
      repositoryRecord.validation_behavior?.posture === "covered-by-owner-repo" &&
      repositoryRecord.validation_behavior.wgcf_graph_role === "product-runtime-source")));
  const controlsKey = JSON.stringify([candidate.target.name, repositoryCustody?.request_id,
    runtime.preparation?.authority_revision, runtime.preparation?.expected_state]);
  const controls = ownerControls?.key === controlsKey ? ownerControls : undefined;
  const approvalAvailable = (!repositoryReview || Boolean(runtime.preparation)) && (!needsControls || controls?.ready === true);
  const decisionComplete = decision !== "unselected";
  const reviewComplete = decisionComplete && confirmed && !runtime.pending && !checkingControls &&
    (decision !== "admitted" || approvalAvailable) && Boolean(runtime.preparation) &&
    (!repositoryCustody || Boolean(sourceCandidate));
  const result = runtime.result;
  const submissionUnconfirmed = submissionAttempted && !result;
  const [closeGuardOpen, setCloseGuardOpen] = useState(false);
  async function checkOwnerControls() {
    if (preview || checkingControls || !repositoryCustody || !runtime.preparation) return;
    setCheckingControls(true);
    setConfirmed(false);
    try {
      const response = await fetch("/api/repository-owner-bootstrap/controls-readiness", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(130000),
        body: JSON.stringify({ ownerRepo: candidate.target.name, custodyRequestId: repositoryCustody.request_id }),
      });
      const payload = await response.json();
      if (!response.ok || payload.projection?.ready !== true) {
        setOwnerControls({ key: controlsKey, ready: false,
          error: typeof payload.error === "string" ? payload.error : "The current source controls could not be verified." });
        return;
      }
      setOwnerControls({ key: controlsKey, ready: true });
    } catch {
      setOwnerControls({ key: controlsKey, ready: false, error: "The check did not return a verified result. Check the repository connection and try again." });
    } finally {
      setCheckingControls(false);
    }
  }
  function requestClose() {
    if (runtime.pending || checkingControls) return;
    if (!result && (hasLocalDraft || decision !== "unselected" || confirmed)) setCloseGuardOpen(true);
    else onClose();
  }
  const steps = useMemo(
    () => [
      {
        id: "decision",
        label: "Decision",
        stateLabel: decisionComplete ? "Ready" : "Current",
        tone: decisionComplete ? ("ok" as const) : ("warn" as const),
      },
      {
        available: decisionComplete,
        id: "review",
        label: "Review",
        stateLabel: reviewComplete ? "Ready" : "Pending",
        tone: reviewComplete ? ("ok" as const) : ("muted" as const),
      },
      {
        available: Boolean(result),
        connectsToNext: false,
        id: "result",
        label: "Result",
        stateLabel: result?.status ?? "Pending",
        tone: resultTone(result),
      },
    ],
    [decisionComplete, result, reviewComplete],
  );

  async function submit() {
    if (preview || !reviewComplete || runtime.pending) return;
    setSubmissionAttempted(true); setOriginalAbsent(false);
    await runtime
      .submit({ candidate: reviewedCandidate, decision, requestId })
      .then(result => { onRequestRecorded?.(result); setActiveStep("result"); })
      .catch(() => undefined);
  }

  function startCorrection() {
    if (initialRequestId) { onNewCandidate?.(); return; }
    runtime.reset();
    setSubmissionAttempted(false); setOriginalAbsent(false);
    setRequestId(createRequestId());
    setConfirmed(false);
    setActiveStep("decision");
    void runtime.prepare(candidate, selectedCustody).catch(() => undefined);
  }

  const submissionRecovery = submissionAttempted && !result && runtime.error ? <TerasActionButton emphasis="secondary" disabled={runtime.pending}
    onClick={() => { setCheckingOriginal(true); void runtime.read(requestId).then(original => { onRequestRecorded?.(original); setActiveStep("result"); }).catch(error => { if (error?.code === "workspace_intake_not_found") setOriginalAbsent(true); }).finally(() => setCheckingOriginal(false)); }}>Check Original Request</TerasActionButton> : null;

  const repositoryDecisionGuidance = decision === "admitted"
    ? "Approval allows the repository to be activated in Workspace Registry. Activate it before using it for project work."
    : decision === "proposed"
      ? "Save the repository in Workspace Registry so you can complete setup. Approval and activation come later."
      : decision === "out-of-scope"
        ? "Keep this repository outside the managed workspace. It won’t be available for managed project work."
        : needsControls && approvalAvailable
          ? "Setup is verified. Choose Approve for activation to continue."
          : needsControls
            ? "Check existing setup for approval, or record the repository for setup if it still needs controls."
            : approvalAvailable
              ? "Choose how this repository should enter the workspace."
              : "Wait for the review to load before choosing an approval.";
  const decisionControls = <>{submissionRecovery}
<TerasChoiceGroup<IntakeDecisionSelection>
            ariaLabel="Workspace classification"
            disabled={runtime.pending || submissionUnconfirmed || checkingControls}
            frame="tray"
            label={candidate.target.kind === "repo" ? "Onboarding decision" : "Classification"}
            onSelect={(value) => {
              if (runtime.pending) return;
              setDecision(value);
              setConfirmed(false);
            }}
            options={[
              ...(!singleReview ? [{ disabled: true, id: "unselected" as const, label: "Select classification", tone: "muted" as const }] : []),
              { id: "admitted", label: repositoryReview ? "Approve for activation" : "Admitted", tone: repositoryReview ? "info" : "ok",
                disabled: !approvalAvailable, disabledReason: !runtime.preparation && repositoryReview ? "Wait for the review to load."
                  : !approvalAvailable ? "Verify source setup before approval." : undefined },
              { id: "proposed", label: candidate.target.kind === "repo" ? "Record for setup and review" : "Proposed", tone: "warn" },
              { id: "out-of-scope", label: repositoryReview ? "Keep outside managed workspace" : "Out of scope", tone: "muted" },
            ]}
            selectedId={decision}
          />
          {needsControls ? <TerasContentTray kicker="Source setup"
            title={approvalAvailable ? "Source setup verified" : "Check setup before approving"}
            description={approvalAvailable ? "The repository’s current review controls passed the setup check."
              : controls?.error ?? "Check the existing setup before approving activation. If setup is still needed, record the repository for setup and review."}
            actions={approvalAvailable ? undefined : <TerasActionButton emphasis="secondary"
              busy={checkingControls} disabled={preview || runtime.pending || !runtime.preparation || submissionUnconfirmed}
              onClick={() => void checkOwnerControls()}>{checkingControls ? "Checking source setup…" : "Check source setup"}</TerasActionButton>} /> : null}
          <TerasContentTray kicker="Decision guidance" description={repositoryReview ? repositoryDecisionGuidance : decision === "admitted" ? "Admitted requests entry into the governed workspace after the required checks and review. It does not activate a runtime." : decision === "proposed" ? "Proposed records the item for planning and review before admission." : decision === "out-of-scope" ? "Out of scope records that this item will not enter the governed workspace; responsibility and validation metadata are excluded." : "Choose Proposed to record a plan, Admitted to request governed workspace entry, or Out of scope to record an exclusion."} />
  </>;


  const reviewFacts = [
              { label: "Decision", value: repositoryReview ? onboardingDecisionLabel(decision) : ({unselected:"Choose a classification",proposed:"Proposed",admitted:"Admitted","out-of-scope":"Out of scope"})[decision] },
              { label: repositoryReview ? "Repository" : candidate.target.kind === "product" ? "Product" : "Component", value: candidate.target.name },
              ...(!repositoryReview ? [{ label: "Source", value: intakeSourceLabel(reviewedCandidate.source.class) }] : []),
              ...(reviewedCandidate.requested_record.kind === "repo" ? [
                { label: "Purpose", value: decisionRecord.notes },
                { label: "Separate security repository", value: decisionRecord.kind === "repo" && decisionRecord.requires_security_bindings === null ? "Not in scope" : decisionRecord.kind === "repo" && decisionRecord.requires_security_bindings ? decisionRecord.security_owner ?? "Required; repository not selected" : "Not required" },
                { label: "Source checks", value: validationApproachLabel(decisionRecord.validation_behavior?.posture) },
              ] : []),
              {
                label: "Current Record",
                value: runtime.preparation?.expected_state.record_version
                  ? `Version ${runtime.preparation.expected_state.record_version}`
                  : "New record",
              },
            ];
  const reviewContents = <>
          {repositoryReview ? <TerasDialogMetadata ariaLabel="Onboarding review details" items={reviewFacts} />
            : <TerasMetadataList items={reviewFacts} />}
          {decisionRecord.kind !== "repo" ? <TerasContentTray kicker="Registration details"
            description={decision === "out-of-scope" ? "Responsibility and validation metadata is excluded from an out-of-scope classification." : "Review the responsible repositories and validation metadata for this classification. Return to item details to correct it."}>
            <TerasMetadataList columns={2} items={[
              ...(decisionRecord.kind === "product" ? [
                { label: "Platform repository", value: decisionRecord.platform_owner ?? "Not in scope" },
                { label: "Runtime repository", value: decisionRecord.runtime_owner ?? "Not in scope" },
                { label: "Security repository", value: decisionRecord.security_owner ?? "Not in scope" },
                { label: "Source repositories", value: decisionRecord.source_owners.join(", ") || "Not in scope" },
                { label: "Delivery target", value: deliveryTargetLabel(decisionRecord.intended_endpoint) },
              ] : [
                { label: "Responsible repository", value: decisionRecord.owner_repo ?? "Not in scope" },
                { label: "Security repository", value: decisionRecord.security_owner ?? "Not in scope" },
                { label: "Component type", value: componentClassLabel(decisionRecord.component_class) },
                { label: "Associated product", value: decisionRecord.product ?? "None" },
              ]),
              { label: "Validation approach", value: validationApproachLabel(decisionRecord.validation_behavior?.posture) },
              { label: "Item role", value: validationRoleLabel(decisionRecord.validation_behavior?.wgcf_graph_role) },
              { label: "Direct governance checks", value: decisionRecord.validation_behavior ? decisionRecord.validation_behavior.catalog_refs.length ? `${decisionRecord.validation_behavior.catalog_refs.length} recorded checks` : "No direct checks" : "Not in scope" },
            ]} />
            <TerasTechnicalDetails summary="Purpose, validation and evidence" items={[
              { label: "Purpose and boundary", value: decisionRecord.notes },
              { label: "Repository validation evidence", value: decisionRecord.validation_behavior?.notes ?? "Not in scope" },
              { label: "Source reference", value: reviewedCandidate.source.ref },
              { label: "Source digest", value: reviewedCandidate.source.digest },
              { label: "Validation posture code", value: decisionRecord.validation_behavior?.posture ?? "Not in scope" },
              { label: "Component type code", value: decisionRecord.kind === "component" ? decisionRecord.component_class ?? "Not in scope" : "Not applicable" },
              { label: "Validation role code", value: decisionRecord.validation_behavior?.wgcf_graph_role ?? "Not in scope" },
              { label: "Catalog bindings", value: decisionRecord.validation_behavior?.catalog_refs.join(", ") || "None" },
              ...(decisionRecord.kind === "product" ? [{ label: "Delivery target code", value: decisionRecord.intended_endpoint ?? "Not in scope" }] : []),
              ...reviewedCandidate.evidence_refs.map((value, index) => ({ label: `Evidence ${index + 1}`, value })),
            ]} />
          </TerasContentTray> : null}
          <TerasList frame="contained">
            {!singleReview ? <TerasSignalItem
              label="Review Check"
              statusLabel={runtime.preparation ? "Current" : "Unavailable"}
              title="Canonical authority binding"
              tone={runtime.preparation ? "ok" : "warn"}
            /> : null}
            <TerasSignalItem
              actionLabel={confirmed ? "Confirmed" : repositoryReview ? "Confirm decision" : "Confirm exact review"}
              ariaLabel={candidate.target.kind === "repo" ? "Confirm onboarding review" : "Confirm the Workspace Intake review"}
              label={repositoryReview ? "Review confirmation" : "Operator Acceptance"}
              onSelect={() => { if (!runtime.pending && decisionComplete) setConfirmed((current) => !current); }}
              title={confirmed ? repositoryReview ? "Decision reviewed" : "Exact candidate confirmed" : "Confirmation required"}
              tone={confirmed ? repositoryReview ? "info" : "ok" : "warn"}
            />
          </TerasList></>;
  if (singleReview) {
    const showingResult = activeStep === "result";
    const resultTitle = result ? repositoryReview ? onboardingStatusLabel(result) : classificationResultTitle(result.status) : repositoryReview ? "Onboarding request" : "Classification request";
    const setupRequired = repositoryReview && result?.next_action === "submit-corrected-request" &&
      ["repository_owner_bootstrap_owner_controls_required", "repository_owner_bootstrap_owner_controls_changed",
        "repository_owner_bootstrap_owner_readiness_unproven", "source_owner_readiness_invalid"].includes(result.failure?.code ?? "");
    const reviewAction = repositoryReview && decision !== "unselected" ? onboardingDecisionLabel(decision)
      : repositoryReview ? "Submit onboarding decision" : "Submit Classification";
    const plainActions = <>
      <TerasActionButton emphasis="secondary" disabled={runtime.pending || checkingControls} onClick={!showingResult && onEditCandidate ? onEditCandidate : requestClose}>{!showingResult && onEditCandidate ? "Back to item details" : returnLabel}</TerasActionButton>
      {!showingResult ? <TerasActionButton busy={runtime.pending} disabled={preview || !reviewComplete || runtime.pending || (submissionUnconfirmed && !originalAbsent)} onClick={() => void submit()}>{runtime.pending ? checkingOriginal ? "Checking original…" : submissionAttempted ? "Submitting…" : "Preparing review…" : submissionUnconfirmed ? "Retry same submission" : reviewAction}</TerasActionButton> : null}
    </>;
    const closeGuard = <TerasDraftCloseGuardDialog open={closeGuardOpen} kicker={submissionUnconfirmed ? "Outcome not confirmed" : "Unsaved classification"} title={submissionUnconfirmed ? "Leave this unconfirmed request?" : "Discard Classification Draft?"} description={submissionUnconfirmed ? "The service may have recorded your submission. Leaving does not cancel it. Reopen the original request from onboarding history before starting another decision." : "Your candidate and classification choices have not been submitted."} leaveLabel={submissionUnconfirmed ? "Return to onboarding details" : "Discard Draft"} onKeepEditing={() => setCloseGuardOpen(false)} onLeave={onClose}/>;
    if (showingResult) return <>
      <TerasDialog busy={runtime.pending} busyLabel={repositoryReview ? "Updating onboarding request…" : "Reading original registration…"} open width="standard" height="content" contentOverflow="auto" closeLabel="Close modal" closeDisabled={runtime.pending} onClose={requestClose} kicker={candidate.label} title={repositoryReview ? result?.status === "succeeded" ? "Onboarding decision recorded" : result?.status === "accepted" ? "Onboarding request submitted" : resultTitle : resultTitle} actions={plainActions}>
        <TerasFieldStack spacing="normal">
          {runtime.error ? <TerasContentTray role="alert" kicker="Request could not be checked" description={runtime.error.message}
            actions={<TerasActionButton emphasis="secondary" disabled={runtime.pending} onClick={() => void runtime.read(requestId).catch(() => undefined)}>Check original request</TerasActionButton>} /> : null}
          {result ? <>
            <TerasContentTray description={setupRequired ? onReviewRepositorySetup
              ? "Approval is blocked because current source controls could not be verified. Review the existing repository setup before submitting a corrected approval."
              : "Approval is blocked because current source controls could not be verified. Return to onboarding details and choose Record for setup and review."
              : repositoryReview ? onboardingResultGuidance(result, decision) : classificationResultGuidance(result, decision)}>
              {result.failure && !setupRequired ? <p role="alert">{result.failure.message}</p> : null}
            </TerasContentTray>
            {!repositoryReview ? <TerasMetadataList items={[{label:"Status",value:result.status.replaceAll("-"," ")},{label:"Next action",value:classificationNextAction(result, decision)}]}/> : null}
            {result.readiness_findings?.length ? <TerasList frame="contained">{result.readiness_findings.map((finding,index)=><TerasSignalItem key={index} label="Readiness finding" title={finding.message} detail={repositoryReview ? undefined : finding.next_action.replaceAll("-"," ")} tone="danger"/>)}</TerasList> : null}
            <TerasTechnicalDetails summary="Request and receipt details" items={[{label:"Request",value:result.request_id},{label:"Revision",value:String(result.revision)},{label:"Receipt",value:receiptReference(result) ?? "Not issued"},{label:"Request history",value:JSON.stringify(result.history,null,2)}]}/>
            <TerasActionRow>
              {repositoryReview && result.status === "succeeded" && onRepositoryNextAction && (decision === "proposed" || decision === "admitted") ? <TerasActionButton disabled={runtime.pending} onClick={() => onRepositoryNextAction(decision)}>{decision === "proposed" ? "Review repository setup" : "Review activation"}</TerasActionButton> : null}
              {!repositoryReview && result.status === "succeeded" && decision === "admitted" && onClassificationNextAction ? <TerasActionButton disabled={runtime.pending} onClick={onClassificationNextAction}>Review activation</TerasActionButton> : null}
              {!runtime.error && !["succeeded", "cancelled", "rejected"].includes(result.status) && !["continue", "restore-dependency-and-retry", "review-and-merge", "submit-corrected-request"].includes(result.next_action) && result.status !== "review-required" ? <TerasActionButton emphasis="secondary" disabled={runtime.pending} onClick={()=>void runtime.read(requestId).catch(()=>undefined)}>Check request progress</TerasActionButton> : null}
              {result.review ? <TerasActionButton emphasis="secondary" onClick={()=>window.open(result.review?.url,"_blank","noopener,noreferrer")}>Open Review</TerasActionButton> : null}
              {!runtime.error && (["continue","restore-dependency-and-retry","review-and-merge"].includes(result.next_action) || result.status === "review-required") ? <TerasActionButton disabled={runtime.pending} onClick={()=>void runtime.continueRequest(requestId).catch(()=>undefined)}>{result.status === "review-required" ? "Check review" : repositoryReview ? result.next_action === "restore-dependency-and-retry" ? "Retry saved request" : "Apply saved decision" : "Continue"}</TerasActionButton> : null}
              {(result.status === "review-required" || result.cancel_allowed === true) ? <TerasActionButton emphasis="secondary" disabled={runtime.pending} onClick={()=>void runtime.cancel(requestId).catch(()=>undefined)}>Cancel Request</TerasActionButton> : null}
              {result.next_action === "submit-corrected-request" ? setupRequired && onReviewRepositorySetup
                ? <TerasActionButton disabled={runtime.pending} onClick={onReviewRepositorySetup}>Review repository setup</TerasActionButton>
                : <TerasActionButton disabled={runtime.pending} onClick={startCorrection}>{setupRequired ? "Return to onboarding details" : "Correct request"}</TerasActionButton> : null}
            </TerasActionRow>
          </> : runtime.pending ? <TerasLoadingState label="Reading original request…" skeleton="details" /> : <TerasEmptyState>No request outcome is available.</TerasEmptyState>}
        </TerasFieldStack>
      </TerasDialog>{closeGuard}
    </>;
    return <>
      <TerasModalShell busy={runtime.pending} busyLabel={checkingOriginal ? "Checking the original request…" : submissionUnconfirmed ? "Submitting onboarding decision…" : "Preparing current review…"} bodyLayout="scroll" height="content" width="standard" title={candidate.target.kind === "repo" ? "Review repository onboarding" : "Review workspace classification"} kicker={candidate.label} surfaceId="workspace-intake-classification" description={candidate.target.kind === "repo" ? "Review the repository and decide whether it needs setup or is ready for activation approval." : "Choose the classification and confirm this registration."} onClose={requestClose} footer={plainActions}>
        <TerasFieldStack spacing="loose">
          {preview ? <TerasContentTray kicker="Design preview" description="Sample review only. No canonical checks have run and submission is disabled. In live use, source setup, approval and activation are separate verified steps." /> : null}
          {runtime.error ? <TerasContentTray role="alert" kicker={submissionUnconfirmed ? "Outcome not confirmed" : "Review unavailable"} description={runtime.error.message}
            actions={!submissionAttempted ? <TerasActionButton emphasis="secondary" disabled={runtime.pending} onClick={() => void runtime.prepare(candidate, selectedCustody).catch(() => undefined)}>Retry review details</TerasActionButton> : undefined}/> : null}
          {runtime.pending && !runtime.preparation && !submissionAttempted ? <TerasLoadingState label="Loading current review…" skeleton="details" /> : null}
          {!repositoryReview ? <TerasContentTray kicker="Where this is saved" description="This classification and its metadata are recorded in the Workspace Governance Git repository and follow its visibility. Admitted items still need a separate activation review." /> : null}
          {decisionControls}
          {reviewContents}
          <TerasTechnicalDetails summary="Source details" items={[{label:"Target identity",value:`${candidate.target.kind}:${candidate.target.name}`},{label:"Source type code",value:reviewedCandidate.source.class},{label:"Source reference",value:reviewedCandidate.source.ref},{label:"Source digest",value:reviewedCandidate.source.digest},{label:"Authority revision",value:runtime.preparation?.authority_revision ?? "Not read"},...(repositoryReview && reviewedCandidate.requested_record.kind === "repo" ? [{label:"Repository category code",value:reviewedCandidate.requested_record.repo_class ?? "Not in scope"},{label:"Validation role code",value:reviewedCandidate.requested_record.validation_behavior?.wgcf_graph_role ?? "Not in scope"},{label:"Provider identity",value:reviewedCandidate.requested_record.provider_repository?.provider_repository_id ?? "Legacy source"}] : []),...reviewedCandidate.evidence_refs.map((value,index)=>({label:`Evidence ${index+1}`,value}))]}/>
        </TerasFieldStack>
      </TerasModalShell>{closeGuard}
    </>;
  }

  return (
    <>
    <TerasWizardModal
      busy={runtime.pending}
      busyLabel="Reading or submitting registration…"
      activeStepId={activeStep}
      description={singleReview ? "Review this registration and choose how it should enter the workspace." : "Classify the candidate against current Workspace Governance authority and follow the resulting review."}
      footer={
        <TerasWizardFooter
          apply={
            (activeStep === "review" || (singleReview && activeStep === "decision"))
              ? {
                  disabled: !reviewComplete || runtime.pending,
                  label: runtime.pending ? "Submitting..." : "Submit Classification",
                  onClick: () => void submit(),
                }
              : undefined
          }
          back={
            activeStep === "review"
              ? { disabled: runtime.pending, label: "Back", onClick: () => setActiveStep("decision") }
              : activeStep === "decision"
                ? { disabled: runtime.pending, label: onEditCandidate && !initialRequestId ? "Back to item details" : returnLabel,
                    onClick: onEditCandidate && !initialRequestId ? onEditCandidate : requestClose }
                : undefined
          }
          finish={
            activeStep === "result"
              ? { disabled: runtime.pending, label: returnLabel, onClick: requestClose }
              : undefined
          }
          next={
            activeStep === "decision" && !singleReview
              ? {
                  disabled: !decisionComplete || !runtime.preparation || runtime.pending || Boolean(repositoryCustody && !sourceCandidate),
                  label: "Review Classification",
                  onClick: () => setActiveStep("review"),
                }
              : undefined
          }
        />
      }
      kicker="Workspace Intake"
      onClose={requestClose}
      onStepSelect={(stepId) => {
        if (initialRequestId || runtime.pending) return;
        if (
          stepId === "decision" ||
          (stepId === "review" && decisionComplete) ||
          (stepId === "result" && result)
        ) {
          setActiveStep(stepId as IntakeStep);
        }
      }}
      statusLabel={result?.status ?? (runtime.preparation ? "Prepared" : "Unavailable")}
      statusTone={result ? resultTone(result) : runtime.preparation ? "info" : "warn"}
      steps={initialRequestId ? [{ id: "result", label: "Retained Request", stateLabel: result?.status ?? "Reading", tone: resultTone(result) }] : steps}
      subject={{
        detail: `${candidate.target.kind} / ${candidate.target.name}`,
        eyebrow: "Workspace Candidate",
        title: candidate.label,
      }}
      support={
        <WorkspaceIntakeSupport
          candidate={reviewedCandidate}
          error={runtime.error?.message}
          onCancel={() => void runtime.cancel(requestId).catch(() => undefined)}
          onContinue={() => void runtime.continueRequest(requestId).catch(() => undefined)}
          onStartCorrection={startCorrection}
          pending={runtime.pending}
          preparation={runtime.preparation}
          retained={Boolean(initialRequestId)}
          result={result}
        />
      }
      surfaceId="workspace-intake-classification"
      title={candidate.target.kind === "repo" ? "Review repository onboarding" : "Review workspace classification"}
    >
      {activeStep === "decision" && !singleReview ? (
        <TerasWizardPanel
          description="Choose the workspace classification for this exact source candidate."
          kicker="Classification"
          title={singleReview ? "Registration review" : "Intake Decision"}
        >
          {decisionControls}
          {!singleReview ? <TerasContentTray description={candidate.requested_record.notes} kicker="Source Context" /> : null}
        </TerasWizardPanel>
      ) : null}
      {activeStep === "review" || (singleReview && activeStep === "decision") ? (
        <TerasWizardPanel
          description={singleReview ? "Check the item details, choose its classification and confirm to submit." : "Confirm the reviewed candidate and exact canonical state before OOS accepts the command."}
          kicker="Authority Review"
          title={singleReview ? "Registration review" : "Review Classification"}
        >
          {singleReview ? decisionControls : null}
          {reviewContents}

        </TerasWizardPanel>
      ) : null}
      {activeStep === "result" ? (
        <WorkspaceIntakeResultPanel result={result} error={runtime.error?.message} />
      ) : null}
    </TerasWizardModal>
    <TerasDraftCloseGuardDialog open={closeGuardOpen} kicker="Unsaved classification"
      title="Discard Classification Draft?" description="Your candidate and classification choices have not been submitted."
      leaveLabel="Discard Draft" onKeepEditing={() => setCloseGuardOpen(false)} onLeave={onClose} />
    </>
  );
}

function WorkspaceIntakeSupport({
  candidate,
  error,
  onCancel,
  onContinue,
  onStartCorrection,
  pending,
  preparation,
  result,
  retained = false,
}: {
  candidate: WorkspaceIntakeCandidate;
  error?: string;
  onCancel: () => void;
  onContinue: () => void;
  onStartCorrection: () => void;
  pending: boolean;
  preparation: ReturnType<typeof useWorkspaceIntakeLiveRuntime>["preparation"];
  result: WorkspaceIntakeResult | null;
  retained?: boolean;
}) {
  return (
    <>
      <TerasWizardPanel
        description="Source evidence and current canonical binding used for this classification."
        fit="content"
        kicker="Candidate Evidence"
        title={retained ? "Original request source" : preparation ? "Source prepared" : "Source unavailable"}
        tone={retained || preparation ? "info" : "warn"}
        treatment="rail"
      >
        <TerasMetadataList columns={1} items={[
          { label: "Source", value: candidate.source.class === "direct" ? "Operator registration" : candidate.source.class === "delivery" ? "Delivery closeout" : candidate.source.class === "prototype" ? "Prototype handoff" : "Repository custody" },
          { label: "Attached references", value: String(candidate.evidence_refs.length) },
          { label: "Source authority", value: preparation ? "Current source checked" : retained ? "Recorded original request" : "Not yet read" },
        ]} />
        <TerasTechnicalDetails summary="Source details" items={[
          { label: "Source reference", value: candidate.source.ref },
          { label: "Source digest", value: candidate.source.digest },
          ...(preparation?.source_candidate ? [{ label: "Candidate digest", value: preparation.source_candidate.candidate_digest }] : []),
          { label: "Authority revision", value: preparation?.authority_revision ?? "Not read" },
          ...candidate.evidence_refs.map((value, index) => ({ label: `Evidence ${index + 1}`, value })),
        ]} />
      </TerasWizardPanel>
      {result ? (
        <>
        {result.readiness_findings?.length ? <TerasWizardPanel fit="content" kicker="Readiness findings"
          title="Classification requires correction" description="Findings for this exact request. Follow the recorded next action before preparing another decision."
          tone="danger" treatment="rail">
          <TerasList frame="contained">
            {result.readiness_findings.map((finding, index) => <TerasSignalItem key={`${finding.code}:${index}`}
              label={finding.code} title={finding.message} detail={finding.next_action.replaceAll("-", " ")} tone="danger" />)}
          </TerasList>
        </TerasWizardPanel> : null}
        <TerasWizardPanel
          actions={
            result.next_action === "continue" ||
            result.next_action === "restore-dependency-and-retry"
              ? (
                  <TerasActionRow>
                    <TerasActionButton disabled={pending} onClick={onContinue}>Continue</TerasActionButton>
                    {result.cancel_allowed === true ? <TerasActionButton emphasis="secondary" disabled={pending} onClick={onCancel}>Cancel Request</TerasActionButton> : null}
                  </TerasActionRow>
                )
              : result.next_action === "review-and-merge" && result.review ? (
                  <TerasActionButton
                    onClick={() => window.open(result.review?.url, "_blank", "noopener,noreferrer")}
                  >
                    Open Review
                  </TerasActionButton>
                ) : result.next_action === "submit-corrected-request" ? (
                  <TerasActionButton onClick={onStartCorrection}>
                    {retained ? "Prepare a reviewed correction" : "Correct Request"}
                  </TerasActionButton>
                ) : undefined
          }
          description={result.authority_kind === "internal-instance-record" ? "Registration completes after its record and receipt are confirmed in this installation." : "OOS owns durable progress. Canonical mutation is true only after reviewed merge and readback."}
          fit="content"
          kicker="Current Move"
          title={result.next_action.replaceAll("-", " ")}
          tone={resultTone(result)}
          treatment="rail"
        >
          {result.status === "review-required" ? (
            <TerasContentTray
              actions={
                <TerasActionRow spacing="tight">
                  <TerasActionButton disabled={pending} onClick={onContinue}>
                    Check Review
                  </TerasActionButton>
                  <TerasActionButton emphasis="secondary" disabled={pending} onClick={onCancel}>
                    Cancel Request
                  </TerasActionButton>
                </TerasActionRow>
              }
              description="Merge remains a human provider action. Cancel only the unmerged request."
              kicker="Review Boundary"
            />
          ) : null}
        </TerasWizardPanel>
        </>
      ) : null}
      {error ? (
        <TerasWizardPanel
          description="The current request state is preserved for inspection or retry."
          fit="content"
          kicker="Workflow response"
          title="Request needs attention"
          tone="danger"
          treatment="rail"
        >
          <TerasEmptyState>{error}</TerasEmptyState>
        </TerasWizardPanel>
      ) : null}
    </>
  );
}

function WorkspaceIntakeResultPanel({
  error,
  result,
}: {
  error?: string;
  result: WorkspaceIntakeResult | null;
}) {
  return (
    <TerasWizardPanel
      description="Inspect durable progress, review evidence, and the canonical completion receipt when available."
      kicker="Workflow Result"
      title={
        result?.status === "succeeded"
          ? "Classification Complete"
          : result
            ? "Workflow Progress"
            : "Result Unavailable"
      }
    >
      {result ? (
        <>
          <TerasMetadataList
            items={[
              { label: "Status", value: result.status },
              { label: "Request", value: result.request_id },
              { label: "Revision", value: String(result.revision) },
              { label: "Canonical Mutation", value: result.canonical_mutation ? "Proven" : "Not claimed" },
              { label: "Receipt", value: receiptReference(result) ?? "Pending" },
            ]}
          />
          <TerasList frame="contained" scrollHeight="short">
            {result.history.map((event) => (
              <TerasSignalItem
                detail={event.at}
                key={event.sequence}
                label={`Event ${event.sequence}`}
                title={event.status.replaceAll("-", " ")}
                tone={event.status === "succeeded" ? "ok" : "info"}
              />
            ))}
          </TerasList>
        </>
      ) : (
        <TerasEmptyState>{error ?? "No Workspace Intake result is available."}</TerasEmptyState>
      )}
    </TerasWizardPanel>
  );
}

function createRequestId() {
  return `workspace-intake-request:console-${crypto.randomUUID()}`;
}

function resultTone(result: WorkspaceIntakeResult | null) {
  if (!result) return "muted" as const;
  if (result.status === "succeeded") return "ok" as const;
  if (result.status === "rejected") return "danger" as const;
  if (result.status === "requires-action") return "warn" as const;
  return "info" as const;
}

function receiptReference(result: WorkspaceIntakeResult) {
  const receipt = result.receipt;
  return receipt?.artifact_type === "instance-operational-record-receipt" ? receipt.receipt_digest : receipt?.receipt_id;
}
