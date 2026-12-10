export const startupPhases = [
  "prerequisites", "integrity", "repair", "models-and-workflows", "services",
  "connections", "bindings", "frontend", "readiness",
] as const;

export const startupOutcomes = [
  "running", "ready", "deferred", "failed", "inspection-required",
] as const;

export type StartupEvent = {
  at: string;
  phase: (typeof startupPhases)[number];
  outcome: (typeof startupOutcomes)[number];
};

export type SystemStatus = {
  state: "starting" | "recovering" | "ready" | "attention" | "unavailable" | "review";
  operation: "activate" | "restart" | null;
  release: string | null;
  checkedAt: string | null;
  events: StartupEvent[];
  detail: "interrupted" | "observations-unavailable" | "component-attention" | null;
  previewLabel?: string;
};
