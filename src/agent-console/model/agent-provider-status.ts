export const agentProviderSafetyMode =
  "oos-session/cgg-model-safe/governed-ai/manual-operator-request";

export type AgentProviderStatus = {
  checkedAt: string;
  endpoint: string | null;
  error?: string;
  freshness: "live" | "stale";
  model: string | null;
  modelCount: number;
  observedAt: string | null;
  provider: "governed-ai-gateway";
  safetyMode: string;
  status: "offline" | "online" | "unavailable";
};

export type AgentProviderReadinessState = "offline" | "online" | "probing";

export function agentConnectionPresentation(status: AgentProviderStatus | null): {
  state: "online" | "offline" | "checking" | "stale" | "unavailable";
  label: string;
  description: string;
} {
  const readiness = deriveAgentProviderReadinessState(status);
  const state = readiness !== "probing" ? readiness
    : !status ? "checking" : status.observedAt ? "stale" : "unavailable";
  const labels = { online: "Online", offline: "Offline", checking: "Checking", stale: "Stale", unavailable: "Unavailable" };
  const observations = {
    online: "The assistant service is reachable.",
    offline: "The assistant service is offline.",
    checking: "Assistant connection has not been checked.",
    stale: "The last assistant connection observation is stale.",
    unavailable: "The assistant connection could not be checked.",
  };
  return { state, label: labels[state], description: `${observations[state]} The selected model is checked when you send a request.` };
}

export function agentServiceObservation(status: AgentProviderStatus | null) {
  const { state } = agentConnectionPresentation(status);
  const observations = {
    online: { label: "Service reachable", tone: "info", detail: "The assistant service responded. A model reply has not been verified." },
    offline: { label: "Service offline", tone: "warn", detail: "Assistant requests may be unavailable. Check the configured connection." },
    checking: { label: "Checking connection", tone: "info", detail: "The Console is checking whether the assistant service is reachable." },
    stale: { label: "Last recorded", tone: "stale", detail: "The last assistant service observation is out of date." },
    unavailable: { label: "Check unavailable", tone: "muted", detail: "The Console could not check the assistant service." },
  } as const;
  return observations[state];
}

export function deriveAgentProviderReadinessState(
  providerStatus: AgentProviderStatus | null,
): AgentProviderReadinessState {
  if (
    !providerStatus ||
    providerStatus.freshness === "stale" ||
    providerStatus.status === "unavailable"
  ) {
    return "probing";
  }

  return providerStatus.status;
}

export function retainStaleAgentProviderObservation({
  checkedAt,
  error,
  previous,
}: {
  checkedAt: string;
  error: string;
  previous: AgentProviderStatus | null;
}): AgentProviderStatus {
  if (previous) {
    return {
      ...previous,
      checkedAt,
      error,
      freshness: "stale",
    };
  }

  return {
    checkedAt,
    endpoint: null,
    error,
    freshness: "stale",
    model: null,
    modelCount: 0,
    observedAt: null,
    provider: "governed-ai-gateway",
    safetyMode: agentProviderSafetyMode,
    status: "unavailable",
  };
}

export function isAgentProviderStatus(
  value: unknown,
): value is AgentProviderStatus {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  const checkedAtIsValid =
    typeof candidate.checkedAt === "string" &&
    !Number.isNaN(Date.parse(candidate.checkedAt));
  const observedAtIsValid =
    candidate.observedAt === null ||
    (typeof candidate.observedAt === "string" &&
      !Number.isNaN(Date.parse(candidate.observedAt)));
  const freshnessIsValid =
    candidate.freshness === "live" || candidate.freshness === "stale";
  const statusIsValid =
    candidate.status === "offline" ||
    candidate.status === "online" ||
    candidate.status === "unavailable";
  const sourceStateIsCoherent =
    candidate.freshness !== "live" ||
    (candidate.observedAt !== null && candidate.status !== "unavailable");

  return (
    checkedAtIsValid &&
    (candidate.endpoint === null || typeof candidate.endpoint === "string") &&
    (candidate.error === undefined || typeof candidate.error === "string") &&
    freshnessIsValid &&
    (candidate.model === null || typeof candidate.model === "string") &&
    Number.isInteger(candidate.modelCount) &&
    Number(candidate.modelCount) >= 0 &&
    observedAtIsValid &&
    candidate.provider === "governed-ai-gateway" &&
    typeof candidate.safetyMode === "string" &&
    statusIsValid &&
    sourceStateIsCoherent
  );
}
