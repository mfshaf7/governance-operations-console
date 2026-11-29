import { assertAssistantRequest, assertAssistantReply } from "../../../console-integration/source-authoring/source-assistant-contract.ts";
import { assertOperatorDraftCommand, assertSourceDraft, sourceObject, sourcePathIssue } from "../../../console-integration/source-authoring/source-editor-contract.ts";
import { SourceEditorUnconfirmedSaveError, sourceBoundedFetch, sourceEditorState, verifySourceCapture, verifySourceDraft, verifySourceSaveAcknowledgement } from "../../../console-integration/source-authoring/server/source-editor-evidence.ts";
import { readDeliverySourceRealization } from "./delivery-source-realization-oos-client.ts";
import { readDeliveryWorkSession } from "./delivery-work-session-oos-client.ts";
import { deliveryOosRequest, resolveDeliveryOosConfig } from "./delivery-oos-client.ts";
import { deliveryWorkSessionTargetId } from "../live-runtime/delivery-work-session-live-contract.ts";

type Options = { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch };
async function binding(workItemId: number, options: Options) {
  const [session, realization] = await Promise.all([readDeliveryWorkSession(workItemId, options), readDeliverySourceRealization(workItemId, options)]);
  if (!session.session_id || !session.source || session.session_id !== realization.session_id) throw new Error("Select the actual prepared source work session.");
  return { sessionId: session.session_id, base: realization.editor_base_commit ?? session.source.base_commit,
    originalBase: session.source.base_commit, realization };
}
async function request(workItemId: number, suffix: string, options: Options, command?: unknown, timeout = 75000) {
  const target = deliveryWorkSessionTargetId(workItemId), config = resolveDeliveryOosConfig(options.env);
  return deliveryOosRequest(config, `/v1/delivery-work-items/${target}/work-session/realization/${suffix}`, {
    method: command === undefined ? "GET" : "POST", headers: { "x-oos-operator-id": config.operatorId },
    ...(command === undefined ? {} : { body: JSON.stringify({ realization: command }) }),
  }, sourceBoundedFetch(options.fetchImpl), timeout, command === undefined ? {
    authority: "operator-orchestration-service", sourceOwner: "workspace-delivery-art", recordRef: `openproject://work_packages/${target}/source-realization/${suffix.split("?")[0]}`,
  } : undefined);
}
export async function readDeliveryEditorFiles(workItemId: number, selection: { paths: string[]; startLine?: number } | string[], options: Options = {}) {
  const { paths, startLine } = Array.isArray(selection) ? { paths: selection, startLine: undefined } : selection;
  const current = await binding(workItemId, options), query = new URLSearchParams(); paths.forEach(path => query.append("path", path));
  if (startLine !== undefined) query.set("line", String(startLine));
  return { capture: verifySourceCapture(await request(workItemId, `files${query.size ? `?${query}` : ""}`, options), current, paths, startLine), current: sourceEditorState(current.realization) };
}
export async function readDeliveryEditorDraft(workItemId: number, options: Options = {}) {
  const current = await binding(workItemId, options), r = current.realization;
  return { ...verifySourceDraft(await request(workItemId, "draft", options), {
    ...current, base: r.attempt?.change_set?.base_commit ?? current.originalBase, revision: r.revision,
    digest: r.attempt?.change_set?.digest ?? null, accepted: r.state === "source-created",
  }, "delivery-art-source-draft"), editorState: sourceEditorState(r) };
}
export async function readRetainedDeliveryEditorDraft(workItemId: number, options: Options = {}) {
  const current = await binding(workItemId, options);
  const raw = sourceObject(await request(workItemId, "draft?retained=1", options));
  const draft = assertSourceDraft(raw, "delivery-art-source-draft");
  if (raw.retained_for_session !== current.sessionId || draft.session_id === current.sessionId ||
      draft.accepted || typeof raw.same_repository !== "boolean") {
    throw new Error("The previous draft does not bind this rebuilt source workspace.");
  }
  return {
    draft: verifySourceDraft(raw, { sessionId: draft.session_id, base: draft.change_set.base_commit,
      revision: draft.revision, digest: draft.digest, accepted: false }, "delivery-art-source-draft"),
    sessionId: current.sessionId,
    sameRepository: raw.same_repository,
  };
}
export async function saveDeliveryEditorDraft(workItemId: number, value: unknown, options: Options = {}) {
  const command = assertOperatorDraftCommand(value, true);
  if (command.objective.length < 20 || command.objective.length > 12000 || command.operations.some(row => sourcePathIssue(row.path, null))) throw new Error("The draft is outside the Delivery text-source contract.");
  const before = await binding(workItemId, options);
  const response = await request(workItemId, "draft", options, command);
  try {
    const acknowledged = verifySourceSaveAcknowledgement(response, command, before), current = await readDeliverySourceRealization(workItemId, options);
    if (current.session_id !== before.sessionId) throw new Error("The owner source session changed during save readback.");
    return { ...acknowledged, current: sourceEditorState(current) };
  } catch { throw new SourceEditorUnconfirmedSaveError(); }
}

export async function assistDeliveryEditor(workItemId: number, value: unknown, options: Options = {}) {
 const command=assertAssistantRequest(value), current=await binding(workItemId,options);
 if(command.files.some(file=>sourcePathIssue(file.path,null)))throw Error("Select supported source paths.");
 const result=assertAssistantReply(await request(workItemId,"assist",options,command,210000),command);
 if(result.edits.some(edit=>sourcePathIssue(edit.path,null)))throw Error("Unsupported source proposal path.");
 if(result.session_id!==current.sessionId)throw Error("The source assistant returned a different session.");
 return result;
}
