"use client";

import type {ReactNode} from "react";
import {
  TerasActionButton, TerasContentTray, TerasDialog, TerasFieldStack, TerasNoteField,
} from "@/teras";
import {minimumRepositoryApprovalLength} from "../../domain/repository-provisioning-settings.ts";

export function RepositoryApprovalDialog({
  title, description, children, backLabel, confirmLabel, busyLabel, placeholder, previewMessage, unavailableMessage,
  canReview, canSubmit, pending, note, onNoteChange, onBack, onConfirm,
}: {
  title: string;
  description: string;
  children: ReactNode;
  backLabel: string;
  confirmLabel: string;
  busyLabel: string;
  placeholder: string;
  previewMessage?: string;
  unavailableMessage: string;
  canReview: boolean;
  canSubmit: boolean;
  pending: boolean;
  note: string;
  onNoteChange: (note: string) => void;
  onBack: () => void;
  onConfirm: () => void;
}) {
  const remaining = minimumRepositoryApprovalLength - note.trim().length;
  return <TerasDialog open contentOverflow="auto" height="content" width="standard"
    kicker="Repository approval" title={title} description={description}
    busy={pending} busyLabel={busyLabel} closeDisabled={pending} closeLabel="Close review" onClose={onBack}
    actions={<>
      <TerasActionButton emphasis="secondary" disabled={pending} onClick={onBack}>{backLabel}</TerasActionButton>
      <TerasActionButton data-repository-request-submit="true" disabled={!canSubmit || pending || !!previewMessage || remaining > 0}
        aria-busy={pending || undefined} onClick={onConfirm}>{confirmLabel}</TerasActionButton>
    </>}>
    <TerasFieldStack spacing="loose">
      {children}
      {previewMessage ? <TerasContentTray kicker="Preview only" description={previewMessage} />
        : !pending && !canReview ? <TerasContentTray role="alert" title="Review unavailable"
          description={unavailableMessage} /> : null}
      <TerasNoteField label="Approval note" minimumHeight="short" required minLength={minimumRepositoryApprovalLength}
        disabled={pending} value={note} aria-invalid={Boolean(note) && remaining > 0}
        helper={<span role="status">{remaining === minimumRepositoryApprovalLength
          ? `Enter at least ${minimumRepositoryApprovalLength} characters. Leading and trailing spaces do not count.`
          : remaining > 0 ? `Enter ${remaining} more character${remaining === 1 ? "" : "s"}.` : "Minimum length met."}</span>}
        placeholder={placeholder} onValueChange={onNoteChange} />
    </TerasFieldStack>
  </TerasDialog>;
}
