import { createHash } from "node:crypto";

import { advisorWorkContext, type AdvisorScope } from "../../agent-console/model/advisor-drafts.ts";
import { resolveConsoleRuntimeObservationConfiguration } from "../../console-integration/configuration/console-runtime-configuration.ts";
import { componentDiagnosticsCatalog, isComponentDiagnosticsId, recoveryChecks } from "../model/system-component-diagnostics.ts";
import { readSystemComponentEvents, readSystemComponents } from "./platform-component-diagnostics.ts";
import { readSystemStatus } from "./platform-system-status-adapter.ts";

export async function readSystemHealthAdvisorScope(input: unknown, env = process.env): Promise<AdvisorScope> {
  if (typeof input !== "string" || !isComponentDiagnosticsId(input)) {
    throw new Error("Select a supported component before asking for troubleshooting.");
  }
  if (env.GOVERNANCE_CONSOLE_STARTUP_LOG_REVIEW === "true") {
    throw Object.assign(new Error("The advisor connection is unavailable in this captured review."), { status: 503 });
  }
  resolveConsoleRuntimeObservationConfiguration(env);
  const catalog = componentDiagnosticsCatalog[input];
  const guide = recoveryChecks[input];
  const [health, log, startup] = await Promise.all([
    readSystemComponents(env),
    readSystemComponentEvents(input, env),
    readSystemStatus(env).catch(() => null),
  ]);
  const selected = health.components.find((component) => component.id === input) ?? null;
  const scopeRef = `system-${input}`;
  const context = advisorWorkContext({
    component: { id: input, label: catalog.name, role: catalog.role },
    workloadObservation: selected,
    relatedWorkloadObservations: health.components.filter((component) => guide.related.includes(component.id)),
    startup: startup ? { state: startup.state, event: startup.events.at(-1) ?? null } : null,
    recentComponentEvents: { mode: log.mode, checkedAt: log.observedAt, workloadEventsAvailable: log.nativeAvailable, records: log.events.slice(0, 8) },
    recoveryGuidance: {
      owner: "Platform Engineering",
      reference: `console://system-health/recovery/${input}`,
      readOnlyCheck: guide.readOnlyCheck,
    },
  }, {
    provided: ["Selected component role", "Owner recovery guidance", ...(selected ? ["Platform workload counts and check time"] : [])],
    unavailable: ["Raw process output", "Worker and endpoint checks beyond the supplied observations", ...(selected ? [] : ["Current selected workload observation"])],
  }, 9_000);
  return {
    role: "runtime-diagnostics", ref: scopeRef, sourceRef: `console://system-health/${input}`,
    sourceRevision: createHash("sha256").update(context).digest("hex"),
    context, fields: [], readOnly: true,
  };
}
