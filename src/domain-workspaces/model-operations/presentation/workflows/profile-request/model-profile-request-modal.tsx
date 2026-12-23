"use client";
import { modelReadFailure } from "../../../live-runtime/model-read-failure.ts";
import { modelTextHint, ruleFeedback } from "../../shared/model-input-feedback.ts";
import { useState } from "react";
import {
  TerasActionRow,
  TerasReadFailure,
  TerasActionButton,
  TerasContentRegion,
  TerasContentTray,
  TerasDialog,
  TerasDraftCloseGuardDialog,
  TerasFieldGrid,
  TerasFieldStack,
  TerasLoadingState,
  TerasDialogMetadata,
  TerasNoteField,
  TerasPanel,
  TerasPanelHeader,
  TerasSelectField,
  TerasTechnicalDetails,
  TerasTextField,
} from "@/teras";
import type { ModelProfileRequestDraft, ModelProfileRequestProjection } from "../../../live-runtime/model-operations-live-types.ts";
import type { useModelProfileRequestOptions } from "../../../live-runtime/use-model-profile-request-options.ts";
import {
  modelProfileOriginalRequestMetadata,
  modelProfileReferenceFields,
  modelProfileRequestReceiptItems,
  modelProfileRequestResultSummary,
  modelProfileReviewComplete,
} from "../../../work-model/profile-requests/model-profile-request-model.ts";
import { fetchModelProfileRequest } from "../../../live-runtime/model-profile-operator-client.ts";
import { useModelProfileRequestHistory } from "../../../live-runtime/use-model-profile-request-history.ts";
import {
  dataChoices,
  environmentLabels,
  profileRequestSetupMetadata,
  profileRequestCapabilityMetadata,
} from "./model-profile-request-view-model.ts";
import { ModelProfilePolicyFields } from "./model-profile-policy-fields.tsx";
type Update = <K extends keyof ModelProfileRequestDraft>(key: K, value: ModelProfileRequestDraft[K]) => void;
type Props = {
  draft: ModelProfileRequestDraft;
  error: string | null;
  onClose: () => void;
  onSubmit: () => Promise<void>;
  onUpdateDraft: Update;
  open: boolean;
  pending: boolean;
  result: ModelProfileRequestProjection | null;
  preview?: boolean;
  mode?: "create" | "revise";
  onRecover?: () => void;
  onInspectSampleResult?: () => void;
  retainedEnvironments?: readonly string[];
  referenceRequests?: readonly ModelProfileRequestProjection[];
  outcomeUnknown?: boolean;
  workflowOptions?: ReturnType<typeof useModelProfileRequestOptions>;
  submissionAllowed?: boolean;
};
export function ModelProfileRequestModal({
  draft,
  error,
  onClose,
  onSubmit,
  onUpdateDraft,
  open,
  pending,
  result,
  preview = false,
  mode = "create",
  onRecover,
  onInspectSampleResult,
  retainedEnvironments = [],
  referenceRequests = [],
  outcomeUnknown = false,
  workflowOptions,
  submissionAllowed = true,
}: Props) {
  const [readingReference, setReadingReference] = useState(false);
  if (!open) return null;
  const close = () => {
    if (!pending && !readingReference) onClose();
  };
  const selected = workflowOptions?.options?.workflows.find((row) => row.workflow_id === draft.workflowId);
  const setupCurrent = !draft.workflowId || (workflowOptions?.status === "current" && selected?.setup_digest === draft.setupDigest);
  const scope = draft.policyChanges?.allowed_data_scope;
  const rulesValid = !scope || !ruleFeedback(scope.join("\n"), true).issue;
  const complete =
    draft.displayName.length <= 160 &&
    draft.purpose.length <= 1000 &&
    draft.justification.length <= 2000 &&
    draft.operationalExpectations.length <= 10000 &&
    rulesValid &&
    !ruleFeedback(draft.operationalExpectations, false, selected?.operational_expectations).issue &&
    modelProfileReviewComplete(draft) &&
    setupCurrent &&
    (mode === "revise" || Boolean(draft.workflowId) || draft.setupDigest === "technical");
  if (result)
    return (
      <TerasDialog
        key="recorded-request"
        open
        onClose={close}
        title={preview ? "Sample submission result" : mode === "revise" ? "Revision recorded" : "Request submitted"}
        kicker="Purpose profiles"
        width="standard"
        height="content"
        contentOverflow="auto"
        description={
          preview
            ? "Design sample only. Nothing was submitted."
            : "The request is recorded for review. Submission does not approve or activate a profile."
        }
        actions={
          <>
            <TerasActionButton autoFocus emphasis={onRecover ? "secondary" : "primary"} onClick={close}>
              {mode === "revise" ? "Back to request" : "Back to Purpose profiles"}
            </TerasActionButton>
            {onRecover ? (
              <TerasActionButton onClick={onRecover}>
                {mode === "revise" ? "View updated request" : "Manage this request"}
              </TerasActionButton>
            ) : null}
          </>
        }
      >
        <TerasDialogMetadata
          ariaLabel="Recorded request"
          items={modelProfileRequestResultSummary(result).map(({ label, ...fact }) => ({ ...fact, label: String(label) }))}
        />
        <TerasTechnicalDetails items={modelProfileRequestReceiptItems(result)} />
      </TerasDialog>
    );
  return (
    <TerasDialog
      open
      onClose={close}
      closeLabel="Close modal"
      closeDisabled={pending || readingReference}
      busy={pending || readingReference}
      busyLabel={
        readingReference
          ? "Reading recorded setup…"
          : draft.workflowId
            ? "Preparing and submitting request…"
            : "Recording profile request…"
      }
      title={mode === "revise" ? "Revise purpose profile" : "Request purpose profile"}
      kicker="Purpose profiles"
      width="wide"
      height="content"
      contentOverflow="hidden"
      description={
        mode === "revise"
          ? "Update the request and save your changes before submitting it for review."
          : "Choose where the profile will be used and what data it may access. A submitted request still needs review."
      }
      actions={
        <>
          <TerasActionButton disabled={pending || readingReference} onClick={close} emphasis="secondary">
            {mode === "revise" ? "Back to request" : "Back to Purpose profiles"}
          </TerasActionButton>
          {preview && onInspectSampleResult ? (
            <TerasActionButton emphasis="secondary" onClick={onInspectSampleResult}>
              Inspect sample result
            </TerasActionButton>
          ) : null}
          {onRecover && error ? (
            <TerasActionButton disabled={pending} onClick={onRecover} emphasis="secondary">
              Check original request
            </TerasActionButton>
          ) : null}
          <TerasActionButton
            busy={pending}
            disabled={preview || !submissionAllowed || pending || readingReference || outcomeUnknown || !complete}
            onClick={() => {
              if (!preview && submissionAllowed) void onSubmit().catch(() => undefined);
            }}
          >
            {pending ? "Submitting request" : mode === "revise" ? "Save Revised Intent" : "Submit Request"}
          </TerasActionButton>
        </>
      }
    >
      <TerasContentRegion fill scroll>
        <TerasFieldStack spacing="normal">
          {preview ? (
            <TerasContentTray
              kicker="Design preview"
              description="Edit the sample form and inspect a sample result. Submission is disabled."
            />
          ) : null}
          {error ? (
            <TerasContentTray
              actionsLayout="inline"
              kicker={outcomeUnknown ? "Result not confirmed" : "Request needs attention"}
              description={outcomeUnknown ? "Keep this original request and check its saved result before trying again." : error}
              actions={
                draft.workflowId && !outcomeUnknown && workflowOptions ? (
                  <TerasActionButton emphasis="secondary" disabled={pending} onClick={() => void workflowOptions.refresh()}>
                    Check updated setup
                  </TerasActionButton>
                ) : undefined
              }
            >
              <TerasTechnicalDetails items={modelProfileOriginalRequestMetadata(draft)} />
            </TerasContentTray>
          ) : null}
          <ProfileRequestFields
            draft={draft}
            update={onUpdateDraft}
            disabled={pending || readingReference || outcomeUnknown}
            preview={preview}
            onReferenceBusy={setReadingReference}
            mode={mode}
            retainedEnvironments={retainedEnvironments}
            references={referenceRequests}
            options={workflowOptions}
          />
        </TerasFieldStack>
      </TerasContentRegion>
    </TerasDialog>
  );
}
function ProfileRequestFields({
  draft,
  update,
  disabled,
  mode,
  retainedEnvironments,
  references,
  options,
  preview,
  onReferenceBusy,
}: {
  preview: boolean;
  onReferenceBusy: (busy: boolean) => void;
  draft: ModelProfileRequestDraft;
  update: Update;
  disabled: boolean;
  mode: "create" | "revise";
  retainedEnvironments: readonly string[];
  references: readonly ModelProfileRequestProjection[];
  options?: ReturnType<typeof useModelProfileRequestOptions>;
}) {
  const [pendingWorkflow, setPendingWorkflow] = useState<string | null>(null);
  const [technical, setTechnical] = useState(false),
    [referenceId, setReferenceId] = useState(""),
    [referenceError, setReferenceError] = useState<ReturnType<typeof modelReadFailure> | null>(null);
  const workflows = options?.options?.workflows ?? [],
    selected = workflows.find((row) => row.workflow_id === draft.workflowId);
  const manual = mode === "revise" ? technical : !draft.workflowId && (technical || draft.setupDigest === "technical");
  const select = (id: string) => {
    if (id !== draft.workflowId) update("policyChanges", undefined);
    setTechnical(id === "technical");
    update("workflowId", id === "technical" ? "" : id);
    const setup = workflows.find((row) => row.workflow_id === id);
    update("setupDigest", id === "technical" ? "technical" : (setup?.setup_digest ?? ""));
    if (setup && !setup.environments.includes(draft.environment)) update("environment", setup.environments[0]);
  };
  const environments =
    mode === "revise" && retainedEnvironments.length
      ? retainedEnvironments
      : (selected?.environments ?? ["dev-integration", "stage", "prod"]);
  const useReference = async () => {
    onReferenceBusy(true);
    setReferenceError(null);
    try {
      const record = preview
        ? references.find((row) => row.request_id === referenceId)
        : await fetchModelProfileRequest(referenceId);
      if (!record) throw Error("The original setup could not be read.");
      for (const [key, value] of Object.entries(modelProfileReferenceFields(record)))
        update(key as keyof ModelProfileRequestDraft, value as never);
    } catch (cause) {
      setReferenceError(modelReadFailure(cause, "Original setup unavailable", "Couldn’t read the selected setup.", "Retry setup"));
    } finally {
      onReferenceBusy(false);
    }
  };
  return (
    <TerasFieldStack spacing="normal">
      <TerasFieldGrid columns={2} spacing="comfortable">
        <TerasPanel frame="padded" treatment="neutral" spacing="normal" fit="content">
          <TerasPanelHeader
            kicker="Profile details"
            title="Describe the request"
            description="Explain the intended use and why these permissions are needed."
          />
          {mode === "create" ? (
            <>
              {options?.status === "loading" ? (
                <TerasLoadingState inline label="Reading registered Console AI Capabilities…" />
              ) : null}
              {options?.failure ? <TerasReadFailure {...options.failure} onRetry={() => void options.refresh()} /> : null}
              {options?.status === "current" && !workflows.length ? (
                <TerasContentTray
                  kicker="No registered Console AI Capabilities"
                  description="An integration maintainer can supply the required references."
                />
              ) : null}
              <TerasSelectField
                label="Console AI Capability"
                value={draft.workflowId || (manual ? "technical" : "")}
                disabled={disabled}
                options={[
                  { label: "Choose a Console AI Capability", value: "" },
                  ...workflows.map((row) => ({ label: row.label, value: row.workflow_id })),
                  { label: "Integration maintainer — explicit references", value: "technical" },
                ]}
                onValueChange={(id) => (draft.policyChanges ? setPendingWorkflow(id) : select(id))}
              />
              {selected && draft.setupDigest !== selected.setup_digest ? (
                <TerasContentTray
                  actionsLayout="inline"
                  kicker="Workflow setup changed"
                  description="The capability settings changed while you were editing. Check the current rules and limits before submitting again. Your request text is retained."
                  actions={
                    <TerasActionButton disabled={disabled} emphasis="secondary" onClick={() => select(selected.workflow_id)}>
                      Use current setup
                    </TerasActionButton>
                  }
                />
              ) : null}
              {selected ? (
                <TerasDialogMetadata
                  fit="content"
                  ariaLabel="What this capability does"
                  items={profileRequestCapabilityMetadata(selected).map(({ label, ...fact }) => ({
                    ...fact,
                    label: String(label),
                  }))}
                />
              ) : null}
            </>
          ) : (
            <TerasContentTray
              kicker="Existing integration setup"
              description="The original integration references are included in this revision. Changes still require review."
              actions={
                <TerasActionButton emphasis="secondary" disabled={disabled} onClick={() => setTechnical((value) => !value)}>
                  {technical ? "Hide technical setup" : "Edit technical setup"}
                </TerasActionButton>
              }
            />
          )}
          <TerasTextField
            label={mode === "revise" ? "Request title" : "Profile name"}
            value={draft.displayName}
            helper={<span role="status">{modelTextHint(draft.displayName, 160)}</span>}
            maxLength={160}
            disabled={disabled}
            placeholder="For example, Planning assistant"
            onValueChange={(value) => update("displayName", value)}
          />
          <TerasNoteField
            label="Request description"
            minimumHeight="short"
            helper={<span role="status">{modelTextHint(draft.purpose, 1000)}</span>}
            maxLength={1000}
            value={draft.purpose}
            disabled={disabled}
            placeholder="Explain what this permission profile is for."
            onValueChange={(value) => update("purpose", value)}
          />
          <TerasNoteField
            label="Why is this needed?"
            minimumHeight="short"
            helper={<span role="status">{modelTextHint(draft.justification, 2000)}</span>}
            maxLength={2000}
            value={draft.justification}
            disabled={disabled}
            placeholder="Explain the benefit and why the existing setup is not sufficient."
            onValueChange={(value) => update("justification", value)}
          />
          <TerasNoteField
            label={manual || mode === "revise" ? "Review notes" : "Review notes (optional)"}
            minimumHeight="short"
            value={draft.operationalExpectations}
            helper={
              <span role="status">
                {ruleFeedback(draft.operationalExpectations, false, selected?.operational_expectations).hint}
              </span>
            }
            maxLength={10000}
            disabled={disabled}
            placeholder="Include any additional context for the reviewer."
            onValueChange={(value) => update("operationalExpectations", value)}
          />
        </TerasPanel>
        <TerasFieldStack spacing="normal">
          <TerasPanel frame="padded" treatment="neutral" spacing="normal" fit="content">
            <TerasPanelHeader
              kicker="Requested policy"
              title={selected?.policy_defaults && mode === "create" ? "Permissions and limits" : "Access requirements"}
              description="Choose the environment and the most sensitive data this profile may handle."
            />
            <TerasFieldGrid columns={2} spacing="normal">
              <TerasSelectField
                label="Environment"
                value={draft.environment}
                disabled={disabled || environments.length === 1 || retainedEnvironments.length > 1}
                helper={
                  retainedEnvironments.length > 1
                    ? "All original environments are retained."
                    : environments.length === 1
                      ? "This is the environment registered for this workflow."
                      : undefined
                }
                options={environments.map((value) => ({
                  value,
                  label: environmentLabels[value as keyof typeof environmentLabels] ?? value,
                }))}
                onValueChange={(value) => update("environment", value as ModelProfileRequestDraft["environment"])}
              />
              <TerasSelectField
                label="Most sensitive data"
                value={draft.dataClassification}
                disabled={disabled}
                options={dataChoices}
                onValueChange={(value) => update("dataClassification", value as ModelProfileRequestDraft["dataClassification"])}
              />
            </TerasFieldGrid>
            {selected?.policy_defaults && mode === "create" ? (
              <ModelProfilePolicyFields
                scope={(draft.policyChanges?.allowed_data_scope ?? selected.policy_defaults.allowed_data_scope).join("\n")}
                limits={Object.fromEntries(
                  Object.entries(draft.policyChanges?.runtime_limits ?? {}).map(([k, v]) => [k, String(v)]),
                )}
                currentLimits={selected.policy_defaults.runtime_limits}
                disabled={disabled}
                onScopeChange={(value) =>
                  update("policyChanges", { ...draft.policyChanges, allowed_data_scope: value.split("\n") })
                }
                onLimitChange={(key, value) => {
                  const limits = { ...draft.policyChanges?.runtime_limits };
                  if (value === "") delete limits[key];
                  else limits[key] = Number(value);
                  update("policyChanges", { ...draft.policyChanges, runtime_limits: limits });
                }}
              />
            ) : null}
            {manual ? null : mode === "revise" || selected ? (
              <TerasTechnicalDetails items={profileRequestSetupMetadata(draft, selected)} />
            ) : null}
          </TerasPanel>
          {manual ? (
            <TechnicalSetup
              preview={preview}
              error={referenceError}
              draft={draft}
              update={update}
              disabled={disabled}
              references={references}
              referenceId={referenceId}
              onReferenceChange={(id) => {
                setReferenceId(id);
                setReferenceError(null);
              }}
              onUseReference={() => void useReference()}
            />
          ) : null}
        </TerasFieldStack>
      </TerasFieldGrid>
      <TerasDraftCloseGuardDialog
        open={pendingWorkflow !== null}
        kicker="Capability selection"
        title="Discard these unsaved policy settings?"
        description="Selecting another capability resets its input rules and limits. Your request description is retained."
        leaveLabel="Change capability"
        onKeepEditing={() => setPendingWorkflow(null)}
        onLeave={() => {
          const id = pendingWorkflow;
          setPendingWorkflow(null);
          if (id !== null) select(id);
        }}
      />
    </TerasFieldStack>
  );
}
const technicalLimits: Record<string, number> = {
  ownerRepo: 128,
  outputSchemaRepo: 128,
  outputSchemaPath: 500,
  outputSchemaVersion: 200,
  admittedContextDigest: 71,
};
function TechnicalSetup({
  draft,
  update,
  disabled,
  referenceId,
  onReferenceChange,
  onUseReference,
  preview,
  error,
}: {
  preview: boolean;
  error: ReturnType<typeof modelReadFailure> | null;
  draft: ModelProfileRequestDraft;
  update: Update;
  disabled: boolean;
  references: readonly ModelProfileRequestProjection[];
  referenceId: string;
  onReferenceChange: (value: string) => void;
  onUseReference: () => void;
}) {
  const history = useModelProfileRequestHistory(true, preview);
  return (
    <TerasPanel frame="padded" treatment="neutral" spacing="normal">
      <TerasPanelHeader
        kicker="Integration maintainer"
        title="Technical setup"
        description="Use reviewed references for an existing integration. This request cannot create a new integration."
      />
      <TerasFieldStack>
        <TerasSelectField
          label="Recorded policy references"
          value={referenceId}
          disabled={disabled || history.pending || Boolean(history.issue)}
          options={[
            { label: "Choose a recorded setup", value: "" },
            ...history.rows.map((row) => ({ label: row.display_name, value: row.request_id })),
          ]}
          onValueChange={onReferenceChange}
        />
        <TerasActionRow>
          <TerasActionButton
            emphasis="secondary"
            disabled={disabled || !referenceId || history.pending || Boolean(history.issue) || Boolean(error)}
            onClick={onUseReference}
          >
            Fill policy references
          </TerasActionButton>
        </TerasActionRow>
        {history.pending ? <TerasLoadingState inline label="Loading recorded setups…" /> : null}
        {history.issue ? (
          <TerasReadFailure
            {...modelReadFailure(
              history.issue.denied ? { status: 403 } : null,
              "Recorded setups unavailable",
              "Couldn’t load recorded setups.",
              history.issue.firstPage ? "Refresh first page" : "Retry recorded setups",
            )}
            onRetry={history.retry}
          />
        ) : null}
        {!history.issue && (history.hasPrevious || history.hasNext) ? (
          <TerasFieldGrid columns={2}>
            <TerasActionButton
              emphasis="secondary"
              disabled={disabled || history.pending || !history.hasPrevious}
              onClick={() => {
                onReferenceChange("");
                history.previous();
              }}
            >
              Previous setups
            </TerasActionButton>
            <TerasActionButton
              emphasis="secondary"
              disabled={disabled || history.pending || !history.hasNext}
              onClick={() => {
                onReferenceChange("");
                history.next();
              }}
            >
              Next setups
            </TerasActionButton>
          </TerasFieldGrid>
        ) : null}
        {error && !history.issue ? (
          <TerasReadFailure {...error} onRetry={disabled || !referenceId || history.pending ? undefined : onUseReference} />
        ) : null}
      </TerasFieldStack>
      <TerasFieldGrid columns={2}>
        {(
          [
            ["ownerRepo", "Requesting repository"],
            ["registeredCallers", "Registered callers"],
            ["admittedContextUri", "Admitted context URI"],
            ["admittedContextDigest", "Admitted context digest"],
            ["outputSchemaRepo", "Output schema repo"],
            ["outputSchemaPath", "Output schema path"],
            ["outputSchemaVersion", "Output schema version"],
          ] as const
        ).map(([key, label]) => (
          <TerasFieldStack key={key}>
            <TerasTextField
              label={label}
              value={draft[key]}
              disabled={disabled}
              {...(technicalLimits[key]
                ? {
                    maxLength: technicalLimits[key],
                    helper: <span role="status">{modelTextHint(draft[key], technicalLimits[key])}</span>,
                  }
                : {})}
              onValueChange={(value) => update(key, value)}
            />
          </TerasFieldStack>
        ))}
      </TerasFieldGrid>
    </TerasPanel>
  );
}
