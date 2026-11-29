import { NextRequest, NextResponse } from "next/server";

import {
  assertDeliveryWorkSessionDecisionInput,
  assertDeliveryWorkSessionRecovery,
  deliveryWorkSessionTargetId,
} from "../live-runtime/delivery-work-session-live-contract.ts";
import {
  closeDeliveryWorkSession,
  reconstructDeliveryWorkSession,
  recoverDeliveryWorkSession,
  continueDeliveryWorkSession,
  deliveryWorkSessionOosConfigured,
  mergeDeliveryWorkSession,
  prepareDeliveryWorkSessionDecision,
  readDeliveryWorkSession,
  startDeliveryWorkSession,
} from "./delivery-work-session-oos-client.ts";
import { DeliveryOosError } from "./delivery-oos-client.ts";

const noStoreHeaders = { "Cache-Control": "no-store" };

export async function readDeliveryWorkSessionRoute(workItemIdInput: string) {
  try {
    const workItemId = routeWorkItemId(workItemIdInput);
    if (!deliveryWorkSessionOosConfigured()) {
      return NextResponse.json(
        {
          error: null,
          mode: "disconnected-preview",
          observedAt: new Date().toISOString(),
          projection: null,
          status: "current",
        },
        { headers: noStoreHeaders },
      );
    }
    const projection = await readDeliveryWorkSession(workItemId);
    return currentProjection(projection);
  } catch (error) {
    return workSessionErrorResponse(error);
  }
}

export async function startDeliveryWorkSessionRoute(
  request: NextRequest,
  workItemIdInput: string,
) {
  try {
    requireLiveMode();
    const workItemId = routeWorkItemId(workItemIdInput);
    const body = record(await request.json().catch(() => null));
    const commandId = commandIdentity(body.commandId);
    const sourceIntentRef = sourceReference(body.sourceIntentRef);
    const expectedSessionRevision = nullableDateTime(
      body.expectedSessionRevision,
      "expected session revision",
    );
    const decisionInput =
      body.decision === undefined
        ? null
        : assertDeliveryWorkSessionDecisionInput(body.decision);
    const decision = decisionInput
      ? await prepareDeliveryWorkSessionDecision(
          workItemId,
          decisionInput,
          commandId,
          expectedSessionRevision,
        )
      : undefined;
    const projection = await startDeliveryWorkSession(workItemId, {
      commandId,
      ...(decision ? { decision } : {}),
      expectedSessionRevision,
      ...(sourceIntentRef ? { sourceIntentRef } : {}),
    }, { asynchronousCommandId: decision ? commandId : undefined });
    return currentProjection(projection);
  } catch (error) {
    return workSessionErrorResponse(error);
  }
}

export async function continueDeliveryWorkSessionRoute(
  request: NextRequest,
  workItemIdInput: string,
) {
  return commandDeliveryWorkSessionRoute(
    request,
    workItemIdInput,
    continueDeliveryWorkSession,
  );
}

export async function mergeDeliveryWorkSessionRoute(
  request: NextRequest,
  workItemIdInput: string,
) {
  return commandDeliveryWorkSessionRoute(
    request,
    workItemIdInput,
    mergeDeliveryWorkSession,
  );
}

export async function closeDeliveryWorkSessionRoute(
  request: NextRequest,
  workItemIdInput: string,
) {
  return commandDeliveryWorkSessionRoute(
    request,
    workItemIdInput,
    closeDeliveryWorkSession,
  );
}

async function commandDeliveryWorkSessionRoute(
  request: NextRequest,
  workItemIdInput: string,
  command: typeof continueDeliveryWorkSession,
) {
  try {
    requireLiveMode();
    const workItemId = routeWorkItemId(workItemIdInput);
    const body = record(await request.json().catch(() => null));
    const reviewedVerificationDigest = body.reviewedVerificationDigest;
    if (reviewedVerificationDigest !== undefined &&
        (command !== continueDeliveryWorkSession || body.sourceIntentRef !== undefined ||
          typeof reviewedVerificationDigest !== "string" || !/^sha256:[a-f0-9]{64}$/.test(reviewedVerificationDigest))) {
      invalid("Review the exact original merge and verifier before continuing.");
    }
    const commandId = commandIdentity(body.commandId);
    const projection = await command(workItemId, {
      commandId,
      ...(body.sourceIntentRef === undefined ? {} : { sourceIntentRef: sourceReference(body.sourceIntentRef)! }),
      ...(typeof reviewedVerificationDigest === "string" ? { reviewedVerificationDigest } : {}),
      expectedSessionRevision: requiredDateTime(
        body.expectedSessionRevision,
        "expected session revision",
      ),
    }, { asynchronousCommandId: commandId });
    return currentProjection(projection);
  } catch (error) {
    return workSessionErrorResponse(error);
  }
}

export async function reconstructDeliveryWorkSessionRoute(request: NextRequest, workItemId: string) {
  return commandDeliveryWorkSessionRoute(request, workItemId, reconstructDeliveryWorkSession);
}

export async function recoverDeliveryWorkSessionRoute(request: NextRequest, workItemId: string) {
  try {
    requireLiveMode();
    const target = routeWorkItemId(workItemId);
    const body = record(await request.json().catch(() => null));
    const revision = requiredDateTime(body.expectedSessionRevision, "expected session revision");
    const recovery = assertDeliveryWorkSessionRecovery(body.recovery, revision);
    return currentProjection(await recoverDeliveryWorkSession(target, {
      commandId: commandIdentity(body.commandId), expectedSessionRevision: revision, recovery,
    }));
  } catch (error) { return workSessionErrorResponse(error); }
}

function commandIdentity(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^work-session-command:[A-Za-z0-9._:-]+$/.test(value) ||
    value.length > 200
  ) {
    invalid("Delivery work-session command identity is invalid.");
  }
  return value;
}

function sourceReference(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.length > 256 || !/^source-intent:[A-Za-z0-9][A-Za-z0-9._:/@+\-]{0,241}$/.test(value)) invalid("Delivery source authorization reference is invalid.");
  return value;
}

function currentProjection(projection: unknown) {
  if (projection && typeof projection === "object" && "state" in projection && projection.state === "pending" &&
      "command_id" in projection) {
    return NextResponse.json(projection, { status: 202, headers: noStoreHeaders });
  }
  return NextResponse.json(
    {
      error: null,
      mode: "live",
      observedAt: new Date().toISOString(),
      projection,
      status: "current",
    },
    { headers: noStoreHeaders },
  );
}

function invalid(message: string): never {
  throw new DeliveryOosError(
    message,
    "delivery_work_session_adapter_request_invalid",
    400,
  );
}

function nullableDateTime(value: unknown, label: string) {
  if (value === null) return null;
  return requiredDateTime(value, label);
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    invalid("Delivery work-session request is invalid.");
  }
  return value as Record<string, unknown>;
}

function requiredDateTime(value: unknown, label: string) {
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    invalid(`Delivery work-session ${label} is invalid.`);
  }
  return value as string;
}

function requireLiveMode() {
  if (!deliveryWorkSessionOosConfigured()) {
    throw new DeliveryOosError(
      "Delivery work-session mutation is unavailable in disconnected preview mode.",
      "delivery_work_session_live_mode_required",
      503,
    );
  }
}

function routeWorkItemId(value: string) {
  if (!/^[1-9][0-9]*$/.test(value)) {
    invalid("Delivery work-session target is invalid.");
  }
  return deliveryWorkSessionTargetId(Number(value));
}

function workSessionErrorResponse(error: unknown) {
  const status = error instanceof DeliveryOosError ? error.status : 400;
  const code =
    error instanceof DeliveryOosError
      ? error.code
      : "delivery_work_session_adapter_request_invalid";
  const message =
    error instanceof Error ? error.message : "Delivery work-session adapter failed.";
  const details = error instanceof DeliveryOosError ? error.details : null;
  const operationId = code === "platform_source_credential_pending" && details && typeof details === "object" && "operation_id" in details
    ? details.operation_id : null;
  const sourceOperationId = typeof operationId === "string" && /^platform-operation:[0-9a-f]{24}$/.test(operationId) ? operationId : undefined;
  return NextResponse.json(
    { code, error: message, mode: "live", status: "offline", ...(sourceOperationId ? { sourceOperationId } : {}) },
    { headers: noStoreHeaders, status },
  );
}
