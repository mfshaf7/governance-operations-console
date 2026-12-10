"use client";

import { useState } from "react";
import {
  TerasActionButton,
  TerasActionRow,
  TerasContentTray,
  TerasDialog,
  TerasDocument,
  TerasNoteField,
  TerasPanel,
  TerasPanelHeader,
  TerasPanelStack,
  TerasReadoutField,
} from "@/teras";
import type { PreparedProposalHandoff, ProposalTargetApplicationResult } from "../../../../live-runtime/proposal-live-types.ts";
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
  preparedHandoff,
  projection,
  routeSelectionDraft,
  targetApplication,
}: {
  draft: ProposalHandoffDraft;
  onCancelTargetApplication: () => void;
  onApplyDraft: () => void;
  onNotesChange: (notes: string) => void;
  previewMode: boolean;
  preparedHandoff: PreparedProposalHandoff | null;
  projection: ProposalHandoffStepProjection;
  routeSelectionDraft: ProposalRouteSelectionDraft;
  targetApplication?: ProposalTargetApplicationResult | null;
}) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const {
    canApply, handoffRecorded, primaryActionLabel, repositoryGateBlocked, targetApplicationCanCancel, workflowBlocked,
  } = projection;
  const readOnly = handoffRecorded || workflowBlocked || repositoryGateBlocked;
  const review = targetApplication?.review;
  const notesReadOnly = readOnly || Boolean(preparedHandoff || targetApplication);
  const noteLabel = preparedHandoff?.excerpt ? "Handoff note excerpt" : "Handoff notes";
  const notes = preparedHandoff ? preparedHandoff.notes : handoffRecorded && !previewMode ? null : draft.notes;
  const reviewOpen = review?.state === "open" && review.repository === "workspace-prototype-studio";
  const invalidNotes = proposalWorkflowTextLength(draft.notes) > proposalWorkflowTextLimit;
  const guidance = routeSelectionDraft.routeTarget === "Delivery"
    ? "Delivery records Intake automatically. Continue in Work Design."
    : previewMode ? "Preview records the handoff locally." : "This opens a pull request for review in Prototype Studio.";

  return (
    <>
      <TerasPanel
        density="compact"
        frame="padded"
        fit="fill"
        layout={readOnly ? "header-body" : "header-body-footer"}
        overflow="hidden"
        spacing="tight"
        treatment="neutral"
      >
        <TerasPanelHeader
          description={preparedHandoff?.excerpt ? "History provides the first 1,000 characters of these notes." : notesReadOnly ? "Review the available handoff notes." : guidance}
          kicker={handoffRecorded ? "Recorded handoff" : preparedHandoff ? "Prepared handoff" : "Handoff draft"}
          title="Handoff notes"
        />
        <TerasPanelStack fill="first">
          {notesReadOnly ? (
            <TerasReadoutField
              label={noteLabel}
              scrollHeight="fill"
              value={notes?.trim() ? <TerasDocument ariaLabel={noteLabel} content={notes} /> : "No handoff notes are available in this record."}
            />
          ) : (
            <TerasNoteField
              fill
              aria-label="Handoff notes"
              aria-invalid={invalidNotes}
              density="compact"
              label={proposalWorkflowTextLabel("Handoff notes", draft.notes)}
              onValueChange={onNotesChange}
              placeholder="Record any context the receiving workspace should know."
              status={invalidNotes ? "Over limit" : undefined}
              value={draft.notes}
            />
          )}
          {reviewOpen ? (
            <TerasContentTray kicker="Review the Prototype handoff" actionsLayout="inline"
              description="Review and merge the proposed Studio entry before the Console can confirm the handoff."
              actions={<a href={`https://github.com/mfshaf7/workspace-prototype-studio/pull/${review.number}`} rel="noopener noreferrer" target="_blank">Open pull request #{review.number}</a>} />
          ) : review?.merged && targetApplication?.status !== "succeeded" ? (
            <TerasContentTray kicker={targetApplication && projection.canApply ? "Review merged" : "Verifying the Prototype entry"}
              description="The handoff completes when Prototype Studio confirms the entry." />
          ) : null}
        </TerasPanelStack>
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
