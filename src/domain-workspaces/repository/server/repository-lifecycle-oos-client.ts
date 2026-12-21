import { canonicalStringify } from "../domain/repository-canonical-json.ts";
import { createHash } from "node:crypto";

import {
  consoleOosModeSelected,
  ConsoleRuntimeConfigurationError,
  resolveConsoleArtifactReference,
  resolveConsoleOosOperatorConfiguration,
  type ConsoleOosOperatorConfiguration,
} from "../../../console-integration/configuration/console-runtime-configuration.ts";
import { consoleMutationAttributionHeaders } from "../../../console-integration/identity/server/console-session-authorization.ts";
import {
  acceptCurrentConsoleSourceProjection,
  consoleSourceProjectionHeaders,
  ConsoleSourceAuthorityError,
  type ConsoleSourceAuthorityExpectation,
} from "../../../console-integration/source-authority/console-source-authority.ts";

import { assertRepositoryCustodyWorkflowResult } from "../live-runtime/repository-custody-live-contract.ts";
import { verifyRepositoryLifecycleReview } from "../live-runtime/repository-lifecycle-review.ts";
import { readRepositoryConnections } from "./repository-custody-oos-client.ts";
import {
  assertRepositoryLifecycleAudit,
  assertRepositoryLifecycleWorkflowResult,
} from "../live-runtime/repository-lifecycle-live-contract.ts";
import type {
  RepositoryLifecycleAction,
  RepositoryLifecycleArtifactRef,
  RepositoryLifecycleAudit,
  RepositoryLifecycleCommandIntent,
  RepositoryLifecycleRequest,
  RepositoryLifecycleState,
  RepositoryLifecycleWorkflowResult,
} from "../live-runtime/repository-lifecycle-live-types.ts";

const requestIdPattern = /^repository-lifecycle-request:[A-Za-z0-9._:-]+$/;
const custodyRequestIdPattern = /^repository-custody-request:[A-Za-z0-9._:-]+$/;
const repositoryIdPattern = /^[1-9][0-9]*$/;
const lifecycleTimeoutMs = 12_000;
const maxResponseBytes = 1_048_576;

type RepositoryLifecycleOosConfig = ConsoleOosOperatorConfiguration;

export class RepositoryLifecycleOosError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  readonly status: number;

  constructor(
    message: string,
    code: string,
    status: number,
    { retryable = false }: { retryable?: boolean } = {},
  ) {
    super(message);
    this.code = code;
    this.retryable = retryable;
    this.status = status;
  }
}

export function repositoryLifecycleOosConfigured(
  env: NodeJS.ProcessEnv = process.env,
) {
  return consoleOosModeSelected(env);
}

export async function readRepositoryLifecycleAudit(
  identity: { provider: string; providerRepositoryId: string },
  {
    env = process.env,
    fetchImpl = fetch,
  }: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch } = {},
): Promise<RepositoryLifecycleAudit> {
  assertRepositoryLifecycleIdentity(identity);
  return readRepositoryLifecycleAuditWithConfig(
    identity,
    resolveRepositoryLifecycleConfig(env),
    fetchImpl,
  );
}

async function readRepositoryLifecycleAuditWithConfig(
  identity: { provider: string; providerRepositoryId: string },
  config: RepositoryLifecycleOosConfig,
  fetchImpl: typeof fetch,
): Promise<RepositoryLifecycleAudit> {
  const audit = assertRepositoryLifecycleAudit(
    await repositoryLifecycleOosRequest(
      config,
      `/v1/repository-lifecycle/repositories/${encodeURIComponent(identity.provider)}/${encodeURIComponent(identity.providerRepositoryId)}`,
      { method: "GET" },
      fetchImpl,
    ),
  );
  if (
    audit.repository_identity.provider !== identity.provider ||
    audit.repository_identity.provider_repository_id !==
      identity.providerRepositoryId
  ) {
    throw new RepositoryLifecycleOosError(
      "Repository lifecycle audit does not match the requested repository identity.",
      "repository_lifecycle_audit_identity_mismatch",
      502,
    );
  }
  return audit;
}

export async function readRepositoryLifecycleReview(id: string, action: string, {
  env = process.env, fetchImpl = fetch,
}: {env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch} = {}) {
  if (!/^[1-9][0-9]{0,31}$/.test(id) || !["archive-provider", "unarchive-provider"].includes(action)) throw invalidIntent();
  const config = resolveRepositoryLifecycleConfig(env);
  const report = await repositoryLifecycleOosRequest(config,
    `/v1/repository-lifecycle/reviews/github/${id}/${action}`, {method: "GET"}, fetchImpl);
  return verifyRepositoryLifecycleReview(report, id, action);
}

export async function executeRepositoryLifecycleAction(
  intent: RepositoryLifecycleCommandIntent,
  {
    env = process.env,
    fetchImpl = fetch,
  }: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch } = {},
): Promise<RepositoryLifecycleWorkflowResult> {
  assertRepositoryLifecycleIntent(intent);
  const config = resolveRepositoryLifecycleConfig(env);
  const previous = intent.retryOriginal
    ? await readRepositoryLifecycleResult(intent.requestId, {env, fetchImpl}) : null;
  const current = previous ? null : await resolveCurrentLifecycleState(intent, config, fetchImpl);
  const connected = await readRepositoryConnections({env, fetchImpl});
  const selected = connected.connections.find(item => item.account.toLowerCase() === intent.repositoryOwner?.toLowerCase());
  const binding = selected?.credential_bindings.lifecycle;
  if (!selected?.capabilities.lifecycle || selected.lifecycle_repository_id !== intent.providerRepositoryId ||
      !binding || binding.digest !== intent.review.binding_digest ||
      intent.review.full_name.split("/")[0].toLowerCase() !== selected.account.toLowerCase()) {
    throw new RepositoryLifecycleOosError("Check archive access for this repository and review the action again.",
      "repository_connection_not_ready", 409);
  }
  const request = previous?.request ?? buildRepositoryLifecycleRequest(intent, current!, config, env, binding);
  if (previous) {
    if (request.repository_identity.provider_repository_id !== intent.providerRepositoryId ||
        request.action !== intent.action || request.requested_at !== intent.requestedAt ||
        request.operator_ref.digest !== canonicalDigest({operator_id:config.operatorId}) ||
        request.authority.provider_credential_binding_ref?.digest !== binding.digest ||
        request.impact.impact_assessment_ref.digest !== intent.review.impact_assessment_ref.digest ||
        request.current_state.provider_version !== intent.review.provider_version ||
        request.authority.approval_ref.digest !== approvalReference(intent, config, request.current_state).digest) {
      throw new RepositoryLifecycleOosError("The original approval does not match this retry.",
        "repository_lifecycle_original_mismatch", 409);
    }
    if (previous.status !== "applying" && !previous.retryable) return previous;
  }
  const result = assertRepositoryLifecycleWorkflowResult(
    await repositoryLifecycleOosRequest(
      config,
      "/v1/repository-lifecycle/requests",
      { body: JSON.stringify(request), method: "POST" },
      fetchImpl,
    ),
  );
  if (canonicalStringify(result.request) !== canonicalStringify(request)) {
    throw new RepositoryLifecycleOosError(
      "Repository lifecycle result does not match the submitted request.",
      "repository_lifecycle_result_request_mismatch",
      502,
    );
  }
  return result;
}

export async function readRepositoryLifecycleResult(
  requestId: string,
  {
    env = process.env,
    fetchImpl = fetch,
  }: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch } = {},
): Promise<RepositoryLifecycleWorkflowResult> {
  assertRepositoryLifecycleRequestId(requestId);
  const config = resolveRepositoryLifecycleConfig(env);
  const result = assertRepositoryLifecycleWorkflowResult(
    await repositoryLifecycleOosRequest(
      config,
      `/v1/repository-lifecycle/requests/${encodeURIComponent(requestId)}`,
      { method: "GET" },
      fetchImpl,
      {
        authority: "operator-orchestration-service",
        recordRef: `oos://repository-lifecycle/requests/${requestId}`,
        sourceOwner: "operator-orchestration-service",
      },
    ),
  );
  if (result.request.request_id !== requestId) {
    throw new RepositoryLifecycleOosError(
      "Repository lifecycle result does not match the requested workflow identity.",
      "repository_lifecycle_projection_request_mismatch",
      502,
    );
  }
  return result;
}

export function buildRepositoryLifecycleRequest(
  intent: RepositoryLifecycleCommandIntent,
  current: {
    audit: RepositoryLifecycleAudit | null;
    state: RepositoryLifecycleState;
  },
  config: RepositoryLifecycleOosConfig,
  env: NodeJS.ProcessEnv,
  connectedBinding: RepositoryLifecycleArtifactRef,
): RepositoryLifecycleRequest {
  assertRepositoryLifecycleIntent(intent);
  if (!connectedBinding || connectedBinding.digest !== intent.review.binding_digest ||
      current.state.workspace_record_state !== "active" ||
      current.state.provider_lifecycle_state !== (intent.action === "archive-provider" ? "active" : "archived")) {
    throw new RepositoryLifecycleOosError("The repository has changed. Review it again.", "repository_lifecycle_state_stale", 409);
  }
  const reviewedState = {...current.state, provider_version: intent.review.provider_version};
  const operatorRef = artifactReference(
    `console://operators/${encodeURIComponent(config.operatorId)}`,
    { operator_id: config.operatorId },
  );
  const approvalRef = approvalReference(intent, config, reviewedState);
  const impact = repositoryLifecycleImpact(intent, reviewedState, config);
  const requestWithoutDigest = {
    schema_version: 1 as const,
    artifact_type: "repository_lifecycle_request" as const,
    request_id: intent.requestId,
    requested_at: intent.requestedAt,
    action: intent.action,
    operator_ref: operatorRef,
    workflow: {
      workflow_id: "repository-lifecycle" as const,
      workflow_version: "1" as const,
      execution_id: repositoryLifecycleExecutionId(intent.requestId),
    },
    repository_identity: {
      provider: intent.provider,
      provider_repository_id: intent.providerRepositoryId,
    },
    current_state: reviewedState,
    target: repositoryLifecycleTarget(intent),
    impact,
    authority: {
      policy_profile_ref: configuredArtifactRef(env, {
        digestName: "REPOSITORY_LIFECYCLE_POLICY_PROFILE_DIGEST",
        label: "repository lifecycle policy profile",
        uriName: "REPOSITORY_LIFECYCLE_POLICY_PROFILE_URI",
      }),
      approval_ref: approvalRef,
      source_owner_acceptance_ref: null,
      target_owner_acceptance_ref: null,
      provider_credential_binding_ref: connectedBinding,
    },
    reversal_of_receipt_ref: reversalReference(intent.action, current.audit),
    correlation: {
      correlation_id: intent.requestId,
      causation_id:
        current.audit?.latest_terminal_receipt_ref?.uri ??
        intent.sourceCustodyRequestId,
    },
    idempotency_key: intent.requestId,
  };
  return {
    ...requestWithoutDigest,
    request_digest: canonicalDigest(requestWithoutDigest),
  };
}

export function assertRepositoryLifecycleRequestId(value: unknown) {
  if (typeof value !== "string" || !requestIdPattern.test(value)) {
    throw new RepositoryLifecycleOosError(
      "Repository lifecycle request identity is invalid.",
      "repository_lifecycle_request_identity_invalid",
      400,
    );
  }
  return value;
}

function assertRepositoryLifecycleIntent(
  intent: RepositoryLifecycleCommandIntent,
) {
  assertRepositoryLifecycleRequestId(intent.requestId);
  assertRepositoryLifecycleIdentity({
    provider: intent.provider,
    providerRepositoryId: intent.providerRepositoryId,
  });
  if (
    !intent.repositoryId.trim() ||
    !["archive-provider", "unarchive-provider"].includes(intent.action) ||
    intent.approvalNote.trim().length < 12 || intent.approvalNote.length > 1000 ||
    intent.impact.justification.length > 1000 ||
    Number.isNaN(Date.parse(intent.requestedAt)) ||
    (intent.sourceCustodyRequestId !== null &&
      !custodyRequestIdPattern.test(intent.sourceCustodyRequestId))
  ) {
    throw invalidIntent();
  }
  try { verifyRepositoryLifecycleReview(intent.review, intent.providerRepositoryId, intent.action); }
  catch { throw invalidIntent(); }
  const disposition = intent.impact.blockerDecision;
  if ((intent.review.blocking_finding_count > 0) !== (disposition !== null) ||
      (disposition !== null && (!["accept-risk", "defer", "remove", "workaround"].includes(disposition) ||
        intent.impact.justification.trim().length < 12))) throw invalidIntent();
}

function assertRepositoryLifecycleIdentity(identity: {
  provider: string;
  providerRepositoryId: string;
}) {
  if (
    identity.provider !== "github" ||
    !repositoryIdPattern.test(identity.providerRepositoryId)
  ) {
    throw new RepositoryLifecycleOosError(
      "Repository lifecycle requires the immutable GitHub repository identity.",
      "repository_lifecycle_identity_invalid",
      400,
    );
  }
}

async function resolveCurrentLifecycleState(
  intent: RepositoryLifecycleCommandIntent,
  config: RepositoryLifecycleOosConfig,
  fetchImpl: typeof fetch,
) {
  try {
    const audit = await readRepositoryLifecycleAuditWithConfig(
      {
        provider: intent.provider,
        providerRepositoryId: intent.providerRepositoryId,
      },
      config,
      fetchImpl,
    );
    return { audit, state: audit.current_state };
  } catch (error) {
    if (
      !(error instanceof RepositoryLifecycleOosError) ||
      error.code !== "repository_lifecycle_repository_not_found"
    ) {
      throw error;
    }
  }
  if (!intent.sourceCustodyRequestId) {
    throw new RepositoryLifecycleOosError(
      "Repository lifecycle has no authoritative OOS state. Complete or refresh the Repository custody workflow before lifecycle action.",
      "repository_lifecycle_source_state_missing",
      409,
    );
  }
  const custody = assertRepositoryCustodyWorkflowResult(
    await repositoryLifecycleOosRequest(
      config,
      `/v1/repository-custody/requests/${encodeURIComponent(intent.sourceCustodyRequestId)}`,
      { method: "GET" },
      fetchImpl,
    ),
  );
  if (
    custody.status !== "succeeded" ||
    !custody.receipt ||
    !custody.receipt_ref ||
    !custody.provider_readback ||
    custody.provider_readback.repository_identity.provider !== intent.provider ||
    custody.provider_readback.repository_identity.provider_repository_id !==
      intent.providerRepositoryId ||
    !["linked", "provisioned"].includes(custody.receipt.custody.after)
  ) {
    throw new RepositoryLifecycleOosError(
      "Repository custody evidence cannot initialize authoritative lifecycle state.",
      "repository_lifecycle_source_state_invalid",
      409,
    );
  }
  return {
    audit: null,
    state: {
      custody_state: custody.receipt.custody.after as "linked" | "provisioned",
      workspace_owner_ref: custody.receipt.custody.workspace_owner_ref,
      provider_lifecycle_state:
        custody.provider_readback.provider_lifecycle_state,
      workspace_record_state: "active" as const,
      custody_version: custody.receipt_ref.digest,
      provider_version: custody.provider_readback.provider_version,
    },
  };
}

function approvalReference(
  intent: RepositoryLifecycleCommandIntent, config: RepositoryLifecycleOosConfig, reviewedState: RepositoryLifecycleState,
) {
  return artifactReference(
    `console://repository-lifecycle/approvals/${encodeURIComponent(intent.requestId)}`,
    {
      action: intent.action,
      approval_note: intent.approvalNote.trim(),
      reviewed_state: reviewedState,
      review: intent.review,
      response: intent.impact,
      operator_id: config.operatorId,
      repository_identity: {
        provider: intent.provider,
        provider_repository_id: intent.providerRepositoryId,
      },
      request_id: intent.requestId,
      requested_at: intent.requestedAt,
    },
  );
}

function repositoryLifecycleImpact(
  intent: RepositoryLifecycleCommandIntent,
  state: RepositoryLifecycleState,
  config: RepositoryLifecycleOosConfig,
) {
  const disposition = intent.impact.blockerDecision;
  const assessment = {
    action: intent.action,
    blocker_disposition: disposition,
    current_state: state,
    justification: intent.impact.justification.trim() || null,
    operator_id: config.operatorId,
    repository_identity: {
      provider: intent.provider,
      provider_repository_id: intent.providerRepositoryId,
    },
    request_id: intent.requestId,
  };
  return {
    impact_assessment_ref: intent.review.impact_assessment_ref,
    finding_count: intent.review.finding_count,
    blocking_finding_count: intent.review.blocking_finding_count,
    blocker_disposition:
      disposition === null
        ? null
        : {
            decision: disposition,
            justification: intent.impact.justification.trim(),
            evidence_ref: artifactReference(
              `console://repository-lifecycle/impact/${encodeURIComponent(intent.requestId)}/disposition`,
              assessment,
            ),
          },
  };
}

function repositoryLifecycleTarget(intent: RepositoryLifecycleCommandIntent) {
  return {
    workspace_owner_ref: null,
    provider_lifecycle_state: intent.action === "archive-provider" ? "archived" as const : "active" as const,
    workspace_record_state: null,
  };
}

function reversalReference(
  action: RepositoryLifecycleAction,
  audit: RepositoryLifecycleAudit | null,
) {
  if (action !== "unarchive-provider") return null;
  const reference = [...(audit?.history ?? [])]
    .reverse()
    .find(
      (item) => ["archive-provider", "unarchive-provider"].includes(item.action) && item.outcome === "succeeded",
    );
  if (!reference || reference.action !== "archive-provider") {
    throw new RepositoryLifecycleOosError(
      "Repository lifecycle reversal requires the successful receipt being reversed.",
      "repository_lifecycle_reversal_receipt_missing",
      409,
    );
  }
  return reference.receipt_ref;
}

function resolveRepositoryLifecycleConfig(
  env: NodeJS.ProcessEnv,
): RepositoryLifecycleOosConfig {
  try {
    return resolveConsoleOosOperatorConfiguration(env);
  } catch (error) {
    const invalidUrl =
      error instanceof ConsoleRuntimeConfigurationError &&
      error.code === "console_oos_url_invalid";
    throw new RepositoryLifecycleOosError(
      invalidUrl
        ? "Repository lifecycle OOS endpoint must use HTTP or HTTPS."
        : "Repository lifecycle live integration is missing its OOS endpoint, caller secret, or operator identity.",
      invalidUrl
        ? "repository_lifecycle_oos_url_invalid"
        : "repository_lifecycle_oos_not_configured",
      503,
    );
  }
}

function configuredArtifactRef(
  env: NodeJS.ProcessEnv,
  names: { digestName: string; label: string; uriName: string },
): RepositoryLifecycleArtifactRef {
  try {
    return resolveConsoleArtifactReference(env, names);
  } catch {
    throw new RepositoryLifecycleOosError(
      `Repository lifecycle live integration is missing or has an invalid ${names.label} reference.`,
      "repository_lifecycle_authority_not_configured",
      503,
    );
  }
}

async function repositoryLifecycleOosRequest(
  config: RepositoryLifecycleOosConfig,
  path: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
  sourceExpectation?: ConsoleSourceAuthorityExpectation,
) {
  let response: Response;
  try {
    response = await fetchImpl(`${config.baseUrl}${path}`, {
      ...init,
      headers: {
        ...(sourceExpectation
          ? consoleSourceProjectionHeaders(init.headers)
          : Object.fromEntries(new Headers(init.headers).entries())),
        ...consoleMutationAttributionHeaders(),
        ...(!sourceExpectation ? { Accept: "application/json" } : {}),
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        "x-oos-caller-id": config.callerId,
        "x-oos-caller-secret": config.callerSecret,
      },
      redirect: "error",
      signal: AbortSignal.timeout(lifecycleTimeoutMs),
    });
  } catch {
    throw new RepositoryLifecycleOosError(
      "Repository lifecycle OOS endpoint is unavailable.",
      "repository_lifecycle_oos_unavailable",
      503,
      { retryable: true },
    );
  }
  const body = await boundedJson(response);
  if (!response.ok) {
    const failure = isRecord(body) ? body : {};
    throw new RepositoryLifecycleOosError(
      typeof failure.message === "string"
        ? failure.message
        : "Repository lifecycle request failed.",
      typeof failure.error === "string"
        ? failure.error
        : "repository_lifecycle_request_failed",
      response.status,
      { retryable: (response.status === 429 || response.status >= 500) &&
        !["repository_lifecycle_runtime_not_configured", "repository_provider_not_configured"].includes(String(failure.error)) },
    );
  }
  if (!sourceExpectation) return body;
  try {
    return acceptCurrentConsoleSourceProjection(body, sourceExpectation);
  } catch (error) {
    if (error instanceof ConsoleSourceAuthorityError) {
      throw new RepositoryLifecycleOosError(error.message, error.code, 502);
    }
    throw error;
  }
}

async function boundedJson(response: Response) {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxResponseBytes) {
    throw new RepositoryLifecycleOosError(
      "Repository lifecycle response exceeded the allowed size.",
      "repository_lifecycle_response_too_large",
      502,
    );
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > maxResponseBytes) {
    throw new RepositoryLifecycleOosError(
      "Repository lifecycle response exceeded the allowed size.",
      "repository_lifecycle_response_too_large",
      502,
    );
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new RepositoryLifecycleOosError(
      "Repository lifecycle endpoint returned invalid JSON.",
      "repository_lifecycle_response_invalid",
      502,
    );
  }
}

function repositoryLifecycleExecutionId(requestId: string) {
  return `repository-lifecycle-execution:${canonicalDigest({ request_id: requestId }).slice(7, 47)}`;
}

function artifactReference(uri: string, value: unknown) {
  return { digest: canonicalDigest(value), uri };
}

function canonicalDigest(value: unknown) {
  return `sha256:${createHash("sha256").update(canonicalStringify(value)).digest("hex")}`;
}

function invalidIntent() {
  return new RepositoryLifecycleOosError(
    "Repository lifecycle action requires complete impact, confirmation, target, timestamp, and repository identity input.",
    "repository_lifecycle_intent_invalid",
    400,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
