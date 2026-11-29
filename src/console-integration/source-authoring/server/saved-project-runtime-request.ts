import { readSavedProjectOverview, readSavedProjectRun, readSavedProjectRunIntent } from "../saved-project-runtime-contract.ts";
import { sourceId } from "../source-editor-contract.ts";

export type SavedProjectRuntimeAction = "overview" | "run" | "command";

export async function readSavedProjectRuntimeRequest(request: Request, action: SavedProjectRuntimeAction, commandId?: string) {
  const query = new URL(request.url).searchParams;
  if (action === "overview") {
    if ([...query.keys()].some(key => key !== "before" || query.getAll(key).length !== 1) ||
        query.has("before") && !/^[1-9][0-9]{0,15}$/.test(query.get("before") ?? "")) {
      throw Error("Choose a valid runtime history page.");
    }
    return { suffix: query.size ? `?${query}` : "", commandSuffix: "", method: request.method, intent: null, body: undefined };
  }
  if (query.size) throw Error("Choose the exact original runtime command.");
  if (action === "run") {
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 4096) throw Error("The saved-source request is too large.");
    const intent = readSavedProjectRunIntent(JSON.parse(raw));
    return { suffix: "/run", commandSuffix: "", method: request.method, intent, command: intent.command_id, body: JSON.stringify(intent) };
  }
  const command = sourceId(commandId);
  return { suffix: `/commands/${encodeURIComponent(command)}`, commandSuffix: `/commands/${command}`,
    method: request.method, intent: null, command, body: request.method === "POST" ? "{}" : undefined };
}

export function verifySavedProjectRuntimeProjection(
  action: SavedProjectRuntimeAction,
  response: unknown,
  request: Awaited<ReturnType<typeof readSavedProjectRuntimeRequest>>,
) {
  if (action === "overview") return readSavedProjectOverview(response);
  const projection = readSavedProjectRun(response);
  if (projection.acknowledgement.command_id !== request.command ||
      request.intent && (projection.source_digest !== request.intent.source_digest ||
        projection.source_revision !== request.intent.source_revision ||
        projection.configuration_revision !== request.intent.configuration_revision)) {
    throw Error("The result is for a different saved-source command.");
  }
  return projection;
}
