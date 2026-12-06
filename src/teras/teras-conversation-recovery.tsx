"use client";

import { useState } from "react";
import { TerasActionButton } from "./teras-action";
import { TerasDialog } from "./teras-dialog";

export type TerasConversationHistoryActions = {
  ready: boolean;
  saveError: boolean;
  conflict: boolean;
  hasEarlier: boolean;
  onShowEarlier: () => void;
  onRetrySave: () => void | Promise<void>;
  onUseCurrentContext: () => void;
  onUseServer: () => void | Promise<void>;
  onKeepLocal: () => void | Promise<void>;
};

export function TerasConversationRecovery({ history, disabled = false, dialogClassName }: {
  history: TerasConversationHistoryActions;
  disabled?: boolean;
  dialogClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const { conflict, hasEarlier, ready, saveError } = history;
  const needsRecovery = saveError || conflict;
  const historyUnavailable = saveError && !ready;
  const title = conflict ? "Choose a conversation copy" : historyUnavailable
    ? "Conversation history unavailable" : "Conversation couldn’t be saved";
  const description = conflict
    ? "Continue with the server conversation or save the conversation from this browser."
    : historyUnavailable
      ? "Try loading your saved messages again, or continue with the current context in a temporary conversation. Temporary messages aren’t saved to the server."
      : "Retry saving the conversation. Your working messages are still available in this browser.";

  function choose(action: () => void | Promise<void>) {
    setOpen(false);
    void action();
  }

  if (!needsRecovery) {
    return hasEarlier ? <TerasActionButton size="table-compact" emphasis="secondary"
      aria-label="Show earlier messages" onClick={history.onShowEarlier}>History</TerasActionButton> : null;
  }

  return <>
    <TerasActionButton size="table-compact" emphasis="secondary"
      aria-haspopup="dialog" aria-label="Conversation recovery options"
      onClick={() => setOpen(true)}>Recovery</TerasActionButton>
    <TerasDialog
      className={dialogClassName}
      title={title}
      kicker="Conversation"
      description={description}
      open={open}
      onClose={() => setOpen(false)}
      width="compact"
      contentOverflow="auto"
      height="content"
      actions={<>
        {hasEarlier ? <TerasActionButton emphasis="secondary"
          onClick={() => choose(history.onShowEarlier)}>Earlier messages</TerasActionButton> : null}
        {conflict ? <>
          <TerasActionButton emphasis="secondary" disabled={disabled}
            onClick={() => choose(history.onKeepLocal)}>Save browser conversation</TerasActionButton>
          <TerasActionButton emphasis="primary" disabled={disabled}
            onClick={() => choose(history.onUseServer)}>Load server conversation</TerasActionButton>
        </> : <>
          {historyUnavailable ? <TerasActionButton emphasis="secondary" disabled={disabled}
            onClick={() => choose(history.onUseCurrentContext)}>Continue without history</TerasActionButton> : null}
          <TerasActionButton emphasis="primary" disabled={disabled}
            onClick={() => choose(history.onRetrySave)}>{historyUnavailable ? "Retry loading history" : "Retry saving"}</TerasActionButton>
        </>}
      </>}
    />
  </>;
}
