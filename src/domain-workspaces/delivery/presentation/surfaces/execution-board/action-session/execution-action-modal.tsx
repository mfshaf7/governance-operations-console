import { useEffect, useState } from "react";

import type {
  DeliveryArtNode,
  DeliveryAvailableAction,
  DeliveryPackageSummary,
  DeliveryReadModel,
} from "../../../../read-model/index.ts";
import {
  getPackageAuditEvents,
  getPackageDetailsById,
} from "../../../../read-model/index.ts";

import {
  TerasActionButton,
  TerasActionRow,
  TerasDraftCloseGuardDialog,
  TerasEmptyState,
  TerasContentTray,
  TerasDialog,
  TerasDialogMetadata,
  TerasFieldStack,
  TerasModalShell,
  TerasNoteField,
  TerasPanel,
  TerasPanelHeader,
  TerasSelectField,
  TerasList,
  TerasSignalItem,
  TerasStatusPill,
  TerasTextField,
  TerasTrayStack,
} from "@/teras";
import {
  executionActionContracts,
  type ExecutionActionContract,
  type ExecutionActionReceipt,
  type ExecutionActionStep,
} from "../../../../work-model/execution/execution-action-contracts.ts";
import {
  executionActionApplyMetadata,
  executionActionDraftMetadata,
  executionActionReceiptMetadata,
  executionItemBlockerMetadata,
} from "./execution-action-view-model.ts";
import {
  executionActionInitialOperatorPayload,
  executionActionIntentWithOperatorPayload,
  executionActionOperatorFieldSpecs,
  executionBoardApplyIntent,
} from "../../../../work-model/execution/execution-action-intent.ts";
import { executionActionIntentReady, executionActionMissingPayloadFields } from "../../../../work-model/execution/execution-action-eligibility.ts";

export function ExecutionActionModal({
  action,
  actionStep,
  auditEvents,
  canSubmit,
  details,
  error,
  model,
  onApplyAction,
  onClose,
  onActionStepChange,
  packageSummary,
  packageTree,
  receipt,
  sourceRevision,
  submitting,
}: {
  action: DeliveryAvailableAction;
  actionStep: ExecutionActionStep;
  auditEvents: ReturnType<typeof getPackageAuditEvents>;
  canSubmit: boolean;
  details: ReturnType<typeof getPackageDetailsById>;
  error: string | null;
  model: DeliveryReadModel;
  onApplyAction: (input: {
    action: DeliveryAvailableAction;
    actionContract: ExecutionActionContract;
    applyIntent: ReturnType<typeof executionBoardApplyIntent>;
    packageSummary: DeliveryPackageSummary;
  }) => void | Promise<void>;
  onClose: () => void;
  onActionStepChange: (step: ExecutionActionStep) => void;
  packageSummary: DeliveryPackageSummary;
  packageTree: DeliveryArtNode | null;
  receipt: ExecutionActionReceipt | null;
  sourceRevision?: string;
  submitting: boolean;
}) {
  const actionContract = executionActionContracts[action.action_type];
  const itemBlockerReview = action.action_type === "clear-blocker" && action.scope === "execution_target";
  const sourceApplyIntent = executionBoardApplyIntent({
    action,
    actionContract,
    model,
    packageSummary,
    packageTree,
    sourceRevision:
      sourceRevision ??
      details?.source_revision ??
      `mock-delivery-v1:${packageSummary.delivery_package_id}`,
  });
  const initialOperatorPayload = executionActionInitialOperatorPayload({
    action,
    applyIntent: sourceApplyIntent,
  });
  const [operatorPayload, setOperatorPayload] = useState<
    Record<string, string>
  >(initialOperatorPayload);
  const [closeGuardOpen, setCloseGuardOpen] = useState(false);

  useEffect(() => {
    setOperatorPayload(
      executionActionInitialOperatorPayload({
        action,
        applyIntent: sourceApplyIntent,
      }),
    );
    setCloseGuardOpen(false);
  }, [action, sourceApplyIntent.intent_id]);

  const applyIntent = executionActionIntentWithOperatorPayload({
    applyIntent: sourceApplyIntent,
    operatorPayload,
  });
  const operatorFields = executionActionOperatorFieldSpecs(action);
  const inputLabel = (field: typeof operatorFields[number]) =>
    itemBlockerReview && field.id === "resume_status" ? "Return to" : field.label;
  const missingFields = executionActionMissingPayloadFields(applyIntent);
  const missingInputs = operatorFields.filter(field => missingFields.includes(field.id));
  const returnStatuses = operatorFields.find(field => field.id === "resume_status")?.options;
  const returnStatus = returnStatuses?.find(option => option.value && option.value === operatorPayload.resume_status)?.label;
  const clearedStatus = returnStatuses?.find(option => option.value === receipt?.blockerClearedTo)?.label;
  const receiptTone = itemBlockerReview && !clearedStatus ? "info" : "ok";
  const operatorDraftDirty = operatorFields.some(
    (field) =>
      (operatorPayload[field.id] ?? "") !==
      (initialOperatorPayload[field.id] ?? ""),
  );
  const reviewableAction = action.enabled && actionContract.reviewable;
  const applyReady = canSubmit && executionActionIntentReady(applyIntent);

  function updateOperatorPayload(fieldId: string, value: string) {
    setOperatorPayload((current) => ({
      ...current,
      [fieldId]: value,
    }));
  }

  function requestClose() {
    if (actionStep !== "receipt" && operatorDraftDirty) {
      setCloseGuardOpen(true);
      return;
    }

    onClose();
  }

  if (action.action_type === "open-audit-trail") {
    return (
      <TerasDialog
        contentOverflow="auto"
        height="content"
        width="standard"
        closeLabel="Close package audit trail"
        description={`Recorded activity for Epic #${packageSummary.legacy_epic_id}.`}
        kicker="Audit Trail"
        onClose={onClose}
        open
        title={packageSummary.display_name}
      >
        <TerasTrayStack spacing="compact">
          {auditEvents.length > 0 ? (
            <TerasList frame="contained">
              {auditEvents.map((event) => (
                <TerasSignalItem
                  textOverflow="wrap"
                  detail={event.detail}
                  key={event.event_id}
                  label={event.category}
                  meta={`${event.occurred_at} / ${event.receipt_id ?? "no receipt"}`}
                  title={event.title}
                  tone={event.tone}
                />
              ))}
            </TerasList>
          ) : (
            <TerasEmptyState>
              No package-scoped audit events are projected for this package yet.
            </TerasEmptyState>
          )}
        </TerasTrayStack>
      </TerasDialog>
    );
  }

  const draftFields = actionStep === "draft" && operatorFields.length > 0 ? (
    <TerasFieldStack spacing="loose">
      {operatorFields.map((field) => {
        const value = operatorPayload[field.id] ?? "";
        const required = applyIntent.required_payload_fields.includes(field.id);
        const helper = required ? "Required for this action." : "Optional.";

        if (field.kind === "select") {
          return (
            <TerasSelectField
              key={field.id}
              label={inputLabel(field)}
              helper={helper}
              onValueChange={(nextValue) =>
                updateOperatorPayload(field.id, nextValue)
              }
              options={field.options ?? []}
              value={value}
            />
          );
        }

        if (field.kind === "date") {
          return (
            <TerasTextField
              key={field.id}
              label={field.label}
              helper={helper}
              required={required}
              onValueChange={(nextValue) =>
                updateOperatorPayload(field.id, nextValue)
              }
              placeholder={field.placeholder}
              type="date"
              value={value}
            />
          );
        }

        return (
          <TerasNoteField
            key={field.id}
            label={field.label}
            helper={helper}
            required={required}
            minimumHeight="short"
            onValueChange={(nextValue) =>
              updateOperatorPayload(field.id, nextValue)
            }
            placeholder={field.placeholder}
            value={value}
          />
        );
      })}
    </TerasFieldStack>
  ) : null;
  const draftDetails = actionStep === "draft" ? (
    <>
      {itemBlockerReview ? <TerasDialogMetadata ariaLabel="Blocker details" items={executionItemBlockerMetadata(applyIntent, {
        label: "Package", value: packageSummary.display_name,
      })} /> : <TerasDialogMetadata presentation="cards" items={executionActionDraftMetadata({
        action,
        actionContract,
        applyIntent,
        packageSummary,
      })} />}
      {applyIntent.advisor_reason ? (
        <TerasContentTray kicker="Advisor Reason">
          {applyIntent.advisor_reason}
        </TerasContentTray>
      ) : null}
      {draftFields && (itemBlockerReview ? draftFields : (
        <TerasContentTray kicker="Operator Input">{draftFields}</TerasContentTray>
      ))}
    </>
  ) : null;
  const receiptItems = actionStep === "receipt"
    ? executionActionReceiptMetadata({ action, actionContract, applyIntent, packageSummary, receipt })
    : [];
  const blockerReceiptHeader = clearedStatus
    ? {
        title: `Blocker cleared · ${clearedStatus}`,
        statusLabel: "Applied",
        description: "Return to the Work Board to see the updated item.",
      }
    : { title: "Action recorded", statusLabel: "Recorded", description: "Check the Work Board for the current status." };
  const editAnswers = (
    <TerasActionButton emphasis="secondary" onClick={() => onActionStepChange("draft")}>
      Edit answers
    </TerasActionButton>
  );
  const applyError = error ? (
    <TerasList frame="contained">
      <TerasSignalItem
        detail={error}
        label="Apply stopped"
        title="The change could not be confirmed"
        tone="danger"
      />
    </TerasList>
  ) : null;

  return (
    <>
      <TerasModalShell
        bodyLayout="scroll"
        height="content"
        width="standard"
        description={itemBlockerReview ? "Review the recorded blocker before returning this item to active work." : actionContract.modalDescription}
        footer={
          <>
            <TerasActionButton onClick={requestClose} emphasis="secondary">
              Back to Board
            </TerasActionButton>
            {actionStep === "draft" && reviewableAction ? (
              <TerasActionButton onClick={() => onActionStepChange("apply")}>
                {itemBlockerReview ? "Review Changes" : actionContract.reviewActionLabel}
              </TerasActionButton>
            ) : null}
            {actionStep === "apply" ? (
              <TerasActionButton
                disabled={!applyReady || submitting}
                onClick={() =>
                  onApplyAction({
                    action,
                    actionContract,
                    applyIntent,
                    packageSummary,
                  })
                }
                emphasis={!applyReady || submitting ? "secondary" : "primary"}
                tone={
                  applyReady && !submitting && action.tone === "danger"
                    ? "danger"
                    : "accent"
                }
              >
                {itemBlockerReview ? "Clear Blocker" : actionContract.receiptActionLabel}
              </TerasActionButton>
            ) : null}
          </>
        }
        kicker={actionContract.modalKicker}
        onClose={requestClose}
        surfaceId="delivery-execution-action"
        title={itemBlockerReview ? "Review Blocker" : "Execution Action"}
      >
        {actionStep === "draft" ? (
          <TerasTrayStack spacing={itemBlockerReview ? "normal" : "compact"}>
            {itemBlockerReview ? (
              <>
                <TerasPanel frame="padded" treatment="rail" tone="warn">
                  <TerasPanelHeader
                    kicker={actionContract.familyLabel}
                    title="What’s blocking this item"
                    description={packageTree?.blocker?.statement}
                    statusLabel="Blocked"
                    statusTone="warn"
                  />
                </TerasPanel>
                {draftDetails}
              </>
            ) : (
              <TerasPanel
                frame="padded"
                treatment="state"
                spacing="compact"
                tone={action.tone}
              >
                <TerasPanelHeader
                  kicker={actionContract.familyLabel}
                  title={actionContract.draftTitle}
                  description={actionContract.draftDescription}
                />
                {draftDetails}
              </TerasPanel>
            )}
          </TerasTrayStack>
        ) : null}

        {actionStep === "apply" && itemBlockerReview ? (
          <TerasTrayStack spacing="normal">
            <TerasPanel frame="padded" treatment="rail" tone="warn">
              <TerasPanelHeader
                kicker="Confirmation"
                title="Clear this blocker?"
                description={returnStatus
                  ? "Confirm the blocker has been resolved and the item can return to the selected status."
                  : "Choose the status the work item should return to."}
                statusLabel="Confirm clear"
                statusTone="warn"
                actionsLayout="inline"
                actions={!returnStatus ? (
                  <TerasActionRow spacing="tight">
                    <TerasStatusPill tone="warn">Status required</TerasStatusPill>
                    {editAnswers}
                  </TerasActionRow>
                ) : undefined}
              />
            </TerasPanel>
            <TerasDialogMetadata ariaLabel="Confirmation details" items={executionItemBlockerMetadata(applyIntent, {
              label: "Return to", value: returnStatus ?? "Choose a status",
            })} />
            {applyError}
          </TerasTrayStack>
        ) : null}

        {actionStep === "apply" && !itemBlockerReview ? (
          <TerasTrayStack spacing="compact">
            <TerasPanel
              frame="padded"
              treatment="state"
              spacing="compact"
              tone="warn"
            >
              <TerasPanelHeader
                kicker="Apply Review"
                title={actionContract.applyTitle}
                description={actionContract.applyDescription}
              />
              <TerasDialogMetadata
                presentation="cards"
                items={executionActionApplyMetadata({
                  action,
                  actionContract,
                  applyIntent,
                })}
              />
              {missingInputs.length > 0 ? <TerasContentTray title="Needed before applying"
                description={missingInputs.map(inputLabel).join(" · ")}
                actions={editAnswers} /> : null}
              <TerasList frame="contained">
                {applyIntent.gate_checks.map((gate) => (
                  <TerasSignalItem
                    statusLabel={gate.passed ? "Clear" : "Blocked"}
                    key={gate.label}
                    label="Gate Check"
                    title={gate.label}
                    tone={gate.tone}
                  />
                ))}
              </TerasList>
              {applyError}
            </TerasPanel>
          </TerasTrayStack>
        ) : null}

        {actionStep === "receipt" ? (
          <TerasTrayStack spacing="compact">
            <TerasPanel
              frame="padded"
              treatment={itemBlockerReview ? "rail" : "state"}
              spacing="compact"
              tone={receiptTone}
            >
              {itemBlockerReview ? (
                <TerasPanelHeader kicker="Result" statusTone={receiptTone} {...blockerReceiptHeader} />
              ) : (
                <TerasPanelHeader kicker="Action Receipt" title={actionContract.receiptTitle}
                  description={actionContract.receiptDescription} />
              )}
              {!itemBlockerReview && <TerasDialogMetadata presentation="cards" items={receiptItems} />}
            </TerasPanel>
            {itemBlockerReview && <TerasDialogMetadata ariaLabel="Blocker receipt" items={receiptItems} />}
          </TerasTrayStack>
        ) : null}
      </TerasModalShell>
      <TerasDraftCloseGuardDialog
        description="This execution action has operator input that is not recorded. Leaving now will discard it."
        kicker="Execution Action"
        leaveLabel="Discard Draft"
        onKeepEditing={() => setCloseGuardOpen(false)}
        onLeave={onClose}
        open={closeGuardOpen}
        title="Discard Action Draft?"
      />
    </>
  );
}
