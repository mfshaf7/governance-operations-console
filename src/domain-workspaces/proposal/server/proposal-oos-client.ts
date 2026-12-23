import {verifyIntakeRequest,type IntakeRequest} from "../../operation-contracts/delivery-request.ts";
import { proposalDescriptionLimit, proposalDescriptionValid, proposalTitleLimit, proposalTitleValid } from "../work-model/proposal-text-limits.ts";
import { readTargetResult } from "../live-runtime/proposal-target-read.ts";
import {
  consoleOosModeSelected,
  resolveConsoleOosOperatorConfiguration,
  type ConsoleOosOperatorConfiguration,
  ConsoleRuntimeConfigurationError,
} from "../../../console-integration/configuration/console-runtime-configuration.ts";
import { createHash } from "node:crypto";
import { concurrentSourceRead } from "../../../console-integration/source-authority/concurrent-source-read.ts";
import type { ProposalRepositoryResolutionIntent } from "../../operation-contracts/proposal-repository-live.ts";
import { consoleMutationAttributionHeaders } from "../../../console-integration/identity/server/console-session-authorization.ts";
import {
  acceptCurrentConsoleSourceProjection,
  consoleSourceProjectionHeaders,
  ConsoleSourceAuthorityError,
  type ConsoleSourceAuthorityExpectation,
} from "../../../console-integration/source-authority/console-source-authority.ts";

import {
  assertProposalOosCommandResult,
  assertProposalOosHistory,
  assertProposalOosProjection,
  assertProposalTargetApplicationResult,
} from "../live-runtime/proposal-live-contract.ts";
import type {
  ProposalLiveCaptureRequest,
  ProposalRegisterSelection,
  ProposalLiveCommandRequest,
  ProposalLiveHandoffApplicationRequest,
  ProposalLiveRecord,
  ProposalOosCommandResult,
  ProposalOosProjection,
  ProposalOosRoute,
  ProposalLiveTargetApplicationRequest,
  ProposalTargetApplicationResult,
} from "../live-runtime/proposal-live-types.ts";

const proposalOosTimeoutMs = 8_000;

type ProposalOosConfig = ConsoleOosOperatorConfiguration;

export class ProposalOosError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(
    message: string,
    code: string,
    status: number,
  ) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function proposalOosConfigured(env: NodeJS.ProcessEnv = process.env) {
  return consoleOosModeSelected(env);
}

export async function checkProposalRepositoryReadiness(
  intent: Omit<ProposalRepositoryResolutionIntent, "notes">,
  { env = process.env, fetchImpl = fetch }: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch } = {},
) {
  const result = await proposalOosRequest(resolveProposalOosConfig(env),
    `/v1/proposals/${encodeURIComponent(intent.proposalId)}/repository-readiness`, {
      method: "POST",
      body: JSON.stringify({
        source: { record_ref: intent.recordRef, record_version: intent.recordVersion, status: "accepted" },
        custody_request_id: intent.custodyRequestId, custody_receipt_ref: intent.custodyReceiptRef,
      }),
    }, fetchImpl);
  if (!isRecord(result) || result.schema_version !== 1 || result.ready !== true ||
      result.proposal_id !== intent.proposalId || result.record_version !== intent.recordVersion ||
      result.custody_request_id !== intent.custodyRequestId || !isRecord(result.custody_receipt_ref) ||
      result.custody_receipt_ref.digest !== intent.custodyReceiptRef.digest ||
      result.custody_receipt_ref.uri !== intent.custodyReceiptRef.uri) {
    throw new ProposalOosError("Readiness did not match the selected proposal and repository.", "proposal_repository_readiness_mismatch", 502);
  }
  return { ready: true };
}

export async function resolveProposalRepositoryGate(
  intent: ProposalRepositoryResolutionIntent,
  { env = process.env, fetchImpl = fetch }: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch } = {},
) {
  const config = resolveProposalOosConfig(env);
  const request = {
    schema_version: 1, proposal_id: intent.proposalId,
    source: { record_ref: intent.recordRef, record_version: intent.recordVersion, projection_state: "current", status: "accepted" },
    operator: proposalOperator(config), repository_request_ref: `repo-request://proposal/${intent.proposalId}`,
    custody_request_id: intent.custodyRequestId, custody_receipt_ref: intent.custodyReceiptRef, notes: intent.notes,
  };
  const resolutionId = `repository-resolution:${intent.proposalId}:${createHash("sha256").update(JSON.stringify(request)).digest("hex")}`;
  const result = assertProposalOosCommandResult(await proposalOosRequest(config,
    `/v1/proposals/${encodeURIComponent(intent.proposalId)}/repository-resolution`,
    { method: "POST", body: JSON.stringify({ ...request, resolution_id: resolutionId }) }, fetchImpl));
  const resolution = result.projection.repository_resolution;
  if (result.command_id !== resolutionId || result.projection.proposal_id !== intent.proposalId ||
      result.projection.record_ref !== intent.recordRef ||
      result.receipt.owner !== "operator-orchestration-service" || result.receipt.record_ref !== intent.recordRef ||
      result.receipt.record_version !== result.event.record_version ||
      result.event.event_type !== "repository-gate-resolved" || result.event.command_id !== resolutionId ||
      !resolution || resolution.resolution_id !== resolutionId ||
      resolution.receipt_ref !== result.receipt.receipt_ref ||
      resolution.custody_request_id !== intent.custodyRequestId ||
      resolution.custody_receipt_ref.uri !== intent.custodyReceiptRef.uri ||
      resolution.custody_receipt_ref.digest !== intent.custodyReceiptRef.digest ||
      resolution.source_version !== intent.recordVersion ||
      result.event.repository_resolution?.receipt_ref !== resolution.receipt_ref ||
      result.event.repository_resolution?.custody_receipt_ref.digest !== intent.custodyReceiptRef.digest ||
      result.event.repository_resolution?.custody_receipt_ref.uri !== intent.custodyReceiptRef.uri ||
      result.projection.repository_resolution_history_pending !== false) {
    throw new ProposalOosError("Repository resolution acknowledgement does not match the reviewed request.", "proposal_repository_resolution_invalid", 502);
  }
  return result;
}

export async function readProposalOverview(query:URLSearchParams,fetchImpl:typeof fetch=fetch) {
  const value=await proposalOosRequest(resolveProposalOosConfig(process.env),"/v1/proposals/overview?"+query,{method:"GET"},fetchImpl,{
    authority:"operator-orchestration-service",sourceOwner:"workspace-proposals",recordRef:"openproject://projects/workspace-proposals",
  });
  if (!isRecord(value)||value.schema_version!==1||value.view!==query.get("view")||typeof value.revision!=="string"||
      (query.has("revision") && value.revision!==query.get("revision")))
    throw new ProposalOosError("Proposal summary could not be verified.","proposal_overview_invalid",502);
  return value;
}

export async function listProposalRegister(
  selection: ProposalRegisterSelection = { query: "", status: "all", ingress: "all" }, cursor: string | null = null,
  { env = process.env, fetchImpl = fetch, overview = false, summary = false, digest = false, search = false, first = null, includeCounts = false }: {
    env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch; overview?: boolean; summary?: boolean; digest?: boolean; search?: boolean; first?: string | null; includeCounts?: boolean;
  } = {},
) {
  const config = resolveProposalOosConfig(env), query = new URLSearchParams(selection);
  if (cursor) query.set("cursor", cursor);
  if (overview) query.set("view", "overview");
  if (summary) query.set("view", "summary");
  if (digest) query.set("view", "digest");
  if (search) query.set("view", "search");
  if (first) query.set("first", first);
  const value = await proposalOosRequest(config, `/v1/proposals/register?${query}`, {method: "GET"}, fetchImpl, {
    authority: "operator-orchestration-service", sourceOwner: "workspace-proposals", recordRef: "openproject://projects/workspace-proposals",
  });
  if (!isRecord(value) || value.schema_version !== 1 || value.workflow_id !== "proposal-register" || !Array.isArray(value.records) ||
      value.records.length > (digest || search ? 100 : first ? Number(first) : 25) || !isRecord(value.selector) || value.selector.query !== selection.query.trim().toLowerCase() ||
      value.selector.status !== selection.status || value.selector.ingress !== selection.ingress ||
      !Number.isSafeInteger(value.source_total) || Number(value.source_total) < 0 ||
      (value.next_cursor !== null && (typeof value.next_cursor !== "string" || value.next_cursor.length > 600))) {
    throw new ProposalOosError("Proposal page could not be verified. Refresh the list.", "proposal_register_invalid", 502);
  }
  if (first && (value.first_size !== Number(first) || value.records.length !== Math.min(Number(first),Number(value.source_total)) ||
      Boolean(value.next_cursor) !== (Number(value.source_total) > Number(first)))) {
    throw new ProposalOosError("The first Proposal page was incomplete.", "proposal_register_invalid", 502);
  }
  if (includeCounts && value.counts !== undefined && (Number(value.source_total) > 100
      ? typeof value.counts_next_cursor !== "string" || !/^[A-Za-z0-9_-]{1,600}$/.test(value.counts_next_cursor)
      : value.counts_next_cursor !== null)) {
    throw new ProposalOosError("Proposal totals could not be verified.", "proposal_summary_invalid", 502);
  }
  if ((search || includeCounts) && (value.counts === undefined) !== (value.counts_unavailable === true)) {
    throw new ProposalOosError("Search counts could not be confirmed.", "proposal_summary_invalid", 502);
  }
  const records = value.records as ProposalLiveRecord[];
  const ids = new Set<string>();
  for (const record of records) {
    assertProposalOosProjection(record.projection); assertProposalOosHistory(record.history);
    if (record.summaryOnly !== true || record.history.events.length || record.history.next_cursor !== null ||
        record.history.proposal_id !== record.projection.proposal_id || record.history.record_version !== record.projection.record_version ||
        ids.has(record.projection.proposal_id)) throw new ProposalOosError("Proposal list contains conflicting identities.", "proposal_register_invalid", 502);
    ids.add(record.projection.proposal_id);
  }
  return { records, recheck: value.recheck_required === true, counts: summary || search || includeCounts ? value.counts : undefined, countsCursor: value.counts_next_cursor, lifecycle: value.lifecycle, page: { selector: {...selection,query:selection.query.trim().toLowerCase()}, source_total: Number(value.source_total), next_cursor: value.next_cursor as string | null } };
}

export async function readProposalLiveRecord(proposalId: string, {env = process.env, fetchImpl = fetch}: {env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch} = {}): Promise<ProposalLiveRecord> {
  const config = resolveProposalOosConfig(env);
  if (!/^idea-[1-9][0-9]*$/.test(proposalId)) throw new ProposalOosError("Select a proposal.", "proposal_identity_invalid", 400);
  const value = await proposalOosRequest(config, `/v1/proposals/${proposalId}/projection?include_history=true`, {method: "GET", headers: {"X-Proposal-History":"snapshot"}}, fetchImpl, proposalSourceExpectation(proposalId));
  if (!isRecord(value) || value.workflow_id !== "proposal-read-snapshot") throw new ProposalOosError("Proposal details could not be verified.", "proposal_snapshot_invalid", 502);
  const projection = assertProposalOosProjection(value.projection), history = assertProposalOosHistory(value.history);
  if (history.events.length > 100 || projection.proposal_id !== proposalId || history.proposal_id !== proposalId || history.record_version !== projection.record_version) throw new ProposalOosError("Proposal details changed while loading. Refresh this record.", "proposal_snapshot_invalid", 502);
  return {createdAt: typeof value.created_at === "string" ? value.created_at : projection.updated_at, creationKnown:typeof value.created_at === "string", projection, history, summaryOnly: false};
}

export async function readProposalHistoryPage(proposalId: string, cursor: string | null, options: {env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch} = {}) {
  if (!/^idea-[1-9][0-9]*$/.test(proposalId) || (cursor !== null && !/^activity-page:[1-9][0-9]*(?::[a-f0-9]{64})?$/.test(cursor))) throw new ProposalOosError("Select a valid history page.", "proposal_history_query_invalid", 400);
  const config = resolveProposalOosConfig(options.env ?? process.env);
  const value = await proposalOosRequest(config, `/v1/proposals/${proposalId}/history${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`, {method:"GET", headers: {"X-Proposal-History":"snapshot"}}, options.fetchImpl ?? fetch, proposalSourceExpectation(proposalId));
  const history = assertProposalOosHistory(value);
  if (history.events.length > 100 || history.proposal_id !== proposalId) throw new ProposalOosError("History belongs to another proposal.", "proposal_history_invalid", 502);
  return history;
}

export async function lookupCapturedProposal(request: ProposalLiveCaptureRequest, {env = process.env, fetchImpl = fetch}: {env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch} = {}) {
  const config = resolveProposalOosConfig(env);
  try {
    const value = await proposalOosRequest(config, "/v1/ideas/lookup", { method:"POST", body: JSON.stringify({ source: {
      context_ref:{request_id:request.requestId}, integration_id:"governance-operations-console", native_ref:{command:"proposal-capture",request_id:request.requestId}, surface:"governance-operations-console",
    }}) }, fetchImpl);
    if (!isRecord(value) || typeof value.idea_id !== "string" || !/^idea-[1-9][0-9]*$/.test(value.idea_id) || value.title !== request.title || value.body !== request.body) throw new ProposalOosError("The saved proposal does not match this original capture. Review the backlog before starting another.", "proposal_capture_conflict", 409);
    return { status:"found", proposalId:value.idea_id };
  } catch(error) {
    if (error instanceof ProposalOosError && error.status === 404 && error.code === "idea_not_found") return {status:"not-found", proposalId:null};
    throw error;
  }
}

export async function captureProposal(
  request: ProposalLiveCaptureRequest,
  {
    env = process.env,
    fetchImpl = fetch,
  }: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch } = {},
) {
  if (!proposalTitleValid(request.title)) {
    throw new ProposalOosError(`Use a proposal title of 1 to ${proposalTitleLimit} characters. Put details in the description.`, "proposal_title_invalid", 400);
  }
  if (!proposalDescriptionValid(request.body)) {
    throw new ProposalOosError(`Use a description of 1 to ${proposalDescriptionLimit} characters.`, "proposal_description_invalid", 400);
  }
  request = { ...request, title: request.title.trim() };
  const config = resolveProposalOosConfig(env);
  let original;
  try {original = await lookupCapturedProposal(request, {env,fetchImpl});}
  catch(error) {if(error instanceof ProposalOosError && error.status!==409)throw new ProposalOosError("The backlog could not be checked. This capture was not sent; restore the connection and try again.","proposal_capture_not_submitted",error.status);throw error;}
  if (original.status === "found") return original.proposalId!;
  const result = await proposalOosRequest(
    config,
    "/v1/ideas/capture",
    {
      body: JSON.stringify({
        body: request.body,
        operator: proposalOperator(config),
        source: {
          context_ref: { request_id: request.requestId },
          integration_id: "governance-operations-console",
          native_ref: {
            command: "proposal-capture",
            request_id: request.requestId,
          },
          surface: "governance-operations-console",
        },
        title: request.title,
      }),
      method: "POST",
    },
    fetchImpl,
  );
  if (!isRecord(result) || typeof result.idea_id !== "string") {
    throw new ProposalOosError(
      "OOS returned an invalid Proposal capture result.",
      "proposal_capture_invalid",
      502,
    );
  }
  return result.idea_id;
}

export async function applyProposalCommand(
  request: ProposalLiveCommandRequest,
  {
    env = process.env,
    fetchImpl = fetch,
  }: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch } = {},
): Promise<ProposalOosCommandResult> {
  const config = resolveProposalOosConfig(env);
  const currentProjection =
    request.payload.step === "handoff"
      ? await readProposalProjection(config, request.proposalId, fetchImpl)
      : null;
  const command = proposalOosCommand(request, config, currentProjection);
  const result = await proposalOosRequest(
    config,
    `/v1/proposals/${encodeURIComponent(request.proposalId)}/commands`,
    { body: JSON.stringify(command), method: "POST" },
    fetchImpl,
  );
  return assertProposalOosCommandResult(result);
}

export async function applyProposalDeliveryHandoff(
  request: ProposalLiveHandoffApplicationRequest,
  {
    env = process.env,
    fetchImpl = fetch,
  }: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch } = {},
): Promise<IntakeRequest> {
  const config = resolveProposalOosConfig(env);
  const result = await proposalOosRequest(
    config,
    "/v1/delivery-intake/requests",
    {
      headers:request.previous?{"x-intake-previous":request.previous}:undefined,
      body: JSON.stringify({kind:"proposal",application:{
        application_id: proposalDeliveryApplicationId(request.proposalId),
        authority: {
          mutation_adapter: "operator-orchestration-service",
          record_project: "workspace-proposals",
          record_system: "openproject",
        },
        operator: proposalOperator(config),
        proposal_id: request.proposalId,
        schema_version: 1,
        source: {
          handoff_packet_ref: request.source.handoffPacketRef,
          record_ref: request.source.recordRef,
          record_version: request.source.recordVersion,
          status: request.source.status,
        },
      }}),
      method: "POST",
    },
    fetchImpl,
  );
  return verifyIntakeRequest(result,"proposal:"+request.proposalId,request.source.recordVersion);
}

export async function startProposalTargetApplication(
  request: ProposalLiveTargetApplicationRequest,
  {
    env = process.env,
    fetchImpl = fetch,
  }: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch } = {},
): Promise<ProposalTargetApplicationResult> {
  const config = resolveProposalOosConfig(env);
  const projection = await readProposalProjection(
    config,
    request.proposalId,
    fetchImpl,
  );
  assertProposalTargetApplicationSource(request, projection);
  const prototypeId = proposalTargetPrototypeId(request.proposalId);
  const preparation = assertProposalTargetPreparation(
    await proposalOosRequest(
      config,
      "/v1/proposal-target-applications/preparations",
      {
        body: JSON.stringify({
          proposal_id: request.proposalId,
        }),
        method: "POST",
      },
      fetchImpl,
    ),
    request,
    prototypeId,
  );
  const applicationId = proposalTargetApplicationId(request.proposalId);
  const submitted = assertProposalTargetApplicationResult(
    await proposalOosRequest(
      config,
      "/v1/proposal-target-applications",
      {
        body: JSON.stringify({
          application_id: applicationId,
          correlation_id: `console:proposal-target:${request.proposalId}`,
          execution_ref: `console:proposal-target:${request.proposalId}:${request.source.recordVersion}`,
          idempotency_key: applicationId,
          operator_approval_ref: `console-approval:${config.operatorId}:${request.proposalId}:${request.source.recordVersion}`,
          proposal: {
            handoff_packet_digest:
              preparation.proposal.handoff_packet_digest,
            handoff_packet_ref: preparation.proposal.handoff_packet_ref,
            proposal_id: preparation.proposal.proposal_id,
            record_ref: preparation.proposal.record_ref,
            record_version: preparation.proposal.record_version,
          },
          prototype: {
            id: prototypeId,
          },
          session_ref: `console-session:${request.proposalId}:${request.source.recordVersion}`,
          target: {
            authority_revision: preparation.authority_revision,
            expected_state: preparation.expected_state,
          },
        }),
        method: "POST",
      },
      fetchImpl,
    ),
  );
  if (
    submitted.application_id !== applicationId ||
    submitted.proposal_id !== request.proposalId ||
    submitted.prototype_id !== prototypeId
  ) {
    throw new ProposalOosError(
      "OOS returned a different Proposal target application identity.",
      "proposal_target_projection_invalid",
      502,
    );
  }
  return submitted.status === "accepted" || submitted.status === "preparing"
    ? commandProposalTargetApplication(request.proposalId, "continue", {
        env,
        fetchImpl,
      })
    : submitted;
}

export async function commandProposalTargetApplication(
  proposalId: string,
  action: "cancel" | "continue",
  {
    env = process.env,
    fetchImpl = fetch,
  }: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch } = {},
) {
  const config = resolveProposalOosConfig(env);
  const applicationId = proposalTargetApplicationId(proposalId);
  const result = assertProposalTargetApplicationResult(
    await proposalOosRequest(
      config,
      `/v1/proposal-target-applications/${encodeURIComponent(applicationId)}/${action}`,
      { body: "{}", method: "POST" },
      fetchImpl,
    ),
  );
  if (
    result.application_id !== applicationId ||
    result.proposal_id !== proposalId ||
    result.prototype_id !== proposalTargetPrototypeId(proposalId)
  ) {
    throw new ProposalOosError(
      "OOS returned a different Proposal target application binding.",
      "proposal_target_projection_invalid",
      502,
    );
  }
  return result;
}

export async function readProposalTargetApplication(
  proposalId: string,
  {
    env = process.env,
    fetchImpl = fetch,
  }: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch } = {},
) {
  const config = resolveProposalOosConfig(env);
  const id = proposalTargetApplicationId(proposalId);
  const result = readTargetResult(await proposalOosRequest(
    config,
    `/v1/proposal-target-applications/${encodeURIComponent(id)}?check=proposal`,
    { method: "GET" },
    fetchImpl,
    {
      authority: "operator-orchestration-service",
      recordRef: `oos://proposal-target-applications/${id}`,
      sourceOwner: "operator-orchestration-service",
    },
  ), proposalId);
  return result;
}

export async function readProposalProjection(
  config: ProposalOosConfig,
  proposalId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ProposalOosProjection> {
  const value = await proposalOosRequest(
    config,
    `/v1/proposals/${encodeURIComponent(proposalId)}/projection`,
    { method: "GET" },
    fetchImpl,
    proposalSourceExpectation(proposalId),
  );
  return assertProposalOosProjection(value);
}

function proposalOosCommand(
  request: ProposalLiveCommandRequest,
  config: ProposalOosConfig,
  currentProjection: ProposalOosProjection | null,
) {
  return {
    authority: {
      mutation_adapter: "operator-orchestration-service",
      record_project: "workspace-proposals",
      record_system: "openproject",
    },
    command: proposalOosCommandPayload(request, currentProjection),
    command_id: request.commandId,
    operator: proposalOperator(config),
    proposal_id: request.proposalId,
    schema_version: 1,
    source: {
      projection_state: request.source.projectionState,
      record_ref: request.source.recordRef,
      record_version: request.source.recordVersion,
      status: request.source.status,
    },
  };
}

function proposalOosCommandPayload(
  request: ProposalLiveCommandRequest,
  currentProjection: ProposalOosProjection | null,
) {
  const { payload } = request;
  if (payload.step === "triage") {
    return { summary: payload.summary, type: "triage" };
  }
  if (payload.step === "disposition") {
    return {
      notes: payload.decision.notes,
      outcome: payload.decision.outcome,
      route: payload.route ? proposalOosRoute(payload.route) : null,
      type: "disposition",
    };
  }

  const route = currentProjection?.route;
  if (!route) {
    throw new ProposalOosError(
      "Handoff requires the canonical route projection.",
      "handoff_route_missing",
      400,
    );
  }
  return {
    notes: payload.notes,
    packet_ref:
      payload.result === "ready"
        ? `proposal-handoff:${request.proposalId}:${request.source.recordVersion}`
        : null,
    result: payload.result,
    route,
    type: "handoff",
  };
}

function proposalOosRoute(
  route: NonNullable<
    Extract<ProposalLiveCommandRequest["payload"], { step: "disposition" }>["route"]
  >,
): ProposalOosRoute {
  const target = route.routeTarget === "Delivery" ? "delivery" : "prototype";
  if (target === "prototype" && route.repoMode === "not-required") {
    throw new ProposalOosError("Choose Prototype Studio or another repository for this prototype's source.",
      "proposal_prototype_source_home_required", 400);
  }
  if (route.repoMode === "existing") {
    return {
      rationale: route.rationale,
      source_custody: {
        classification: "existing-repo",
        owner: route.repoOwner,
        rationale: "The selected route uses an existing owner repository.",
        repository_gate_state: "resolved",
        repository_mode: "existing",
        source_ref: route.repoRef,
      },
      target,
    };
  }
  if (route.repoMode === "new") {
    return {
      rationale: route.rationale,
      source_custody: {
        classification: "new-repo-required",
        owner: null,
        rationale: "Repository Operation must resolve source custody before Handoff.",
        repository_gate_state: "pending",
        repository_mode: "new",
        source_ref: null,
      },
      target,
    };
  }
  return {
    rationale: route.rationale,
    source_custody: {
      classification: "non-source-work",
      owner: target,
      rationale: "The selected route does not require repository custody.",
      repository_gate_state: "not-required",
      repository_mode: "not-required",
      source_ref: null,
    },
    target,
  };
}

// Process-local namespace only. Never return credential material to a reader.
export function proposalPriorityScope(version: string) {
  const {baseUrl,callerId,callerSecret,operatorId} = resolveProposalOosConfig(process.env);
  return createHash("sha256").update(JSON.stringify([baseUrl,callerId,callerSecret,operatorId,version])).digest("hex");
}

function resolveProposalOosConfig(env: NodeJS.ProcessEnv): ProposalOosConfig {
  try {
    return resolveConsoleOosOperatorConfiguration(env);
  } catch (error) {
    const invalidUrl =
      error instanceof ConsoleRuntimeConfigurationError &&
      error.code === "console_oos_url_invalid";
    throw new ProposalOosError(
      error instanceof Error
        ? error.message
        : "Proposal live integration configuration is invalid.",
      invalidUrl ? "proposal_oos_url_invalid" : "proposal_oos_not_configured",
      503,
    );
  }
}

function proposalOperator(config: ProposalOosConfig) {
  return {
    id: config.callerId,
  };
}

function proposalDeliveryApplicationId(proposalId: string) {
  const numericId = proposalId.match(/^idea-([1-9][0-9]*)$/)?.[1];
  if (!numericId) {
    throw new ProposalOosError(
      "Delivery handoff requires a canonical Proposal identity.",
      "proposal_handoff_application_identity_invalid",
      400,
    );
  }
  return `proposal-application:${numericId}:delivery-1`;
}

export function proposalTargetApplicationId(proposalId: string) {
  const numericId = proposalNumericId(proposalId);
  return `proposal-prototype-application:proposal-${numericId}:${numericId}`;
}

function proposalTargetPrototypeId(proposalId: string) {
  return `prototype:proposal-${proposalNumericId(proposalId)}`;
}

function proposalNumericId(proposalId: string) {
  const numericId = proposalId.match(/^idea-([1-9][0-9]*)$/)?.[1];
  if (!numericId) {
    throw new ProposalOosError(
      "Target application requires a canonical Proposal identity.",
      "proposal_target_application_identity_invalid",
      400,
    );
  }
  return numericId;
}

function assertProposalTargetApplicationSource(
  request: ProposalLiveTargetApplicationRequest,
  projection: ProposalOosProjection,
) {
  if (
    projection.proposal_id !== request.proposalId ||
    projection.record_ref !== request.source.recordRef ||
    projection.record_version !== request.source.recordVersion ||
    projection.status !== request.source.status ||
    projection.projection_state !== "current" ||
    projection.route?.target !== "prototype" ||
    projection.route.source_custody.repository_gate_state !== "resolved" ||
    projection.handoff.state !== "ready" ||
    projection.handoff.packet_ref !== request.source.handoffPacketRef
  ) {
    throw new ProposalOosError(
      "Proposal target application requires the current accepted Prototype route, resolved repository gate, and exact prepared handoff.",
      "proposal_target_source_stale",
      409,
    );
  }
}

function assertProposalTargetPreparation(
  value: unknown,
  request: ProposalLiveTargetApplicationRequest,
  prototypeId: string,
) {
  if (
    !isRecord(value) ||
    value.schema_version !== 1 ||
    value.workflow_id !== "proposal-target-application" ||
    value.prototype_id !== prototypeId ||
    typeof value.authority_revision !== "string" ||
    !/^[0-9a-f]{40}$/.test(value.authority_revision) ||
    !isRecord(value.expected_state) ||
    value.expected_state.source_revision !== value.authority_revision ||
    typeof value.expected_state.registry_digest !== "string" ||
    value.expected_state.record_present !== false ||
    value.expected_state.record_digest !== null ||
    !isRecord(value.proposal) ||
    value.proposal.proposal_id !== request.proposalId ||
    value.proposal.record_ref !== request.source.recordRef ||
    value.proposal.record_version !== request.source.recordVersion ||
    value.proposal.handoff_packet_ref !== request.source.handoffPacketRef ||
    typeof value.proposal.handoff_packet_digest !== "string" ||
    value.canonical_mutation !== false
  ) {
    throw new ProposalOosError(
      "OOS returned invalid Proposal target preparation evidence.",
      "proposal_target_preparation_invalid",
      502,
    );
  }
  return value as {
    authority_revision: string;
    expected_state: {
      record_digest: null;
      record_present: false;
      registry_digest: string;
      source_revision: string;
    };
    proposal: {
      handoff_packet_digest: string;
      handoff_packet_ref: string;
      proposal_id: string;
      record_ref: string;
      record_version: string;
    };
  };
}

function proposalSourceExpectation(
  proposalId: string,
): ConsoleSourceAuthorityExpectation {
  const numericId = proposalId.match(/^idea-([1-9][0-9]*)$/)?.[1];
  return {
    authority: "operator-orchestration-service",
    recordRef: numericId
      ? `openproject://work_packages/${numericId}`
      : `proposal://${proposalId}`,
    sourceOwner: "workspace-proposals",
  };
}

export class ProposalUnchanged extends Error {}

async function proposalOosRequest(
  config: ProposalOosConfig,
  path: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
  sourceExpectation?: ConsoleSourceAuthorityExpectation,
) {
  const signal = AbortSignal.timeout(path.startsWith("/v1/proposals/overview?") ? 75_000 : proposalOosTimeoutMs);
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
      signal,
    });
  } catch (error) {
    if (error instanceof ProposalUnchanged) throw error;
    throw new ProposalOosError(
      error instanceof Error ? error.message : "OOS request failed.",
      "proposal_oos_unavailable",
      502,
    );
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = isRecord(body) && typeof body.error === "string" ? body.error : response.statusText;
    const gateMessages: Record<string, string> = {
      proposal_repository_onboarding_required: "Complete repository onboarding in Workspace Registry before using this repository. Current readiness could not be confirmed.",
      proposal_repository_readiness_unavailable: "Current repository readiness is unavailable. Project use remains blocked; restore the connection and retry.",
      proposal_repository_route_unavailable: "This Prototype Studio route requires verified public source. Private work can use the private-capable Delivery route. Workspace onboarding does not authorize public publication.",
    };
    const code = isRecord(body) && typeof body.code === "string" ? body.code : isRecord(body) && typeof body.error === "string" && /^[a-z][a-z0-9_]{0,127}$/.test(body.error) ? body.error : "proposal_oos_rejected";
    const readable = isRecord(body) && typeof body.message === "string" ? body.message : error;
    throw new ProposalOosError(gateMessages[code] ?? (readable || "OOS rejected the Proposal request."), code, response.status);
  }
  if (!sourceExpectation) return body;
  try {
    return acceptCurrentConsoleSourceProjection(body, sourceExpectation);
  } catch (error) {
    if (error instanceof ConsoleSourceAuthorityError) {
      throw new ProposalOosError(error.message, error.code, 502);
    }
    throw error;
  }
}


function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
