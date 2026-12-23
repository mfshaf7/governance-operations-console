import {verifyIntakeRequest,type IntakeRequest} from "../../operation-contracts/delivery-request.ts";
import {
  consoleOosModeSelected,
  resolveConsoleOosConnection,
  type ConsoleOosConnection,
  ConsoleRuntimeConfigurationError,
} from "../../../console-integration/configuration/console-runtime-configuration.ts";
import { consoleMutationAttributionHeaders } from "../../../console-integration/identity/server/console-session-authorization.ts";

import {
  assertPrototypeDeliveryApplicationResult,
  assertPrototypeDeliveryPacket,
} from "../live-runtime/prototype-delivery-live-contract.ts";
import type {
  PrototypeDeliveryApplicationRequest,
  PrototypeDeliveryApplicationResult,
} from "../live-runtime/prototype-delivery-live-types.ts";

const prototypeDeliveryOosTimeoutMs = 30_000;

type PrototypeDeliveryOosConfig = ConsoleOosConnection;

export class PrototypeDeliveryOosError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function prototypeDeliveryOosConfigured(
  env: NodeJS.ProcessEnv = process.env,
) {
  return consoleOosModeSelected(env);
}

export async function applyPrototypeDeliveryApplication(
  request: PrototypeDeliveryApplicationRequest,
  {
    env = process.env,
    fetchImpl = fetch,
  }: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch } = {},
): Promise<IntakeRequest> {
  const config = resolvePrototypeDeliveryOosConfig(env);
  const packet = assertPrototypeDeliveryPacket(request.packet);
  const result = await prototypeDeliveryOosRequest(config,"/v1/delivery-intake/requests",{
    headers:request.previous?{"x-intake-previous":request.previous}:undefined,
    body:JSON.stringify({kind:"prototype",application:{
      operator_decision:{decision:"apply",decision_ref:request.decisionRef,operator_id:config.callerId},
      packet,schema_version:1,
    }}),method:"POST",
  },fetchImpl);
  return verifyIntakeRequest(result,"prototype:"+packet.content.source.prototype_id,packet.content.source.record_version);
}

export async function readPrototypeDeliveryApplication(
  applicationId: string,
  {
    env = process.env,
    fetchImpl = fetch,
  }: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch } = {},
): Promise<PrototypeDeliveryApplicationResult> {
  assertPrototypeDeliveryApplicationId(applicationId);
  const config = resolvePrototypeDeliveryOosConfig(env);
  return assertPrototypeDeliveryApplicationResult(
    await prototypeDeliveryOosRequest(
      config,
      `/v1/delivery-ingress/prototype/applications/${encodeURIComponent(applicationId)}`,
      { method: "GET" },
      fetchImpl,
    ),
  );
}

export function assertPrototypeDeliveryApplicationId(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^prototype-delivery-application:[a-f0-9]{64}$/.test(value)
  ) {
    throw new PrototypeDeliveryOosError(
      "Prototype Delivery application identity is invalid.",
      "prototype_delivery_application_identity_invalid",
      400,
    );
  }
  return value;
}

function resolvePrototypeDeliveryOosConfig(
  env: NodeJS.ProcessEnv,
): PrototypeDeliveryOosConfig {
  try {
    return resolveConsoleOosConnection(env);
  } catch (error) {
    const invalidUrl =
      error instanceof ConsoleRuntimeConfigurationError &&
      error.code === "console_oos_url_invalid";
    throw new PrototypeDeliveryOosError(
      error instanceof Error
        ? error.message
        : "Prototype Delivery configuration is invalid.",
      invalidUrl
        ? "prototype_delivery_oos_url_invalid"
        : "prototype_delivery_oos_not_configured",
      503,
    );
  }
}

async function prototypeDeliveryOosRequest(
  config: PrototypeDeliveryOosConfig,
  path: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
) {
  let response: Response;
  try {
    response = await fetchImpl(`${config.baseUrl}${path}`, {
      ...init,
      cache: "no-store",
      headers: {
        ...Object.fromEntries(new Headers(init.headers).entries()),
        ...consoleMutationAttributionHeaders(),
        Accept: "application/json",
        "Content-Type": "application/json",
        "x-oos-caller-id": config.callerId,
        "x-oos-caller-secret": config.callerSecret,
      },
      signal: AbortSignal.timeout(prototypeDeliveryOosTimeoutMs),
    });
  } catch (error) {
    throw new PrototypeDeliveryOosError(
      error instanceof Error ? error.message : "OOS request failed.",
      "prototype_delivery_oos_unavailable",
      502,
    );
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      isRecord(body) && typeof body.message === "string"
        ? body.message
        : isRecord(body) && typeof body.error === "string"
        ? body.error
        : response.statusText || "OOS rejected the Prototype Delivery request.";
    const code =
      isRecord(body) && typeof body.code === "string"
        ? body.code
        : isRecord(body) && typeof body.error === "string" && /^prototype_delivery_[a-z_]+$/.test(body.error)
          ? body.error
        : "prototype_delivery_oos_rejected";
    throw new PrototypeDeliveryOosError(message, code, response.status);
  }
  return body;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
