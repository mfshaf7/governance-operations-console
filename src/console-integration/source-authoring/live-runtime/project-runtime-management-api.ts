import type {
  RuntimeControl, RuntimeInstance, RuntimeInstancePage, RuntimeLogs,
  RuntimeOperation, RuntimeRecipe, RuntimeSettings, RuntimeStream, RuntimeSubject,
} from "../project-runtime-management-contract.ts";

export type SetupCommand = {
  command_id: string;
  expected_revision: string | null;
  source_commit: string;
  recipe_id: RuntimeRecipe;
  changes: Record<string, never>;
};

export type InstanceCommand = {
  command_id: string;
  action: RuntimeControl;
  expected_revision: number;
  confirmed_data_revision?: string;
};

export class ProjectRuntimeRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code: string | undefined) {
    super(message);
  }
}

export function projectRuntimeEndpoint(subject: RuntimeSubject) {
  return subject.kind === "delivery"
    ? `/api/delivery/execution/${subject.ref.slice("work-item-".length)}/work-session/project-runtime`
    : `/api/prototypes/source-requests/${encodeURIComponent(subject.ref)}/project-runtime`;
}

async function request<T>(endpoint: string, suffix: string, signal?: AbortSignal, body?: SetupCommand | InstanceCommand): Promise<T> {
  const deadline = AbortSignal.timeout(body ? 95_000 : 23_000);
  const response = await fetch(endpoint + suffix, {
    cache: "no-store", redirect: "error", signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json();
  if (!response.ok || payload.projection == null) {
    throw new ProjectRuntimeRequestError(
      typeof payload.error === "string" ? payload.error : "The runtime owner did not confirm the result.",
      response.status, payload.code,
    );
  }
  return payload.projection as T;
}

export const readRuntimeConfiguration = (endpoint: string, signal?: AbortSignal) =>
  request<RuntimeSettings>(endpoint, "/settings", signal);
export const inspectRuntimeConfiguration = (endpoint: string, signal?: AbortSignal) =>
  request<RuntimeSettings>(endpoint, "/settings/inspection", signal);
export const saveRuntimeConfiguration = (endpoint: string, command: SetupCommand) =>
  request<RuntimeSettings>(endpoint, "/settings", undefined, command);
export const readCurrentRuntimeInstance = (endpoint: string, signal?: AbortSignal, confirmReset = false) =>
  request<RuntimeInstance>(endpoint, confirmReset ? "/instance?include_reset_confirmation=true" : "/instance", signal);

export const readRuntimeInstancePage = (endpoint: string, limit: number, after: string | null, signal: AbortSignal) => {
  const query = new URLSearchParams({ limit: String(limit) });
  if (after) query.set("after", after);
  return request<RuntimeInstancePage>(endpoint, `/instances?${query}`, signal);
};

export const controlRuntimeInstance = (endpoint: string, command: InstanceCommand) =>
  request<RuntimeOperation>(endpoint, "/instance/control", undefined, command);

export function readSelectedRuntimeOperation(endpoint: string, command: string, operation?: string, signal?: AbortSignal) {
  const query = operation ? `?${new URLSearchParams({ operation_id: operation })}` : "";
  return request<RuntimeOperation>(endpoint, `/instance/commands/${encodeURIComponent(command)}${query}`, signal);
}

export function readSelectedRuntimeLogs(endpoint: string, selection: RuntimeOperation, stream: RuntimeStream, signal: AbortSignal) {
  const query = new URLSearchParams({ operation_id: selection.operation_id, stream, lines: "150", byte_limit: "32768" });
  return request<RuntimeLogs>(endpoint,
    `/instance/commands/${encodeURIComponent(selection.command_id)}/logs?${query}`, signal);
}

export function runtimeRequestMessage(error: unknown) {
  return error instanceof ProjectRuntimeRequestError ? error.message : "The runtime owner did not respond. Check the original action before retrying.";
}
