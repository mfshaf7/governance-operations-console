"use client";

import {
  ChevronDown,
  ChevronRight,
  Maximize2,
  MessageSquareText,
  Minimize2,
  PanelTop,
  SendHorizonal,
  Shield,
  Square,
} from "lucide-react";
import { createPortal } from "react-dom";
import { useAgentModalPresentation } from "../state/use-agent-modal-presentation.ts";
import { TerasActionButton, TerasAdvisorStatusBar, TerasConversationRecovery, TerasDialog, TerasLoadingState, TerasModalFoundation, TerasNewConversationButton, TerasStatusPill } from "@/teras";
import { useAgentConsoleSession } from "../state/agent-console-session-provider";
import { useAgentDockPortal } from "../state/use-agent-dock-portal";
import type { AgentContextCandidate } from "../../console-shell/context/agent-context-candidate";
import type { AgentInteractionMode } from "../model/agent-context-policy";
import type { AgentProviderStatus } from "../model/agent-provider-status";
import { agentConnectionPresentation } from "../model/agent-provider-status";
import type { AgentConsolePlacement } from "../state/agent-console-session-provider";
import { useAgentConsoleController } from "../state/use-agent-console-controller";

export function ModelInteractionDock({
  className = "",
  contextCandidate: focusedContextCandidate,
  workspaceContextCandidate = null,
  contextFallbackLabel = "No active context",
  listenForOpenEvent = true,
  placement,
  providerStatus,
  title = "Agent Console",
}: {
  className?: string;
  contextFallbackLabel?: string;
  contextCandidate: AgentContextCandidate | null;
  workspaceContextCandidate?: AgentContextCandidate | null;
  listenForOpenEvent?: boolean;
  placement: AgentConsolePlacement;
  providerStatus: AgentProviderStatus | null;
  title?: string;
}) {
  const { agentContextMode: selectedMode } = useAgentConsoleSession();
  const contextCandidate = selectedMode === "workspace" ? workspaceContextCandidate : focusedContextCandidate;
  const portal = useAgentDockPortal(placement === "floating");
  const {
    agentBusy,
    agentContextMode,
    agentPrompt,
    agentTranscript,
    agentTranscriptRef,
    contextModeChanging,
    contextLabel,
    contextDetailsOpen,
    contextPill,
    contextPillTone,
    contextSummary,
    contextTitle,
    dockStyle,
    floatingDockConstrainedByModal,
    modeMenuOpen,
    handleAgentCancel,
    handleAgentContextModeChange,
    handleAgentPromptKeyDown,
    handleAgentSubmit,
    handleDockPointerDown,
    handleDockPointerMove,
    handleDockPointerUp,
    isFloatingDock,
    modeLabel,
    modelDockExpanded,
    setAgentPrompt,
    setModeMenuOpen,
    setContextDetailsOpen,
    setModelDockExpanded,
    savedConversationStatus,
    canSubmitConversation,
    conversationControls,
    effectiveContext,
    newConversation,
    projectContext,
  } = useAgentConsoleController({
    contextCandidate,
    workspaceContextCandidate,
    contextFallbackLabel,
    listenForOpenEvent,
    placement,
    providerStatus,
  });
  const { titleId: modalTitleId, presentationRef } = useAgentModalPresentation(modelDockExpanded);
  const modeOptions: AgentInteractionMode[] = ["focused", "workspace"];
  const workspaceModeAvailable = workspaceContextCandidate?.scope === "workspace" && workspaceContextCandidate.sourceMode !== "unavailable";
  async function selectMode(mode: AgentInteractionMode) {
    if (await handleAgentContextModeChange(mode)) {
      setModeMenuOpen(false);
      presentationRef.current?.querySelector<HTMLButtonElement>(".model-dock-mode-select")?.focus();
    }
  }

  const resetting = newConversation.pending;
  const contextCheckId = `agent-context-check-${placement}`;
  const contextSummaryId = `agent-context-summary-${placement}`;
  const projectContextId = `agent-project-context-${placement}`;
  const showProjectContext = projectContext.enabled && Boolean(projectContext.available.length || projectContext.selected);

  const presentation = (
    <>
      {modelDockExpanded && !floatingDockConstrainedByModal ? (
        <button
          aria-label={`Close ${title} modal`}
          className={`model-dock-backdrop ${isFloatingDock ? "model-dock-backdrop-floating" : ""}`.trim()}
          type="button"
          onClick={() => setModelDockExpanded(false)}
        />
      ) : null}
      <div
        aria-label={title}
        aria-modal={modelDockExpanded && !floatingDockConstrainedByModal}
        className={`model-dock rounded-3xl p-4 ${
          modelDockExpanded ? `model-dock-expanded ${floatingDockConstrainedByModal ? "" : "model-dock-modal"}` : ""
        } ${className}`.trim()}
        role="region"
        style={dockStyle}
        hidden={portal.blocked}
        onKeyDownCapture={(event) => {
          // A native recovery dialog is portaled outside this dock.
          if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return;
          if (event.key === "Escape" && modeMenuOpen) {
            event.preventDefault(); event.stopPropagation(); setModeMenuOpen(false);
            event.currentTarget.querySelector<HTMLButtonElement>(".model-dock-mode-select")?.focus();
            return;
          }
          if (portal.host && modelDockExpanded && event.key === "Escape") {
            event.preventDefault(); event.stopPropagation(); setModelDockExpanded(false);
            event.currentTarget.querySelector<HTMLButtonElement>(".model-dock-expand")?.focus();
          }
        }}
        data-agent-console-dock
        ref={presentationRef}
      >
        <div
          className="model-dock-header mb-3 flex items-center justify-between gap-3"
          title={modelDockExpanded ? undefined : "Drag agent console"}
          onPointerCancel={handleDockPointerUp}
          onPointerDown={handleDockPointerDown}
          onPointerMove={handleDockPointerMove}
          onPointerUp={handleDockPointerUp}
        >
          <div className="model-dock-identity flex min-w-0 items-center gap-3">
            <span className="model-dock-icon">
              <MessageSquareText className="h-4 w-4" />
            </span>
            <div className="model-dock-identity-copy min-w-0">
              <p id={modalTitleId} className="model-dock-title mono text-[11px] font-bold uppercase">
                {title}
              </p>
            </div>
          </div>
          <div className="model-dock-header-actions">
            <div
              className="model-dock-mode-select-wrap"
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setModeMenuOpen(false);
              }}
            >
              <span>Mode</span>
              <button
                aria-label={isFloatingDock ? "Floating agent context mode" : "Agent context mode"}
                aria-expanded={modeMenuOpen}
                className="model-dock-mode-select"
                disabled={agentBusy || contextModeChanging}
                type="button"
                onClick={() => setModeMenuOpen((current) => !current)}
              >
                {modeLabel}
                <ChevronRight className="h-3 w-3" />
              </button>
              {modeMenuOpen ? (
                <div className="model-dock-mode-menu rounded-2xl p-1">
                  {modeOptions.map((mode) => {
                    const label = mode === "focused" ? "Focus" : "Workspace";

                    return (
                      <button
                        key={mode}
                        aria-pressed={agentContextMode === mode}
                        className="model-dock-mode-menu-item"
                        data-active={agentContextMode === mode ? "true" : "false"}
                        disabled={agentBusy || contextModeChanging || resetting || (mode === "workspace" && !workspaceModeAvailable)}
                        title={
                          mode === "workspace"
                            ? "Workspace mode requires a current workspace context candidate."
                            : undefined
                        }
                        type="button"
                        onClick={() => void selectMode(mode)}
                      >
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
            <button
              aria-label={modelDockExpanded ? "Compact agent interaction console" : "Expand agent interaction console"}
              className="model-dock-expand model-dock-expand-small rounded-full"
              title={modelDockExpanded ? "Compact agent interaction console" : "Expand agent interaction console"}
              type="button"
              onClick={() => setModelDockExpanded((current) => !current)}
            >
              {modelDockExpanded ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
        <section className="model-dock-context-card mb-3" aria-label={contextLabel} data-details-open={contextDetailsOpen}>
          <span className="model-dock-context-icon" aria-hidden="true"><PanelTop size={16} /></span>
          <div className="min-w-0">
            <div className="model-dock-context-heading">
              <span className="model-dock-context-label">{contextLabel}</span>
              {contextPillTone === "missing" ? <TerasStatusPill tone="warn">{contextPill}</TerasStatusPill>
                : contextPillTone === "admitted" ? (
                  <span className="model-dock-context-check">
                    <span role="img" aria-label="Context check" aria-describedby={contextCheckId} tabIndex={0}>
                      <TerasStatusPill tone="muted" size="compact"><Shield aria-hidden="true" size={12} /></TerasStatusPill>
                    </span>
                    <span id={contextCheckId} role="tooltip">{contextPill}</span>
                  </span>
                ) : <span className="model-dock-context-state">{contextPill}</span>}
            </div>
            <h3 className="model-dock-context-title" title={contextTitle}>{contextTitle}</h3>
            <p className="model-dock-context-summary" id={contextSummaryId} title={contextSummary}>{contextSummary}</p>
          </div>
          {isFloatingDock ? (
            <div className="model-dock-context-toggle">
              <TerasActionButton
                emphasis="secondary"
                size="table-compact"
                aria-label="Context details"
                title="Context details"
                aria-expanded={contextDetailsOpen}
                aria-controls={showProjectContext ? `${contextSummaryId} ${projectContextId}` : contextSummaryId}
                onClick={() => setContextDetailsOpen(open => !open)}
              >
                <ChevronDown aria-hidden="true" size={16} />
              </TerasActionButton>
            </div>
          ) : null}
          {showProjectContext ? <div id={projectContextId} className="model-dock-context-item flex min-w-0 items-center gap-2 text-xs">
            <label htmlFor={`project-context-${placement}`}>Item context</label>
            <select id={`project-context-${placement}`} aria-label="Item context" className="model-dock-mode-select min-w-0 flex-1" disabled={agentBusy}
              value={projectContext.selected ? `${projectContext.selected.kind}:${projectContext.selected.id}` : ""} onChange={event => projectContext.choose(event.target.value)}>
              <option value="">Page overview</option>
              {[...projectContext.available,...(projectContext.selected && !projectContext.available.some(item => item.kind === projectContext.selected!.kind && item.id === projectContext.selected!.id) ? [projectContext.selected] : [])].map(item => <option key={`${item.kind}:${item.id}`} value={`${item.kind}:${item.id}`}>{item.title} · {item.kind}</option>)}
            </select>
          </div> : null}
        </section>
        <div className="model-dock-input-shell terminal-shell rounded-2xl p-3">
          <TerasAdvisorStatusBar connection={agentConnectionPresentation(providerStatus)} conversationStatus={savedConversationStatus}
            actions={<>
              <TerasConversationRecovery key={effectiveContext?.id ?? agentContextMode}
                history={conversationControls} disabled={agentBusy} dialogClassName="model-dock-conversation-recovery" />
              <TerasNewConversationButton
                disabled={agentBusy || contextModeChanging || resetting || !conversationControls.ready}
                onClick={newConversation.request}
              />
            </>} />
          <form className="flex min-h-0 flex-1 flex-col" onSubmit={event => { if (resetting) event.preventDefault(); else handleAgentSubmit(event); }}>
            <div
              ref={agentTranscriptRef}
              role="log"
              aria-label="Agent messages"
              tabIndex={0}
              className="terminal-transcript mono"
            >
              {contextModeChanging ? <TerasLoadingState inline label="Changing agent mode…" /> : null}
              {agentTranscript.map((entry) => (
                <div
                  key={entry.id}
                  className={`terminal-entry terminal-entry-${entry.kind}`}
                >
                  {entry.kind === "operator" ? (
                    <>
                      <span className="terminal-prompt">operator@workspace:~$</span>
                      <span className="terminal-command">{entry.text}</span>
                    </>
                  ) : (
                    <>
                      <span className="terminal-speaker">
                        {entry.kind === "agent"
                          ? `agent[${entry.model ?? providerStatus?.model ?? "governed"}]`
                          : entry.kind}
                      </span>
                      <pre>{entry.text}</pre>
                    </>
                  )}
                </div>
              ))}
              {agentBusy && agentTranscript.at(-1)?.kind !== "agent" ? (
                <div className="terminal-entry terminal-entry-agent">
                  <span className="terminal-speaker">
                    agent[{providerStatus?.model ?? "governed"}]
                  </span>
                  <TerasLoadingState inline label="Processing request…" />
                </div>
              ) : null}
            </div>
            <div className="terminal-active-line">
              <span className="terminal-prompt mono">operator@workspace:~$</span>
              <textarea
                aria-label="Agent terminal command input"
                readOnly={resetting}
                className="model-dock-input terminal-input mono"
                disabled={agentBusy || contextModeChanging}
                placeholder='ask "what should I inspect next?"'
                rows={2}
                value={agentPrompt}
                onChange={(event) => setAgentPrompt(event.target.value)}
                onKeyDown={handleAgentPromptKeyDown}
              />
            </div>
            <div className="terminal-footer mt-2 flex items-center justify-between gap-3">
              <span className="terminal-footer-hint mono text-[10px] uppercase">
                Enter sends / Shift+Enter adds a line
              </span>
              <button
                aria-label={contextModeChanging ? "Changing agent mode" : agentBusy ? "Cancel agent request" : "Run agent command"}
                className="model-dock-send terminal-run-button rounded-full px-3 py-1.5 text-xs"
                disabled={resetting || contextModeChanging || (!agentBusy && (!agentPrompt.trim() || !canSubmitConversation))}
                type={agentBusy ? "button" : "submit"}
                onClick={agentBusy ? handleAgentCancel : undefined}
              >
                {agentBusy ? (
                  <Square className="h-3.5 w-3.5" />
                ) : (
                  <SendHorizonal className="h-3.5 w-3.5" />
                )}
                {contextModeChanging ? "switching" : agentBusy ? "cancel" : "run"}
              </button>
            </div>
          </form>
        </div>
      </div>
      <TerasDialog
        title="Start a new conversation?"
        kicker="Unsent message"
        description="Starting a new conversation discards the message you are still writing."
        open={newConversation.confirmationOpen}
        onClose={newConversation.cancel}
        role="alertdialog"
        width="compact"
        contentOverflow="auto"
        height="content"
        closeDisabled={resetting}
        busy={resetting}
        busyLabel="Starting a new conversation…"
        actions={<>
          <TerasActionButton autoFocus disabled={resetting} onClick={newConversation.cancel} emphasis="secondary">
            Keep editing
          </TerasActionButton>
          <TerasActionButton disabled={resetting} onClick={newConversation.confirm} emphasis="primary" tone="danger">
            Start new
          </TerasActionButton>
        </>}
      />
    </>
  );
  if (portal.host) return createPortal(presentation, portal.host);
  if (modelDockExpanded && !floatingDockConstrainedByModal) return (
    <TerasModalFoundation ariaLabelledBy={modalTitleId} className="model-dock-native"
      open onRequestClose={() => setModelDockExpanded(false)}>
      {presentation}
    </TerasModalFoundation>
  );
  return presentation;
}
