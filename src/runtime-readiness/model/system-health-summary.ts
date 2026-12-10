import type { AgentProviderStatus } from "../../agent-console";
import { componentDiagnosticsCatalog, type ComponentDiagnosticsId, type ComponentHealthPage } from "./system-component-diagnostics";
import type { SystemStatus } from "./system-status";

export type HealthAttention = "startup" | "assistant" | ComponentDiagnosticsId;

export type SystemHealthSummary = {
  attention: HealthAttention | null;
  detail: string;
  label: string;
  title: string;
  tone: "danger" | "warn" | "info" | "ok" | "muted" | "stale";
};

export function summarizeSystemHealth(
  status: SystemStatus | null,
  statusLost: boolean,
  componentPage: ComponentHealthPage | null,
  componentsLost: boolean,
  provider: AgentProviderStatus | null,
): SystemHealthSummary {
  if (statusLost) return { attention: null, tone: status ? "stale" : "muted",
    label: status ? "Last recorded" : "Unavailable", title: "Startup status is unavailable",
    detail: "Review the earlier startup record and check the installation connection." };
  if (!status) return { attention: null, tone: "info", label: "Checking",
    title: "Checking installation health", detail: "Reading the startup record and service checks." };

  const latest = status.events.at(-1);
  if (status.detail === "interrupted" || latest?.outcome === "failed" || latest?.outcome === "inspection-required") {
    return { attention: "startup", tone: "danger", label: "Startup failed",
      title: "Startup needs attention", detail: "Open the latest attempt to see where startup stopped." };
  }
  if (status.state === "starting" || status.state === "recovering" || latest?.outcome === "deferred") {
    return { attention: "startup", tone: "warn", label: "In progress", title: "Startup is still in progress",
      detail: "Follow the latest startup attempt to see which checks have finished." };
  }

  const affected = componentsLost ? undefined : componentPage?.components.find(service => service.state !== "available");
  if (affected) return { attention: affected.id, tone: "warn", label: "Needs attention",
    title: `${componentDiagnosticsCatalog[affected.id].name} needs attention`,
    detail: "The last observation found a workload readiness issue." };
  if (provider?.freshness === "live" && provider.status === "offline") return {
    attention: "assistant", tone: "warn", label: "Needs attention", title: "AI connection needs attention",
    detail: "The assistant service is offline. Assistant requests may be unavailable." };
  if (status.state === "attention") return { attention: "startup", tone: "warn", label: "Needs attention",
    title: "Installation needs attention", detail: "Check the latest startup events and service observations." };
  if (status.state === "unavailable" || componentsLost || componentPage?.mode === "unavailable") return {
    attention: null, tone: componentsLost && componentPage?.components.length ? "stale" : "muted",
    label: componentsLost && componentPage?.components.length ? "Last recorded" : "Unavailable",
    title: "Current health is incomplete", detail: "Some observations are unavailable. Review coverage for each check." };
  if (status.detail === "observations-unavailable") return { attention: null, tone: "muted", label: "Unavailable",
    title: "Current checks are unavailable", detail: "Earlier startup observations are still available." };

  const startupPassed = latest?.phase === "readiness" && latest.outcome === "ready";
  if (status.state === "review") return { attention: null, tone: "info", label: "Recorded",
    title: startupPassed ? "Startup checks passed" : "Recorded installation health",
    detail: "These observations cover the captured installation checks." };
  if (status.state === "ready" && startupPassed) return { attention: null, tone: "ok", label: "Startup passed",
    title: "Startup checks passed", detail: "Review workflow processing and the assistant connection below." };
  return { attention: null, tone: "info", label: "Checking", title: "Checking installation health",
    detail: "Readiness has yet to be confirmed for this startup." };
}
