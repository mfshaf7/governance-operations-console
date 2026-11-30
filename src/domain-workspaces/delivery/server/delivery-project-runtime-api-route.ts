import { readRuntimeManagementRequest, runtimeManagementMessage, runtimeManagementResult } from "../../../console-integration/source-authoring/server/project-runtime-management-request.ts";
import { NextResponse } from "next/server";
import { readSavedProjectRuntimeRequest, verifySavedProjectRuntimeProjection, type SavedProjectRuntimeAction } from "../../../console-integration/source-authoring/server/saved-project-runtime-request.ts";
import { sourceBoundedFetch } from "../../../console-integration/source-authoring/server/source-editor-evidence.ts";
import { deliveryWorkSessionTargetId } from "../live-runtime/delivery-work-session-live-contract.ts";
import { DeliveryOosError, deliveryOosConfigured, deliveryOosRequest, resolveDeliveryOosConfig } from "./delivery-oos-client.ts";

const headers = { "Cache-Control": "private, no-store" };

export async function deliveryProjectRuntimeRoute(request: Request, id: string, action: SavedProjectRuntimeAction, commandId?: string) {
  if (!deliveryOosConfigured()) {
    return NextResponse.json({ projection: null, code: "project_runtime_unavailable", error: "The shared runtime is unavailable." }, { headers, status: 503 });
  }
  try {
    if (!/^[1-9][0-9]*$/.test(id)) throw Error("Choose a valid Delivery work item.");
    const workItemId = deliveryWorkSessionTargetId(Number(id));
    const config = resolveDeliveryOosConfig();
    const prepared = await readSavedProjectRuntimeRequest(request, action, commandId);
    const base = `/v1/delivery-work-items/${workItemId}/work-session/project-runtime`;
    const response = await deliveryOosRequest(config, base + prepared.suffix, {
      method: prepared.method, headers: { "x-oos-operator-id": config.operatorId }, body: prepared.body,
    }, sourceBoundedFetch(), action === "run" ? 90000 : 20000, prepared.method === "GET" ? {
      authority: "operator-orchestration-service", sourceOwner: "operator-orchestration-service",
      recordRef: `oos://delivery-work-items/${workItemId}/work-session/project-runtime${prepared.commandSuffix}`,
    } : undefined);
    return NextResponse.json({ projection: verifySavedProjectRuntimeProjection(action, response, prepared), error: null },
      { headers, status: action === "run" ? 202 : 200 });
  } catch (failure) {
    const ownerFailure = failure instanceof DeliveryOosError;
    const code = ownerFailure ? failure.code : "project_runtime_invalid_response";
    const error = code === "project_runtime_no_workload" ? "This project is set up without a running app." :
      code === "project_runtime_setup_unavailable" ? "This project needs a reviewed runtime setup."
      : code === "project_runtime_selection_changed" ? "The saved source or setup changed. Review the current version before running."
      : code === "project_runtime_source_session_closed" ? "Open an authorized Work Session before starting a new run."
      : "The runtime owner did not confirm this operation. Check the original result or refresh the setup.";
    return NextResponse.json({ projection: null, code, error }, { headers, status: ownerFailure ? failure.status : 400 });
  }
}

export async function deliveryProjectRuntimeManagementRoute(request: Request, workItemId: string, segments: string[]) {
  if (!deliveryOosConfigured()) return managementFailure(503, "project_runtime_unavailable");
  if (!/^[1-9][0-9]*$/.test(workItemId) || !Number.isSafeInteger(Number(workItemId))) {
    return managementFailure(400, "project_runtime_query_invalid");
  }
  const id = deliveryWorkSessionTargetId(Number(workItemId));
  const base = `delivery-work-items/${id}/work-session/project-runtime`;
  let prepared;
  try { prepared = await readRuntimeManagementRequest(request, segments); }
  catch { return managementFailure(400, "project_runtime_query_invalid"); }
  try {
    const config = resolveDeliveryOosConfig();
    const value = await deliveryOosRequest(config, `/v1/${base}${prepared.suffix}`, {
      method: prepared.method, headers: { "x-oos-operator-id": config.operatorId }, body: prepared.body,
    }, sourceBoundedFetch(), prepared.timeout, prepared.recordSuffix ? {
      authority: "operator-orchestration-service", sourceOwner: "operator-orchestration-service",
      recordRef: `oos://${base}${prepared.recordSuffix}`,
    } : undefined);
    const projection = runtimeManagementResult(prepared, value, { kind: "delivery", ref: `work-item-${id}` });
    return NextResponse.json({ projection, error: null }, { headers, status: prepared.status });
  } catch (failure) {
    return failure instanceof DeliveryOosError ? managementFailure(failure.status, failure.code)
      : managementFailure(502, "project_runtime_invalid_response");
  }
}

function managementFailure(status: number, code: string) {
  return NextResponse.json({ projection: null, code, error: runtimeManagementMessage(code) }, { headers, status });
}
