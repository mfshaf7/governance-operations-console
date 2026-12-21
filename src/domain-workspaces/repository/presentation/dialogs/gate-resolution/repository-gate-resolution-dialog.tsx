"use client";

import { useState, type ComponentProps } from "react";
import { TerasActionButton, TerasDraftCloseGuardDialog, TerasModalShell } from "@/teras";
import { RepositoryProposalGatePanel } from "./repository-proposal-gate-panel.tsx";

export function RepositoryGateResolutionDialog({ onClose, canonical }: {
  onClose: () => void;
  canonical: ComponentProps<typeof RepositoryProposalGatePanel>;
}) {
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null);
  const busy = attachmentBusy || canonical.runtime.pending;
  const openOnboarding = canonical.onOpenOnboarding;

  function requestLeave(leave: () => void) {
    if (busy) return;
    if (dirty) setPendingLeave(() => leave);
    else leave();
  }

  function requestClose() {
    requestLeave(onClose);
  }

  return <>
    <TerasModalShell busy={canonical.runtime.pending} busyLabel="Confirming the repository…" bodyLayout="scroll" height="content" width="standard"
      description="Review the Proposal requirement and confirm its verified repository."
      kicker="Repository request" onClose={requestClose} surfaceId="repository-gate-resolution"
      footer={<TerasActionButton emphasis="secondary" disabled={busy} onClick={requestClose}>Back to Requests</TerasActionButton>}
      title="Repository request">
      <RepositoryProposalGatePanel {...canonical} onDirtyChange={setDirty} onBusyChange={setAttachmentBusy}
        onOpenOnboarding={openOnboarding ? providerId => requestLeave(() => openOnboarding(providerId)) : undefined} />
    </TerasModalShell>
    <TerasDraftCloseGuardDialog open={pendingLeave !== null} title="Discard request changes?"
      kicker="Repository request" description="Your unsaved changes to this request will be lost."
      leaveLabel="Discard draft" onKeepEditing={() => setPendingLeave(null)} onLeave={() => {
        setPendingLeave(null);
        pendingLeave?.();
      }} />
  </>;
}
