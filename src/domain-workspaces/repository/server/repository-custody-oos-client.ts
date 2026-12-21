import { canonicalStringify } from "../domain/repository-canonical-json.ts";
import {minimumRepositoryApprovalLength, repositoryProvisioningSettings} from "../domain/repository-provisioning-settings.ts";
import { isGitHubRepositoryCoordinate, isGitHubRepositoryName } from "../../operation-contracts/repository-provider-reference.ts";
import { assertRepositoryProviderLookup } from "../live-runtime/repository-provider-lookup.ts";
import { repositoryWorkspaceName, repositoryWorkspaceReferenceHelp } from "../domain/repository-workspace-reference.ts";
import { assertRepositoryConnections } from "../live-runtime/repository-connections.ts";
import { createHash } from "node:crypto";

import {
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

import {
  assertRepositoryCustodyWorkflowResult,
} from "../live-runtime/repository-custody-live-contract.ts";
import type {
  RepositoryCustodyArtifactRef,
  RepositoryCustodyLinkIntent,
  RepositoryCustodyRequest,
  RepositoryCustodyWorkflowResult,
  RepositoryRegisterRow,
  RepositoryProvisionIntent,
  RepositoryProvisionRequest,
} from "../live-runtime/repository-custody-live-types.ts";

const repositoryCustodyOosTimeoutMs = 12_000;
const requestIdPattern = /^repository-custody-request:[A-Za-z0-9._:-]+$/;
const repositoryIdPattern = /^[1-9][0-9]*$/;

type RepositoryCustodyOosConfig = ConsoleOosOperatorConfiguration &
  Readonly<{
  credentialBindingRef: RepositoryCustodyArtifactRef;
  policyProfileRef: RepositoryCustodyArtifactRef;
}>;

export class RepositoryCustodyOosError extends Error {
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

export async function lookupRepositoryProvider(owner: string, name: string, {env = process.env, fetchImpl = fetch}: {env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch} = {}) {
  if (![owner,name].every(part => /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(part)) || name.toLowerCase().endsWith(".git")) throw new RepositoryCustodyOosError("Provide valid GitHub repository coordinates.","repository_provider_lookup_invalid",400);
  // This GET uses the existing OOS caller. A custody decision and credential
  // binding belong to link/create commands, not to read-only provider lookup.
  const result = assertRepositoryProviderLookup(await repositoryCustodyOosRequest(resolveConsoleOosOperatorConfiguration(env),
    `/v1/repository-custody/provider-repository?${new URLSearchParams({owner,name})}`, {method:"GET"}, fetchImpl));
  if (result.owner.toLowerCase() !== owner.toLowerCase() || result.name.toLowerCase() !== name.toLowerCase()) throw new RepositoryCustodyOosError("Repository lookup returned another repository.","repository_provider_identity_mismatch",502);
  return result;
}

export async function readRepositoryConnections({env = process.env, fetchImpl = fetch}: {env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch} = {}) {
  let config;
  try { config = resolveConsoleOosOperatorConfiguration(env); }
  catch { throw new RepositoryCustodyOosError("The GitHub connection service is not configured.", "repository_custody_oos_not_configured", 503); }
  return assertRepositoryConnections(await repositoryCustodyOosRequest(config,
    "/v1/repository-custody/connections", {method: "GET"}, fetchImpl));
}

async function connectedConfig(owner: string, role: "metadata" | "provisioning", env: NodeJS.ProcessEnv, fetchImpl: typeof fetch) {
  configuredArtifactRef(env, {digestName: "REPOSITORY_CUSTODY_POLICY_PROFILE_DIGEST", uriName: "REPOSITORY_CUSTODY_POLICY_PROFILE_URI", label: "repository custody policy profile"});
  const connections = await readRepositoryConnections({env, fetchImpl});
  const selected = connections.connections.find(item => item.account.toLowerCase() === owner.trim().toLowerCase());
  const reference = selected?.credential_bindings[role];
  if (!selected || !selected.capabilities[role] || !reference) throw new RepositoryCustodyOosError(
    "Connect this GitHub account for the requested operation before submitting.", "repository_connection_not_ready", 409);
  const config = resolveRepositoryCustodyOosConfig(env, role === "provisioning" ? "provisioning" : "custody", reference);
  return {config, selected};
}

export async function linkExistingRepositoryCustody(
  intent: RepositoryCustodyLinkIntent,
  {
    env = process.env,
    fetchImpl = fetch,
  }: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch } = {},
): Promise<RepositoryCustodyWorkflowResult> {
  assertRepositoryCustodyLinkIntent(intent);
  const {config} = await connectedConfig(intent.repositoryOwner, "metadata", env, fetchImpl);
  const request = buildRepositoryCustodyRequest(intent, config);
  const result = assertRepositoryCustodyWorkflowResult(
    await repositoryCustodyOosRequest(
      config,
      "/v1/repository-custody/requests",
      { body: JSON.stringify(intent.proposalId ? { request, attachment_note: intent.approvalNote.trim() } : request), method: "POST" },
      fetchImpl,
    ),
  );
  if (result.request.action !== "link-existing") {
    throw new RepositoryCustodyOosError(
      "Repository custody result returned the wrong action.",
      "repository_custody_result_action_mismatch",
      502,
    );
  }
  assertCanonicalRepositoryCustodyRequest(result.request);
  if (canonicalStringify(result.request) !== canonicalStringify(request)) {
    throw new RepositoryCustodyOosError(
      "Repository custody result does not match its submitted request.",
      "repository_custody_result_request_mismatch",
      502,
    );
  }
  return result;
}

export async function provisionRepository(
  intent: RepositoryProvisionIntent,
  {
    env = process.env,
    fetchImpl = fetch,
  }: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch } = {},
): Promise<RepositoryCustodyWorkflowResult> {
  assertRepositoryProvisionIntent(intent);
  const {config, selected} = await connectedConfig(intent.repositoryOwner, "provisioning", env, fetchImpl);
  if (selected.account_type === "personal" && intent.visibility === "internal") throw new RepositoryCustodyOosError(
    "Personal GitHub accounts support Private or Public repositories.", "repository_visibility_not_supported", 400);
  const request = buildRepositoryProvisionRequest(intent, config, selected.account_type);
  const result = assertRepositoryCustodyWorkflowResult(
    await repositoryCustodyOosRequest(
      config,
      "/v1/repository-custody/requests",
      { body: JSON.stringify(request), method: "POST" },
      fetchImpl,
    ),
  );
  assertCanonicalRepositoryCustodyRequest(result.request);
  if (result.request.action !== "provision-new") {
    throw new RepositoryCustodyOosError(
      "Repository provisioning result returned the wrong action.",
      "repository_provisioning_result_action_mismatch",
      502,
    );
  }
  if (canonicalStringify(result.request) !== canonicalStringify(request)) {
    throw new RepositoryCustodyOosError(
      "Repository provisioning result does not match its submitted request.",
      "repository_provisioning_result_request_mismatch",
      502,
    );
  }
  return result;
}

export async function readRepositoryCustodyResult(
  requestId: string,
  {
    env = process.env,
    fetchImpl = fetch,
    credentialKind = "custody",
  }: {
    credentialKind?: "custody" | "provisioning";
    env?: NodeJS.ProcessEnv;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<RepositoryCustodyWorkflowResult> {
  assertRepositoryCustodyRequestId(requestId);
  const config = resolveConsoleOosOperatorConfiguration(env);
  const result = assertRepositoryCustodyWorkflowResult(
    await repositoryCustodyOosRequest(
      config,
      `/v1/repository-custody/requests/${encodeURIComponent(requestId)}`,
      { method: "GET" },
      fetchImpl,
      {
        authority: "operator-orchestration-service",
        recordRef: `oos://repository-custody/requests/${requestId}`,
        sourceOwner: "operator-orchestration-service",
      },
    ),
  );
  assertCanonicalRepositoryCustodyRequest(result.request);
  if (result.request.request_id !== requestId) {
    throw new RepositoryCustodyOosError(
      "Repository custody projection does not match the requested identity.",
      "repository_custody_projection_request_mismatch",
      502,
    );
  }
  return result;
}

export async function readRepositoryAttachmentNote(
  requestId: string, proposalId: string, providerRepositoryId: string,
  { env = process.env, fetchImpl = fetch }: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch } = {},
) {
  assertRepositoryCustodyRequestId(requestId);
  if (!/^idea-[1-9][0-9]*$/.test(proposalId) || !repositoryIdPattern.test(providerRepositoryId)) {
    throw new RepositoryCustodyOosError("Select the exact Proposal and repository.", "repository_attachment_note_selector_invalid", 400);
  }
  const query = new URLSearchParams({ proposal_id: proposalId, provider_repository_id: providerRepositoryId });
  const result = await repositoryCustodyOosRequest(resolveConsoleOosOperatorConfiguration(env),
    `/v1/repository-custody/requests/${encodeURIComponent(requestId)}/attachment-note?${query}`,
    { method: "GET" }, fetchImpl);
  if (!isRecord(result) || result.schema_version !== 1 || result.request_id !== requestId ||
      result.proposal_id !== proposalId || result.provider_repository_id !== providerRepositoryId ||
      typeof result.note !== "string" || Buffer.byteLength(result.note) > 4096) {
    throw new RepositoryCustodyOosError("The attachment note could not be verified.", "repository_attachment_note_invalid", 502);
  }
  return { note: result.note };
}

export async function resumeRepositoryProvisioning(
  requestId: string,
  { env = process.env, fetchImpl = fetch }: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch } = {},
): Promise<RepositoryCustodyWorkflowResult> {
  const retained = await readRepositoryCustodyResult(requestId, { env, fetchImpl, credentialKind: "provisioning" });
  const {config, selected} = await connectedConfig(retained.request.target.owner, "provisioning", env, fetchImpl);
  const operatorRef = artifactReference(`console://operators/${encodeURIComponent(config.operatorId)}`,
    { operator_id: config.operatorId });
  if (retained.request.action !== "provision-new" ||
      (!retained.retryable && retained.status !== "applying") ||
      canonicalStringify(retained.request.operator_ref) !== canonicalStringify(operatorRef) ||
      canonicalStringify(retained.request.authority.policy_profile_ref) !== canonicalStringify(config.policyProfileRef) ||
      canonicalStringify(retained.request.authority.credential_binding_ref) !== canonicalStringify(config.credentialBindingRef) ||
      retained.request.target.owner_scope !== selected.account_type) {
    throw new RepositoryCustodyOosError("The retained request cannot be resumed under the current operator and authority.",
      "repository_provisioning_resume_denied", 409);
  }
  const result = assertRepositoryCustodyWorkflowResult(await repositoryCustodyOosRequest(config,
    "/v1/repository-custody/requests", { body: JSON.stringify(retained.request), method: "POST" }, fetchImpl));
  assertCanonicalRepositoryCustodyRequest(result.request);
  if (canonicalStringify(result.request) !== canonicalStringify(retained.request)) {
    throw new RepositoryCustodyOosError("Resumed provisioning returned another request.",
      "repository_provisioning_result_request_mismatch", 502);
  }
  return result;
}

export async function listRepositoryRegisterRows(
  cursor: string | null = null,
  {env = process.env, fetchImpl = fetch}: {env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch} = {},
): Promise<{records: RepositoryRegisterRow[]; next_cursor: string | null}> {
  if (cursor !== null && !/^[a-f0-9]{64}$/.test(cursor)) {
    throw new RepositoryCustodyOosError("Refresh the first repository page.", "repository_custody_page_invalid", 400);
  }
  const query = new URLSearchParams({view:"register-rows"});
  if (cursor) query.set("cursor", cursor);
  const selection = new URLSearchParams(query);
  selection.set("limit", "25");
  selection.sort();
  const recordRef = "oos://repository-custody/requests";
  const value = await repositoryCustodyOosRequest(resolveConsoleOosOperatorConfiguration(env),
    `/v1/repository-custody/requests?${query}`, {method:"GET"}, fetchImpl, {
      authority:"operator-orchestration-service", sourceOwner:"operator-orchestration-service", recordRef,
      sourceRef: "oos://v1/repository-custody/requests?view=" + createHash("sha256").update(selection.toString()).digest("hex"),
    });
  if (!isRecord(value) || Object.keys(value).sort().join() !== "next_cursor,records,schema_version,view" ||
      value.schema_version !== 1 || value.view !== "register-rows" || !Array.isArray(value.records) ||
      value.records.length > 25 || value.next_cursor !== null && (typeof value.next_cursor !== "string" ||
        !/^[a-f0-9]{64}$/.test(value.next_cursor) || value.next_cursor === cursor || value.records.length !== 25) ||
      !value.records.every(validRegisterRow) ||
      new Set(value.records.map(row => row.provider_repository_id)).size !== value.records.length ||
      new Set(value.records.map(row => row.request_id)).size !== value.records.length) {
    throw new RepositoryCustodyOosError("The repository list could not be verified.", "repository_custody_page_invalid", 502);
  }
  return {records:value.records, next_cursor:value.next_cursor};
}

const registerFields = [
  "action", "active_inventory", "completed_at", "custody_kind", "description", "name", "observed_at", "owner",
  "provider_repository_id", "receipt_id", "request_id", "url", "visibility", "workspace_intake", "workspace_owner_ref",
];
function validRegisterRow(row: unknown): row is RepositoryRegisterRow {
  if (!isRecord(row) || Object.keys(row).sort().join() !== registerFields.join() ||
      !registerFields.every(key => key === "description" || typeof row[key] === "string" && row[key].trim())) return false;
  const handoffs = ["not-requested", "request-available", "separate-action-required"];
  return (row.action === "link-existing" || row.action === "provision-new") &&
    requestIdPattern.test(String(row.request_id)) && /^repository-custody-receipt:[A-Za-z0-9._:-]+$/.test(String(row.receipt_id)) &&
    repositoryIdPattern.test(String(row.provider_repository_id)) &&
    ["dedicated-owner-repo","shared-owner-repo","external-repo","incubation-repo"].includes(String(row.custody_kind)) &&
    (row.description === null || row.action === "provision-new" && typeof row.description === "string" &&
      row.description.length > 0 && [...row.description].length <= 350) &&
    ["public","private","internal"].includes(String(row.visibility)) &&
    Number.isFinite(Date.parse(String(row.observed_at))) && Number.isFinite(Date.parse(String(row.completed_at))) &&
    /^[a-z0-9][a-z0-9-]*$/i.test(String(row.owner)) && /^[a-z0-9._-]+$/i.test(String(row.name)) &&
    row.name !== "." && row.name !== ".." && row.url === `https://github.com/${row.owner}/${row.name}` &&
    handoffs.includes(String(row.workspace_intake)) && handoffs.includes(String(row.active_inventory));
}

export async function listRepositoryCustodyResults(
  cursor: string | null = null,
  { env = process.env, fetchImpl = fetch, view, providerRepositoryId, proposalId }: {
    env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch; view?: "register" | "requests";
    providerRepositoryId?: string; proposalId?: string;
  } = {},
): Promise<{ schema_version: 1; records: RepositoryCustodyWorkflowResult[]; next_cursor: string | null }> {
  if (cursor !== null && !/^[a-f0-9]{64}$/.test(cursor)) {
    throw new RepositoryCustodyOosError("Repository custody cursor is invalid.", "repository_custody_page_invalid", 400);
  }
  if (view !== undefined && !["register", "requests"].includes(view) ||
      providerRepositoryId !== undefined && !/^[1-9][0-9]*$/.test(providerRepositoryId) ||
      proposalId !== undefined && !/^idea-[1-9][0-9]*$/.test(proposalId)) {
    throw new RepositoryCustodyOosError("Repository selection is invalid.", "repository_custody_page_invalid", 400);
  }
  const query = new URLSearchParams();
  if (cursor) query.set("cursor", cursor);
  if (view) query.set("view", view);
  if (providerRepositoryId) query.set("provider_repository_id", providerRepositoryId);
  if (proposalId) query.set("proposal_id", proposalId);
  const config = resolveConsoleOosOperatorConfiguration(env);
  const value = await repositoryCustodyOosRequest(
    config,
    `/v1/repository-custody/requests${query.size ? `?${query}` : ""}`,
    { method: "GET" },
    fetchImpl,
    {
      authority: "operator-orchestration-service",
      recordRef: "oos://repository-custody/requests",
      sourceOwner: "operator-orchestration-service",
    },
  );
  if (
    !isRecord(value) || value.schema_version !== 1 ||
    !Array.isArray(value.records) || value.records.length > 25 ||
    (value.next_cursor !== null &&
      (typeof value.next_cursor !== "string" || !/^[a-f0-9]{64}$/.test(value.next_cursor))) ||
    Object.keys(value).some((key) => !["schema_version", "records", "next_cursor"].includes(key))
  ) {
    throw new RepositoryCustodyOosError("Repository custody page is invalid.", "repository_custody_page_invalid", 502);
  }
  const records = value.records.map((entry) => {
    const result = assertRepositoryCustodyWorkflowResult(entry);
    assertCanonicalRepositoryCustodyRequest(result.request);
    return result;
  });
  if (new Set(records.map((record) => record.request.request_id)).size !== records.length) {
    throw new RepositoryCustodyOosError("Repository custody page contains duplicate identities.", "repository_custody_page_invalid", 502);
  }
  return { schema_version: 1, records, next_cursor: value.next_cursor as string | null };
}

export function buildRepositoryCustodyRequest(
  intent: RepositoryCustodyLinkIntent,
  config: RepositoryCustodyOosConfig,
): RepositoryCustodyRequest {
  assertRepositoryCustodyLinkIntent(intent);
  const executionToken = canonicalDigest({ request_id: intent.requestId }).slice(
    "sha256:".length,
    40,
  );
  const operatorRef = artifactReference(
    `console://operators/${encodeURIComponent(config.operatorId)}`,
    { operator_id: config.operatorId },
  );
  const approvalRef = artifactReference(
    `console://repository-custody/approvals/${encodeURIComponent(intent.requestId)}`,
    {
      approval_note: intent.approvalNote.trim(),
      decision: "approve-link-existing",
      ...(intent.proposalId ? {repository_request_ref:`repo-request://proposal/${intent.proposalId}`,created_for_request:true} : {}),
      operator_id: config.operatorId,
      request_id: intent.requestId,
      requested_at: intent.requestedAt,
    },
  );
  const requestWithoutDigest = {
    schema_version: 1 as const,
    artifact_type: "repository_custody_request" as const,
    request_id: intent.requestId,
    requested_at: intent.requestedAt,
    action: "link-existing" as const,
    operator_ref: operatorRef,
    workflow: {
      workflow_id: "repository-custody" as const,
      workflow_version: "1" as const,
      execution_id: `repository-custody-execution:${executionToken}`,
    },
    target: {
      provider: "github" as const,
      provider_host: "github.com" as const,
      owner: intent.repositoryOwner.trim(),
      name: intent.repositoryName.trim(),
      provider_repository_id: intent.providerRepositoryId.trim(),
    },
    requested_custody: {
      workspace_owner_ref: intent.workspaceOwnerRef.trim(),
      custody_kind: intent.custodyKind,
    },
    authority: {
      policy_profile_ref: config.policyProfileRef,
      approval_ref: approvalRef,
      credential_binding_ref: config.credentialBindingRef,
    },
    correlation: {
      correlation_id: intent.proposalId ? `repo-request://proposal/${intent.proposalId}` : intent.requestId,
      causation_id: null,
    },
    idempotency_key: intent.requestId,
  };
  return {
    ...requestWithoutDigest,
    request_digest: canonicalDigest(requestWithoutDigest),
  };
}

export function buildRepositoryProvisionRequest(
  intent: RepositoryProvisionIntent,
  config: RepositoryCustodyOosConfig,
  ownerScope: "personal" | "organization" = "organization",
): RepositoryProvisionRequest {
  assertRepositoryProvisionIntent(intent);
  const executionToken = canonicalDigest({ request_id: intent.requestId }).slice(
    "sha256:".length,
    40,
  );
  const settings = repositoryProvisioningSettings(intent);
  const operatorRef = artifactReference(
    `console://operators/${encodeURIComponent(config.operatorId)}`,
    { operator_id: config.operatorId },
  );
  const approvalRef = artifactReference(
    `console://repository-provisioning/approvals/${encodeURIComponent(intent.requestId)}`,
    {
      approval_note: intent.approvalNote.trim(),
      decision: "approve-provision-new",
      ...(intent.proposalId ? { repository_request_ref: `repo-request://proposal/${intent.proposalId}` } : {}),
      ...(intent.correctionOfRequestId ? { correction_of_request_id: intent.correctionOfRequestId } : {}),
      operator_id: config.operatorId,
      repository: {
        name: intent.repositoryName.trim(),
        owner: intent.repositoryOwner.trim(),
      },
      request_id: intent.requestId,
      requested_at: intent.requestedAt,
      settings,
      template_reviewed: true,
    },
  );
  const requestWithoutDigest = {
    schema_version: 1 as const,
    artifact_type: "repository_custody_request" as const,
    request_id: intent.requestId,
    requested_at: intent.requestedAt,
    action: "provision-new" as const,
    operator_ref: operatorRef,
    workflow: {
      workflow_id: "repository-custody" as const,
      workflow_version: "1" as const,
      execution_id: `repository-custody-execution:${executionToken}`,
    },
    target: {
      provider: "github" as const,
      provider_host: "github.com" as const,
      owner: intent.repositoryOwner.trim(),
      owner_scope: ownerScope,
      name: intent.repositoryName.trim(),
      provider_repository_id: null,
    },
    provisioning: settings,
    requested_custody: {
      workspace_owner_ref: intent.workspaceOwnerRef.trim(),
      custody_kind: intent.custodyKind,
    },
    authority: {
      policy_profile_ref: config.policyProfileRef,
      approval_ref: approvalRef,
      credential_binding_ref: config.credentialBindingRef,
    },
    correlation: {
      correlation_id: intent.proposalId ? `repo-request://proposal/${intent.proposalId}` : intent.requestId,
      causation_id: intent.correctionOfRequestId ?? null,
    },
    idempotency_key: intent.requestId,
  };
  return {
    ...requestWithoutDigest,
    request_digest: canonicalDigest(requestWithoutDigest),
  };
}

export function assertRepositoryCustodyRequestId(value: unknown) {
  if (typeof value !== "string" || !requestIdPattern.test(value)) {
    throw new RepositoryCustodyOosError(
      "Repository custody request identity is invalid.",
      "repository_custody_request_identity_invalid",
      400,
    );
  }
  return value;
}

function assertRepositoryCustodyLinkIntent(
  value: RepositoryCustodyLinkIntent,
) {
  assertWorkspaceReference(value.workspaceOwnerRef);
  assertRepositoryCustodyRequestId(value.requestId);
  if (
    (value.proposalId !== undefined && (!/^idea-[1-9][0-9]*$/.test(value.proposalId) || value.createdForRequest !== true)) ||
    !value.repositoryId.trim() ||
    !value.repositoryOwner.trim() ||
    !value.repositoryName.trim() ||
    value.providerHost !== "github.com" ||
    !repositoryIdPattern.test(value.providerRepositoryId.trim()) ||
    !value.workspaceOwnerRef.trim() ||
    ![
      "dedicated-owner-repo",
      "external-repo",
      "incubation-repo",
      "shared-owner-repo",
    ].includes(value.custodyKind) ||
    value.approvalNote.trim().length < minimumRepositoryApprovalLength ||
    (value.proposalId !== undefined && value.approvalNote.trim().length > 1000) ||
    Number.isNaN(Date.parse(value.requestedAt))
  ) {
    throw new RepositoryCustodyOosError(
      "Repository custody linkage requires complete provider identity, custody, timestamp, and operator approval input.",
      "repository_custody_link_intent_invalid",
      400,
    );
  }
}

function assertRepositoryProvisionIntent(value: RepositoryProvisionIntent) {
  assertWorkspaceReference(value.workspaceOwnerRef);
  assertRepositoryCustodyRequestId(value.requestId);
  if (value.correctionOfRequestId !== undefined) {
    assertRepositoryCustodyRequestId(value.correctionOfRequestId);
    if (value.correctionOfRequestId === value.requestId) {
      throw new RepositoryCustodyOosError("Correction requires a new request identity.",
        "repository_provisioning_intent_invalid", 400);
    }
  }
  if (
    (value.proposalId !== undefined && !/^idea-[1-9][0-9]*$/.test(value.proposalId)) ||
    !isGitHubRepositoryCoordinate(value.repositoryOwner) ||
    !isGitHubRepositoryName(value.repositoryName) ||
    !value.repositoryDescription.trim() ||
    value.repositoryDescription.trim().length > 350 ||
    !value.workspaceOwnerRef.trim() ||
    ![
      "dedicated-owner-repo",
      "external-repo",
      "incubation-repo",
      "shared-owner-repo",
    ].includes(value.custodyKind) ||
    !["internal", "private", "public"].includes(value.visibility) ||
    value.templateReviewed !== true ||
    value.approvalNote.trim().length < minimumRepositoryApprovalLength ||
    Number.isNaN(Date.parse(value.requestedAt))
  ) {
    throw new RepositoryCustodyOosError(
      "Repository provisioning requires valid organization coordinates, custody, baseline review, timestamp, and operator approval input.",
      "repository_provisioning_intent_invalid",
      400,
    );
  }
}

function assertWorkspaceReference(value: string) {
  if (!repositoryWorkspaceName(value)) throw new RepositoryCustodyOosError(
    repositoryWorkspaceReferenceHelp, "repository_workspace_reference_invalid", 400);
}

function resolveRepositoryCustodyOosConfig(
  env: NodeJS.ProcessEnv,
  credentialKind: "custody" | "provisioning" = "custody",
  connectedBinding?: RepositoryCustodyArtifactRef,
): RepositoryCustodyOosConfig {
  const policyProfileRef = configuredArtifactRef(env, {
    digestName: "REPOSITORY_CUSTODY_POLICY_PROFILE_DIGEST",
    label: "repository custody policy profile",
    uriName: "REPOSITORY_CUSTODY_POLICY_PROFILE_URI",
  });
  const credentialBindingRef = connectedBinding ?? configuredArtifactRef(env, {
    digestName:
      credentialKind === "provisioning"
        ? "REPOSITORY_PROVISIONING_CREDENTIAL_BINDING_DIGEST"
        : "REPOSITORY_CUSTODY_CREDENTIAL_BINDING_DIGEST",
    label:
      credentialKind === "provisioning"
        ? "repository provisioning credential binding"
        : "repository custody credential binding",
    uriName:
      credentialKind === "provisioning"
        ? "REPOSITORY_PROVISIONING_CREDENTIAL_BINDING_URI"
        : "REPOSITORY_CUSTODY_CREDENTIAL_BINDING_URI",
  });
  let common: ConsoleOosOperatorConfiguration;
  try {
    common = resolveConsoleOosOperatorConfiguration(env);
  } catch (error) {
    const invalidUrl =
      error instanceof ConsoleRuntimeConfigurationError &&
      error.code === "console_oos_url_invalid";
    throw new RepositoryCustodyOosError(
      invalidUrl
        ? "Repository custody OOS endpoint must use HTTP or HTTPS."
        : "Repository custody live integration is missing its OOS endpoint, caller secret, or operator identity.",
      invalidUrl
        ? "repository_custody_oos_url_invalid"
        : "repository_custody_oos_not_configured",
      503,
    );
  }
  return {
    ...common,
    credentialBindingRef,
    policyProfileRef,
  };
}

function configuredArtifactRef(
  env: NodeJS.ProcessEnv,
  names: { digestName: string; label: string; uriName: string },
): RepositoryCustodyArtifactRef {
  try {
    return resolveConsoleArtifactReference(env, names);
  } catch {
    throw new RepositoryCustodyOosError(
      `Repository custody live integration is missing or has an invalid ${names.label} reference.`,
      "repository_custody_authority_not_configured",
      503,
    );
  }
}

async function repositoryCustodyOosRequest(
  config: ConsoleOosOperatorConfiguration,
  path: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
  sourceExpectation?: ConsoleSourceAuthorityExpectation,
) {
  let response: Response;
  try {
    response = await fetchImpl(`${config.baseUrl}${path}`, {
      ...init,
      cache: "no-store",
      headers: {
        ...(sourceExpectation
          ? consoleSourceProjectionHeaders(init.headers)
          : Object.fromEntries(new Headers(init.headers).entries())),
        ...consoleMutationAttributionHeaders(),
        ...(!sourceExpectation ? { Accept: "application/json" } : {}),
        "Content-Type": "application/json",
        "x-oos-caller-id": config.callerId,
        "x-oos-caller-secret": config.callerSecret,
      },
      signal: AbortSignal.timeout(repositoryCustodyOosTimeoutMs),
    });
  } catch (error) {
    throw new RepositoryCustodyOosError(
      error instanceof Error ? error.message : "OOS request failed.",
      "repository_custody_oos_unavailable",
      502,
      { retryable: true },
    );
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const item = isRecord(body) ? body : {};
    throw new RepositoryCustodyOosError(
      typeof item.message === "string"
        ? item.message
        : typeof item.error === "string"
          ? item.error
          : response.statusText || "OOS rejected the repository custody request.",
      typeof item.code === "string"
        ? item.code
        : typeof item.error === "string" && typeof item.message === "string"
          ? item.error
          : "repository_custody_oos_rejected",
      response.status,
      { retryable: item.retryable === true },
    );
  }
  if (!sourceExpectation) return body;
  try {
    return acceptCurrentConsoleSourceProjection(body, sourceExpectation);
  } catch (error) {
    if (error instanceof ConsoleSourceAuthorityError) {
      throw new RepositoryCustodyOosError(error.message, error.code, 502);
    }
    throw error;
  }
}

function artifactReference(uri: string, content: unknown) {
  return { digest: canonicalDigest(content), uri };
}

function canonicalDigest(value: unknown) {
  return `sha256:${createHash("sha256").update(canonicalStringify(value)).digest("hex")}`;
}

function assertCanonicalRepositoryCustodyRequest(
  request: RepositoryCustodyRequest,
) {
  const { request_digest: requestDigest, ...content } = request;
  if (canonicalDigest(content) !== requestDigest) {
    throw new RepositoryCustodyOosError(
      "Repository custody result contains a request with invalid canonical integrity.",
      "repository_custody_result_request_integrity_invalid",
      502,
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
