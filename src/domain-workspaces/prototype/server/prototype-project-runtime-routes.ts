import { readRuntimeManagementRequest, runtimeManagementMessage, runtimeManagementResult } from "../../../console-integration/source-authoring/server/project-runtime-management-request.ts";
import { NextResponse } from "next/server";
import { consoleOosModeSelected, resolveConsoleOosOperatorConfiguration } from "../../../console-integration/configuration/console-runtime-configuration.ts";
import { readSavedProjectRuntimeRequest, verifySavedProjectRuntimeProjection, type SavedProjectRuntimeAction } from "../../../console-integration/source-authoring/server/saved-project-runtime-request.ts";
import { prototypeSourceRequestId } from "../live-runtime/prototype-source-contract.ts";
import { PrototypeLandingOosError, prototypeOwnerRequest } from "./prototype-landing-oos-client.ts";

const headers = { "Cache-Control": "no-store" };
const owner = { authority: "operator-orchestration-service", sourceOwner: "operator-orchestration-service" };

export async function prototypeProjectRuntimeRoute(request: Request, requestId: string, action: SavedProjectRuntimeAction, commandId?: string) {
  if (!consoleOosModeSelected()) {
    return NextResponse.json({ projection: null, code: "project_runtime_unavailable", error: "The shared runtime is unavailable." }, { headers, status: 503 });
  }
  try {
    const id = prototypeSourceRequestId(requestId);
    const prepared = await readSavedProjectRuntimeRequest(request, action, commandId);
    const base = `/v1/prototype-source-requests/${encodeURIComponent(id)}/project-runtime`;
    const recordRef = `oos://prototype-source-requests/${id}/project-runtime${prepared.commandSuffix}`;
    const config = resolveConsoleOosOperatorConfiguration();
    const response = await prototypeOwnerRequest(base + prepared.suffix, {
      method: prepared.method, headers: { "x-oos-operator-id": config.operatorId }, redirect: "error", body: prepared.body,
    }, { config }, prepared.method === "GET" ? { ...owner, recordRef } : undefined, 256 * 1024, action === "run" ? 90000 : 20000);
    const projection = verifySavedProjectRuntimeProjection(action, response, prepared);
    return NextResponse.json({ projection, error: null }, { headers, status: action === "run" ? 202 : 200 });
  } catch (failure) {
    const ownerFailure = failure instanceof PrototypeLandingOosError;
    const code = ownerFailure ? failure.code : "project_runtime_invalid_response";
    const error = code === "project_runtime_no_workload" ? "This project is set up without a running app." :
      code === "project_runtime_setup_unavailable" ? "This project needs a reviewed runtime setup." :
      code === "project_runtime_selection_changed" ? "The saved source or setup changed. Review the current version before running." :
      "The runtime owner did not confirm this operation. Check the original result or refresh the setup.";
    return NextResponse.json({ projection: null, code, error }, { headers, status: ownerFailure ? failure.status : 400 });
  }
}

export async function prototypeProjectRuntimeManagementRoute(request: Request, requestId: string, segments: string[]) {
  if (!consoleOosModeSelected()) return managementFailure(503, "project_runtime_unavailable");
  let id, prepared;
  try {
    id = prototypeSourceRequestId(requestId);
    prepared = await readRuntimeManagementRequest(request, segments);
  } catch { return managementFailure(400, "project_runtime_query_invalid"); }
  const base = `/v1/prototype-source-requests/${encodeURIComponent(id)}/project-runtime`;
  try {
    const config = resolveConsoleOosOperatorConfiguration();
    const value = await prototypeOwnerRequest(base + prepared.suffix, {
      method: prepared.method, headers: { "x-oos-operator-id": config.operatorId }, redirect: "error", body: prepared.body,
    }, { config }, prepared.recordSuffix ? {
      ...owner, recordRef: `oos://prototype-source-requests/${id}/project-runtime${prepared.recordSuffix}`,
    } : undefined, 256 * 1024, prepared.timeout);
    const projection = runtimeManagementResult(prepared, value, { kind: "prototype", ref: id });
    return NextResponse.json({ projection, error: null }, { headers, status: prepared.status });
  } catch (failure) {
    return failure instanceof PrototypeLandingOosError ? managementFailure(failure.status, failure.code)
      : managementFailure(502, "project_runtime_invalid_response");
  }
}

function managementFailure(status: number, code: string) {
  return NextResponse.json({ projection: null, code, error: runtimeManagementMessage(code) }, { headers, status });
}
