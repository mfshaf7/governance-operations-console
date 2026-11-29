import {
  readRuntimeInstance, readRuntimeInstances, readRuntimeLogs, readRuntimeOperation, readRuntimeSettings,
  runtimeCommit, runtimeCursor, runtimeInteger, runtimeOperationId, runtimeRecipe,
  type RuntimeStream, type RuntimeSubject,
} from "../project-runtime-management-contract.ts";
import { sourceDigest, sourceExact, sourceId, sourceObject } from "../source-editor-contract.ts";

type Action = "settings" | "inspect" | "save" | "instance" | "instances" | "control" | "operation" | "logs";
export type RuntimeManagementRequest = {
  action: Action;
  method: "GET" | "POST";
  suffix: string;
  recordSuffix?: string;
  status: 200 | 202;
  timeout: number;
  body?: string;
  commandId?: string;
  operationId?: string;
  confirmation?: boolean;
  limit?: number;
  after?: string | null;
  stream?: RuntimeStream;
  lines?: number;
  bytes?: number;
};

export async function readRuntimeManagementRequest(request: Request, segments: string[]): Promise<RuntimeManagementRequest> {
  const method = request.method;
  if (method !== "GET" && method !== "POST") throw Error("Choose a runtime read or a supported command.");
  const query = new URL(request.url).searchParams;
  const path = segments.join("/");
  let action: Action;
  let identity: Pick<RuntimeManagementRequest, "commandId" | "operationId"> = {};
  let suffix = `/${path}`;
  if (segments.length === 1 && path === "settings") action = method === "GET" ? "settings" : "save";
  else if (path === "settings/inspection" && method === "GET") action = "inspect";
  else if (path === "instance" && method === "GET") action = "instance";
  else if (path === "instances" && method === "GET") action = "instances";
  else if (path === "instance/control" && method === "POST") action = "control";
  else if (method === "GET" && segments[0] === "instance" && segments[1] === "commands" &&
      (segments.length === 3 || segments.length === 4 && segments[3] === "logs")) {
    action = segments.length === 3 ? "operation" : "logs";
    const commandId = sourceId(segments[2]);
    const operationId = query.has("operation_id") ? runtimeOperationId(query.get("operation_id")) : undefined;
    identity = { commandId, operationId };
    suffix = `/instance/commands/${commandId}${action === "logs" ? "/logs" : ""}`;
  } else throw Error("Choose a supported project runtime operation.");

  const allowed = action === "settings" ? ["configuration_revision"] :
    action === "instance" ? ["include_reset_confirmation"] :
    action === "instances" ? ["limit", "after"] :
    action === "operation" ? ["operation_id"] :
    action === "logs" ? ["operation_id", "stream", "lines", "byte_limit"] : [];
  if ([...query.keys()].some(key => !allowed.includes(key) || query.getAll(key).length !== 1)) {
    throw Error("Choose one runtime selection.");
  }
  const recordSuffix = method === "GET" && action !== "logs" ? suffix : undefined;
  const result: RuntimeManagementRequest = {
    action, method, suffix: query.size ? `${suffix}?${query}` : suffix, recordSuffix,
    status: action === "control" ? 202 : 200,
    timeout: method === "POST" ? 90000 : 20000,
    ...identity,
  };

  if (action === "settings" && query.has("configuration_revision")) sourceId(query.get("configuration_revision"));
  if (action === "instance" && query.has("include_reset_confirmation")) {
    const selection = query.get("include_reset_confirmation");
    if (selection !== "true" && selection !== "false") throw Error("Invalid confirmation selection.");
    result.confirmation = selection === "true";
  }
  if (action === "instances") {
    result.after = query.has("after") ? runtimeCursor(query.get("after")) : null;
    result.limit = queryInteger(query, "limit", 20, 50);
  }
  if (action === "logs") {
    const stream = query.get("stream") ?? "primary";
    if (!result.operationId || (stream !== "primary" && stream !== "api")) throw Error("Choose the exact operation and log stream.");
    result.stream = stream;
    result.lines = queryInteger(query, "lines", 100, 300);
    result.bytes = queryInteger(query, "byte_limit", 16_384, 65_536);
  }

  if (method === "POST") {
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 4096) throw Error("This runtime request is too large.");
    const value = sourceObject(JSON.parse(raw));
    result.commandId = sourceId(value.command_id);
    result.body = JSON.stringify(action === "control" ? control(value) : setup(value));
  }
  return result;
}

function queryInteger(query: URLSearchParams, key: string, fallback: number, maximum: number) {
  const value = query.get(key);
  if (value === null) return fallback;
  if (!/^[1-9][0-9]*$/.test(value)) throw Error("Choose a bounded runtime page or log range.");
  return runtimeInteger(Number(value), 1, maximum);
}

function control(value: Record<string, unknown>) {
  const reset = value.action === "reset";
  sourceExact(value, ["command_id", "action", "expected_revision", ...(reset ? ["confirmed_data_revision"] : [])]);
  if (!reset && value.action !== "stop" && value.action !== "resume") throw Error("Unsupported project instance control.");
  runtimeInteger(value.expected_revision, 1);
  if (reset) sourceDigest(value.confirmed_data_revision);
  return value;
}

function setup(value: Record<string, unknown>) {
  sourceExact(value, ["command_id", "expected_revision", "source_commit", "recipe_id", "changes"]);
  if (value.expected_revision !== null) sourceId(value.expected_revision);
  runtimeCommit(value.source_commit);
  runtimeRecipe(value.recipe_id);
  // This form changes the reviewed recipe. Admitted ports, limits and other
  // development settings remain owned by the existing Platform configuration.
  sourceExact(sourceObject(value.changes), []);
  return value;
}

export function runtimeManagementResult(request: RuntimeManagementRequest, value: unknown, expected: RuntimeSubject) {
  const checkSubject = (subject: RuntimeSubject) => {
    if (subject.kind !== expected.kind || subject.ref !== expected.ref) throw Error("This result belongs to another project.");
  };
  switch (request.action) {
    case "settings":
    case "inspect":
    case "save": {
      const result = readRuntimeSettings(value);
      checkSubject(result.subject);
      if (request.action === "inspect" && !result.recommended_recipe) throw Error("The owner did not confirm a recipe.");
      if (request.action === "save" && (result.changed === undefined || result.changed && result.save_command_id !== request.commandId)) {
        throw Error("The setup result does not match the original save.");
      }
      return result;
    }
    case "instance": {
      const result = readRuntimeInstance(value, request.confirmation === true);
      checkSubject(result.subject);
      return result;
    }
    case "instances":
      return readRuntimeInstances(value, request.limit!, request.after ?? null);
    case "logs":
      return readRuntimeLogs(value, { commandId: request.commandId!, operationId: request.operationId!,
        stream: request.stream!, lines: request.lines!, bytes: request.bytes! });
    case "operation":
    case "control": {
      const result = readRuntimeOperation(value);
      if (result.command_id !== request.commandId || request.operationId && result.operation_id !== request.operationId) {
        throw Error("This result belongs to another operation.");
      }
      return result;
    }
  }
}

export function runtimeManagementMessage(code: string) {
  switch (code) {
    case "project_runtime_setup_unavailable": return "This source workspace has no admitted runtime binding.";
    case "project_runtime_source_inspection_unavailable": return "There is no admitted source revision to inspect yet.";
    case "project_runtime_source_session_closed": return "This source session is closed. Its runtime records are read-only.";
    case "project_runtime_unavailable": return "The shared project runtime is unavailable.";
    case "project_runtime_query_invalid": return "Review the selected project and runtime action.";
    default: return "The runtime owner did not confirm the result. Check the original action before trying again.";
  }
}
