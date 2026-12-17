import { useState } from "react";

import type { DeliveryIntakeSource } from "../../../read-model/index.ts";

import {
  TerasActionButton,
  TerasDetailGrid,
  TerasContentTray,
  TerasDialogMetadata,
  TerasModalShell, TerasDialog,
  TerasPanel,
  TerasPanelHeader,
  TerasTrayStack,
} from "@/teras";

import {
  intakeConsumeReceiptMetadata,
  intakeConsumedHandoffMetadata,
  intakeConsumeModalProjection,
  intakeEvidenceMetadata,
  intakeModalStatusDescription,
  intakeModalStatusTitle,
  intakeOperatorActionDetail,
  intakeOperatorActionTitle,
  intakeRequiredFixDetail,
  intakeRequiredFixTitle,
  intakeReviewRequestButtonLabel,
  intakeReviewRequestReceiptMetadata,
  intakeReviewRequestReceiptDetail,
  intakeReviewRequestReceiptTitle,
  intakeSourceCustodyDescription,
  intakeSourceCustodyMetadata,
  intakeSourceCustodyTitle,
  intakeSourceHandoffMetadata,
} from "./intake-view-model.ts";

export function DeliveryIntakeConsumeModal({
  onClose,
  onConsume,
  source,
}: {
  onClose: () => void;
  onConsume: () => void;
  source: DeliveryIntakeSource;
}) {
  const consumeProjection = intakeConsumeModalProjection(source);
  const [reviewRequestRecorded, setReviewRequestRecorded] = useState(false);

  return (
    <TerasModalShell
      bodyLayout="scroll"
      height="content"
      width="standard"
      description="Preview how an accepted handoff creates or links one Delivery item. Changes stay in this preview."
      footer={
        <>
          <TerasActionButton onClick={onClose} emphasis="secondary">
            Back to Register
          </TerasActionButton>
          {consumeProjection.canConsume ? (
            <TerasActionButton onClick={onConsume}>
              Consume Source
            </TerasActionButton>
          ) : consumeProjection.needsRepair ? (
            <TerasActionButton
              disabled={reviewRequestRecorded}
              onClick={() => setReviewRequestRecorded(true)}
              tone="danger"
              emphasis="primary"
            >
              {intakeReviewRequestButtonLabel({
                reviewRequestRecorded,
                source,
              })}
            </TerasActionButton>
          ) : null}
        </>
      }
      kicker="Intake Workflow"
      onClose={onClose}
      surfaceId="delivery-intake-consume"
      title="Consume Handoff"
    >
      <TerasDetailGrid variant="balanced">
        <TerasPanel frame="padded" treatment="state" tone={source.tone}>
          <TerasPanelHeader
            kicker={source.source_kind === "prototype" ? "Accepted Prototype" : "Accepted Proposal"}
            statusLabel={source.status_label}
            statusTone={source.tone}
            title={source.title}
            description={source.summary}
          />
          <TerasTrayStack spacing="loose" topOffset="section">
            <TerasContentTray
              description={source.gate_summary}
              kicker="Handoff"
            />
            <TerasDialogMetadata ariaLabel="Source handoff" items={intakeSourceHandoffMetadata(source)} />
            <TerasContentTray
              description={intakeSourceCustodyDescription(source)}
              kicker="Repository setup"
              title={intakeSourceCustodyTitle(source)}
            >
              <TerasDialogMetadata ariaLabel="Repository details" items={intakeSourceCustodyMetadata(source)} />
            </TerasContentTray>
          </TerasTrayStack>
        </TerasPanel>

        <TerasPanel
          frame="padded"
          treatment="rail"
          tone={consumeProjection.tone}
        >
          <TerasPanelHeader
            kicker="Consume Handoff"
            statusLabel={consumeProjection.statusLabel}
            statusTone={consumeProjection.statusTone}
            title={intakeModalStatusTitle(source)}
            description={intakeModalStatusDescription(source)}
          />
          <TerasTrayStack spacing="loose" topOffset="section">
            <TerasContentTray
              description={intakeOperatorActionDetail(source)}
              kicker="Operator Action"
              title={intakeOperatorActionTitle(source)}
            />
            <TerasTrayStack columns={2} spacing="comfortable">
              <TerasContentTray
                description={intakeRequiredFixDetail(source)}
                kicker={intakeRequiredFixTitle(source)}
              />
              <TerasContentTray
                description={consumeProjection.ownerRouteDescription}
                kicker={consumeProjection.ownerRouteKicker}
              />
            </TerasTrayStack>
            {consumeProjection.needsRepair ? (
              <TerasContentTray kicker="Retry Evidence">
                <TerasDialogMetadata ariaLabel="Supporting records" items={intakeEvidenceMetadata(source)} />
              </TerasContentTray>
            ) : null}
            {reviewRequestRecorded ? (
              <TerasContentTray
                description={intakeReviewRequestReceiptDetail(source)}
                kicker="Local Request Receipt"
                title={intakeReviewRequestReceiptTitle(source)}
              >
                <TerasDialogMetadata ariaLabel="Review request" items={intakeReviewRequestReceiptMetadata(source)} />
              </TerasContentTray>
            ) : null}

          </TerasTrayStack>
        </TerasPanel>
      </TerasDetailGrid>
    </TerasModalShell>
  );
}

export function DeliveryIntakeConsumedSummaryModal({
  onClose,
  source,
}: {
  onClose: () => void;
  source: DeliveryIntakeSource;
}) {
  return (
    <TerasDialog
      open contentOverflow="auto"
      height="content"
      width="standard"
      description="Review the handoff recorded in this preview."
      actions={
        <TerasActionButton onClick={onClose} emphasis="secondary">
          Back to Register
        </TerasActionButton>
      }
      kicker="Intake Receipt"
      onClose={onClose}
      title="Consumed Source Summary"
    >
      <TerasDetailGrid variant="balanced">
        <TerasPanel frame="padded" treatment="neutral">
          <TerasPanelHeader
            kicker="Accepted Source"
            statusLabel={source.status_label}
            statusTone={source.tone}
            title={source.title}
            description={source.summary}
          />
          <TerasTrayStack spacing="loose" topOffset="section">
            <TerasContentTray
              description={source.gate_summary}
              kicker="Recorded Handoff"
            />
            <TerasDialogMetadata ariaLabel="Recorded handoff" items={intakeConsumedHandoffMetadata(source)} />
            <TerasContentTray
              description={intakeSourceCustodyDescription(source)}
              kicker="Repository setup"
              title={intakeSourceCustodyTitle(source)}
            >
              <TerasDialogMetadata ariaLabel="Repository details" items={intakeSourceCustodyMetadata(source)} />
            </TerasContentTray>
          </TerasTrayStack>
        </TerasPanel>

        <TerasPanel frame="padded" treatment="rail" tone="ok">
          <TerasPanelHeader
            kicker="Consume Receipt"
            statusLabel="receipt"
            statusTone="ok"
            title="Handoff Recorded"
            description="Intake is read-only for this item; the receipt is the useful action here."
          />
          <TerasTrayStack spacing="loose" topOffset="section">
            <TerasDialogMetadata ariaLabel="Receipt details" items={intakeConsumeReceiptMetadata(source)} />
            <TerasContentTray
              description={source.expected_backend_route}
              kicker="Recorded Backend Signal"
            />
            <TerasContentTray kicker="Evidence Captured">
              <TerasDialogMetadata ariaLabel="Supporting records" items={intakeEvidenceMetadata(source)} />
            </TerasContentTray>
          </TerasTrayStack>
        </TerasPanel>
      </TerasDetailGrid>
    </TerasDialog>
  );
}
