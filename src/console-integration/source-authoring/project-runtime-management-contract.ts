import { sourceDate, sourceDigest, sourceExact, sourceId, sourceObject, sourceString } from "./source-editor-contract.ts";

export const runtimeRecipes = {
  static: "Static site",
  "node-frontend": "Node web app",
  "node-api": "Node API",
  "node-frontend-api": "Node web app and API",
  "no-runtime": "No running app",
} as const;

export const runtimeStates = {
  preparing: "Preparing", building: "Building", starting: "Starting",
  ready: "Running", stopped: "Stopped", failed: "Failed",
  stale: "Earlier result", unknown: "Status unconfirmed",
} as const;

export type RuntimeRecipe = keyof typeof runtimeRecipes;
export type RuntimeState = keyof typeof runtimeStates;
export type RuntimeControl = "stop" | "resume" | "reset";
export type RuntimeStream = "primary" | "api";
export type RuntimeSubject = { kind: "delivery" | "prototype"; ref: string };

export function runtimeInteger(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max) throw Error("Invalid runtime limit or revision.");
  return value;
}

export function runtimeIdentity(value: unknown, pattern: RegExp) {
  const identity = sourceString(value);
  if (!pattern.test(identity)) throw Error("Invalid runtime selection.");
  return identity;
}

export const runtimeCommit = (value: unknown) => runtimeIdentity(value, /^[a-f0-9]{40}$/);
export const runtimeOperationId = (value: unknown) => runtimeIdentity(value, /^project-operation:[a-f0-9]{64}$/);
export const runtimeCursor = (value: unknown) => runtimeIdentity(value, /^[a-f0-9]{64}$/);

export function runtimeRecipe(value: unknown): RuntimeRecipe {
  if (typeof value !== "string" || !Object.hasOwn(runtimeRecipes, value)) throw Error("Invalid runtime recipe.");
  return value as RuntimeRecipe;
}

function flag(value: unknown) {
  if (typeof value !== "boolean") throw Error("Invalid runtime access state.");
  return value;
}

function readSubject(value: unknown): RuntimeSubject {
  const record = sourceObject(value);
  sourceExact(record, ["kind", "ref"]);
  if (record.kind === "delivery") return { kind: "delivery", ref: runtimeIdentity(record.ref, /^work-item-[1-9][0-9]*$/) };
  if (record.kind === "prototype") return { kind: "prototype", ref: runtimeIdentity(record.ref, /^prototype-source-request:[A-Za-z0-9][A-Za-z0-9._:-]{0,230}$/) };
  throw Error("Invalid project subject.");
}

function context(record: Record<string, unknown>) {
  return {
    project_ref: sourceId(record.project_ref), subject: readSubject(record.subject),
    source_session_id: sourceId(record.source_session_id), read_only: flag(record.read_only),
  };
}

export function readRuntimeSettings(value: unknown) {
  const record = sourceObject(value), scope = sourceObject(record.scope), settings = sourceObject(record.settings);
  const configured = flag(record.configured);
  const setup = record.setup === null ? null : sourceObject(record.setup);
  if (configured !== Boolean(setup)) throw Error("Runtime setup and configuration disagree.");
  const recipes = record.compatible_recipes;
  if (recipes !== undefined && (!Array.isArray(recipes) || recipes.length > Object.keys(runtimeRecipes).length)) throw Error("Invalid runtime suggestions.");
  const compatible = Array.isArray(recipes) ? recipes.map(runtimeRecipe) : undefined;
  const suggested = record.recommended_recipe === undefined ? undefined : runtimeRecipe(record.recommended_recipe);
  if (suggested !== undefined && !compatible?.includes(suggested)) throw Error("Invalid recommended runtime setup.");
  return {
    ...context(record),
    scope: {
      repository_id: runtimeInteger(scope.repository_id, 1),
      app_root: sourceString(scope.app_root, 512, true),
      environment_ref: sourceString(scope.environment_ref, 256),
    },
    setup: setup ? { recipe_id: runtimeRecipe(setup.recipe_id), configuration_revision: sourceId(setup.configuration_revision) } : null,
    source_commit: record.source_commit === null ? null : runtimeCommit(record.source_commit),
    configured_source_commit: record.configured_source_commit === null ? null : runtimeCommit(record.configured_source_commit),
    save_command_id: record.save_command_id === null ? null : sourceId(record.save_command_id),
    settings: { run_port: runtimeInteger(settings.run_port, 1024, 65535), data_mib: runtimeInteger(settings.data_mib, 0) },
    ...(compatible === undefined ? {} : { compatible_recipes: compatible, recommended_recipe: suggested }),
    ...(record.changed === undefined ? {} : { changed: flag(record.changed) }),
  };
}

export function readRuntimeOperation(value: unknown) {
  const record = sourceObject(value);
  const state = sourceString(record.state);
  if (!Object.hasOwn(runtimeStates, state)) throw Error("Invalid instance state.");
  if (record.reason !== undefined && record.reason !== "idle") throw Error("Invalid instance stop reason.");
  if (record.data_reset !== undefined && (record.data_reset !== true || !["stopped", "stale"].includes(state) || !record.owner_receipt_ref)) {
    throw Error("Invalid Reset result.");
  }
  const receipt = record.owner_receipt_ref === undefined ? null : sourceString(record.owner_receipt_ref, 512);
  const instance = record.instance_ref === undefined ? null : sourceString(record.instance_ref, 512);
  if (state === "ready" && (!receipt || !instance)) throw Error("Running instance evidence is incomplete.");
  return {
    state: state as RuntimeState,
    command_id: sourceId(record.command_id),
    operation_id: runtimeOperationId(record.operation_id),
    configuration_revision: sourceId(record.configuration_revision),
    observed_at: sourceDate(record.observed_at),
    revision: runtimeInteger(record.revision, 1),
    owner_receipt_ref: receipt,
    instance_ref: instance,
    reason: record.reason === "idle" ? "idle" as const : null,
    data_reset: record.data_reset === true,
  };
}

export function readRuntimeInstance(value: unknown, confirmation: boolean) {
  const record = sourceObject(value);
  const project = context(record);
  if (record.instance === null) return { ...project, instance: null };
  const instance = sourceObject(record.instance);
  const qualified = instance.last_qualified === null ? null : sourceObject(instance.last_qualified);
  const operation = readRuntimeOperation(instance.operation);
  const resetRevision = confirmation && instance.reset_data_revision !== null ? sourceDigest(instance.reset_data_revision) : null;
  if (resetRevision && (project.read_only || operation.state !== "stopped")) throw Error("Reset confirmation does not match the stopped instance.");
  return {
    ...project,
    instance: {
      revision: runtimeInteger(instance.revision, 1),
      operation,
      last_qualified: qualified ? {
        configuration_revision: sourceId(qualified.configuration_revision),
        artifact_digest: sourceDigest(qualified.artifact_digest),
        source_manifest_digest: sourceDigest(qualified.source_manifest_digest),
      } : null,
      reset_data_revision: resetRevision,
    },
  };
}

export function readRuntimeInstances(value: unknown, maximum: number, after: string | null) {
  const record = sourceObject(value);
  sourceExact(record, ["instances", "next_after"]);
  if (!Array.isArray(record.instances) || record.instances.length > maximum) throw Error("Invalid instance page.");
  const next = record.next_after === null ? null : runtimeCursor(record.next_after);
  if (after && next && next <= after) throw Error("Invalid instance continuation.");
  return {
    instances: record.instances.map(value => {
      const row = sourceObject(value);
      return { ...context(row), instance_ref: sourceString(row.instance_ref, 512), operation: readRuntimeOperation(row.operation) };
    }),
    next_after: next,
  };
}

export function readRuntimeLogs(value: unknown, selection: {
  commandId: string; operationId: string; stream: RuntimeStream; lines: number; bytes: number;
}) {
  const record = sourceObject(value);
  sourceExact(record, ["project_ref", "command_id", "operation_id", "stream", "logs"]);
  if (record.command_id !== selection.commandId || record.operation_id !== selection.operationId || record.stream !== selection.stream) {
    throw Error("Logs do not match the selected operation.");
  }
  const project = sourceId(record.project_ref);
  if (record.logs === null) return { project_ref: project, logs: null };
  const logs = sourceObject(record.logs);
  sourceExact(logs, ["text", "truncated"]);
  const content = sourceString(logs.text, selection.bytes, true);
  if (new TextEncoder().encode(content).byteLength > selection.bytes ||
      (content && content.split("\n").length > selection.lines)) throw Error("Logs exceed the selected bounds.");
  return { project_ref: project, logs: { text: content, truncated: flag(logs.truncated) } };
}

export type RuntimeSettings = ReturnType<typeof readRuntimeSettings>;
export type RuntimeInstance = ReturnType<typeof readRuntimeInstance>;
export type RuntimeInstancePage = ReturnType<typeof readRuntimeInstances>;
export type RuntimeOperation = ReturnType<typeof readRuntimeOperation>;
export type RuntimeLogs = ReturnType<typeof readRuntimeLogs>;
