"use client";

import {
  limitProposalEdit, proposalTextHint, proposalDescriptionLimit, proposalTitleLimit,
} from "../../../work-model/proposal-text-limits.ts";
import {
  TerasActionButton,
  TerasFieldStack,
  TerasContentTray,
  TerasModalShell,
  TerasLoadingState,
  TerasNoteField,
  TerasTextField,
} from "@/teras";

export function ProposalCaptureModal({
  canSubmit,
  pending = false,
  checking = false,
  outcomeUnknown = false,
  canRetry = false,
  error = null,
  previewMode,
  context,
  onClose,
  onContextChange,
  onSubmit,
  onTitleChange,
  open,
  title,
}: {
  canSubmit: boolean;
  pending?: boolean;
  checking?: boolean;
  outcomeUnknown?: boolean;
  canRetry?:boolean;
  error?: string | null;
  previewMode: boolean;
  context: string;
  onClose: () => void;
  onContextChange: (value: string) => void;
  onSubmit: () => void;
  onTitleChange: (value: string) => void;
  open: boolean;
  title: string;
}) {
  if (!open) {
    return null;
  }

  const counter = (value: string, limit: number) => (
    <small role="status" aria-atomic="true">
      {outcomeUnknown && Array.from(value).length > limit
        ? "Checking the original text as submitted."
        : proposalTextHint(value, limit)}
    </small>
  );
  return (
    <TerasModalShell
      bodyLayout="scroll"
      height="content"
      width="standard"
      description={outcomeUnknown ? "Keep the original details while checking whether this proposal was saved." : "Record an idea or problem before deciding how to develop it."}
      footer={
        <>
          <TerasActionButton disabled={pending} onClick={onClose} emphasis="secondary">
            Back to Register
          </TerasActionButton>
          {pending ? <TerasLoadingState announceOnly label={checking ? "Checking whether the proposal was saved…" : "Saving proposal…"} /> : null}
          <TerasActionButton busy={pending} busyLabel={checking ? "Checking save…" : "Saving…"} disabled={!canSubmit} onClick={onSubmit}>
            {outcomeUnknown ? canRetry ? "Retry original capture" : "Check capture result" : "Create proposal"}
          </TerasActionButton>
        </>
      }
      kicker="Proposal"
      onClose={onClose}
      surfaceId="proposal-capture"
      title="Capture Proposal"
    >
      <TerasFieldStack data-proposal-capture-modal="true" spacing="comfortable">
        <TerasTextField
          disabled={pending || outcomeUnknown}
          aria-label="Proposal title"
          label="Proposal title"
          aria-invalid={!outcomeUnknown && Array.from(title).length > proposalTitleLimit}
          helper={counter(title, proposalTitleLimit)}
          onValueChange={next => onTitleChange(limitProposalEdit(title, next, proposalTitleLimit))}
          placeholder="New workspace proposal"
          value={title}
        />
        <TerasNoteField
          disabled={pending || outcomeUnknown}
          aria-label="Proposal context"
          label="Describe your idea"
          aria-invalid={!outcomeUnknown && Array.from(context).length > proposalDescriptionLimit}
          helper={counter(context, proposalDescriptionLimit)}
          onValueChange={next => onContextChange(limitProposalEdit(context, next, proposalDescriptionLimit))}
          placeholder="What is the idea or problem? What outcome do you want?"
          value={context}
        />
        {error ? <p role="alert">{error}</p> : null}
        <TerasContentTray kicker="What happens next">
          {previewMode
            ? "Creates a local preview proposal. No backend proposal is sent."
            : "Save the idea to your backlog. Review it, choose a direction, then hand it over when ready."}
        </TerasContentTray>
      </TerasFieldStack>
    </TerasModalShell>
  );
}
