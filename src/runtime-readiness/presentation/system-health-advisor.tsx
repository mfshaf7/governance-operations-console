"use client";

import { useRef, useState, type FormEvent } from "react";
import { useAgentConnectionStatus, useDraftAdvisor, type AdvisorScope } from "../../agent-console";
import { TerasActionButton, TerasAdvisorPanel, TerasEmptyState } from "@/teras";
import { componentDiagnosticsCatalog, type ComponentDiagnosticsId } from "../model/system-component-diagnostics";

export function SystemHealthAdvisor({ id, mode, onBack }: {
  id: ComponentDiagnosticsId;
  mode: "preview" | "current" | "unavailable";
  onBack: () => void;
}) {
  const { connection } = useAgentConnectionStatus();
  const [prompt, setPrompt] = useState("");
  const session = useRef<{ nonce: string; openedAt: string } | null>(null);
  const service = componentDiagnosticsCatalog[id];
  const unavailable = mode !== "current" || connection.state !== "online";
  const visibleConnection = mode === "preview"
    ? { state: "unavailable" as const, label: "Preview", description: "Live answers are unavailable in this preview." }
    : connection;
  const scope: AdvisorScope = {
    role: "runtime-diagnostics",
    ref: `system-${id}`,
    sourceRef: `console://system-health/${id}`,
    sourceRevision: "owner-read-on-send",
    context: "",
    fields: [],
    readOnly: true,
  };
  const advisor = useDraftAdvisor({
    conversation: mode === "current" ? { role: scope.role, ref: scope.ref, sourceRef: scope.sourceRef } : undefined,
    getScope: () => scope,
    registerScope: false,
    apply: () => [],
    disabled: true,
    requestBudgetMs: 180_000,
    providerBudgetMs: 120_000,
    stopWaitingOnly: true,
    transport: async (_scope, question, signal, conversation) => {
      session.current ??= { nonce: crypto.randomUUID(), openedAt: new Date().toISOString() };
      const response = await fetch("/api/system-status/advisor", {
        method: "POST",
        cache: "no-store",
        signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: id, prompt: question, session: session.current, invocationNonce: crypto.randomUUID(), conversation }),
      });
      const reply = await response.json();
      if (!response.ok) throw new Error(typeof reply.error === "string" ? reply.error : "Health advice is unavailable.");
      return reply;
    },
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = prompt.trim();
    if (!question || unavailable || advisor.busy) return;
    try {
      await advisor.run(question);
      setPrompt("");
      advisor.panelControls.history?.onDraftPromptChange("");
    } catch {
      // The shared advisor displays the failure and retains the question.
    }
  }

  const introduction = mode === "preview"
    ? "Live answers are unavailable in this preview."
    : mode === "unavailable"
      ? "The Console could not read current service checks. Use the recovery guide to continue."
      : "Ask what the latest checks show or what to verify next.";

  return <TerasAdvisorPanel
    density="compact"
    fill
    fit="fill"
    profileLabel="Health advisor"
    statusLabel={service.name}
    statusTitle={`Troubleshooting context for ${service.name}`}
    statusTone="info"
    conversationStatus={mode === "preview" ? "Preview only" : "Unavailable"}
    headerActions={<TerasActionButton aria-label="Back to troubleshooting" autoFocus
      emphasis="secondary" onClick={onBack} size="table-compact">Back</TerasActionButton>}
    transcript={[]}
    draftControls={{ ...advisor.panelControls, connection: visibleConnection }}
    emptyState={<TerasEmptyState>{introduction}</TerasEmptyState>}
    prompt={{ ariaLabel: "Troubleshooting question", disabled: unavailable, value: prompt,
      onChange: setPrompt, onSubmit: submit, placeholder: `Ask about ${service.name}…`, rows: 2 }}
  />;
}
