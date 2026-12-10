export type RecentAiActivity = Readonly<{
  id: string;
  task: string;
  surface: string;
  subject: string;
  state: "working" | "completed" | "cancelled" | "failed" | "interrupted";
  occurredAt: string;
  detail: string;
  kind?: string | null;
  subjectRef?: string | null;
  receiptRef?: string | null;
  auditRef?: string | null;
  contextRef?: string | null;
  sessionRef?: string | null;
  errorCode?: string | null;
}>;

export type AiActivitySnapshot = Readonly<{
  mode: "live" | "disconnected-preview" | null;
  status: "current" | "loading" | "offline" | "stale";
  observedAt: string | null;
  items: readonly RecentAiActivity[];
  nextCursor: string | null;
  coverage: string;
  error: string | null;
}>;

export function aiActivitySubject(kind: string | null, subjectRef: string | null): string {
  if (subjectRef) return subjectRef;
  if (kind === null) return "Historical item link unavailable";
  return kind === "assistant-response" ? "General conversation" : "Item link unavailable";
}

export const aiActivityTasks: Readonly<Record<string, readonly [string, string]>> = {
  "assistant-response": ["Assistant request", "Agent Console"],
  "proposal-triage": ["Proposal triage assistance", "Proposal"],
  "proposal-disposition": ["Proposal disposition assistance", "Proposal"],
  "prototype-candidate": ["Candidate promotion assistance", "Prototype"],
  "prototype-baseline": ["Baseline review assistance", "Prototype"],
  "work-design-context": ["Context assistance", "Work Design"],
  "work-design-tree": ["Work breakdown assistance", "Work Design"],
  "refinement-metadata": ["Metadata assistance", "Refinement"],
  "execution-tree": ["Execution tree assistance", "Execution"],
  "execution-architecture": ["Technical plan assistance", "Execution"],
  "runtime-diagnostics": ["Service troubleshooting", "System Health"],
  "work-design-blocker": ["Blocker assistance", "Work Design"],
  "refinement-blocker": ["Blocker assistance", "Refinement"],
  "definition-design": ["Definition design assistance", "Orchestration"],
};

/** Closed navigation targets; owner references are never interpreted as URLs. */
export function aiActivityWorkspace(item: RecentAiActivity): "PROPOSAL" | "PROTOTYPE" | "DELIVERY" | "ORCHESTRATION" | null {
  if (!item.kind || !item.subjectRef) return null;
  if (item.kind.startsWith("proposal-")) return "PROPOSAL";
  if (item.kind.startsWith("prototype-")) return "PROTOTYPE";
  if (["work-design-context", "work-design-tree", "refinement-metadata", "execution-tree", "execution-architecture", "work-design-blocker", "refinement-blocker"].includes(item.kind) && /^(delivery-[1-9][0-9]*|delivery-package:[1-9][0-9]*)$/.test(item.subjectRef)) return "DELIVERY";
  return item.kind === "definition-design" && item.subjectRef.startsWith("definition:") ? "ORCHESTRATION" : null;
}

export function aiActivityDestination(item: RecentAiActivity) {
  const workspace = aiActivityWorkspace(item);
  if (!workspace || !item.subjectRef) return null;

  switch (item.kind) {
    case "execution-architecture":
      return { workspace, subjectRef: item.subjectRef, move: "delivery.execution-board.inspect-technical-plan", label: "Open technical plan" };
    case "execution-tree":
      return { workspace, subjectRef: item.subjectRef, move: "delivery.execution-board.inspect", label: "Open in Execution" };
    case "refinement-metadata":
    case "refinement-blocker":
      return { workspace, subjectRef: item.subjectRef, move: "delivery.refinement.inspect", label: "Open in Refinement" };
    case "work-design-context":
    case "work-design-tree":
    case "work-design-blocker":
      return { workspace, subjectRef: item.subjectRef, move: "delivery.work-design.inspect", label: "Open in Work Design" };
    default:
      return { workspace, subjectRef: item.subjectRef, move: "ai-activity.inspect", label: "Open related item" };
  }
}
