import { choiceLabel, effectiveModelRoute, workflowTaskLabel } from "../../work-model/model-runtime-routing.ts";
import { modelEffortLabel } from "../../../../console-integration/governed-ai/model-selection.ts";
import { projectProviderHealth } from "../../work-model/model-provider-health.ts";
import type { TerasMetadataItem, TerasSurfaceStatusModel } from "@/teras";
import type { ModelConfiguration, ModelRegistry, ModelRoute, ModelRuntimeOperation } from "../../work-model/model-runtime-contract.ts";
export function modelRoutingMetadata(issue: string | null): TerasMetadataItem[] {
  return [{ label: "When all choices fail", value: "Stop and report the failure" }, ...(issue ? [{ label: "Before saving", value: issue }] : [])];
}
export function modelRoutingConflictMetadata(): TerasMetadataItem[] {
  return [{ label: "Configuration changed", value: "Reload and review the current settings before saving.", tone: "warn" }];
}
export function modelCancellationMetadata(operation: ModelRuntimeOperation): TerasMetadataItem[] {
  const input = operation.request.input;
  const target = input.model ?? input.model_id ?? input.backend_id ?? input.profile_id ?? input.capability_id;
  return typeof target === "string" && target
    ? [{ label: "Applies to", value: target }]
    : [{ label: "Request", value: operation.request_id }];
}
export function modelOperationMetadata(operation: ModelRuntimeOperation): TerasMetadataItem[] {
  return [
    { label: "Request", value: operation.request_id }, { label: "Attempt", value: operation.attempt },
    ...(typeof operation.request.input.backend_id === "string" ? [{ label: "Backend", value: operation.request.input.backend_id }] : []),
    ...(typeof operation.request.input.model === "string" ? [{ label: "Model", value: operation.request.input.model }] : []),
    ...(operation.owner_receipt ? [{ label: "Accepted revision", value: operation.owner_receipt.revision }] : []),
    ...(operation.failure ? [{ label: "Failure", value: operation.failure.code }] : []),
  ];
}

export function modelRouteHealthLabel(registry: ModelRegistry, task: string, health = projectProviderHealth(registry)) {
  const { route } = effectiveModelRoute(registry, task);
  if (route === undefined) return "Route unknown";
  if (route === null) return "Not applicable";
  return health?.models.get(route.primary.model_id)?.label ?? "Health unknown";
}

export function modelRuntimeSummaryStatus(fresh: boolean, preview: boolean, error: string | null, revision: number): TerasSurfaceStatusModel {
  const detail = preview ? "Read-only design samples. No provider, account, request or receipt is simulated as current source state."
    : error ?? "Configuration was read from the model service. Model and account health remain separate checks.";
  const stateLabel = preview ? "Sample" : fresh ? "Current" : "Unavailable";
  const tone = preview || fresh ? "info" as const : "warn" as const;
  return { ariaLabel: "Model configuration status", kicker: "Model configuration", title: "Configuration source", summary: detail, statusLabel: stateLabel, tone,
    items: [{ id: "configuration", label: "Configuration", stateLabel, detail, tone,
      facts: [{ label: preview ? "Sample revision" : "Last read revision", value: revision }] }] };
}

export function modelSelectedRouteMetadata(registry: ModelRegistry, scope: string, health = projectProviderHealth(registry)): TerasMetadataItem[] {
  const { route, source } = effectiveModelRoute(registry, scope);
  const fallbacks = route?.fallbacks.map(choice => health?.models.get(choice.model_id)) ?? [];
  const recentCount = fallbacks.some(status => !status || status.row.state === "unknown")
    ? "Unknown" : fallbacks.filter(status => status?.verified).length;
  return [
    { label: "Uses", value: source },
    { label: "Primary health", value: modelRouteHealthLabel(registry, scope, health) },
    { label: "Saved fallbacks", value: route?.fallbacks.length ?? (route === null ? 0 : "Unknown") },
    ...(fallbacks.length ? [{ label: "Fallbacks with recent success", value: recentCount,
      title: "A verification or request succeeded in the last 15 minutes and the model still passes its current checks." }] : []),
  ];
}

export function modelSavedRouteMetadata(registry: ModelRegistry, scope: string, labels: Record<string, string>): TerasMetadataItem[] {
  const config = registry.configuration.configuration;
  const { route, source } = effectiveModelRoute(registry, scope);
  return [
    { label: "Selection source", value: source },
    { label: "Primary model", value: route ? choiceLabel(config, route.primary, labels) : route === null ? "No model assigned" : "Unavailable" },
    ...(route?.fallbacks.map((choice, index) => ({ label: "Saved fallback " + (index + 1), value: choiceLabel(config, choice, labels) })) ?? []),
    ...(route ? [{ label: "When all choices fail", value: "Stop and report the failure" }] : []),
  ];
}

export function modelRouteRegisterContent(registry: ModelRegistry, scope: string, labels: Record<string,string>) {
  const config=registry.configuration.configuration;
  const { route } = effectiveModelRoute(registry, scope);
  const model=route ? config.models[route.primary.model_id] : null;
  return {
    model: route ? model?.model ?? "Unavailable registered model" : route === null ? "Unassigned" : "Route unavailable",
    connection: model ? labels[model.backend_id] ?? model.backend_id : undefined,
    effort: route ? modelEffortLabel(route.primary.effort) : route === null ? "—" : "Unknown",
    fallbacks: route?.fallbacks.length ? `${route.fallbacks.length} fallback${route.fallbacks.length===1 ? "" : "s"}` : undefined,
  };
}

export function modelOperationGuidance(operation:ModelRuntimeOperation):string {
  if(operation.state==="awaiting-account")return "Open account sign-in, enter the displayed device code and return here. The service will check the same operation.";
  if (operation.state === "completed" && operation.request.action === "routing.save") return "The workflow model choices were saved. Review routing to see the settings in use now.";
  if(operation.state==="completed")return operation.request.action==="model.register" ? "The model registration was verified and recorded. Choose its workflows in Review routing." : operation.request.action==="backend.register" ? "The connection is registered. Select it in Models & connections to verify a model." : operation.request.action==="account.login.start" ? "Account sign-in is complete. Return to Models & connections to verify a model." : "The service confirmed this operation. Saved model settings and operation history are available for inspection.";
  if(operation.state==="retryable")return "Retry the original request to keep the same reference and history.";
  if(operation.state==="unknown"||operation.state==="blocked")return "Check the original request and its service evidence before starting another operation.";
  if(operation.state==="rejected")return "The service rejected this request. Inspect its failure details before correcting and submitting a new request.";
  if(operation.state==="cancelled")return "This operation is cancelled. Its recorded history is retained.";
  return "The service is processing the original request. Keep this operation selected while it completes.";
}
export function modelAccountChallengeMetadata(operation:ModelRuntimeOperation):TerasMetadataItem[]{
  return operation.account_login ? [{label:"Account state",value:operation.account_login.state.replace(/-/g," ")},{label:"Device code",value:operation.account_login.user_code??"No active challenge"}] : [];
}


function sameSavedRoute(current: ModelRoute | null | undefined, retained: ModelRoute | null | undefined) {
  if (!current || !retained) return current === retained;
  const left = [current.primary, ...current.fallbacks], right = [retained.primary, ...retained.fallbacks];
  return left.length === right.length && left.every((choice, index) =>
    choice.model_id === right[index].model_id && Object.is(choice.effort, right[index].effort),
  );
}

export function modelRestorationChanges(current: ModelConfiguration, target: ModelConfiguration, backendLabels: Record<string, string>) {
  const describe = (config: ModelConfiguration, route: ModelConfiguration["default"] | undefined) => {
    if (!route) return route === null ? "No model assigned" : "Inherited settings";
    const labels = [route.primary, ...route.fallbacks].map(choice => choiceLabel(config, choice, backendLabels));
    return labels[0] + (labels.length > 1 ? " | Fallbacks: " + labels.slice(1).join(" → ") : "");
  };
  function routeDifference(previous: ModelRoute | null | undefined, next: ModelRoute | null | undefined) {
    if (previous && next) {
      const before = [previous.primary,...previous.fallbacks];
      const after = [next.primary,...next.fallbacks];
      if (before.length === after.length && before.every((choice,i)=>choice.model_id === after[i].model_id)) {
        const changes = after.flatMap((choice,i) => Object.is(choice.effort,before[i].effort) ? [] :
          [(i ? "Fallback " + i : "Primary") + " · " + modelEffortLabel(before[i].effort) + " → " + modelEffortLabel(choice.effort)]);
        return {value:changes.join(" · "),detail:"Only the reasoning setting changes."};
      }
    }
    return {value:next === null ? "Remove model assignment" : "Restore to " + describe(target,next),
      detail:"Current · " + describe(current,previous)};
  }
  const tasks = new Set([...Object.keys(current.overrides), ...Object.keys(target.overrides)]);
  const entries = [
    { label: "System default", previous: current.default, next: target.default },
    ...[...tasks].map(task => ({ label: workflowTaskLabel(task), previous: current.overrides[task], next: target.overrides[task] })),
  ].filter(item => !sameSavedRoute(item.previous, item.next)).map(item => ({
    label: item.label, ...routeDifference(item.previous,item.next),
  }));
  for (const [kind, currentRows, targetRows] of [
    ["connection", current.backends, target.backends],
    ["model", current.models, target.models],
  ] as const) {
    const label = (id: string, config: ModelConfiguration) => kind === "model"
      ? config.models[id]?.model + " · " + (backendLabels[config.models[id]?.backend_id] ?? config.models[id]?.backend_id)
      : backendLabels[id] ?? id;
    for (const id of Object.keys(currentRows)) {
      if (!Object.hasOwn(targetRows, id)) entries.push({ label: "Remove " + kind + " · " + label(id, current), value: "Removed from configuration", detail: "" });
    }
    for (const id of Object.keys(targetRows)) {
      if (!Object.hasOwn(currentRows, id)) entries.push({ label: "Restore " + kind + " · " + label(id, target), value: "Added to configuration", detail: "" });
      else if (kind === "model" && target.models[id].verification_ref !== current.models[id].verification_ref) entries.push({
        label: "Change verification · " + label(id, target), value: target.models[id].runtime_version ?? "Earlier verification",
        detail: "Current: " + (current.models[id].runtime_version ?? "Version not recorded"),
      });
    }
  }
  const capabilities = new Set([...Object.keys(current.profile_assignments ?? {}), ...Object.keys(target.profile_assignments ?? {})]);
  for (const capability of capabilities) {
    const before = current.profile_assignments?.[capability], after = target.profile_assignments?.[capability];
    if (before !== after) entries.push({ label: "Permission · " + workflowTaskLabel(capability), value: after || "Standard profile", detail: "Current: " + (before || "Standard profile") });
  }
  return entries;
}

type OperationEvent = ModelRuntimeOperation["history"][number];
const eventDescriptions = new Map<string, [string, string]>([
  ["operator-intent-accepted", ["Request accepted", "The request was recorded and queued for processing."]],
  ["owner-dispatch-started", ["Processing started", "The service started processing this request."]],
  ["owner-readback-verified", ["Result verified", "The service checked the returned result against the original request."]],
  ["owner-progress-stopped", ["Processing stopped", "The service stopped processing this attempt."]],
  ["account-progress-unavailable", ["Sign-in status unavailable", "The service could not confirm the account status."]],
  ["account-progress-verified", ["Sign-in status checked", "The service received an updated account status."]],
  ["cancelled-before-owner-dispatch", ["Request cancelled", "The request was cancelled before processing began."]],
  ["account-cancellation-requested", ["Sign-in cancellation requested", "A request to stop account sign-in was queued."]],
  ["operator-recovery-requested", ["Recovery requested", "The original request was queued for another check or attempt."]],
]);
export const eventStates: Record<ModelRuntimeOperation["state"], string> = {
  queued: "Queued", running: "In progress", "awaiting-account": "Awaiting sign-in", retryable: "Retry allowed",
  unknown: "Unconfirmed", blocked: "Blocked", completed: "Completed", cancelled: "Cancelled", rejected: "Rejected",
};
export function describeEvent(event: OperationEvent) {
  const [label, detail] = eventDescriptions.get(event.type) ?? ["Recorded event", event.type.replaceAll(/[-_]/g, " ")];
  const status = Object.hasOwn(eventStates, event.state) ? eventStates[event.state as ModelRuntimeOperation["state"]] : event.state;
  return { ...event, label, detail, status };
}
export function operationTone(state: string) {
  return state === "completed" ? "ok" : ["unknown", "blocked", "retryable", "rejected"].includes(state) ? "warn" : "info";
}

export function modelEventMetadata(event: ReturnType<typeof describeEvent>, recorded: string): TerasMetadataItem[] {
  return [
    { label: "Event number", value: event.sequence },
    { label: "Recorded", value: recorded },
    { label: "Outcome", value: event.status },
  ];
}
