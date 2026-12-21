"use client";

import { useRef, useState } from "react";

import {
  TerasActionButton,
  TerasLoadingState,
  TerasContentTray,
  TerasChoiceGroup,
  TerasDialogMetadata,
  TerasDraftCloseGuardDialog,
  TerasNoteField,
  TerasSelectableRow,
  TerasTechnicalDetails,
  TerasDialog,
  TerasFieldStack,
  type TerasChoiceOption,
} from "@/teras";

import { verifyRepositoryLifecycleReview } from "../../../live-runtime/repository-lifecycle-review.ts";
import type { RepositoryCustodyWorkflowResult } from "../../../live-runtime/repository-custody-live-types.ts";
import type {
  RepositoryLifecycleBlockerDecision,
  RepositoryLifecycleCommandIntent,
  RepositoryLifecycleLiveSnapshot,
  RepositoryLifecycleReview,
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
  type RepositoryLifecycleStep,
} from "./repository-lifecycle-view-model.ts";

type GitHubAction = "archive-provider" | "unarchive-provider";
type LifecycleChoice = GitHubAction | "retire" | "restore" | "unselected";

export function RepositoryLifecycleDialog({
  checkingAccess,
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
  checkingAccess: boolean;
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
  const [review, setReview] = useState<RepositoryLifecycleReview>();
  const [checking, setChecking] = useState(false);
  const [checkFailed, setCheckFailed] = useState(false);

  if (!repository?.providerIdentity) return null;

  const identity = repository.providerIdentity;
  const observation = repositoryProviderObservation(repository, snapshot, error?.message, readingState, providerRead);
  const providerState = observation.current ? providerRead?.readback?.provider_lifecycle_state : undefined;
  const registration = workspaceStateCurrent ? repository.workspaceRegistration : undefined;
  const registryPosture = registration?.posture;
  const providerExecution = !checkingAccess && !readingState && repositoryLifecycleExecutionAvailable(repository, snapshot, custodyResult, executionAvailable, Boolean(error));
  const audit = snapshot?.status === "current" ? observation.audit : null;
  const lastChange = audit?.history.slice().reverse().find(item =>
    item.outcome === "succeeded" && ["archive-provider", "unarchive-provider"].includes(item.action));
  const providerReason = !providerState
    ? (providerRead?.loading ? "Checking GitHub status." : "Check the current repository status on GitHub before choosing an action.")
    : registryPosture !== "active"
      ? "An active Workspace Registry record is required for this action."
      : !executionAvailable ? "Archive access is not set up for this repository. Connect the GitHub App for this repository first."
      : !providerExecution ? "Repository history and ownership must be verified before changing GitHub."
      : providerState === "archived" && lastChange?.action !== "archive-provider"
        ? "Only an archive recorded by this Console can be reversed here." : undefined;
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
    if (next !== choice && (next === "archive-provider" || next === "unarchive-provider")) {
      setReview(undefined);
    }
    setChoice(next);
  }
  const action = choice === "archive-provider" || choice === "unarchive-provider" ? choice : null;
  const registryAction = choice === "retire" || choice === "restore" ? choice : null;
  const actionAvailable = [...githubOptions, ...workspaceOptions].some(item => item.id === choice && !item.disabled);
  const dirty = activeStep !== "result" && Boolean(approvalNote || impactJustification || confirmedReview || blockerDecision !== "none");
  const findings = review?.blocking_finding_count;
  const reviewMatches = review && review.action === action && review.repository_id === identity.repositoryId &&
    review.full_name.toLowerCase() === (identity.owner + "/" + identity.name).toLowerCase();
  const reviewKey = JSON.stringify({
    action, approvalNote, blockerDecision, impactJustification, providerState, registryPosture,
    registryRecord: registration?.id, lifecycleVersion: audit?.current_state,
    review, custodyRequest: custodyResult?.request.request_id,
  });
  const confirmed = confirmedReview === reviewKey;
  const inProgress = checking || pending || pendingAction !== null;
  const canApply = actionAvailable && confirmed && reviewMatches && approvalNote.trim().length >= 12 &&
    (findings === 0 || blockerDecision !== "none" && impactJustification.trim().length >= 12);
  const displayedResult = activeStep === "result" ? result : undefined;
  const recoveryRequired = Boolean(originalRequest);
  const canRetry = Boolean(originalChecked && (displayedResult?.status === "applying" ||
    displayedResult?.retryable && displayedResult.next_action === "retry"));
  const operation = checking ? "Checking GitHub and workspace dependencies…" : pendingAction === "read" ? "Checking original action…"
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

  async function checkAction() {
    if (running.current || !action || !actionAvailable) return;
    running.current = true;
    setChecking(true);
    setCheckFailed(false);
    setConfirmedReview(null);
    setActiveStep("review");
    try {
      const response = await fetch("/api/repositories/lifecycle/reviews/" + identity.repositoryId + "/" + action,
        {cache: "no-store", signal: AbortSignal.timeout(15000)});
      if (!response.ok) throw new Error();
      const next = verifyRepositoryLifecycleReview(await response.json(), identity.repositoryId, action);
      if (next.full_name.toLowerCase() !== (identity.owner + "/" + identity.name).toLowerCase()) throw new Error();
      if (next.impact_assessment_ref.digest !== review?.impact_assessment_ref.digest) {
        setBlockerDecision("none");
        setImpactJustification("");
      }
      setReview(next);
    } catch {
      setReview(undefined);
      setCheckFailed(true);
    } finally {
      running.current = false;
      setChecking(false);
    }
  }

  function applyAction() {
    if (!action || !review || !canApply || inProgress || !repository) return;
    void submit({
      action,
      approvalNote,
      review,
      impact: { blockerDecision: blockerDecision === "none" ? null : blockerDecision, justification: impactJustification },
      provider: identity.provider,
      providerRepositoryId: identity.repositoryId,
      repositoryOwner: identity.owner,
      repositoryId: repository.id,
      requestedAt: new Date().toISOString(),
      requestId: `repository-lifecycle-request:console-${crypto.randomUUID()}`,
      sourceCustodyRequestId: custodyResult?.request.request_id ?? null,
    });
  }

  const resultTitle = displayedResult?.decision.outcome === "requires-action" ? "No GitHub change applied"
    : recoveryRequired ? "Action status needs checking"
    : displayedResult?.status === "succeeded" ? "Change confirmed on GitHub"
    : error && !displayedResult ? "Action not accepted" : "Action result";
  const resultDescription = displayedResult?.decision.outcome === "requires-action" && blockerDecision === "defer"
    ? "The change was deferred. Review the workspace dependencies before starting a new action."
    : recoveryRequired
    ? "Check the original action before starting another change. You can return to this request from the same repository."
    : displayedResult?.status === "succeeded" ? "The service verified the outcome on the original repository."
      : displayedResult?.failure?.message ?? error?.message ?? "Read the recorded result for this action.";
  const choosing = activeStep === "action";
  const reviewing = activeStep === "review";
  const loading = checkingAccess || providerRead?.loading || readingState;
  const noteHelp = (value: string) => (
    <span role="status">{value.trim().length < 12 ? "At least 12 characters. " : ""}
      {value.length} / 1,000 ({1000 - value.length} remaining)</span>
  );
  return (
    <>
      <TerasDialog open width="standard" height="content" contentOverflow="auto"
        kicker={choosing ? "Repository" : reviewing ? "Review change" : "Result"}
        title="Repository Lifecycle"
        description={choosing ? "Choose whether to change GitHub access or workspace registration."
          : reviewing && action ? repositoryLifecycleActionDescriptions[action] : undefined}
        busy={inProgress} busyLabel={operation} closeDisabled={inProgress} onClose={() => requestLeave("close")}
        actions={<>
          <TerasActionButton emphasis="secondary" disabled={inProgress}
            onClick={() => {
              if (!reviewing) return requestLeave("close");
              setConfirmedReview(null);
              setActiveStep("action");
            }}>{reviewing ? "Back" : "Back to register"}</TerasActionButton>
          {choosing ? (
            <TerasActionButton disabled={!actionAvailable || inProgress}
              onClick={() => registryAction ? requestLeave("registry") : void checkAction()}>
              {registryAction ? "Review in Workspace Registry" : "Review action"}
            </TerasActionButton>
          ) : reviewing && action ? (
            checkFailed ? <TerasActionButton disabled={!actionAvailable || inProgress} onClick={() => void checkAction()}>Retry check</TerasActionButton>
            : <TerasActionButton disabled={!canApply || inProgress} tone={action === "archive-provider" ? "danger" : "accent"}
                onClick={applyAction}>{blockerDecision === "defer" ? "Record deferral" : repositoryLifecycleActionLabels[action]}</TerasActionButton>
          ) : <>
            <TerasActionButton disabled={inProgress} emphasis="secondary" onClick={() => requestLeave("history")}>View History</TerasActionButton>
            {originalRequest ? <TerasActionButton disabled={inProgress} onClick={() => void checkOriginal()}>Check action status</TerasActionButton> : null}
            {originalRequest && canRetry ? <TerasActionButton disabled={inProgress} onClick={() => void submit({...originalRequest, retryOriginal: true})}>Retry original action</TerasActionButton> : null}
          </>}
        </>}>
        <TerasFieldStack spacing="loose">
          {choosing || reviewing ? <TerasDialogMetadata ariaLabel="Current repository state" items={facts} /> : null}
          {choosing ? <>
            <TerasChoiceGroup ariaLabel="On GitHub" frame="tray" label="On GitHub"
              onSelect={selectChoice} options={githubOptions} selectedId={choice} />
            {loading ? <TerasLoadingState compact label="Checking GitHub access and status…" /> :
              <TerasContentTray description={providerReason ?? (providerState === "archived"
                ? "Unarchive to allow edits on GitHub. Workspace registration stays active."
                : "Archiving makes the repository read-only. It stays registered here.")} />}
            <TerasChoiceGroup ariaLabel="In this workspace" frame="tray" label="In this workspace"
              onSelect={selectChoice} options={workspaceOptions} selectedId={choice} />
            <TerasContentTray description={registryReason ?? (registryPosture === "retired"
              ? "Restore this registration in Workspace Registry to resume workspace use."
              : registryPosture === "active" ? "Retire this registration in Workspace Registry to stop workspace use. GitHub stays unchanged."
                : "Review this suspended registration in Workspace Registry.")} />
          </> : reviewing && action ? (
            checking ? null : checkFailed || !reviewMatches || !actionAvailable ?
              <TerasContentTray role="alert" title="Review unavailable" description={providerReason ??
                "GitHub or the workspace dependencies could not be verified. No change was submitted."} />
            : <>
              <TerasContentTray kicker="Workspace dependencies"
                description={findings ? "Archiving affects " + findings + (findings === 1 ? " linked record." : " linked records.") +
                  " Repositories: " + review.consumers.repos + " · Products: " + review.consumers.products + " · Components: " + review.consumers.components
                  : review.finding_count ? "Restoring write access leaves all linked registrations unchanged."
                  : "No links to this repository were found in the workspace inventory."} />
              <TerasTechnicalDetails summary="Technical details" items={[
                { label: "Workspace Registry record", value: registration?.id ?? "Unverified" },
                { label: "GitHub repository ID", value: identity.repositoryId },
              ]} />
              {findings ? <>
                <TerasChoiceGroup ariaLabel="Impact disposition" frame="tray" label="How will you handle the blockers?"
                  onSelect={value => { setConfirmedReview(null); setBlockerDecision(value); }} options={[
                    { id: "remove", label: "Remove blocker", tone: "warn" },
                    { id: "workaround", label: "Use workaround", tone: "warn" },
                    { id: "accept-risk", label: "Accept risk", tone: "danger" },
                    { id: "defer", label: "Defer action", tone: "muted" },
                  ]} selectedId={blockerDecision} />
                {blockerDecision !== "none" ? <TerasNoteField density="compact" label="Impact justification" minimumHeight="short"
                  maxLength={1000} minLength={12} helper={noteHelp(impactJustification)}
                  onValueChange={value => { setConfirmedReview(null); setImpactJustification(value); }} value={impactJustification} /> : null}
              </> : null}
              <TerasNoteField density="compact" label="Approval note" minimumHeight="short"
                maxLength={1000} minLength={12} helper={noteHelp(approvalNote)}
                placeholder="Explain why this change is appropriate." onValueChange={value => { setConfirmedReview(null); setApprovalNote(value); }} value={approvalNote} />
              <TerasSelectableRow ariaLabel="Confirm repository lifecycle action" disabled={!actionAvailable}
                detail="Editing the approval or changing the repository requires a new confirmation."
                label={blockerDecision === "defer" ? "Defer this action without changing GitHub" : "I confirm: " + repositoryLifecycleActionLabels[action]}
                onSelect={() => setConfirmedReview(confirmed ? null : reviewKey)}
                selected={confirmed} status={confirmed ? "confirmed" : "required"} tone={confirmed ? "ok" : "warn"} />
            </>
          ) : !inProgress ? <>
            <TerasContentTray title={resultTitle} description={resultDescription} />
            {displayedResult && recoveryRequired && displayedResult.failure?.message ?
              <TerasContentTray kicker="Recorded result" description={displayedResult.failure.message} /> : null}
            {error && recoveryRequired ? <TerasContentTray role="alert" kicker="Status unavailable" description={error.message} /> : null}
            {displayedResult?.receipt_ref ? <TerasTechnicalDetails summary="Technical details" items={[
              { label: "Original request", value: originalRequest?.requestId ?? displayedResult?.request.request_id ?? "" },
              { label: "Receipt", value: displayedResult.receipt_ref.uri },
            ]} /> : originalRequest ? <TerasContentTray kicker="Original request" description={originalRequest.requestId} /> : null}
          </> : null}
        </TerasFieldStack>
      </TerasDialog>
      <TerasDraftCloseGuardDialog open={leaveTarget !== null}
        title="Discard lifecycle draft?" kicker="Unsent changes"
        description="Keep editing to preserve the approval note and impact response."
        leaveLabel="Discard draft" onKeepEditing={() => setLeaveTarget(null)}
        onLeave={() => { if (leaveTarget) leave(leaveTarget); }} />
    </>
  );
}
