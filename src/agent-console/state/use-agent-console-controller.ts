"use client";

import { lockTerasDocumentScroll } from "../../teras/teras-document-scroll-lock";
import {
  createAgentInvocation,
  isAgentRequestAbortReason,
  settleAgentInvocation,
  type AgentInvocationFailureCode,
  type AgentInvocationSettlement,
  type AgentTerminalEntry,
} from "../model/agent-console-session";
import {
  evaluateAgentContextPolicy,
  type AgentInteractionMode,
} from "../model/agent-context-policy";
import { inspectAgentInput } from "../model/agent-input-policy";
import { useFocusedDraftScope, useAvailableProjectContexts } from "./draft-advisor-scope-provider";
import { selectedProjectCandidate, selectedProjectKey, type ProjectContextChoice } from "../model/selected-project-context.ts";
import { useAdvisorConversation } from "./use-advisor-conversation.ts";
import { advisorConversationWindow, conversationBindingText } from "../model/advisor-conversation.ts";
import { advisorScopeIdentity, type AdvisorScope } from "../model/advisor-drafts";
import {
  deriveAgentProviderReadinessState,
  isAgentProviderStatus,
  retainStaleAgentProviderObservation,
  type AgentProviderStatus,
} from "../model/agent-provider-status";
import {
  type AgentConsolePlacement,
  useAgentConsoleSession,
} from "./agent-console-session-provider";
import {
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  formatAgentContextCandidate,
  type AgentContextCandidate,
} from "../../console-shell/context/agent-context-candidate";

function terminalEntry(
  kind: AgentTerminalEntry["kind"],
  text: string,
  model?: string | null,
): AgentTerminalEntry {
  return {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    kind,
    model,
    text,
  };
}

const localTerminalCommands = new Set([
  "clear",
  "context",
  "help",
  "mode",
  "reset",
  "status",
  "why this context?",
]);

function agentInteractionModeLabel(mode: AgentInteractionMode) {
  return mode === "focused"
    ? "Focus"
    : mode === "workspace"
      ? "Workspace"
      : "General";
}

function governedResponseHeaderMismatch(response: Response) {
  const actual = {
    admitted: response.headers.get("X-Agent-Context-Admitted"),
    artifact: response.headers.get("X-Agent-Context-Artifact"),
    cggReceipt: response.headers.get("X-Agent-CGG-Receipt"),
    invocation: response.headers.get("X-Agent-Invocation"),
    receipt: response.headers.get("X-Agent-Receipt"),
    receiptDigest: response.headers.get("X-Agent-Receipt-Digest"),
    session: response.headers.get("X-Agent-Session"),
  };

  if (
    actual.admitted !== "true" ||
    !actual.cggReceipt ||
    !actual.invocation ||
    !actual.receipt ||
    !actual.session ||
    !actual.artifact?.match(/^sha256:[0-9a-f]{64}$/) ||
    !actual.receiptDigest?.match(/^sha256:[0-9a-f]{64}$/)
  ) {
    return "governed response evidence was incomplete; response was discarded";
  }

  return null;
}

export function useAgentConsoleController({
  contextCandidate: suppliedContextCandidate,
  workspaceContextCandidate,
  contextFallbackLabel,
  listenForOpenEvent,
  placement,
  providerStatus,
  conversationRole,
}: {
  contextCandidate: AgentContextCandidate | null;
  workspaceContextCandidate?: AgentContextCandidate | null;
  contextFallbackLabel: string;
  listenForOpenEvent: boolean;
  placement: AgentConsolePlacement;
  providerStatus: AgentProviderStatus | null;
  conversationRole?: string;
}) {
  const [newConversationOpen, setNewConversationOpen] = useState(false);
  const [resettingConversation, setResettingConversation] = useState(false);
  const resetInProgress = useRef(false);
  const [dockPosition, setDockPosition] = useState<{ left: number; top: number } | null>(null);
  const {
    agentConsoleExpanded,
    agentBusy,
    agentContextMode,
    agentConversationTurns,
    agentHistory,
    agentHistoryCursor,
    agentPrompt,
    agentSessionBinding,
    agentTranscript,
    beginAgentRequest,
    cancelAgentRequest,
    finishAgentRequest,
    rotateAgentSession,
    setAgentConsoleExpanded,
    setAgentConversationTurns,
    setAgentContextMode,
    setAgentHistory,
    setAgentHistoryCursor,
    setAgentPrompt,
    setAgentTranscript,
    setCurrentInvocation,
  } = useAgentConsoleSession();
  const contextMode = agentContextMode;
  const focusedDraft = useFocusedDraftScope();
  const availableProjects = useAvailableProjectContexts();
  const [projectSelection, setProjectSelection] = useState<{ choice: ProjectContextChoice; chosenAt: string } | null>(null);
  const selectedProject = contextMode === "focused" && !focusedDraft && projectSelection ? { kind: projectSelection.choice.kind, id: projectSelection.choice.id } : undefined;
  const requestedContextCandidate = useMemo(() => selectedProject && projectSelection ? selectedProjectCandidate(projectSelection.choice, projectSelection.chosenAt) : suppliedContextCandidate,
    [selectedProject?.kind, selectedProject?.id, projectSelection, suppliedContextCandidate]);
  const idleContextCandidate = useRef(requestedContextCandidate);
  if (!agentBusy) idleContextCandidate.current = requestedContextCandidate;
  const contextCandidate = agentBusy ? idleContextCandidate.current : requestedContextCandidate;
  let focusedDraftScope: AdvisorScope | null = null, focusedDraftScopeError: string | null = null;
  let draftBinding: { role: string; ref: string; sourceRef: string } | null = null;
  try { if (contextMode === "focused" && focusedDraft) {
    focusedDraftScope = focusedDraft.getScope();
    draftBinding = { role: focusedDraftScope.role, ref: focusedDraftScope.ref, sourceRef: focusedDraftScope.sourceRef };
  } } catch (error) { focusedDraftScopeError = error instanceof Error ? error.message : "The selected advisor context is unavailable."; }
  const requestedConversationBinding = { role: `${conversationRole ?? (placement === "floating" ? "console-dock" : "console-primary")}/${draftBinding?.role ?? contextMode}`,
    ref: draftBinding?.ref ?? contextCandidate?.id ?? "console-overview",
    sourceRef: draftBinding?.sourceRef ?? contextCandidate?.refs[0] ?? "console://overview" };
  const idleConversationBinding = useRef(requestedConversationBinding);
  if (!agentBusy) idleConversationBinding.current = requestedConversationBinding;
  const conversationBinding = agentBusy ? idleConversationBinding.current : requestedConversationBinding;
  const memory = useAdvisorConversation(conversationBinding, null);
  const memoryIdentity = `${conversationBindingText(conversationBinding)}:${memory.restoreVersion}`;
  const restoredMemoryIdentity = useRef<string | null>(null);
  const queuedReadOutput = useRef<{ identity: string; entries: AgentTerminalEntry[] }>({ identity: memoryIdentity, entries: [] });
  if (queuedReadOutput.current.identity !== memoryIdentity) queuedReadOutput.current = { identity: memoryIdentity, entries: [] };
  useEffect(() => {
    if (!memory.ready || restoredMemoryIdentity.current === memoryIdentity) return;
    restoredMemoryIdentity.current = memoryIdentity;
    if (memory.turns.length) {
      setAgentConversationTurns(memory.turns.map(turn => ({ role: turn.role === "operator" ? "user" as const : "assistant" as const, content: turn.text })));
      setAgentTranscript([terminalEntry("system", `Restored working conversation. ${memory.status}. Current source context takes precedence.`),
        ...memory.transcript.map(turn => terminalEntry(turn.role === "operator" ? "operator" : "agent", turn.text)), ...queuedReadOutput.current.entries]);
    } else { setAgentConversationTurns([]); setAgentTranscript([terminalEntry("system", `Current context: ${contextCandidate?.title ?? "Console"}. Working conversation is separate from accepted project records.`), ...queuedReadOutput.current.entries]); }
    queuedReadOutput.current.entries = [];
    setAgentPrompt(current => current || memory.draftPrompt);
    if (memory.pendingRequest) appendAgentTranscript([terminalEntry("system", "An earlier request has an unconfirmed outcome. Restoration did not retry it or apply changes.")]);
  }, [memory.ready, memoryIdentity, memory.turns, memory.transcript, memory.status, memory.pendingRequest]);
  const lastDraftConversationScope = useRef<string | null>(null);
  const [contextModeChanging, setContextModeChanging] = useState(false);
  const [pendingOpenCommand, setPendingOpenCommand] = useState<{ command: string; mode: AgentInteractionMode } | null>(null);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [contextDetailsOpen, setContextDetailsOpen] = useState(false);
  const [modalSurfaceOpen, setModalSurfaceOpen] = useState(false);
  const agentTranscriptRef = useRef<HTMLDivElement | null>(null);
  const dockDragOffsetRef = useRef({ x: 0, y: 0 });
  const isFloatingDock = placement === "floating";
  const modelDockExpanded = agentConsoleExpanded;
  const setModelDockExpanded = setAgentConsoleExpanded;

  useEffect(() => {
    if (!isFloatingDock) {
      return;
    }

    function updateModalSurfaceState() {
      setModalSurfaceOpen(
        document.body.matches(":has([data-teras-modal])"),
      );
    }

    updateModalSurfaceState();

    const observer = new MutationObserver(updateModalSurfaceState);
    observer.observe(document.body, {
      attributes: true,
      childList: true,
      subtree: true,
    });

    return () => observer.disconnect();
  }, [isFloatingDock]);

  useEffect(() => {
    if (!listenForOpenEvent) {
      return;
    }

    async function handleOpenAgentConsole(event: Event) {
      const detail = (
        event as CustomEvent<{
          autoRun?: boolean;
          mode?: AgentInteractionMode;
          note?: string;
          prompt?: string;
        }>
      ).detail;
      const requestedMode = detail?.mode === "workspace" ? "workspace" : "focused";

      setModelDockExpanded(true);

      if (detail?.mode && !(await handleAgentContextModeChange(requestedMode))) {
        return;
      }

      if (detail?.note) {
        appendAgentTranscript([terminalEntry("system", detail.note)]);
      }

      if (detail?.prompt) {
        if (detail.autoRun) {
          setPendingOpenCommand({ command: detail.prompt, mode: requestedMode });
        } else {
          setAgentPrompt(detail.prompt);
        }
      }
    }

    window.addEventListener("governance-console:open-agent", handleOpenAgentConsole);

    return () => {
      window.removeEventListener("governance-console:open-agent", handleOpenAgentConsole);
    };
  }, [
    agentBusy,
    agentConversationTurns,
    providerStatus,
    contextMode,
    contextCandidate,
    workspaceContextCandidate,
    contextModeChanging,
    listenForOpenEvent,
  ]);

  // Run after the provider has committed the mode and rotated session binding.
  // An awaited mode-close handler still holds its previous render's values.
  useEffect(() => {
    if (!pendingOpenCommand || !memory.ready || agentBusy || contextModeChanging || pendingOpenCommand.mode !== contextMode) return;
    setPendingOpenCommand(null);
    void runAgentCommand(pendingOpenCommand.command, pendingOpenCommand.mode);
  }, [pendingOpenCommand, memory.ready, agentBusy, contextModeChanging, contextMode, agentSessionBinding.nonce, contextCandidate]);

  useEffect(() => {
    const floatingDockConstrainedByModal = isFloatingDock && modalSurfaceOpen;

    if (!modelDockExpanded || floatingDockConstrainedByModal) {
      return;
    }

    const unlockDocumentScroll = lockTerasDocumentScroll();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setModelDockExpanded(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      unlockDocumentScroll();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isFloatingDock, modalSurfaceOpen, modelDockExpanded]);

  useEffect(() => {
    agentTranscriptRef.current?.scrollTo({
      behavior: "smooth",
      top: agentTranscriptRef.current.scrollHeight,
    });
  }, [agentTranscript, agentBusy]);

  useEffect(() => {
    if (
      !providerStatus ||
      deriveAgentProviderReadinessState(providerStatus) !== "online"
    ) {
      return;
    }

    setAgentTranscript((current) =>
      current.map((entry) =>
        entry.kind === "error" && entry.text === "governed Agent Console path is offline; run status to inspect runtime state"
          ? {
              ...entry,
              kind: "system",
              text: `OOS reachability recovered; configured profile: ${providerStatus.model ?? "not resolved"}. Model readiness is not probed.`,
            }
          : entry,
      ),
    );
  }, [
    providerStatus?.model,
    providerStatus?.modelCount,
    providerStatus?.freshness,
    providerStatus?.status,
  ]);

  function appendAgentTranscript(entries: AgentTerminalEntry[]) {
    if (restoredMemoryIdentity.current !== memoryIdentity && queuedReadOutput.current.identity === memoryIdentity)
      queuedReadOutput.current.entries = [...queuedReadOutput.current.entries, ...entries].slice(-80);
    setAgentTranscript((current) => [...current, ...entries].slice(-80));
  }

  function appendAgentTranscriptText(entryId: string, text: string) {
    setAgentTranscript((current) =>
      current.map((entry) =>
        entry.id === entryId
          ? {
              ...entry,
              text: `${entry.text}${text}`,
            }
          : entry,
      ),
    );
  }

  function settleCurrentAgentInvocation(
    invocationId: string,
    settlement: AgentInvocationSettlement,
  ) {
    setCurrentInvocation((current) =>
      current?.id === invocationId
        ? settleAgentInvocation(current, settlement)
        : current,
    );
  }

  function statusText(status: AgentProviderStatus | null) {
    if (!status) {
      return "governed Agent Console: probing";
    }

    const readiness = deriveAgentProviderReadinessState(status);

    if (readiness === "probing") {
      return [
        `governed Agent Console: ${status.observedAt ? "stale" : "unavailable"}`,
        `last observed: ${status.observedAt ?? "not observed"}`,
        `last check: ${status.checkedAt}`,
        status.error ?? "fresh provider observation unavailable",
      ].join("\n");
    }

    if (readiness === "offline") {
      return `governed Agent Console: offline\n${status.error ?? "runtime unavailable"}`;
    }

    return [
      "governed Agent Console: OOS reachable; model readiness is not probed",
      `profile: ${status.model}`,
      `provider path: ${status.provider}`,
      `operator mode: ${agentInteractionModeLabel(contextMode)}`,
      `visible turns: ${agentConversationTurns.length}`,
      `safety: ${status.safetyMode}`,
      `observed: ${status.observedAt}`,
    ].join("\n");
  }

  async function fetchLiveProviderStatus() {
    const response = await fetch(`/api/agent-interaction?probe=${Date.now()}`, { cache: "no-store" });

    if (!response.ok) {
      throw new Error(`status probe failed with ${response.status}`);
    }

    const payload = (await response.json()) as unknown;

    if (!isAgentProviderStatus(payload)) {
      throw new Error("status probe returned an invalid observation");
    }

    return payload;
  }

  async function handleLocalTerminalCommand(
    command: string,
    requestedMode: AgentInteractionMode,
  ) {
    if (command === "clear") {
      setAgentTranscript([
        terminalEntry(
          "system",
          "transcript cleared; session context and command history retained",
        ),
        terminalEntry(
          "system",
          `mode: ${agentInteractionModeLabel(requestedMode)} / governed CGG context admission`,
        ),
      ]);
      return true;
    }

    if (command === "reset") {
      if (!memory.ready) { appendAgentTranscript([terminalEntry("system", "Saved conversation is still opening. Reset it when history is ready.")]); return false; }
      if (requestedMode === "focused" || requestedMode === "workspace") {
        const response = await fetch("/api/agent-interaction", {
          body: JSON.stringify({ mode: requestedMode, session: agentSessionBinding }),
          headers: { "Content-Type": "application/json" },
          method: "DELETE",
        });
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as { error?: string } | null;
          appendAgentTranscript([
            terminalEntry("error", payload?.error ?? "governed session could not be closed"),
          ]);
          return false;
        }
      }
      setAgentPrompt("");
      setPendingOpenCommand(null);
      rotateAgentSession();
      memory.clear();
      setAgentConversationTurns([]);
      setAgentHistory([]);
      setAgentHistoryCursor(null);
      setCurrentInvocation(null);
      setAgentTranscript([
        terminalEntry("system", "terminal reset"),
        terminalEntry(
          "system",
          "new working conversation; source records and AI activity history are retained",
        ),
        terminalEntry(
          "system",
          `mode: ${agentInteractionModeLabel(requestedMode)} / governed CGG context admission`,
        ),
      ]);
      return true;
    }

    if (command === "help") {
      appendAgentTranscript([
        terminalEntry(
          "system",
          [
            "available commands:",
            "  help                 show this guide",
            "  status               show governed runtime and profile state",
            "  mode                 show operator intent mode",
            "  context              show the visible candidate and admission boundary",
            "  why this context?    explain the context projection boundary",
            "  clear                clear transcript; retain session context",
            "  reset                clear transcript, history, and session context",
            "  ask <question>       send a manual prompt through OOS, CGG, and governed AI",
            "",
            "keyboard:",
            "  Enter runs the command",
            "  Shift+Enter inserts a newline",
            "  ArrowUp/ArrowDown walks command history",
            "  Cancel button stops the active model request",
          ].join("\n"),
        ),
      ]);
      return true;
    }

    if (command === "status") {
      try {
        const liveStatus = await fetchLiveProviderStatus();
        appendAgentTranscript([terminalEntry("system", statusText(liveStatus))]);
      } catch (error) {
        const staleStatus = retainStaleAgentProviderObservation({
          checkedAt: new Date().toISOString(),
          error: error instanceof Error ? error.message : String(error),
          previous: providerStatus,
        });
        appendAgentTranscript([
          terminalEntry(
            "system",
            statusText(staleStatus),
          ),
        ]);
      }
      return true;
    }

    if (command === "mode") {
      const modeDescription =
        requestedMode === "focused"
          ? "Focus mode submits the visible page candidate through governed CGG admission."
          : requestedMode === "workspace"
            ? "Workspace mode submits a current workspace candidate through governed CGG admission."
            : "General mode suppresses workspace and active UI context.";
      appendAgentTranscript([
        terminalEntry(
          "system",
          [
            `operator mode: ${agentInteractionModeLabel(requestedMode)}`,
            modeDescription,
          ].join("\n"),
        ),
      ]);
      return true;
    }

    if (command === "context" || command === "why this context?") {
      if (requestedMode === "focused" && focusedDraft) {
        const scope = focusedDraft.getScope();
        appendAgentTranscript([terminalEntry("system", [
          `Active local draft: ${scope.role}`, `Selected draft: ${scope.ref}`,
          `Source: ${scope.sourceRef} / ${scope.sourceRevision}`,
          `Fields admitted on the next manual request: ${scope.fields.map((field) => field.label).join(", ")}`,
          `Draft payload: ${JSON.stringify(scope).length} characters; subject to CGG redaction and budget.`,
          `Editing: ${scope.readOnly ? "read-only" : "only on an explicit drafting request"}`,
          "No final workflow action is exposed. CGG/model evidence appears only after a verified reply.",
        ].join("\n"))]); return true;
      }
      const contextDecision = evaluateAgentContextPolicy({
        candidate: contextCandidate,
        mode: requestedMode,
      });
      appendAgentTranscript([
        terminalEntry(
          "system",
          [
            `admission policy: ${contextDecision.policyProfile}`,
            `decision: ${contextDecision.code}`,
            `operator mode: ${agentInteractionModeLabel(contextDecision.mode)}`,
            "context attached locally: no",
            `reason: ${contextDecision.reason}`,
            "CGG receipt: issued only after a successful governed invocation",
            "",
            formatAgentContextCandidate(contextCandidate),
          ].join("\n"),
        ),
      ]);
      return true;
    }

    return false;
  }

  async function runAgentCommand(
    command: string,
    requestedMode: AgentInteractionMode = contextMode,
  ) {
    if (!command || agentBusy || contextModeChanging) {
      return false;
    }

    const normalizedCommand = command.toLowerCase();

    if (localTerminalCommands.has(normalizedCommand)) {
      if (normalizedCommand !== "clear" && normalizedCommand !== "reset") {
        setAgentHistory((current) => [...current, command].slice(-30));
        setAgentHistoryCursor(null);
        appendAgentTranscript([terminalEntry("operator", command)]);
      }

      return await handleLocalTerminalCommand(normalizedCommand, requestedMode);
    }

    const requestedMessage = normalizedCommand.startsWith("ask ")
      ? command.slice(4)
      : command;
    const input = inspectAgentInput(requestedMessage);

    if (!input.ok) {
      appendAgentTranscript([terminalEntry("error", input.error)]);
      return;
    }

    const message = input.message;
    if (!memory.ready) { appendAgentTranscript([terminalEntry("system", "Opening saved conversation. Your prompt is retained; send it when history is ready.")]); return; }
    setAgentHistory((current) => [...current, command].slice(-30));
    setAgentHistoryCursor(null);
    appendAgentTranscript([terminalEntry("operator", command)]);

    if (requestedMode === "focused" && focusedDraft) {
      const contextDecision = evaluateAgentContextPolicy({ candidate: contextCandidate, mode: requestedMode });
      if (contextDecision.code !== "cgg-required") {
        appendAgentTranscript([terminalEntry("error", contextDecision.reason)]); return;
      }
      const invocation = createAgentInvocation({ contextDecision, id: `agent-invocation-${crypto.randomUUID()}`, model: null, provider: "governed-workflow-advisor" });
      const signal = beginAgentRequest(invocation.id);
      if (!signal) { appendAgentTranscript([terminalEntry("error", "another agent request is already running")]); return; }
      memory.pending({ prompt: message, requestedAt: new Date().toISOString(), state: "unconfirmed" });
      setCurrentInvocation(invocation);
      try {
        const scope = focusedDraft.getScope();
        const identity = advisorScopeIdentity(scope);
        const conversation = advisorConversationWindow(memory.turns);
        if (lastDraftConversationScope.current !== identity) setAgentConversationTurns([]);
        lastDraftConversationScope.current = identity;
        appendAgentTranscript([terminalEntry("system", `Using the active ${scope.role} local draft. Waiting for governed context and model evidence; final workflow decisions remain yours.`)]);
        const reply = await focusedDraft.run(message, { signal, session: agentSessionBinding,
          conversation: conversation.turns });
        memory.complete(message, reply.message);
        if (conversation.omitted) appendAgentTranscript([terminalEntry("system", `${conversation.omitted} earlier working messages were outside this request's context; no individual message was cut.`)]);
        appendAgentTranscript([terminalEntry("agent", reply.message, reply.evidence.effectiveModel ?? reply.evidence.profileId),
          terminalEntry("system", `CGG projection: ${reply.evidence.contextRef}\nGoverned audit: ${reply.evidence.auditRef}${reply.evidence.receiptRef ? `\nOOS receipt: ${reply.evidence.receiptRef}` : ""}`)]);
        setCurrentInvocation((current) => current?.id === invocation.id ? { ...current, contextAttached: true,
          cggReceiptRef: reply.evidence.contextRef, model: reply.evidence.effectiveModel ?? null } : current);
        setAgentConversationTurns((current) => [...current, { role: "user" as const, content: message }, { role: "assistant" as const, content: reply.message }].slice(-16));
        settleCurrentAgentInvocation(invocation.id, { state: "completed" });
      } catch (error) {
        const text = error instanceof Error ? error.message : "Governed advisor unavailable.";
        appendAgentTranscript([terminalEntry("error", text)]);
        settleCurrentAgentInvocation(invocation.id, signal.aborted ? { state: "cancelled" } : { state: "failed", failureCode: "provider-request-failed", error: text });
      } finally { finishAgentRequest(invocation.id); }
      return;
    }

    lastDraftConversationScope.current = null;
    let liveProviderStatus = providerStatus;

    if (
      !liveProviderStatus ||
      deriveAgentProviderReadinessState(liveProviderStatus) !== "online"
    ) {
      try {
        liveProviderStatus = await fetchLiveProviderStatus();
      } catch (error) {
        appendAgentTranscript([
          terminalEntry(
            "error",
            `governed Agent Console status is unavailable; ${error instanceof Error ? error.message : String(error)}`,
          ),
        ]);
        return;
      }
    }

    if (
      !liveProviderStatus ||
      deriveAgentProviderReadinessState(liveProviderStatus) !== "online"
    ) {
      appendAgentTranscript([terminalEntry("error", "governed Agent Console path is offline; run status to inspect runtime state")]);
      return;
    }

    const contextDecision = evaluateAgentContextPolicy({
      candidate: contextCandidate,
      mode: requestedMode,
    });
    if (contextDecision.code !== "cgg-required" || requestedMode === "general") {
      appendAgentTranscript([terminalEntry("error", contextDecision.reason)]);
      return;
    }
    const invocationNonce = crypto.randomUUID();
    const invocation = createAgentInvocation({
      contextDecision,
      id: `agent-invocation-${invocationNonce}`,
      model: null,
      provider: liveProviderStatus.provider,
    });
    const requestSignal = beginAgentRequest(invocation.id);

    if (!requestSignal) {
      appendAgentTranscript([
        terminalEntry("error", "another agent request is already running"),
      ]);
      return;
    }

    let received = "";
    let responseStarted = false;
    const conversationWindow = advisorConversationWindow(memory.turns);
    memory.pending({ prompt: message, invocationNonce, requestedAt: new Date().toISOString(), state: "unconfirmed" });
    if (conversationWindow.omitted) appendAgentTranscript([terminalEntry("system", `${conversationWindow.omitted} earlier working messages are outside this request's context; no individual message was cut.`)]);
    setCurrentInvocation(invocation);

    try {
      appendAgentTranscript([
        terminalEntry(
          "system",
          "sending context for validation; waiting for OOS, CGG admission, model binding, and receipt evidence",
        ),
      ]);

      const response = await fetch("/api/agent-interaction", {
        body: JSON.stringify({
          context: {
            candidate: contextCandidate,
            mode: requestedMode,
          },
          invocationNonce,
          message,
          conversation: conversationWindow.turns,
          ...(selectedProject ? { selectedProject } : {}),
          session: agentSessionBinding,
        }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
        signal: requestSignal,
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? `model request failed with status ${response.status}`);
      }

      const decisionMismatch = governedResponseHeaderMismatch(response);

      if (decisionMismatch) {
        await response.body?.cancel();
        throw new Error(decisionMismatch);
      }

      if (selectedProject) {
        const header = response.headers.get("X-Agent-Project-Context");
        const readback = header ? JSON.parse(decodeURIComponent(header)) as { selection?: {kind:string;id:string}; title?:string;revision?:string;coverage?:string } : null;
        if (!readback?.selection || selectedProjectKey(readback.selection as typeof selectedProject) !== selectedProjectKey(selectedProject) ||
            typeof readback.title !== "string" || typeof readback.revision !== "string" || typeof readback.coverage !== "string") {
          await response.body?.cancel(); throw Error("The selected item's context readback is incomplete. The reply was not displayed.");
        }
        appendAgentTranscript([terminalEntry("system", `Item context: ${readback.title} · ${readback.revision}\n${readback.coverage}`)]);
      }

      if (!response.body) {
        throw new Error("model response stream was empty");
      }

      responseStarted = true;
      const responseModel =
        response.headers.has("X-Agent-Effective-Model")
          ? decodeURIComponent(response.headers.get("X-Agent-Effective-Model")!)
          : response.headers.get("X-Agent-Model") ?? liveProviderStatus.model;
      const responseProvider =
        response.headers.get("X-Agent-Provider") ?? liveProviderStatus.provider;
      const replyEntry = terminalEntry("agent", "", responseModel);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      appendAgentTranscript([replyEntry]);
      setCurrentInvocation((current) =>
        current?.id === invocation.id
          ? {
              ...current,
              cggReceiptRef: response.headers.get("X-Agent-CGG-Receipt"),
              contextAttached: true,
              model: response.headers.has("X-Agent-Effective-Model") ? responseModel : null,
              provider: responseProvider,
            }
          : current,
      );

      try {
        while (true) {
          const { done, value } = await reader.read();

          if (done) {
            break;
          }

          const chunk = decoder.decode(value, { stream: true });
          received += chunk;
          appendAgentTranscriptText(replyEntry.id, chunk);
        }

        const finalChunk = decoder.decode();

        if (finalChunk) {
          received += finalChunk;
          appendAgentTranscriptText(replyEntry.id, finalChunk);
        }
      } finally {
        reader.releaseLock();
      }

      if (!received.trim()) {
        appendAgentTranscriptText(replyEntry.id, "model returned an empty response");
        settleCurrentAgentInvocation(invocation.id, {
          error: "model returned an empty response",
          failureCode: "empty-response",
          state: "failed",
        });
      } else {
        memory.complete(message, received.trim());
        appendAgentTranscript([
          terminalEntry(
            "system",
            [
              `CGG projection receipt: ${response.headers.get("X-Agent-CGG-Receipt")}`,
              `OOS invocation receipt: ${response.headers.get("X-Agent-Receipt")}`,
              `governed audit: ${response.headers.get("X-Agent-Audit-Ref")}`,
            ].join("\n"),
          ),
        ]);
        setAgentConversationTurns((current) =>
          [
            ...current,
            {
              content: message,
              role: "user" as const,
            },
            {
              content: received.trim(),
              role: "assistant" as const,
            },
          ].slice(-16),
        );
        settleCurrentAgentInvocation(invocation.id, {
          state: "completed",
        });
      }
    } catch (error) {
      const abortReason = isAgentRequestAbortReason(requestSignal.reason)
        ? requestSignal.reason
        : null;
      const partialOutputNote = received.trim()
        ? " Partial output remains visible but was not added to session context."
        : "";

      if (
        abortReason?.code === "operator-cancelled" ||
        abortReason?.code === "session-ended"
      ) {
        appendAgentTranscript([
          terminalEntry(
            "system",
            `${abortReason.message}${partialOutputNote}`,
          ),
        ]);
        settleCurrentAgentInvocation(invocation.id, {
          state: "cancelled",
        });
      } else {
        const failureCode: AgentInvocationFailureCode =
          abortReason?.code === "request-timeout"
            ? "request-timeout"
            : responseStarted
              ? "stream-interrupted"
              : "provider-request-failed";
        const errorMessage =
          abortReason?.code === "request-timeout"
            ? `${abortReason.message}${partialOutputNote}`
            : responseStarted
              ? `response stream interrupted.${partialOutputNote}`
              : error instanceof Error
                ? error.message
                : String(error);

        appendAgentTranscript([terminalEntry("error", errorMessage)]);
        settleCurrentAgentInvocation(invocation.id, {
          error: errorMessage,
          failureCode,
          state: "failed",
        });
      }
    } finally {
      finishAgentRequest(invocation.id);
    }
  }

  async function handleAgentSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const command = agentPrompt.trim();

    if (!command || agentBusy) {
      return;
    }

    if (!memory.ready && !localTerminalCommands.has(command.toLowerCase())) {
      appendAgentTranscript([terminalEntry("system", "Conversation history is unavailable. Retry loading it or choose current context only. Your message is retained.")]);
      return;
    }

    setAgentPrompt("");
    if (localTerminalCommands.has(command.toLowerCase())) memory.setDraftPrompt("");
    await runAgentCommand(command);
  }

  function handleAgentCancel() {
    cancelAgentRequest();
  }

  async function handleAgentContextModeChange(mode: AgentInteractionMode) {
    if (agentBusy || contextModeChanging || mode === "general") {
      return false;
    }

    if (mode === contextMode) {
      return true;
    }

    if (mode === "workspace" && (!workspaceContextCandidate || workspaceContextCandidate.sourceMode === "unavailable")) {
      appendAgentTranscript([
        terminalEntry("error", "Workspace mode requires a current workspace context candidate."),
      ]);
      return false;
    }

    setContextModeChanging(true);
    try {
      const response = await fetch("/api/agent-interaction", {
        body: JSON.stringify({ mode: contextMode, session: agentSessionBinding }),
        headers: { "Content-Type": "application/json" },
        method: "DELETE",
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "current governed session could not be closed");
      }
      rotateAgentSession();
      setAgentConversationTurns([]);
      setAgentContextMode(mode);
      setModeMenuOpen(false);
      return true;
    } catch (error) {
      appendAgentTranscript([terminalEntry("error", error instanceof Error ? error.message : "current governed session could not be closed")]);
      return false;
    } finally {
      setContextModeChanging(false);
    }
  }

  function handleAgentPromptKeyDown(event: ReactKeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
      return;
    }

    if (event.key === "ArrowUp" && agentHistory.length > 0) {
      event.preventDefault();
      const nextCursor =
        agentHistoryCursor === null
          ? agentHistory.length - 1
          : Math.max(0, agentHistoryCursor - 1);
      setAgentHistoryCursor(nextCursor);
      setAgentPrompt(agentHistory[nextCursor] ?? "");
      return;
    }

    if (event.key === "ArrowDown" && agentHistoryCursor !== null) {
      event.preventDefault();
      const nextCursor = agentHistoryCursor + 1;

      if (nextCursor >= agentHistory.length) {
        setAgentHistoryCursor(null);
        setAgentPrompt("");
        return;
      }

      setAgentHistoryCursor(nextCursor);
      setAgentPrompt(agentHistory[nextCursor] ?? "");
    }
  }

  function handleDockPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (modelDockExpanded) {
      return;
    }

    const target = event.target as HTMLElement;

    if (target.closest("button, textarea, input, select, a")) {
      return;
    }

    const dock = event.currentTarget.closest(
      "[data-agent-console-dock]",
    ) as HTMLDivElement | null;

    if (!dock) {
      return;
    }

    const dockRect = dock.getBoundingClientRect();
    dockDragOffsetRef.current = {
      x: event.clientX - dockRect.left,
      y: event.clientY - dockRect.top,
    };
    setDockPosition({
      left: dockRect.left,
      top: dockRect.top,
    });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleDockPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (modelDockExpanded || !event.currentTarget.hasPointerCapture(event.pointerId)) {
      return;
    }

    const dock = event.currentTarget.closest(
      "[data-agent-console-dock]",
    ) as HTMLDivElement | null;

    if (!dock) {
      return;
    }

    const dockRect = dock.getBoundingClientRect();
    const margin = 12;
    const maxLeft = Math.max(margin, window.innerWidth - dockRect.width - margin);
    const maxTop = Math.max(margin, window.innerHeight - dockRect.height - margin);

    setDockPosition({
      left: Math.min(Math.max(margin, event.clientX - dockDragOffsetRef.current.x), maxLeft),
      top: Math.min(Math.max(margin, event.clientY - dockDragOffsetRef.current.y), maxTop),
    });
  }

  function handleDockPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  const providerState = deriveAgentProviderReadinessState(providerStatus);
  const providerOnline = providerState === "online";
  const providerStateLabel =
    providerState === "online"
      ? "Online"
      : providerState === "offline"
        ? "Offline"
        : providerStatus
          ? providerStatus.observedAt
            ? "Stale"
            : "Unavailable"
          : "Checking";
  const providerStatusLabel = focusedDraftScope ? "governed workflow advisor / checked on request" :
    providerState === "online"
      ? `governed AI / ${providerStatus?.model}`
      : providerState === "offline"
        ? "governed AI / offline"
        : providerStatus
          ? providerStatus.observedAt
            ? "governed AI / stale"
            : "governed AI / unavailable"
          : "governed AI / probing";
  const contextDecision = evaluateAgentContextPolicy({
    candidate: contextCandidate,
    mode: contextMode,
  });
  const contextSummary =
    focusedDraftScopeError ?? (focusedDraftScope ? `Selected local draft fields: ${focusedDraftScope.fields.map((field) => field.label).join(", ")}. Questions do not edit; final decisions remain yours.` : contextMode === "focused"
      ? contextCandidate?.summary ??
        "Ask generally; no console context candidate is available."
      : contextMode === "workspace"
        ? contextCandidate?.summary ?? "Workspace mode requires a current workspace context candidate."
        : "General mode selected; workspace and active UI context will not be attached.");
  const contextLabel = focusedDraftScope ? "Draft context"
    : contextMode === "workspace" ? "Workspace context"
      : contextMode === "focused" ? "Page context" : "Context";
  const contextFallbackTitle = focusedDraftScope ? "Current draft"
    : contextMode === "workspace" ? "Workspace overview" : contextFallbackLabel;
  const contextTitle = contextMode === "general" ? "No context attached"
    : contextCandidate?.title ?? contextFallbackTitle;
  const contextPill =
    contextMode === "focused" || contextMode === "workspace"
      ? contextDecision.code === "cgg-required"
        ? "Context is checked for sensitive content and size before sending."
        : "Unavailable"
        : "Detached";
  const contextPillTone =
    contextMode === "focused" || contextMode === "workspace"
      ? contextDecision.code === "cgg-required"
        ? "admitted"
        : "missing"
        : "off";
  const floatingDockConstrainedByModal = isFloatingDock && modalSurfaceOpen;
  const modeLabel = agentInteractionModeLabel(contextMode);
  const dockStyle: CSSProperties | undefined =
    !modelDockExpanded && dockPosition
      ? {
          bottom: "auto",
          left: dockPosition.left,
          right: "auto",
          top: dockPosition.top,
        }
      : undefined;

  function showEarlierConversation() {
    memory.showEarlier();
    const count = memory.transcript.length + 50;
    setAgentTranscript([terminalEntry("system", "Earlier working conversation. Current project context takes precedence."),
      ...memory.turns.slice(-count).map(turn => terminalEntry(turn.role === "operator" ? "operator" : "agent", turn.text))]);
  }

  async function resetConversation() {
    try {
      return await runAgentCommand("reset");
    } catch {
      appendAgentTranscript([terminalEntry("error", "The session could not be closed. Your current conversation and unsent input are retained.")]);
      return false;
    }
  }

  async function startNewConversation() {
    if (resetInProgress.current) return;
    resetInProgress.current = true;
    setResettingConversation(true);
    try {
      await resetConversation();
    } finally {
      setNewConversationOpen(false);
      setResettingConversation(false);
      resetInProgress.current = false;
    }
  }

  return {
    contextModeChanging,
    agentBusy,
    agentContextMode,
    agentPrompt,
    agentTranscript,
    agentTranscriptRef,
    contextLabel,
    contextPill,
    contextPillTone,
    contextSummary,
    contextTitle,
    dockStyle,
    floatingDockConstrainedByModal,
    modeMenuOpen,
    contextDetailsOpen,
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
    providerOnline,
    providerState,
    providerStateLabel,
    providerStatusLabel,
    setAgentPrompt: (value: string) => { setPendingOpenCommand(null); setAgentPrompt(value); memory.setDraftPrompt(value); },
    setModeMenuOpen,
    setContextDetailsOpen,
    setModelDockExpanded,
    savedConversationStatus: memory.status,
    canSubmitConversation: memory.ready || localTerminalCommands.has(agentPrompt.trim().toLowerCase()),
    effectiveContext: contextCandidate,
    newConversation: {
      confirmationOpen: newConversationOpen,
      pending: resettingConversation,
      request: () => {
        if (agentPrompt.length) setNewConversationOpen(true);
        else void startNewConversation();
      },
      cancel: () => { if (!resetInProgress.current) setNewConversationOpen(false); },
      confirm: () => { void startNewConversation(); },
    },
    conversationControls: { ready: memory.ready, draftPrompt: memory.draftPrompt,
      onDraftPromptChange: memory.setDraftPrompt, status: memory.status, hasEarlier: memory.hasEarlier,
      onShowEarlier: showEarlierConversation, onNew: resetConversation,
      saveError: memory.saveError, conflict: memory.conflict, onRetrySave: () => { void memory.retry(); },
      onUseServer: () => { void memory.useServerCopy(draft => {
        setPendingOpenCommand(null);
        setAgentPrompt(draft);
      }); }, onKeepLocal: () => { void memory.keepBrowserEdits(); },
      onUseCurrentContext: memory.useCurrentContextOnly },
    projectContext: { available: availableProjects, selected: projectSelection?.choice ?? null,
      enabled: contextMode === "focused" && !focusedDraft, choose: (key: string) => {
        if (agentBusy) return;
        const choice = availableProjects.find(item => selectedProjectKey(item) === key);
        setProjectSelection(choice ? { choice, chosenAt: new Date().toISOString() } : null);
      } },
  };
}
