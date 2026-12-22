import type { ModelChoice, ModelConfiguration, ModelRegistry, ModelRoute } from "./model-runtime-contract.ts";
import { modelEffortLabel } from "../../../console-integration/governed-ai/model-selection.ts";

export const defaultModelScope = "__system_default__";
export type RoutingMode = "configured" | "unassigned" | "inherit";
export function readRoutingDraft(config: ModelConfiguration, scope: string) {
  const present = scope === defaultModelScope || Object.hasOwn(config.overrides, scope);
  const route = scope === defaultModelScope ? config.default : config.overrides[scope];
  return {
    mode: !present ? "inherit" as const : route === null ? "unassigned" as const : "configured" as const,
    route: route ? structuredClone(route) : { primary: { model_id: "", effort: null }, fallbacks: [], on_exhausted: "fail-closed" as const },
  };
}
export function routingInput(config: ModelConfiguration, scope: string, mode: RoutingMode, draft: ModelRoute) {
  const result = { default: structuredClone(config.default), overrides: structuredClone(config.overrides) };
  const route = mode === "configured" ? structuredClone(draft) : null;
  if (scope === defaultModelScope) result.default = route;
  else if (mode === "inherit") delete result.overrides[scope];
  else result.overrides[scope] = route;
  return result;
}
export function eligibleModelIds(registry: ModelRegistry, scope: string): string[] {
  const config = registry.configuration.configuration;
  const inherited = registry.tasks.filter(task => {
    if (Object.hasOwn(config.overrides, task)) return false;
    const entry = registry.routing?.tasks[task];
    if (scope === defaultModelScope) return entry ? entry.source_task === null : true;
    return entry?.parent_task === scope;
  });
  const tasks = scope === defaultModelScope ? inherited : [scope, ...inherited];
  return Object.entries(config.models).filter(([, model]) => {
    const backend = registry.backends.find(item => item.backend_id === model.backend_id);
    return backend && tasks.every(task => backend.allowed_tasks.includes(task));
  }).map(([id]) => id);
}
export function routingDraftIssue(registry: ModelRegistry, scope: string, mode: RoutingMode, route: ModelRoute): string | null {
  if (mode !== "configured") return null;
  const eligible = eligibleModelIds(registry, scope), seen = new Set<string>();
  if (route.fallbacks.length > 4) return "Use at most four ordered fallbacks.";
  for (const choice of [route.primary, ...route.fallbacks]) {
    const model = registry.configuration.configuration.models[choice.model_id];
    if (!model || !eligible.includes(choice.model_id)) return "Choose registered models admitted for this workflow.";
    if (!model.supported_efforts.some(effort => Object.is(effort, choice.effort))) return "Choose an advertised native effort.";
    const key = JSON.stringify(choice);
    if (seen.has(key)) return "Remove duplicate model and effort selections.";
    seen.add(key);
  }
  return null;
}
export function choiceLabel(config: ModelConfiguration, choice: ModelChoice, backendLabels?: Record<string, string>) {
  const model = config.models[choice.model_id];
  return model ? model.model + (backendLabels?.[model.backend_id] ? " · " + backendLabels[model.backend_id] : "") + " · " + modelEffortLabel(choice.effort) : "Unavailable registered model";
}
export function effectiveModelRoute(registry: ModelRegistry, scope: string) {
  const config = registry.configuration.configuration;
  // A gateway predating registered-only routing may still dispatch an empty
  // selection. Never promise that no provider will be used without its proof.
  const confirmed = (route: ModelRoute | null) => route === null && registry.routing?.unassigned_behavior !== "block"
    ? undefined : route;
  if (scope === defaultModelScope) return { route: confirmed(config.default), source: "System default", setting: "Default" };
  if (Object.hasOwn(config.overrides, scope)) return { route: confirmed(config.overrides[scope]), source: "Workflow override", setting: "Override" };
  const entry = registry.routing?.tasks[scope];
  if (!entry) return { route: undefined, source: "Effective route unavailable", setting: "Unavailable" };
  if (entry.source_task === null) return { route: confirmed(config.default), source: "System default", setting: "Default" };
  return { route: confirmed(config.overrides[entry.source_task]), source: workflowTaskLabel(entry.source_task), setting: "Inherited" };
}

export function effectiveRouteLabel(registry: ModelRegistry, scope: string, backendLabels?: Record<string, string>) {
  const { route } = effectiveModelRoute(registry, scope);
  if (route === undefined) return "Effective route unavailable";
  if (route === null) return "No model assigned";
  return choiceLabel(registry.configuration.configuration, route.primary, backendLabels);
}
export function routingModeHelp(registry: ModelRegistry, scope: string, mode: RoutingMode, labels: Record<string, string>) {
  if (mode === "configured") return "Only registered models permitted for the affected workflows are shown.";
  if (mode === "unassigned") return scope === defaultModelScope
    ? "Workflows that use this default won’t send requests to a model. Workflows with their own settings are unaffected."
    : "This workflow won’t use AI, even if a system default is available.";
  const parent = registry.routing?.tasks[scope]?.parent_task;
  const source = parent && Object.hasOwn(registry.configuration.configuration.overrides, parent) ? parent : defaultModelScope;
  const from = source === defaultModelScope ? "the system default" : workflowTaskLabel(source);
  const { route } = effectiveModelRoute(registry, source);
  if (route === null) return "No model is assigned to " + from + ". This workflow won’t use AI.";
  if (!route) return "Check the saved settings before inheriting a model.";
  return "Use " + choiceLabel(registry.configuration.configuration, route.primary, labels) + " from " + from + ".";
}

export function workflowTaskLabel(task: string) {
  if (task === "agent-console-assistant-v1/runtime_diagnostics") return "System Health troubleshooting";
  const [profile, kind] = task.split("/");
  if (profile === "prototype-source-authoring-v1" && kind) {
    return kind === "source_editor_assistance" ? "Prototype source editor assistance" : "Prototype source authoring";
  }
  if (profile === "source-realization-v1" && kind) {
    return kind === "source_editor_assistance" ? "Delivery source editor assistance" : "Delivery source authoring";
  }

  return (profile.replace(/-v[0-9]+$/, "").replace(/-/g, " ") + (kind ? " · " + kind.replace(/_/g, " ") : ""))
    .replace(/^[a-z]/, value => value.toUpperCase());
}
