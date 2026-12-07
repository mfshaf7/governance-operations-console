"use client";

import { useState } from "react";
import {
  TerasActionButton,
  TerasActionRow,
  TerasContentRegion,
  TerasContentTray,
  TerasDialog,
  TerasNoteField,
  TerasPanel,
  TerasPanelHeader,
} from "@/teras";
import type { ProposalTargetApplicationResult } from "../../../../live-runtime/proposal-live-types.ts";
import type { ProposalRouteSelectionDraft } from "../../../../work-model/proposal-disposition-model.ts";
import type { ProposalHandoffDraft } from "../../../../work-model/proposal-handoff-model.ts";
import { proposalWorkflowTextLabel, proposalWorkflowTextLength, proposalWorkflowTextLimit } from "../../../../work-model/proposal-text-limits.ts";
import type { ProposalHandoffStepProjection } from "./proposal-handoff-step-view-model.ts";

export function ProposalHandoffApplyPanel({
  draft,
  onCancelTargetApplication,
  onApplyDraft,
  onNotesChange,
  previewMode,
  projection,
  routeSelectionDraft,
  targetApplication,
  targetApplicationError,
  waitingForRepository,
}: {
  draft: ProposalHandoffDraft;
  onCancelTargetApplication: () => void;
  onApplyDraft: () => void;
  onNotesChange: (notes: string) => void;
  previewMode: boolean;
  projection: ProposalHandoffStepProjection;
  routeSelectionDraft: ProposalRouteSelectionDraft;
  targetApplication?: ProposalTargetApplicationResult | null;
  targetApplicationError?: string | null;
  waitingForRepository: boolean;
}) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const {
    canApply, handoffActionDescription, handoffPanelTitle, handoffRecorded, handoffStatusLabel,
    handoffTone, primaryActionLabel, repositoryGateBlocked, targetApplicationCanCancel, workflowBlocked,
  } = projection;
  const readOnly = handoffRecorded || workflowBlocked || repositoryGateBlocked;
  const review = targetApplication?.review;
  const notesReadOnly = readOnly || Boolean(targetApplication);
  const reviewOpen = review?.state === "open" && review.repository === "workspace-prototype-studio";
  const invalidNotes = proposalWorkflowTextLength(draft.notes) > proposalWorkflowTextLimit;
  const guidance = routeSelectionDraft.routeTarget === "Delivery"
    ? "Delivery records Intake automatically. The work then continues in Work Design."
    : previewMode ? "Preview records the handoff locally." : "This opens a pull request for review in Prototype Studio.";

  if (waitingForRepository) {
    return (
      <TerasPanel frame="padded" treatment="rail" fit="content" spacing="normal" tone="warn">
        <TerasPanelHeader
          description="Handoff can continue once the repository request is confirmed."
          kicker="Readiness"
          title="Handoff blocked"
        />
      </TerasPanel>
    );
  }

  return (
    <>
      <TerasPanel frame="padded" treatment="rail" fit="fill" layout="header-body" overflow="hidden" spacing="normal" tone={handoffTone}>
        <TerasPanelHeader
          description={handoffActionDescription}
          kicker="Handoff Gate"
          statusLabel={handoffRecorded ? handoffStatusLabel : undefined}
          statusTone={handoffTone}
          title={handoffPanelTitle}
        />
        <TerasContentRegion fill scroll gap="normal">
          {!readOnly || draft.notes.trim() ? (
            <TerasNoteField
              aria-label="Handoff notes"
              aria-invalid={invalidNotes}
              density="compact"
              label={proposalWorkflowTextLabel("Handoff notes", draft.notes)}
              onValueChange={onNotesChange}
              placeholder="Record any context the receiving workspace should know."
              readOnly={notesReadOnly}
              value={draft.notes}
            />
          ) : null}
          {invalidNotes ? <TerasContentTray kicker="Shorten the handoff notes before submitting" /> : null}
          {targetApplicationError ? (
            <TerasContentTray kicker="The Prototype handoff needs attention" description="Check the existing handoff before sending another request." />
          ) : null}
          {reviewOpen ? (
            <TerasContentTray kicker="Waiting for Prototype review" description="After the pull request is reviewed and merged, check its status here.">
              <a href={`https://github.com/mfshaf7/workspace-prototype-studio/pull/${review.number}`} rel="noopener noreferrer" target="_blank">Open pull request #{review.number}</a>
            </TerasContentTray>
          ) : review?.merged && targetApplication?.status !== "succeeded" ? (
            <TerasContentTray kicker={targetApplication && projection.canApply ? "Review merged" : "Verifying the Prototype entry"}
              description="The handoff completes when Prototype Studio confirms the entry." />
          ) : !readOnly && !targetApplication ? <TerasContentTray kicker="What happens next" description={guidance} /> : null}
          {!readOnly ? (
            <TerasActionRow>
              <TerasActionButton data-proposal-handoff-primary-action="true" disabled={!canApply} onClick={onApplyDraft}>
                {primaryActionLabel}
              </TerasActionButton>
              {targetApplicationCanCancel ? (
                <TerasActionButton emphasis="secondary" onClick={() => setConfirmCancel(true)}>Cancel Prototype handoff</TerasActionButton>
              ) : null}
            </TerasActionRow>
          ) : null}
        </TerasContentRegion>
      </TerasPanel>
      <TerasDialog
        actions={(
          <TerasActionRow>
            <TerasActionButton emphasis="secondary" onClick={() => setConfirmCancel(false)}>Keep review</TerasActionButton>
            <TerasActionButton tone="danger" onClick={() => { setConfirmCancel(false); onCancelTargetApplication(); }}>Cancel handoff</TerasActionButton>
          </TerasActionRow>
        )}
        contentOverflow="auto"
        description="This closes the pull request if it is still open. If it has already merged, the Console checks the recorded result."
        height="content"
        kicker="Prototype Studio"
        onClose={() => setConfirmCancel(false)}
        open={confirmCancel}
        title="Cancel Prototype handoff?"
        width="compact"
      />
    </>
  );
}
