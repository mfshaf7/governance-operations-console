"use client";
import { modelReadFailure } from "../../../live-runtime/model-read-failure.ts";
import { modelTextHint, ruleFeedback } from "../../shared/model-input-feedback.ts";
import { modelProfilePurpose, modelProfileTitle } from "../../shared/model-profile-display-model.ts";
import { useEffect, useRef, useState } from "react";
import {
  TerasReadFailure,
  TerasActionButton,
  TerasActionRow,
  TerasContentRegion,
  TerasContentTray,
  TerasDialog,
  TerasDraftCloseGuardDialog,
  TerasFieldStack,
  TerasDialogMetadata,
  TerasFactTable,
  TerasNoteField,
  TerasSelectField,
  TerasTextField,
} from "@/teras";
import type { ModelProfileRecord } from "../../../read-model/types/model-operations-types.ts";
import type { ModelProfileRequestProjection } from "../../../live-runtime/model-operations-live-types.ts";
import {
  prepareProfileLifecycle,
  submitProfileLifecycle,
  reviseProfileLifecycle,
  ProfileLifecycleError,
} from "../../../live-runtime/model-profile-lifecycle-client.ts";
import { fetchModelProfileRequest } from "../../../live-runtime/model-profile-operator-client.ts";
import { profileLifecycleImpactMetadata, profilePolicyChangeMetadata } from "../../shared/model-profile-lifecycle-view-model.ts";
import { ModelProfilePolicyFields } from "./model-profile-policy-fields.tsx";
import {
  profileLifecycleLabels,
  type ProfileLifecycleIntent,
  type ProfileLifecyclePreparation,
  type ProfileLifecycleSelection,
} from "../../../work-model/profile-requests/model-profile-lifecycle-contract.ts";

const changeDescriptions: Record<ProfileLifecycleIntent, string> = {
  create: "Request a separate profile based on these permissions.",
  amend: "Edit allowed inputs and limits. Applying this change suspends the profile until activation is approved.",
  activate: "Request activation for approved workflows. Use requires Security approval and a verified policy update.",
  suspend: "Pause use of this profile while keeping its record.",
  retire: "Remove the profile from future use while retaining its history.",
  exception: "Request an exception to the standard permission policy for review.",
};

type Subject = {
  policy: Pick<ModelProfileRecord["policy"], "profileId" | "displayName" | "purpose" | "lifecycle" | "allowedDataScope">;
};
export function ModelProfileLifecycleDialog({
  profile,
  preview = false,
  onClose,
  onRecorded,
  revision,
  initialIntent = "amend",
}: {
  profile: Subject;
  initialIntent?: "amend" | "activate";
  revision?: { request: ModelProfileRequestProjection; selection: ProfileLifecycleSelection };
  preview?: boolean;
  onClose: () => void;
  onRecorded: (request: ModelProfileRequestProjection) => void;
}) {
  const [requestId] = useState(() => revision?.request.request_id ?? `model-profile-request:console-${crypto.randomUUID()}`);
  const initial = revision?.selection.intent ?? initialIntent;
  const [intent, setIntent] = useState<ProfileLifecycleIntent>(initial),
    [reason, setReason] = useState(""),
    [scope, setScope] = useState((revision?.selection.changes.allowed_data_scope ?? profile.policy.allowedDataScope).join("\n"));
  const [limits, setLimits] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(revision?.selection.changes.runtime_limits ?? {}).map(([k, v]) => [k, String(v)])),
  );
  const [currentLimits, setCurrentLimits] = useState<Record<string, number>>({});
  const initialScope = useRef(profile.policy.allowedDataScope.join("\n"));
  const [setupFailure, setSetupFailure] = useState<ReturnType<typeof modelReadFailure> | null>(null);
  const [setupBusy, setSetupBusy] = useState(!preview),
    [setupReady, setSetupReady] = useState(preview),
    [setupGeneration, setSetupGeneration] = useState(0);
  const [prepared, setPrepared] = useState<ProfileLifecyclePreparation | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null),
    [unknown, setUnknown] = useState(false),
    [leave, setLeave] = useState(false);
  const [classification, setClassification] = useState<string>(
    revision?.request.request.profile_intent.input_data_classification ?? "internal",
  );
  const [displayName, setDisplayName] = useState(revision?.selection.changes.display_name ?? modelProfileTitle(profile) + " copy");
  const [frozen, setFrozen] = useState<Record<string, unknown> | null>(null);
  const policyEdit = ["create", "amend", "exception"].includes(intent);
  useEffect(() => {
    let active = true;
    if (preview) return;
    setSetupBusy(true);
    setSetupReady(false);
    setSetupFailure(null);
    prepareProfileLifecycle({
      request_id: requestId,
      intent: "amend",
      profile_id: revision?.selection.profile_id ?? profile.policy.profileId,
      environment: "dev-integration",
      changes: {},
    })
      .then((value) => {
        if (active) {
          initialScope.current = value.editable_policy.allowed_data_scope.join("\n");
          setScope((revision?.selection.changes.allowed_data_scope ?? value.editable_policy.allowed_data_scope).join("\n"));
          setCurrentLimits(value.editable_policy.runtime_limits);
          setSetupReady(true);
        }
      })
      .catch((cause) => {
        if (active)
          setSetupFailure(
            modelReadFailure(
              cause,
              "Current policy unavailable",
              "Couldn’t read the current policy. Check it before reviewing the impact.",
              "Retry policy setup",
            ),
          );
      })
      .finally(() => {
        if (active) setSetupBusy(false);
      });
    return () => {
      active = false;
    };
  }, [profile.policy.profileId, preview, requestId, setupGeneration]);
  const selection = () => ({
    request_id: requestId,
    intent,
    profile_id: revision?.selection.profile_id ?? profile.policy.profileId,
    environment: "dev-integration",
    changes: policyEdit
      ? {
          ...(intent === "create" ? { display_name: displayName.trim() } : {}),
          allowed_data_scope: scope
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
          ...(Object.values(limits).some((v) => v !== "")
            ? {
                runtime_limits: Object.fromEntries(
                  Object.entries(limits)
                    .filter(([, v]) => v !== "")
                    .map(([k, v]) => [k, Number(v)]),
                ),
              }
            : {}),
        }
      : {},
  });
  async function inspect() {
    setBusy(true);
    setError(null);
    try {
      setPrepared(await prepareProfileLifecycle(selection()));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Policy impact is unavailable.");
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    if (!prepared) return;
    setBusy(true);
    setError(null);
    const input = frozen ?? {
      ...selection(),
      preparation_digest: prepared.preparation_digest,
      display_name: intent === "create" ? displayName.trim() : modelProfileTitle(profile),
      intended_purpose: profile.policy.purpose,
      input_data_classification: classification,
      operator_justification: reason.trim(),
      ...(revision
        ? { expected_revision: revision.request.revision, command_id: `model-profile-command:console-${crypto.randomUUID()}` }
        : {}),
    };
    setFrozen(input);
    try {
      const result = await (revision ? reviseProfileLifecycle(input) : submitProfileLifecycle(input));
      if (result.request_id !== requestId) throw Error("The owner returned another request.");
      setUnknown(false);
      onRecorded(result);
    } catch (e) {
      const rejected = e instanceof ProfileLifecycleError && e.status !== null && e.status >= 400 && e.status < 500;
      setUnknown(!rejected);
      if (rejected) {
        setFrozen(null);
        setPrepared(null);
      }
      setError(e instanceof Error ? e.message : "Submission outcome is not confirmed.");
    } finally {
      setBusy(false);
    }
  }
  async function recover() {
    setBusy(true);
    setError(null);
    try {
      const result = await fetchModelProfileRequest(requestId);
      if (revision && !result.history.some((event) => event.command_id === frozen?.command_id))
        throw Error("The original revision is not confirmed. Retry the same saved submission.");
      setUnknown(false);
      onRecorded(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The original request could not be read.");
    } finally {
      setBusy(false);
    }
  }
  const locked = busy || setupBusy || unknown || !setupReady;
  const alreadySet =
    (intent === "activate" && profile.policy.lifecycle === "active") ||
    (intent === "suspend" && profile.policy.lifecycle === "suspended") ||
    (intent === "exception" && profile.policy.lifecycle === "exception");
  const dirty = Boolean(
    revision ||
      reason ||
      prepared ||
      unknown ||
      classification !== "internal" ||
      displayName !== modelProfileTitle(profile) + " copy" ||
      scope !== initialScope.current ||
      Object.values(limits).some(Boolean) ||
      intent !== initial,
  );
  const notice = error ? (
    <TerasContentTray
      actionsLayout="inline"
      kicker={unknown ? "Check original submission" : "Profile action needs attention"}
      description={error}
      actions={
        unknown ? (
          <TerasActionRow>
            <TerasActionButton emphasis="secondary" disabled={busy} onClick={() => void recover()}>
              Check original request
            </TerasActionButton>
            <TerasActionButton disabled={busy} onClick={() => void submit()}>
              Retry original submission
            </TerasActionButton>
          </TerasActionRow>
        ) : undefined
      }
    />
  ) : null;
  const backToEdit = () => {
    if (busy) return;
    if (unknown) {
      setLeave(true);
      return;
    }
    setPrepared(null);
    setError(null);
    setFrozen(null);
  };
  const requestTitle = intent === "create" ? displayName.trim() : modelProfileTitle(profile);
  const canCheck =
    !preview &&
    !locked &&
    !alreadySet &&
    (!policyEdit || !ruleFeedback(scope, true).issue) &&
    (intent !== "create" || Boolean(displayName.trim()));
  const closeDraft = () => (dirty ? setLeave(true) : onClose());
  return (
    <>
      {prepared ? (
        <TerasDialog
          key="impact"
          open
          title="Review the policy change"
          kicker={profileLifecycleLabels[intent]}
          width="standard"
          height="content"
          contentOverflow="auto"
          description={prepared.impact}
          closeDisabled={busy}
          onClose={backToEdit}
          busy={busy}
          busyLabel={
            unknown
              ? "Checking the original submission…"
              : revision
                ? "Saving the policy revision…"
                : "Submitting the policy for review…"
          }
          actions={
            unknown ? (
              <TerasActionButton emphasis="secondary" disabled={busy} onClick={backToEdit}>
                Leave review
              </TerasActionButton>
            ) : (
              <>
                <TerasActionButton emphasis="secondary" disabled={busy} onClick={backToEdit}>
                  Back to edit
                </TerasActionButton>
                <TerasActionButton
                  disabled={!canCheck || prepared.can_submit === false || !reason.trim()}
                  onClick={() => void submit()}
                >
                  {revision ? "Save revised policy" : "Submit for review"}
                </TerasActionButton>
              </>
            )
          }
        >
          <TerasFieldStack spacing="normal">
            <TerasDialogMetadata
              fit="content"
              ariaLabel="Policy change impact"
              items={profileLifecycleImpactMetadata(prepared, requestTitle, classification).map(({ label, ...fact }) => ({
                ...fact,
                label: String(label),
              }))}
            />
            {prepared.policy_changes?.map((change) => (
              <TerasContentTray key={change.field} kicker={change.label}>
                <TerasFactTable ariaLabel="Lifecycle details" items={profilePolicyChangeMetadata(change)} />
              </TerasContentTray>
            ))}
            <TerasContentTray
              kicker="Reason for change"
              description={reason.trim() || "Go back and add a reason before submitting."}
            />
            {notice}
          </TerasFieldStack>
        </TerasDialog>
      ) : (
        <TerasDialog
          key="edit"
          open
          busy={busy || setupBusy}
          busyLabel={setupBusy ? "Reading current operating rules…" : "Checking the policy change…"}
          kicker="Purpose profiles"
          title={revision ? "Revise operating policy" : "Change profile policy"}
          description={modelProfileTitle(profile) + " · " + modelProfilePurpose(profile)}
          width="standard"
          height="content"
          contentOverflow="hidden"
          closeDisabled={busy || setupBusy}
          onClose={closeDraft}
          actions={
            <>
              <TerasActionButton emphasis="secondary" disabled={busy || setupBusy} onClick={closeDraft}>
                Cancel
              </TerasActionButton>
              <TerasActionButton disabled={!canCheck} onClick={() => void inspect()}>
                Check impact
              </TerasActionButton>
            </>
          }
        >
          <TerasContentRegion fill scroll>
            <TerasFieldStack spacing="normal">
              {preview ? (
                <TerasContentTray
                  kicker="Design preview"
                  description="Inspect the form here. Source checks, submission and policy changes are disabled."
                />
              ) : null}
              {setupFailure && !setupBusy ? (
                <TerasReadFailure
                  {...setupFailure}
                  onRetry={() => {
                    setError(null);
                    setSetupGeneration((v) => v + 1);
                  }}
                />
              ) : null}
              {notice}

              <TerasSelectField
                label="What should change?"
                helper={
                  alreadySet ? "This profile already has that status. Choose a different change." : changeDescriptions[intent]
                }
                value={intent}
                disabled={locked || Boolean(revision)}
                options={Object.entries(profileLifecycleLabels).map(([value, label]) => ({ value, label }))}
                onValueChange={(v) => {
                  setIntent(v as ProfileLifecycleIntent);
                  setPrepared(null);
                }}
              />
              {intent === "create" ? (
                <TerasTextField
                  label="New profile name"
                  value={displayName}
                  helper={<span role="status">{modelTextHint(displayName, 160)}</span>}
                  maxLength={160}
                  disabled={locked}
                  onValueChange={(v) => {
                    setDisplayName(v);
                    setPrepared(null);
                  }}
                />
              ) : null}
              <TerasSelectField
                label="Most sensitive data"
                value={classification}
                disabled={locked}
                options={["public", "internal", "confidential", "restricted"].map((value) => ({
                  value,
                  label: value.charAt(0).toUpperCase() + value.slice(1),
                }))}
                onValueChange={setClassification}
              />
              {policyEdit && setupReady ? (
                <ModelProfilePolicyFields
                  scope={scope}
                  limits={limits}
                  currentLimits={currentLimits}
                  disabled={locked}
                  onScopeChange={(v) => {
                    setScope(v);
                    setPrepared(null);
                  }}
                  onLimitChange={(key, value) => {
                    setLimits((current) => ({ ...current, [key]: value }));
                    setPrepared(null);
                  }}
                />
              ) : null}
              <TerasNoteField
                label="Why is this change needed?"
                minimumHeight="short"
                helper={<span role="status">{modelTextHint(reason, 2000)}</span>}
                maxLength={2000}
                value={reason}
                disabled={locked}
                onValueChange={setReason}
              />
            </TerasFieldStack>
          </TerasContentRegion>
        </TerasDialog>
      )}
      <TerasDraftCloseGuardDialog
        kicker="Profile change"
        open={leave}
        title={unknown ? "Leave this profile change?" : "Discard this profile change draft?"}
        description={
          unknown
            ? "Your change may already be saved. Reopen it in Manage Requests to check the result. Leaving does not cancel it."
            : "Unsaved form changes will be discarded. The current policy is unchanged."
        }
        destructive={!unknown}
        keepEditingLabel={unknown ? "Stay here" : "Keep editing"}
        leaveLabel={unknown ? "Leave review" : "Discard draft"}
        onKeepEditing={() => setLeave(false)}
        onLeave={onClose}
      />
    </>
  );
}
