import { dirname, join } from "node:path";

import { resolveConsoleRuntimeObservationConfiguration } from "../../console-integration/configuration/console-runtime-configuration.ts";
import {
  diagnosticLabels,
  isComponentDiagnosticsId,
  type ComponentDiagnosticsId,
  type ComponentEventPage,
  type ComponentHealth,
  type ComponentHealthPage,
} from "../model/system-component-diagnostics.ts";
import { readPlatformRuntimeObservation } from "./platform-runtime-observation-adapter.ts";
import { readPrivateRuntimeDocument } from "./platform-system-status-adapter.ts";

const unavailable: ComponentEventPage = { mode: "unavailable", observedAt: null, nativeAvailable: false, events: [] };
const reasonCodes = new Set(["runtime_not_found", "runtime_scaled_down", "runtime_partially_ready", "runtime_not_ready"]);

export async function readSystemComponents(env = process.env, now = new Date()): Promise<ComponentHealthPage> {
  const review = env.GOVERNANCE_CONSOLE_STARTUP_LOG_REVIEW === "true";
  try {
    const projection = await readPlatformRuntimeObservation(env, now, review);
    return {
      mode: review ? "review" : "current",
      components: projection.components.flatMap((component): ComponentHealth[] => {
        if (!isComponentDiagnosticsId(component.id)) return [];
        const { state, desiredReplicas, readyReplicas, reasonCode } = component.runtime;
        return [{
          id: component.id, state, desired: desiredReplicas, ready: readyReplicas,
          checkedAt: component.observedAt,
          reason: reasonCode && reasonCodes.has(reasonCode) ? reasonCode as ComponentHealth["reason"] : null,
        }];
      }),
    };
  } catch {
    return { mode: "unavailable", components: [] };
  }
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
  return value as Record<string, unknown>;
}

function time(value: unknown) {
  if (typeof value !== "string") throw new Error();
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) throw new Error();
  return ms;
}

export async function readSystemComponentEvents(id: ComponentDiagnosticsId, env = process.env, now = new Date()): Promise<ComponentEventPage> {
  try {
    const { projectionPath } = resolveConsoleRuntimeObservationConfiguration(env);
    const document = record(await readPrivateRuntimeDocument(join(dirname(projectionPath), "component-events.json"), 128 * 1024));
    if (document.schemaVersion !== "console-component-events/v1") return unavailable;
    const collected = time(document.observedAt);
    const expires = time(document.validUntil);
    if (collected > now.getTime() + 30_000 || expires <= collected || expires - collected > 120_000) return unavailable;
    const stream = record(record(document.streams)[id]);
    if (typeof stream.workloadEventsAvailable !== "boolean" || !Array.isArray(stream.events) || stream.events.length > 80) return unavailable;

    const events: ComponentEventPage["events"] = [];
    for (const value of stream.events) {
      const entry = record(value);
      if (typeof entry.code !== "string" || !Object.hasOwn(diagnosticLabels, entry.code) ||
          (entry.source !== "health" && entry.source !== "workload") ||
          entry.code.startsWith("instances-") !== (entry.source === "health")) return unavailable;
      const at = time(entry.at);
      if (at > collected + 30_000 || at < collected - 86_400_000) return unavailable;
      events.push({ code: entry.code as keyof typeof diagnosticLabels, at: new Date(at).toISOString(), source: entry.source });
    }
    return {
      mode: env.GOVERNANCE_CONSOLE_STARTUP_LOG_REVIEW === "true" ? "review" : expires > now.getTime() ? "current" : "retained",
      observedAt: new Date(collected).toISOString(),
      nativeAvailable: stream.workloadEventsAvailable,
      events,
    };
  } catch {
    return unavailable;
  }
}
