"use client";

import { useRef, useState } from "react";

import {
  TerasActionButton,
  TerasContentTray,
  TerasChoiceGroup,
  TerasDialogMetadata,
  TerasDraftCloseGuardDialog,
  TerasNoteField,
  TerasSelectableRow,
  TerasTechnicalDetails,
  TerasTrayStack,
  TerasWizardFooter,
  TerasWizardModal,
  TerasWizardPanel,
  type TerasChoiceOption,
} from "@/teras";

import type { RepositoryCustodyWorkflowResult } from "../../../live-runtime/repository-custody-live-types.ts";
import type {
  RepositoryLifecycleBlockerDecision,
  RepositoryLifecycleCommandIntent,
  RepositoryLifecycleLiveSnapshot,
  RepositoryLifecycleWorkflowResult,
} from "../../../live-runtime/repository-lifecycle-live-types.ts";
import type { RepositoryLifecycleClientError } from "../../../live-runtime/use-repository-lifecycle-live-runtime.ts";
import { repositoryProviderObservation } from "../../../live-runtime/repository-provider-observation.ts";
import type { RepositoryProviderObservationSnapshot } from "../../../live-runtime/use-repository-provider-observations.ts";
import type { RepositoryWorkspaceRecord } from "../../../read-model/repository-workspace-read-model.ts";
import {
  repositoryLifecycleActionLabels,
  repositoryLifecycleActionDescriptions,
  repositoryLifecycleExecutionAvailable,
  repositoryLifecycleResultTone,
  repositoryLifecycleSteps,
  type RepositoryLifecycleStep,
} from "./repository-lifecycle-view-model.ts";

type GitHubAction = "archive-provider" | "unarchive-provider";
type LifecycleChoice = GitHubAction | "retire" | "restore" | "unselected";

export function RepositoryLifecycleDialog({
  custodyResult,
  error,
  executionAvailable,
  onClose,
  onExecute,
  onOpenHistory,
  onOpenRegistryLifecycle,
  onReadOriginal,
  originalChecked,
  originalRequest,
  pending,
  providerRead,
  readingState,
  repository,
  result,
  snapshot,
  workspaceStateCurrent,
}: {
  custodyResult?: RepositoryCustodyWorkflowResult;
  error?: RepositoryLifecycleClientError;
  executionAvailable: boolean;
  onClose: () => void;
  onExecute: (intent: RepositoryLifecycleCommandIntent) => Promise<void>;
  onOpenHistory: (repository: RepositoryWorkspaceRecord) => void;
  onOpenRegistryLifecycle?: (repository: RepositoryWorkspaceRecord, action: "retire" | "restore") => void;
  onReadOriginal: (intent: RepositoryLifecycleCommandIntent) => Promise<RepositoryLifecycleWorkflowResult>;
  originalChecked: boolean;
  originalRequest?: RepositoryLifecycleCommandIntent;
  pending: boolean;
  providerRead?: RepositoryProviderObservationSnapshot;
  readingState: boolean;
  repository: RepositoryWorkspaceRecord | null;
  result?: RepositoryLifecycleWorkflowResult;
  snapshot?: RepositoryLifecycleLiveSnapshot;
  workspaceStateCurrent: boolean;
}) {
  const [activeStep, setActiveStep] = useState<RepositoryLifecycleStep>(originalRequest ? "result" : "action");
  const [choice, setChoice] = useState<LifecycleChoice>("unselected");
  const [approvalNote, setApprovalNote] = useState("");
  const [blockerDecision, setBlockerDecision] = useState<RepositoryLifecycleBlockerDecision | "none">("none");
  const [impactJustification, setImpactJustification] = useState("");
  const [confirmedReview, setConfirmedReview] = useState<string | null>(null);
  const [leaveTarget, setLeaveTarget] = useState<"close" | "history" | "registry" | null>(null);
  const [pendingAction, setPendingAction] = useState<"read" | GitHubAction | null>(null);
  const running = useRef(false);

  if (!repository?.providerIdentity) return null;

  const identity = repository.providerIdentity;
  const observation = repositoryProviderObservation(repository, snapshot, error?.message, readingState, providerRead);
  const providerState = observation.current ? providerRead?.readback?.provider_lifecycle_state : undefined;
  const registration = workspaceStateCurrent ? repository.workspaceRegistration : undefined;
  const registryPosture = registration?.posture;
  const providerExecution = !readingState && repositoryLifecycleExecutionAvailable(repository, snapshot, custodyResult, executionAvailable, Boolean(error));
  const audit = snapshot?.status === "current" ? observation.audit : null;
  const providerReason = !providerState
    ? (providerRead?.loading ? "Checking GitHub status." : "Check the current repository status on GitHub before choosing an action.")
    : registryPosture !== "active"
      ? "An active Workspace Registry record is required for this action."
      : !providerExecution
        ? error?.message ?? "The connection cannot verify permission to change this repository on GitHub."
        : undefined;
  const registryReason = !registration ? "The exact Workspace Registry record could not be confirmed."
    : !onOpenRegistryLifecycle ? "Workspace Registry is unavailable from this view." : undefined;
  const option = (id: LifecycleChoice, label: string, tone: TerasChoiceOption<LifecycleChoice>["tone"], disabledReason?: string) =>
    ({ id, label, tone, disabled: Boolean(disabledReason), disabledReason });
  const githubOptions = [
    option("archive-provider", "Archive on GitHub", "warn", providerReason ?? (providerState === "archived" ? "Already archived on GitHub." : undefined)),
    option("unarchive-provider", "Unarchive on GitHub", "info", providerReason ?? (providerState === "active" ? "Already writable on GitHub." : undefined)),
  ];
  const workspaceOptions = [
    option("retire", "Retire workspace registration", "warn", registryReason ?? (registryPosture !== "active" ? "Only an active registration can be retired here." : undefined)),
    option("restore", "Restore workspace registration", "info", registryReason ?? (registryPosture !== "retired" ? "Only a retired registration can be restored." : undefined)),
  ];
  function selectChoice(next: LifecycleChoice) {
    setConfirmedReview(null);
    setChoice(next);
  }
  const action = choice === "archive-provider" || choice === "unarchive-provider" ? choice : null;
  const registryAction = choice === "retire" || choice === "restore" ? choice : null;
  const actionAvailable = [...githubOptions, ...workspaceOptions].some(item => item.id === choice && !item.disabled);
  const dirty = activeStep !== "result" && Boolean(approvalNote || impactJustification || confirmedReview || blockerDecision !== "none");
  const findings = audit?.impact_summary.blocking_finding_count ?? 0;
  const reviewKey = JSON.stringify({
    action, approvalNote, blockerDecision, impactJustification, providerState, registryPosture,
    registryRecord: registration?.id, lifecycleVersion: audit?.current_state,
    impact: audit?.impact_summary, custodyRequest: custodyResult?.request.request_id,
  });
  const confirmed = confirmedReview === reviewKey;
  const inProgress = pending || pendingAction !== null;
  const canApply = actionAvailable && confirmed && approvalNote.trim().length >= 12 &&
    (findings === 0 || blockerDecision !== "none" && impactJustification.trim().length >= 12);
  const displayedResult = activeStep === "result" ? result : undefined;
  const recoveryRequired = Boolean(originalRequest);
  const canRetry = Boolean(originalChecked && displayedResult?.retryable && displayedResult.next_action === "retry");
  const operation = pendingAction === "read" ? "Checking original action…"
    : pendingAction === "archive-provider" ? "Archiving on GitHub…"
    : pendingAction === "unarchive-provider" ? "Unarchiving on GitHub…" : undefined;
  const facts = [
    { label: "GitHub repository", value: `${identity.owner}/${identity.name}` },
    { label: "GitHub status", value: observation.label },
    { label: "Workspace registration", value: registryPosture === "active" ? "Active"
      : registryPosture === "retired" ? "Retired" : registryPosture === "suspended" ? "Suspended" : "Not verified" },
  ];

  function requestLeave(target: "close" | "history" | "registry") {
    if (inProgress || running.current) return;
    if (dirty) setLeaveTarget(target);
    else leave(target);
  }

  function leave(target: "close" | "history" | "registry") {
    if (target === "history" && repository) onOpenHistory(repository);
    else if (target === "registry" && registryAction && repository && actionAvailable) onOpenRegistryLifecycle?.(repository, registryAction);
    else onClose();
  }

  async function submit(intent: RepositoryLifecycleCommandIntent) {
    if (running.current) return;
    running.current = true;
    setPendingAction(intent.action === "archive-provider" ? "archive-provider" : "unarchive-provider");
    setActiveStep("result");
    try { await onExecute(intent); }
    catch { /* The exact submitted request stays available for recovery. */ }
    finally { running.current = false; setPendingAction(null); }
  }

  async function checkOriginal() {
    if (!originalRequest || running.current) return;
    running.current = true;
    setPendingAction("read");
    try { await onReadOriginal(originalRequest); }
    catch { /* The status check can be repeated for the same request. */ }
    finally { running.current = false; setPendingAction(null); }
  }

  function applyAction() {
    if (!action || !canApply || inProgress || !repository) return;
    void submit({
      action,
      approvalNote,
      impact: { blockerDecision: blockerDecision === "none" ? null : blockerDecision, justification: impactJustification },
      provider: identity.provider,
      providerRepositoryId: identity.repositoryId,
      repositoryOwner: identity.owner,
      repositoryId: repository.id,
      requestedAt: new Date().toISOString(),
      requestId: `repository-lifecycle-request:console-${crypto.randomUUID()}`,
      sourceCustodyRequestId: custodyResult?.request.request_id ?? null,
      sourceOwnerAcceptanceNote: "",
      targetOwnerAcceptanceNote: "",
      targetWorkspaceOwnerRef: "",
    });
  }

  const resultTitle = inProgress ? operation : recoveryRequired ? "Action status needs checking"
    : displayedResult?.status === "succeeded" ? "Change confirmed on GitHub" : "Action result";
  const resultDescription = recoveryRequired
    ? "Check the original action before starting another change. You can return to this request from the same repository."
    : displayedResult?.status === "succeeded" ? "The service verified the outcome on the original repository."
      : displayedResult?.failure?.message ?? "Read the recorded result for this action.";
  const confirmation = activeStep === "result" ? resultTitle
    : confirmed ? "Reviewed and confirmed" : activeStep === "review" ? "Confirmation required" : "Choose a lifecycle action";

  return (
    <>
      <TerasWizardModal
        activeStepId={activeStep}
        busy={inProgress}
        busyLabel={operation}
        description="Manage whether the repository is writable on GitHub or registered in this workspace."
        footer={<TerasWizardFooter
          apply={activeStep === "review" && action ? {
            label: repositoryLifecycleActionLabels[action], disabled: !canApply || inProgress,
            onClick: applyAction, tone: action === "archive-provider" ? "danger" : "accent",
          } : undefined}
          back={{
            emphasis: "secondary",
            disabled: inProgress,
            label: activeStep === "review" ? "Back" : "Back to register",
            onClick: activeStep === "review" ? () => setActiveStep("action") : () => requestLeave("close"),
          }}
          next={activeStep === "action" ? {
            label: registryAction ? "Review in Workspace Registry" : "Review action",
            disabled: !actionAvailable || inProgress,
            onClick: () => {
              if (registryAction) requestLeave("registry");
              else setActiveStep("review");
            },
          } : undefined}
        />}
        kicker="Repository Lifecycle"
        onClose={() => requestLeave("close")}
        onStepSelect={step => {
          if (inProgress || activeStep === "result") return;
          if (step === "action" || step === "review" && action && actionAvailable) setActiveStep(step);
        }}
        statusLabel={inProgress ? operation : displayedResult?.status === "succeeded" ? "Recorded"
          : recoveryRequired ? "Check action status" : readingState || providerRead?.loading ? "Checking status"
            : error ? "Read unavailable" : "Review repository status"}
        statusTone={displayedResult ? repositoryLifecycleResultTone(displayedResult) : error ? "warn" : "info"}
        steps={repositoryLifecycleSteps(activeStep, Boolean(action && actionAvailable), displayedResult)}
        subject={{ detail: `${identity.owner}/${identity.name}`, eyebrow: "Selected repository", title: repository.name }}
        support={<TerasWizardPanel
          title={confirmation ?? "Checking action"}
          kicker="Confirmation"
          description={activeStep === "review" && !actionAvailable ? providerReason ?? "The current state changed. Go back and check the available actions."
            : activeStep === "review" && !canApply ? "Add a reason and confirm the current facts to apply this change."
              : "The current statuses come from GitHub and Workspace Registry."}
          tone={displayedResult?.status === "succeeded" ? "ok" : "info"}
          treatment="state"
          fit="fill"
        >
          <TerasDialogMetadata ariaLabel="Current repository state" items={facts} />
        </TerasWizardPanel>}
        surfaceId="repository-lifecycle"
        title="Repository Lifecycle"
      >
        {activeStep === "action" ? (
          <TerasWizardPanel kicker="Lifecycle action" title="Choose where to make a change" description="GitHub and Workspace Registry have separate actions.">
            <TerasTrayStack spacing="loose">
              <TerasChoiceGroup ariaLabel="On GitHub" frame="tray" label="On GitHub"
                onSelect={selectChoice} options={githubOptions} selectedId={choice} />
              <TerasContentTray description={providerReason ?? (providerState === "archived"
                ? "This repository is already archived. Unarchive allows edits again and keeps its workspace registration."
                : "This repository is currently active. Archive makes it read-only on GitHub and keeps its workspace registration.")} />
              <TerasChoiceGroup ariaLabel="In this workspace" frame="tray" label="In this workspace"
                onSelect={selectChoice} options={workspaceOptions} selectedId={choice} />
              <TerasContentTray description={registryReason ?? (registryPosture === "retired"
                ? "This registration is already retired. Restore returns it to active use in Workspace Registry."
                : registryPosture === "active" ? "This registration is active. Retire removes it from workspace use and keeps the GitHub repository."
                  : "This registration is suspended. Review it in Workspace Registry before changing its status.")} />
            </TerasTrayStack>
          </TerasWizardPanel>
        ) : activeStep === "review" && action ? (
          <TerasWizardPanel kicker="Review" title={repositoryLifecycleActionLabels[action]} description={repositoryLifecycleActionDescriptions[action]}>
            <TerasTrayStack spacing="loose">
              <TerasDialogMetadata ariaLabel="Action details" items={[...facts, {label: "Effect", value: action === "archive-provider" ? "Read-only on GitHub" : "Writable on GitHub"}]} />
              {findings > 0 ? <>
                <TerasContentTray kicker="Impact check" description={`The last impact check found ${findings} blocker${findings === 1 ? "" : "s"}. Review the blockers in History before choosing how to handle them.`} />
                <TerasChoiceGroup ariaLabel="Impact disposition" frame="tray" label="How will you handle the blockers?"
                  onSelect={value => { setConfirmedReview(null); setBlockerDecision(value); }} options={[
                    { id: "remove", label: "Remove blocker", tone: "warn" },
                    { id: "workaround", label: "Use workaround", tone: "warn" },
                    { id: "accept-risk", label: "Accept risk", tone: "danger" },
                    { id: "defer", label: "Defer action", tone: "muted" },
                  ]} selectedId={blockerDecision} />
                {blockerDecision !== "none" ? <TerasNoteField density="compact" label="Impact justification" minimumHeight="short"
                  onValueChange={value => { setConfirmedReview(null); setImpactJustification(value); }} value={impactJustification} /> : null}
              </> : <TerasContentTray kicker="Impact check" description={audit?.impact_summary.latest_assessment_ref
                ? "The last check found no blockers. The Console checks again when you submit."
                : "The impact on dependent work is unknown. The Console checks it before applying the change."} />}
              <TerasNoteField density="compact" label="Approval note" minimumHeight="short"
                placeholder="Describe why this change is appropriate (at least 12 characters)." onValueChange={value => { setConfirmedReview(null); setApprovalNote(value); }} value={approvalNote} />
              <TerasSelectableRow ariaLabel="Confirm repository lifecycle action" disabled={!actionAvailable}
                detail="Confirm again if the reviewed facts or your draft change."
                label={`I confirm: ${repositoryLifecycleActionLabels[action]}`}
                onSelect={() => setConfirmedReview(confirmed ? null : reviewKey)}
                selected={confirmed} status={confirmed ? "confirmed" : "required"} tone={confirmed ? "ok" : "warn"} />
              {confirmedReview && !confirmed ? <TerasContentTray description="The plan or current facts changed. Review and confirm again." kicker="Review again" /> : null}
              <TerasTechnicalDetails summary="Technical details" items={[
                { label: "Workspace Registry record", value: registration?.id ?? "Unverified" },
                { label: "GitHub repository ID", value: identity.repositoryId },
              ]} />
            </TerasTrayStack>
          </TerasWizardPanel>
        ) : (
          <TerasWizardPanel kicker="Result" title={resultTitle} description={resultDescription}
            tone={displayedResult ? repositoryLifecycleResultTone(displayedResult) : "info"} treatment="state">
            <TerasTrayStack spacing="loose">
              {displayedResult && recoveryRequired && displayedResult.failure?.message ? <TerasContentTray kicker="Recorded result" description={displayedResult.failure.message} /> : null}
              {error ? <TerasContentTray kicker="Status unavailable" description={error.message} /> : null}
              {originalRequest ? <TerasActionButton disabled={inProgress} onClick={() => void checkOriginal()}>Check action status</TerasActionButton> : null}
              {originalRequest && canRetry ? (
                <TerasActionButton disabled={inProgress} emphasis="secondary" onClick={() => void submit(originalRequest)}>Retry original action</TerasActionButton>
              ) : null}
              <TerasActionButton disabled={inProgress} emphasis="secondary" onClick={() => requestLeave("history")}>View History</TerasActionButton>
              {originalRequest || displayedResult ? <TerasTechnicalDetails summary="Technical details" items={[
                { label: "Original request", value: originalRequest?.requestId ?? displayedResult?.request.request_id ?? "" },
                ...(displayedResult?.receipt_ref ? [{ label: "Receipt", value: displayedResult.receipt_ref.uri }] : []),
              ]} /> : null}
            </TerasTrayStack>
          </TerasWizardPanel>
        )}
      </TerasWizardModal>
      <TerasDraftCloseGuardDialog open={leaveTarget !== null}
        title="Discard lifecycle draft?" kicker="Unsent changes"
        description="Keep editing to preserve the approval note and impact response."
        leaveLabel="Discard draft" onKeepEditing={() => setLeaveTarget(null)}
        onLeave={() => { if (leaveTarget) leave(leaveTarget); }} />
    </>
  );
}
