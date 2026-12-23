"use client";

import { TerasActionButton, TerasDialog } from "@/teras";

export function AgentNewConversationDialog({
  confirmationOpen,
  pending: resetting,
  cancel,
  confirm,
}: {
  confirmationOpen: boolean;
  pending: boolean;
  cancel: () => void;
  confirm: () => void;
}) {
  return (
      <TerasDialog
        title="Start a new conversation?"
        kicker="Unsent message"
        description="Your unsent message will be discarded."
        open={confirmationOpen}
        onClose={cancel}
        role="alertdialog"
        width="compact"
        contentOverflow="auto"
        height="content"
        closeDisabled={resetting}
        busy={resetting}
        busyLabel="Starting a new conversation…"
        actions={<>
          <TerasActionButton autoFocus disabled={resetting} onClick={cancel} emphasis="secondary">
            Keep editing
          </TerasActionButton>
          <TerasActionButton disabled={resetting} onClick={confirm} emphasis="primary" tone="danger">
            Start new
          </TerasActionButton>
        </>}
      />
  );
}
