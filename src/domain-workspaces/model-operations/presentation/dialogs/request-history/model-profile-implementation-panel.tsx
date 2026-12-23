"use client";
import { modelReadFailure } from "../../../live-runtime/model-read-failure.ts";
import { formatTimelineTimestamp } from "../../../../../teras/timeline-timestamp.ts";
import { modelTextHint } from "../../shared/model-input-feedback.ts";
import { runProfileAction } from "../../../live-runtime/model-profile-operation-result.ts";
import { useEffect, useRef, useState } from "react";
import {
  TerasReadFailure,
  TerasDialog,
  TerasActionButton,
  TerasActionRow,
  TerasContentTray,
  TerasFieldStack,
  TerasLoadingState,
  TerasFactTable,
  TerasNoteField,
  TerasDialogMetadata,
  TerasTechnicalDetails,
  TerasTimeline,
  TerasTimelineItem,
} from "@/teras";
import { fetchModelProfileFulfillment } from "../../../live-runtime/model-profile-operator-client.ts";
import { modelProfileFulfillmentMetadata } from "./model-profile-request-history-view-model.ts";
import type {
  ModelOperationsOperatingProjection,
  ModelProfileRequestProjection,
} from "../../../live-runtime/model-operations-live-types.ts";
import {
  acceptProfileSecurity,
  profileLifecycleOperation,
  profileSecurityStatus,
} from "../../../live-runtime/model-profile-lifecycle-client.ts";
import type {
  ProfileLifecycleOperation,
  ProfileSecurityStatus,
} from "../../../work-model/profile-requests/model-profile-lifecycle-contract.ts";

import { ModelProfileLifecycleDialog } from "../../workflows/profile-request/model-profile-lifecycle-dialog.tsx";
import { profileRevisionSubject } from "../../shared/model-profile-lifecycle-view-model.ts";
import {
  profileRollbackVerified,
  profileRollbackMetadata,
  profileLifecycleOperationMetadata,
  profileLifecycleSecurityMetadata,
  profilePolicyReviewMetadata,
  profilePolicyChangeMetadata,
} from "../../shared/model-profile-lifecycle-view-model.ts";
const actionLabels: Record<string, string> = {
  implement: "Prepare source review",
  continue: "Continue original operation",
  "approve-merge": "Approve & merge reviewed source",
  reconcile: "Apply & verify running policy",
  restore: "Roll back this policy change",
};
export function ModelProfileImplementationPanel({
  request,
  preview,
  onChanged,
  previewSecurity = null,
  onClose,
  onOpenProfile,
}: {
  onClose?: () => void;
  onOpenProfile?: () => void;
  previewSecurity?: ProfileSecurityStatus | null;
  request: ModelProfileRequestProjection;
  preview: boolean;
  onChanged: (request?: ModelProfileRequestProjection) => void;
}) {
  const pending = useRef<AbortController | null>(null);
  const [following, setFollowing] = useState(false);
  const [outdated, setOutdated] = useState(false);
  const [changed, setChanged] = useState(false);
  const [verified, setVerified] = useState<ModelOperationsOperatingProjection | null>(null);
  const [checking, setChecking] = useState(false);
  const [verificationFailure, setVerificationFailure] = useState<ReturnType<typeof modelReadFailure> | null>(null);
  const [rollback, setRollback] = useState<ProfileLifecycleOperation | null>(null);
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [operation, setOperation] = useState<ProfileLifecycleOperation | null>(null),
    [security, setSecurity] = useState<ProfileSecurityStatus | null>(preview ? previewSecurity : null),
    [reason, setReason] = useState("");
  const [busy, setBusy] = useState(!preview),
    [error, setError] = useState<string | null>(null),
    [unknown, setUnknown] = useState(false);
  const relevant = !["rejected", "withdrawn"].includes(request.review_state);
  const [failure, setFailure] = useState<ReturnType<typeof modelReadFailure> | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    pending.current?.abort();
    pending.current = null;
    setFollowing(false);
    setOutdated(false);
    if (preview) {
      setSecurity(previewSecurity);
      setOperation(null);
      return;
    }
    if (!relevant) return;
    let active = true;
    setBusy(true);
    setFailure(null);
    setSecurity(null);
    setVerified(null);
    setVerificationFailure(null);
    setOperation(null);
    setRollback(null);
    setRevisionOpen(false);
    // Both pieces of evidence must refer to this request before its actions become available.
    Promise.all([
      profileSecurityStatus(request.request_id),
      request.review_state === "approved" ? profileLifecycleOperation(request.request_id) : Promise.resolve(null),
    ])
      .then(([status, result]) => {
        if (!active) return;
        if (status.revision !== request.revision) {
          setOutdated(true);
          setError(null);
          return;
        }
        setSecurity(status);
        setOperation(result);
        setError(null);
        setUnknown(false);
      })
      .catch((cause) => {
        if (active)
          setFailure(
            modelReadFailure(
              cause,
              request.review_state === "approved" ? "Implementation status unavailable" : "Policy status unavailable",
              "Couldn’t check this request. Try again.",
              "Retry status check",
            ),
          );
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
      pending.current?.abort();
    };
  }, [request.request_id, request.revision, request.review_state, preview, relevant, previewSecurity, attempt]);
  async function control(action: string) {
    if (preview || pending.current) return;
    const active = new AbortController();
    pending.current = active;
    setBusy(true);
    setVerified(null);
    setVerificationFailure(null);
    setError(null);
    setUnknown(true);
    setChanged(true);
    try {
      const result = await runProfileAction(
        request.request_id, action, operation?.operation_digest ?? null,
        () => setFollowing(true), active.signal,
      );
      if (active.signal.aborted) return;
      setOperation(result);
      setUnknown(false);
    } catch (e) {
      if (!active.signal.aborted)
        setError(e instanceof Error ? e.message : "The original operation outcome is not confirmed.");
    } finally {
      if (pending.current === active) {
        pending.current = null;
        setFollowing(false);
        setBusy(false);
      }
    }
  }
  async function accept() {
    if (preview) return;
    setBusy(true);
    setError(null);
    setUnknown(true);
    try {
      const current = await acceptProfileSecurity(request.request_id, {
        command_id: `model-profile-security:console-${crypto.randomUUID()}`,
        expected_revision: request.revision,
        reason: reason.trim(),
      });
      setUnknown(false);
      onChanged(current);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Security acceptance is not confirmed. Read the original before another decision.");
    } finally {
      setBusy(false);
    }
  }
  async function verify() {
    setChecking(true);
    setVerificationFailure(null);
    setVerified(null);
    try {
      setVerified(await fetchModelProfileFulfillment(request.request_id, request.revision));
    } catch (cause) {
      setVerificationFailure(
        modelReadFailure(
          cause,
          "Implementation not verified",
          "Couldn’t confirm the implementation of this request.",
          "Retry verification",
        ),
      );
    } finally {
      setChecking(false);
    }
  }
  function close() {
    if (busy || checking) return;
    onClose?.();
    if (changed || outdated) onChanged();
  }
  const reversed = profileRollbackVerified(operation);
  const canRollBack =
    operation?.request_id === request.request_id && (operation.rollback_available === true || operation.next_action === "restore");
  const confirmedOperation =
    !outdated && !failure && canRollBack && operation === rollback && !preview && !busy && !checking && !unknown && !error;
  if (!relevant) return null;
  const notices = (
    <>
      {outdated ? (
        <TerasContentTray
          kicker="Request changed"
          description={
            onClose ? "Return to the request to read the latest decision." : "Reopen this request to review the latest decision."
          }
        />
      ) : null}
      {busy ? <TerasLoadingState inline label={following ? "Waiting for the original result…" : onClose ? "Checking implementation…" : "Checking the policy…"} /> : null}
      {failure ? <TerasReadFailure {...failure} onRetry={() => setAttempt((value) => value + 1)} /> : null}
      {error && !failure && !busy ? (
        <TerasContentTray
          kicker={unknown ? "Outcome needs checking" : "Owner evidence unavailable"}
          description={error}
          actions={
            <TerasActionButton emphasis="secondary" disabled={busy} onClick={() => setAttempt((value) => value + 1)}>
              Check original operation
            </TerasActionButton>
          }
        />
      ) : null}
    </>
  );
  const permissions = (
    <>
      {security?.review ? (
        <TerasContentTray
          kicker="Requested policy"
          description={onClose ? "These permissions were reviewed with this request." : "Review the changes before deciding."}
        >
          <TerasFactTable ariaLabel="Requested policy" items={profilePolicyReviewMetadata(security.review)} />
          {security.review.policy_changes.map((change) => (
            <TerasContentTray key={change.field} kicker={change.label}>
              <TerasFactTable ariaLabel="Requested policy" items={profilePolicyChangeMetadata(change)} />
            </TerasContentTray>
          ))}
        </TerasContentTray>
      ) : null}
      {security?.required ? (
        <TerasContentTray
          kicker="Separate Security acceptance"
          description={
            security.acceptance
              ? `Recorded by ${security.acceptance.operator_id}: ${security.acceptance.reason}`
              : security.authorized
                ? "Review this exact source and proposed policy before recording your Security acceptance."
                : "An admitted Security decision maker must accept this exact policy before activation or exception."
          }
        >
          {!security.acceptance && security.authorized && security.prepared && request.review_state === "under-review" ? (
            <>
              <TerasNoteField
                label="Security acceptance reason"
                minimumHeight="short"
                helper={<span role="status">{modelTextHint(reason, 2000)}</span>}
                maxLength={2000}
                value={reason}
                disabled={busy || unknown}
                onValueChange={setReason}
              />
              <TerasActionRow>
                <TerasActionButton
                  disabled={preview || busy || checking || unknown || !reason.trim()}
                  onClick={() => void accept()}
                >
                  Record Security acceptance
                </TerasActionButton>
              </TerasActionRow>
            </>
          ) : null}
          {security.acceptance ? <TerasTechnicalDetails items={profileLifecycleSecurityMetadata(security.acceptance)} /> : null}
        </TerasContentTray>
      ) : null}
    </>
  );
  if (!onClose)
    return (
      <>
        {notices}
        {permissions}
        {security?.edit && ["draft", "changes-required"].includes(request.review_state) ? (
          <TerasActionRow>
            <TerasActionButton emphasis="secondary" disabled={busy || unknown} onClick={() => setRevisionOpen(true)}>
              Revise operating policy
            </TerasActionButton>
          </TerasActionRow>
        ) : null}
        {revisionOpen && security?.edit ? (
          <ModelProfileLifecycleDialog
            profile={profileRevisionSubject(request, security)}
            revision={{ request, selection: security.edit }}
            preview={preview}
            onClose={() => setRevisionOpen(false)}
            onRecorded={(result) => {
              setRevisionOpen(false);
              onChanged(result);
            }}
          />
        ) : null}
      </>
    );
  return (
    <>
      <TerasDialog
        open
        title="Profile implementation"
        kicker="Manage Requests"
        description={request.request.profile_intent.display_name}
        width="standard"
        height="content"
        contentOverflow="auto"
        closeDisabled={busy || checking}
        onClose={close}
        actions={
          <>
            <TerasActionButton emphasis="secondary" disabled={busy || checking} onClick={close}>
              Back to request
            </TerasActionButton>
            {request.fulfillment_state === "applied" && !reversed && !changed && !outdated && !failure && !verificationFailure && !verified ? (
              <TerasActionButton
                emphasis="secondary"
                busy={checking}
                busyLabel="Verifying…"
                disabled={preview || busy || checking || unknown}
                onClick={() => void verify()}
              >
                Verify implementation
              </TerasActionButton>
            ) : null}
            {verified && onOpenProfile ? (
              <TerasActionButton disabled={busy || checking} onClick={onOpenProfile}>
                Open current profile
              </TerasActionButton>
            ) : null}
            {operation && security?.prepared ? (
              <>
                {operation.next_action !== "complete" && operation.next_action !== "restore" ? (
                  <TerasActionButton
                    disabled={preview || busy || checking || unknown}
                    onClick={() => void control(operation.next_action)}
                  >
                    {actionLabels[operation.next_action] ?? "Continue original operation"}
                  </TerasActionButton>
                ) : null}
                {["queued", "authoring", "awaiting-review"].includes(operation.state) ? (
                  <TerasActionButton
                    emphasis="secondary"
                    disabled={preview || busy || checking || unknown}
                    onClick={() => void control("decline-source")}
                  >
                    Decline source change
                  </TerasActionButton>
                ) : null}
                {canRollBack ? (
                  <TerasActionButton
                    emphasis="secondary"
                    disabled={preview || busy || checking || unknown || Boolean(error)}
                    onClick={() => setRollback(operation)}
                  >
                    Roll back this policy change
                  </TerasActionButton>
                ) : null}
              </>
            ) : null}
          </>
        }
      >
        <TerasFieldStack spacing="normal">
          {notices}
          {operation && security?.prepared ? (
            <>
              <TerasFactTable ariaLabel="Implementation details" items={profileLifecycleOperationMetadata(operation)} />
              {operation.review ? (
                <TerasContentTray
                  kicker="Source review"
                  description={`Pull request #${operation.review.number} · ${operation.review.head}`}
                >
                  <a href={operation.review.url} target="_blank" rel="noopener noreferrer">
                    Open source changes on GitHub
                  </a>
                </TerasContentTray>
              ) : null}
              {operation.error ? <TerasContentTray kicker="Implementation needs attention" description={operation.error} /> : null}
              {operation.history.length ? (
                <TerasTimeline ariaLabel="Profile implementation events">
                  {operation.history.map((event, index) => (
                    <TerasTimelineItem
                      key={index}
                      status="Recorded"
                      tone="info"
                      label={event.state.replace(/-/g, " ")}
                      detail={event.detail}
                      timestamp={event.recorded_at}
                      displayTimestamp={formatTimelineTimestamp(event.recorded_at, "UTC")}
                    />
                  ))}
                </TerasTimeline>
              ) : null}
            </>
          ) : null}
          {security && !security.prepared ? (
            <TerasContentTray
              kicker="Implementation setup required"
              description="The integration needs reviewed code and a prepared policy before source review can start."
            />
          ) : null}
          {security?.review || security?.required ? (
            <TerasTechnicalDetails summary="Reviewed permissions and security">{permissions}</TerasTechnicalDetails>
          ) : null}
          {verificationFailure ? (
            <TerasReadFailure
              {...verificationFailure}
              busy={checking}
              onRetry={busy || unknown ? undefined : () => void verify()}
            />
          ) : null}
          {verified ? (
            <TerasDialogMetadata
              fit="content"
              ariaLabel="Verified implementation"
              items={modelProfileFulfillmentMetadata(verified)}
            />
          ) : null}
        </TerasFieldStack>
      </TerasDialog>
      {rollback && rollback.request_id === request.request_id ? (
        <TerasDialog
          open
          title="Roll back this policy change?"
          kicker="Profile policy"
          width="standard"
          height="content"
          contentOverflow="auto"
          onClose={() => setRollback(null)}
          description="This reverses the change made by this request. Model routing and other profile policies stay unchanged."
          actions={
            <>
              <TerasActionButton autoFocus emphasis="secondary" onClick={() => setRollback(null)}>
                Cancel
              </TerasActionButton>
              <TerasActionButton
                tone="danger"
                disabled={!confirmedOperation}
                onClick={() => {
                  if (confirmedOperation) {
                    setRollback(null);
                    void control("restore");
                  }
                }}
              >
                Roll back policy
              </TerasActionButton>
            </>
          }
        >
          <TerasFactTable ariaLabel="Policy rollback" items={profileRollbackMetadata(request)} />
        </TerasDialog>
      ) : null}
    </>
  );
}
