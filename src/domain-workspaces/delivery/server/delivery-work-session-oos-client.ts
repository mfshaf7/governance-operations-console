import { createHash } from "node:crypto";

import {
  deliveryOosConfigured,
  deliveryOosRequest,
  resolveDeliveryOosConfig,
  DeliveryOosError,
} from "./delivery-oos-client.ts";
import {
  assertDeliveryWorkSessionDecision,
  assertDeliveryWorkSessionRecovery,
  assertDeliveryWorkSessionProjection,
  deliveryWorkSessionTargetId,
} from "../live-runtime/delivery-work-session-live-contract.ts";
import type {
  DeliveryWorkSessionDecision,
  DeliveryWorkSessionRecovery,
  DeliveryWorkSessionDecisionInput,
  DeliveryWorkSessionProjection,
} from "../live-runtime/delivery-work-session-live-types.ts";

type WorkSessionAcceptance = { state: "pending"; command_id: string };

type DeliveryWorkSessionClientOptions = {
  asynchronousCommandId?: string;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
};

const deliveryWorkSessionReadTimeoutMs = 75_000;
const deliveryWorkSessionCommandTimeoutMs = 75_000;
// Starting with source authorization performs several sequential repository
// readbacks before OOS can record the work-start receipt.
const deliveryWorkSessionStartTimeoutMs = 120_000;

export function deliveryWorkSessionOosConfigured(
  env: NodeJS.ProcessEnv = process.env,
) {
  return deliveryOosConfigured(env);
}

export async function readDeliveryWorkSession(
  workItemId: number,
  options: DeliveryWorkSessionClientOptions = {},
) {
  const result = await requestWorkSession(workItemId, "", { method: "GET" }, { ...options, asynchronousCommandId: undefined });
  if ("command_id" in result) throw new Error("The Work Session read did not include its current state.");
  return result;
}

export async function startDeliveryWorkSession(
  workItemId: number,
  command: {
    commandId: string;
    decision?: DeliveryWorkSessionDecision;
    expectedSessionRevision: string | null;
    sourceIntentRef?: string;
  },
  options: DeliveryWorkSessionClientOptions = {},
) {
  if (command.decision !== undefined) {
    assertDeliveryWorkSessionDecision(command.decision);
  }
  return requestWorkSession(
    workItemId,
    "/start",
    {
      body: JSON.stringify({
        command: {
          command_id: command.commandId,
          ...(command.decision ? { decision: command.decision } : {}),
          expected_session_revision: command.expectedSessionRevision,
          ...(command.sourceIntentRef ? { source_intent_ref: command.sourceIntentRef } : {}),
        },
      }),
      method: "POST",
    },
    options,
  );
}

export async function continueDeliveryWorkSession(
  workItemId: number,
  command: {
    commandId: string;
    expectedSessionRevision: string;
    sourceIntentRef?: string;
    reviewedVerificationDigest?: string;
  },
  options: DeliveryWorkSessionClientOptions = {},
) {
  return requestWorkSession(
    workItemId,
    "/continue",
    {
      body: JSON.stringify({
        command: {
          command_id: command.commandId,
          expected_session_revision: command.expectedSessionRevision,
          ...(command.sourceIntentRef ? { source_intent_ref: command.sourceIntentRef } : {}),
          ...(command.reviewedVerificationDigest ? { reviewed_verification_digest: command.reviewedVerificationDigest } : {}),
        },
      }),
      method: "POST",
    },
    options,
  );
}

export async function mergeDeliveryWorkSession(
  workItemId: number,
  command: {
    commandId: string;
    expectedSessionRevision: string;
  },
  options: DeliveryWorkSessionClientOptions = {},
) {
  return commandDeliveryWorkSession(workItemId, "merge", command, options);
}

export async function closeDeliveryWorkSession(
  workItemId: number,
  command: {
    commandId: string;
    expectedSessionRevision: string;
  },
  options: DeliveryWorkSessionClientOptions = {},
) {
  return commandDeliveryWorkSession(workItemId, "close", command, options);
}

export async function reconstructDeliveryWorkSession(workItemId: number, command: {
  commandId: string; expectedSessionRevision: string;
}, options: DeliveryWorkSessionClientOptions = {}) {
  return commandDeliveryWorkSession(workItemId, "reconstruct", command, options);
}

export async function recoverDeliveryWorkSession(workItemId: number, command: {
  commandId: string; expectedSessionRevision: string; recovery: DeliveryWorkSessionRecovery;
}, options: DeliveryWorkSessionClientOptions = {}) {
  // Preserve the exact reviewed binding on retries, including after an accepted
  // archive loses its HTTP acknowledgement. OOS owns revision/identity/replay.
  assertDeliveryWorkSessionRecovery(command.recovery, command.expectedSessionRevision);
  return requestWorkSession(workItemId, "/recover", { method: "POST", body: JSON.stringify({ command: {
    command_id: command.commandId, expected_session_revision: command.expectedSessionRevision, recovery: command.recovery,
  } }) }, options);
}

export function deliveryWorkSessionOperator(
  env: NodeJS.ProcessEnv = process.env,
) {
  const config = resolveWorkSessionConfig(env);
  return {
    id: config.operatorId,
    decision_source: "operator" as const,
  };
}

export async function prepareDeliveryWorkSessionDecision(
  workItemId: number,
  input: DeliveryWorkSessionDecisionInput,
  commandId: string,
  expectedSessionRevision: string | null,
  options: DeliveryWorkSessionClientOptions = {},
): Promise<DeliveryWorkSessionDecision> {
  if (input.coveredWorkItemIds && !input.coveredWorkItemIds.includes(`work-item-${workItemId}`)) {
    throw new DeliveryOosError("Covered ART items must include the selected work item.",
      "delivery_work_session_coverage_target_required", 400);
  }
  const prepared = await startDeliveryWorkSession(
    workItemId,
    {
      commandId: preparationCommandIdentity(commandId),
      expectedSessionRevision,
    },
    options,
  );
  const draft = "decision_draft" in prepared ? prepared.decision_draft : null;
  if (!draft || draft.work_item_id !== `work-item-${workItemId}`) {
    throw new DeliveryOosError(
      "OOS did not return a caller-bound Landing Unit decision draft.",
      "delivery_work_session_decision_draft_required",
      409,
    );
  }
  return {
    ...draft,
    covered_work_item_ids: input.coveredWorkItemIds ?? draft.covered_work_item_ids,
    architecture: {
      artifact_location: input.architecture.artifactLocation,
      required: input.architecture.required,
    },
    landing_unit: {
      ...draft.landing_unit,
      branch: input.branch,
      decision: input.landingUnitDecision,
      id: input.landingUnitId,
      rollback_boundary: input.rollbackBoundary,
      split_reason: input.splitReason,
    },
    operator: deliveryWorkSessionOperator(options.env),
  };
}

function preparationCommandIdentity(commandId: string) {
  const digest = createHash("sha256").update(commandId).digest("hex");
  return `work-session-command:console-prepare-${digest}`;
}

function commandDeliveryWorkSession(
  workItemId: number,
  action: "close" | "merge" | "reconstruct",
  command: {
    commandId: string;
    expectedSessionRevision: string;
  },
  options: DeliveryWorkSessionClientOptions,
) {
  return requestWorkSession(
    workItemId,
    `/${action}`,
    {
      body: JSON.stringify({
        command: {
          command_id: command.commandId,
          expected_session_revision: command.expectedSessionRevision,
        },
      }),
      method: "POST",
    },
    options,
  );
}

async function requestWorkSession(
  workItemIdInput: number,
  suffix: string,
  init: RequestInit,
  { env = process.env, fetchImpl = fetch, asynchronousCommandId }: DeliveryWorkSessionClientOptions,
): Promise<DeliveryWorkSessionProjection | WorkSessionAcceptance> {
  const workItemId = deliveryWorkSessionTargetId(workItemIdInput);
  const config = resolveWorkSessionConfig(env);
  const value = await deliveryOosRequest(
    config,
    `/v1/delivery-work-items/${workItemId}/work-session${suffix}`,
    {
      ...init,
      headers: {
        ...Object.fromEntries(new Headers(init.headers).entries()),
        "x-oos-operator-id": config.operatorId,
        ...(asynchronousCommandId ? { Prefer: "respond-async" } : {}),
      },
    },
    fetchImpl,
    suffix === "" ? deliveryWorkSessionReadTimeoutMs
      : suffix === "/start" ? deliveryWorkSessionStartTimeoutMs
      : deliveryWorkSessionCommandTimeoutMs,
    suffix === ""
      ? {
          authority: "operator-orchestration-service",
          recordRef: `openproject://work_packages/${workItemId}`,
          sourceOwner: "workspace-delivery-art",
        }
      : undefined,
  );
  if (asynchronousCommandId && value && typeof value === "object" &&
      "state" in value && value.state === "pending" && "command_id" in value &&
      value.command_id === asynchronousCommandId) {
    return { state: "pending", command_id: asynchronousCommandId };
  }
  const projection = assertDeliveryWorkSessionProjection(value);
  if (projection.work_item_id !== `work-item-${workItemId}`) {
    throw new DeliveryOosError(
      "OOS returned a Delivery work session for a different work item.",
      "delivery_work_session_target_mismatch",
      502,
    );
  }
  return projection;
}

function resolveWorkSessionConfig(env: NodeJS.ProcessEnv) {
  return resolveDeliveryOosConfig(env);
}
