"use client";

import {useIntakeStatus} from "../../../../operation-integrations/use-intake-status.ts";
import { IntakeSubmissionDialog } from "../../../../operation-integrations/intake-submission-dialog.tsx";
import { requestMessage, type IntakeRequest } from "../../../../operation-contracts/delivery-request.ts";
import { useEffect, useState } from "react";
import { usePrototypeWorkflowDraftSource } from "../shared/use-prototype-workflow-draft-source.ts";
import { PrototypeWorkflowSourceWarning } from "../shared/prototype-workflow-source-warning.tsx";

import {
  TerasDraftCloseGuardDialog,TerasActionButton,TerasLoadingState,
  TerasWizardFooter,
  TerasWizardModal,
} from "@/teras";

import type { PrototypeCommandId } from "../../../work-model/commands/prototype-command-model.ts";
import { getPrototypeCommandView } from "../../../work-model/commands/prototype-command-model.ts";
import type { PrototypeRecord } from "../../../read-model/prototype-workspace-read-model.ts";
import type { PrototypeDeliveryPacketProjection } from "../../../domain/prototype-delivery.ts";
import {
  type PrototypeWorkflowGuardIntent,
  prototypeWorkflowRecordCanEdit,
  prototypeWorkflowStepNavigation,
  prototypeWorkflowNavigationSteps,
  prototypeWorkflowSubject,
} from "../shared/prototype-workflow-modal-model.ts";
import type { PrototypeMovementRequestStepId } from "../../../work-model/workflows/movement-request/prototype-movement-request-model.ts";
import {
  type PrototypeMovementIntentId,
  type PrototypeMovementRequestDraftInput,
  prototypeMovementIntentTarget,
  prototypeMovementRequestActionState,
  prototypeMovementRequestActiveStep,
  prototypeMovementRequestHasRecordedOutput,
  prototypeMovementRequestMove,
  prototypeMovementRequestWorkflowSteps,
} from "../../../work-model/workflows/movement-request/prototype-movement-request-model.ts";
import {
  movementGateTone,
  movementIntentChoiceOptions,
  movementRequestAuthorityStatus,
  movementRequestCorrectionApplied,
  movementRequestDraftComplete,
  movementRequestDraftDirty,
  movementRequestDraftFromRecord,
  movementRequestDraftStatus,
  movementRequestGateStatus,
  movementRequestIntentStatus,
  movementRequestPacketStatus,
  movementRequestReviewStatus,
  type PrototypeMovementRequestLocalDraft,
} from "./prototype-movement-request-view-model.ts";
import { PrototypeMovementReadinessDialog } from "./prototype-movement-readiness-dialog.tsx";
import { PrototypeMovementRequestSupportPanels } from "./prototype-movement-request-support-panels.tsx";
import { PrototypeMovementRequestStepPanel } from "./prototype-movement-request-work-step-panel.tsx";

export function PrototypeMovementRequestModal({
  onBackToDashboard,
  onClose,
  onOpenHistory,
  onRecordReceipt,
  record: incomingRecord,
  sourceDeliveryPacket: incomingPacket,
}: {
  onBackToDashboard: () => void;
  onClose: () => void;
  onOpenHistory: (record: PrototypeRecord) => void;
  onRecordReceipt: (
    record: PrototypeRecord,
    commandId: PrototypeCommandId,
    draft: PrototypeMovementRequestDraftInput,
  ) => Promise<void | IntakeRequest> | void;
  record: PrototypeRecord | null;
  sourceDeliveryPacket: PrototypeDeliveryPacketProjection | null;
}) {
  const { record, dependency: sourceDeliveryPacket, stale: sourceStale, reload: reloadSource } = usePrototypeWorkflowDraftSource(incomingRecord, incomingPacket);
  const [activeStep, setActiveStep] =
    useState<PrototypeMovementRequestStepId>("intent");
  const [closeGuardIntent, setCloseGuardIntent] =
    useState<PrototypeWorkflowGuardIntent | null>(null);
  const [readinessDialogOpen, setReadinessDialogOpen] = useState(false);
  const [applicationError, setApplicationError] = useState<string | null>(null);
  const [applicationPending, setApplicationPending] = useState(false);
  const [draft, setDraft] = useState<PrototypeMovementRequestLocalDraft>(() =>
    movementRequestDraftFromRecord(null),
  );

  useEffect(() => {
    setFeedback(undefined);
    if (record) {
      setActiveStep(prototypeMovementRequestActiveStep(record));
      setCloseGuardIntent(null);
      setReadinessDialogOpen(false);
      setApplicationError(null);
      setApplicationPending(false);
      setDraft(movementRequestDraftFromRecord(record, sourceDeliveryPacket));
    }
  }, [record, sourceDeliveryPacket]);

  const [feedback, setFeedback] = useState<IntakeRequest>();
  const source=sourceDeliveryPacket?.packet.content.source;
  const intake=useIntakeStatus(source&&record&&!prototypeMovementRequestHasRecordedOutput(record)?"prototype:"+source.prototype_id:null,source?.record_version);
  if (!record) {
    return null;
  }

  const activeRecord = record;
  const actionState = prototypeMovementRequestActionState(record);
  const command = getPrototypeCommandView(record, "prepare-movement-request");
  const movementMove = prototypeMovementRequestMove(record);
  const movementTarget = prototypeMovementIntentTarget(
    draft.movementIntent,
    record,
  );
  const intentOptions = movementIntentChoiceOptions(record);
  const workflowSteps = prototypeMovementRequestWorkflowSteps(record);
  const { nextStep, previousStep } = prototypeWorkflowStepNavigation(
    workflowSteps,
    activeStep,
  );
  const sourceDraft = movementRequestDraftFromRecord(
    record,
    sourceDeliveryPacket,
  );
  const draftDirty = movementRequestDraftDirty(draft, sourceDraft);
  const draftComplete = movementRequestDraftComplete(draft);
  const correctionRequired = record.movementRequest.state === "returned";
  const correctionApplied = movementRequestCorrectionApplied(draft, record);
  const gateBlocked = record.movementRequest.gateSnapshot.some((gate) =>
    ["blocked", "stale"].includes(gate.status),
  );
  const gatesClear = record.movementRequest.gateSnapshot.every((gate) =>
    ["not-required", "ready"].includes(gate.status),
  );
  const gateTone = movementGateTone(record);
  const movementRequestRecorded =
    prototypeMovementRequestHasRecordedOutput(record);
  const requestReady =
    draftComplete &&
    correctionApplied &&
    !gateBlocked &&
    record.baseline.state === "ready-for-movement";
  const draftStatus = movementRequestDraftStatus({
    correctionApplied,
    correctionRequired,
    draftComplete,
  });
  const reviewStatus = movementRequestReviewStatus({
    gateBlocked,
    requestReady,
  });
  const authorityStatus = movementRequestAuthorityStatus({
    applicationError,
    applicationPending,
    command,
    sourceDeliveryPacket: Boolean(sourceDeliveryPacket),
  });
  if(intake.row || intake.failed || intake.pending){
    authorityStatus.description=intake.row?requestMessage(intake.row):intake.failed?"Could not check Delivery Intake.":"Checking Delivery Intake…";
    authorityStatus.label=intake.failed?"Check failed":intake.pending?"Checking":intake.previous?"Closed":"Sent";
    authorityStatus.tone=intake.failed?"warn":"info";
  }
  const intentStatus = movementRequestIntentStatus(record);
  const packetStatus = movementRequestPacketStatus({
    actionLabel: actionState.label,
    command,
    correctionRequired: correctionRequired && !correctionApplied,
    requestReady,
  });
  const gateFactStatus = movementRequestGateStatus({
    gateBlocked,
    gatesClear,
  });
  const draftMutable =
    !sourceDeliveryPacket &&
    prototypeWorkflowRecordCanEdit({
      disabledReason: command.disabledReason,
      record,
    });

  function updateDraft(patch: Partial<PrototypeMovementRequestLocalDraft>) {
    if (!draftMutable) {
      return;
    }

    setDraft((current) => ({
      ...current,
      ...patch,
    }));
  }

  function updateMovementIntent(movementIntent: PrototypeMovementIntentId) {
    const target = prototypeMovementIntentTarget(movementIntent, activeRecord);

    updateDraft({
      movementIntent,
      targetLane: target.targetLane,
      targetOwner: target.targetOwner,
    });
  }

  function requestBackToDashboard() {
    if (draftDirty) {
      setCloseGuardIntent("back");
      return;
    }

    onBackToDashboard();
  }

  function requestClose() {
    if (draftDirty) {
      setCloseGuardIntent("close");
      return;
    }

    onClose();
  }

  function discardMovementDraft() {
    const intent = closeGuardIntent;

    setDraft(
      movementRequestDraftFromRecord(activeRecord, sourceDeliveryPacket),
    );
    setCloseGuardIntent(null);

    if (intent === "back") {
      onBackToDashboard();
      return;
    }

    if (intent === "close") {
      onClose();
    }
  }

  async function recordMovementRequest() {
    if (
      intake.locked || sourceStale || !requestReady ||
      applicationPending ||
      (!sourceDeliveryPacket && command.disabledReason)
    ) {
      return;
    }

    setApplicationError(null);
    setApplicationPending(true);
    try {
      const sent = await onRecordReceipt(activeRecord, command.id, {
        previous:intake.previous,
        movementIntent: draft.movementIntent,
        requestReason: draft.requestReason,
        targetLane: movementTarget.targetLane,
        targetOwner: movementTarget.targetOwner,
      });
      if (sourceDeliveryPacket && sent) {
        intake.refresh();
        setFeedback(sent);
      }
    } catch (error) {
      setApplicationError(
        error instanceof Error
          ? error.message
          : "Check Delivery Intake before retrying the handoff.",
      );
    } finally {
      setApplicationPending(false);
    }
  }

  return (
    <>
      <TerasWizardModal busy={applicationPending} busyLabel="Sending to Delivery Intake…"
        activeStepId={activeStep}
        description={
          sourceDeliveryPacket
            ? "Review this Prototype before sending it to Delivery Intake. Work Design starts after acceptance."
            : "Prepare a structured Delivery handoff preview. Local fixtures do not claim target application or durable receipts."
        }
        footer={
          <TerasWizardFooter
            apply={
              activeStep === "request" && !movementRequestRecorded
                ? {
                    dataAction: command.id,
                    disabled:
                      intake.locked || sourceStale || applicationPending ||
                      !requestReady ||
                      (!sourceDeliveryPacket && Boolean(command.disabledReason)),
                    label: applicationPending
                      ? "Sending…"
                      : sourceDeliveryPacket
                        ? intake.failed?"Check unavailable":intake.pending?"Checking…":intake.previous?"Send again for review":intake.row?"Sent to Intake":"Send to Delivery Intake"
                      : command.label,
                    onClick: recordMovementRequest,
                    tone: command.tone === "danger" ? "danger" : "accent",
                  }
                : undefined
            }
            back={{
              label: previousStep ? "Back" : "Back to Dashboard",
              onClick: previousStep
                ? () =>
                    setActiveStep(
                      previousStep.id as PrototypeMovementRequestStepId,
                    )
                : requestBackToDashboard,
              emphasis: "secondary",
            }}
            finish={
              movementRequestRecorded
                ? {
                    label: "View History",
                    onClick: () => onOpenHistory(activeRecord),
                    emphasis: "primary",
                  }
                : command.disabledReason
                  ? {
                      label: "Open Dashboard",
                      onClick: requestBackToDashboard,
                      emphasis: "secondary",
                    }
                  : undefined
            }
            next={
              nextStep
                ? {
                    label: "Next",
                    onClick: () =>
                      setActiveStep(
                        nextStep.id as PrototypeMovementRequestStepId,
                      ),
                  }
                : undefined
            }
          />
        }
        kicker="Prototype Workflow"
        onClose={requestClose}
        onStepSelect={(stepId) =>
          setActiveStep(stepId as PrototypeMovementRequestStepId)
        }
        statusLabel={movementMove.statusLabel}
        statusTone={movementMove.tone}
        steps={prototypeWorkflowNavigationSteps(workflowSteps, activeStep)}
        subject={prototypeWorkflowSubject(record)}
        support={
          <><PrototypeWorkflowSourceWarning stale={sourceStale} dirty={draftDirty} busy={applicationPending} onReload={reloadSource} />
          {intake.pending?<TerasLoadingState compact label="Checking Delivery Intake…"/>:intake.failed?
            <TerasActionButton onClick={intake.refresh}>Retry Intake check</TerasActionButton>:null}
          <PrototypeMovementRequestSupportPanels
            activeStep={activeStep}
            authorityStatus={authorityStatus}
            draft={draft}
            draftStatus={draftStatus}
            gateBlocked={gateBlocked}
            gateFactStatus={gateFactStatus}
            gatesClear={gatesClear}
            gateTone={gateTone}
            movementRequestRecorded={movementRequestRecorded}
            onOpenReadiness={() => setReadinessDialogOpen(true)}
            record={record}
            reviewStatus={reviewStatus}
            sourceDeliveryPacket={Boolean(sourceDeliveryPacket)}
          /></>
        }
        surfaceId="prototype-movement-request"
        title={sourceDeliveryPacket ? "Delivery Handoff" : "Movement Request"}
      >
        <PrototypeMovementRequestStepPanel
          activeStep={activeStep}
          draft={draft}
          draftMutable={draftMutable}
          intentOptions={intentOptions}
          intentStatus={intentStatus}
          movementRequestRecorded={movementRequestRecorded}
          movementTarget={movementTarget}
          onDraftChange={updateDraft}
          onMovementIntentChange={updateMovementIntent}
          packetStatus={packetStatus}
          record={record}
          sourceDeliveryPacket={Boolean(sourceDeliveryPacket)}
        />
      </TerasWizardModal>
      {feedback ? <IntakeSubmissionDialog request={feedback} onClose={() => setFeedback(undefined)} /> : null}
      <TerasDraftCloseGuardDialog
        description="This local Movement Request draft has changes that are not recorded. Leaving now will discard those edits."
        kicker="Movement Request"
        leaveLabel="Discard Draft"
        onKeepEditing={() => setCloseGuardIntent(null)}
        onLeave={discardMovementDraft}
        open={closeGuardIntent !== null}
        title="Close Movement Draft?"
      />
      <PrototypeMovementReadinessDialog
        onClose={() => setReadinessDialogOpen(false)}
        open={readinessDialogOpen}
        record={activeRecord}
        sourceDeliveryPacket={Boolean(sourceDeliveryPacket)}
      />
    </>
  );
}
