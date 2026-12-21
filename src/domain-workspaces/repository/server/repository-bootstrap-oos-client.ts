import { createHash } from "node:crypto";
import { resolveConsoleOosOperatorConfiguration, type ConsoleOosOperatorConfiguration } from "../../../console-integration/configuration/console-runtime-configuration.ts";
import { consoleMutationAttributionHeaders } from "../../../console-integration/identity/server/console-session-authorization.ts";
import { acceptCurrentConsoleSourceProjection, consoleSourceProjectionHeaders } from "../../../console-integration/source-authority/console-source-authority.ts";
import { bootstrapClosed as closed, bootstrapDigest, bootstrapId, bootstrapObject as object, bootstrapOwner, bootstrapTime, ownerBootstrapFiles, ownerBootstrapRevocationPending, projectOwnerBootstrap, type OwnerBootstrapSummary } from "../live-runtime/repository-bootstrap-contract.ts";

type Options = { config?: ConsoleOosOperatorConfiguration; fetchImpl?: typeof fetch; now?: () => Date };
const ownerVerificationFiles = ["contracts/delivery-art-work-session/evidence-profile.json", "contracts/delivery-art-work-session/evidence-profile.schema.json", "contracts/delivery-art-work-session/source-bootstrap.json", "scripts/validate_owner.py"];
const base = "/v1/repository-owner-bootstrap", requestPath = (id: string) => `${base}/requests/${encodeURIComponent(bootstrapId(id))}`;
const setupBlockerMessages: Record<string, string> = {
  repository_owner_bootstrap_plan_stale: "The saved plan changed. Keep your edits for reference or reload the current plan before reviewing again.",
  repository_owner_bootstrap_preparation_stale: "The repository changed after review. Reload the current plan and review your changes again.",
  repository_owner_bootstrap_plan_size: "The combined checks are too long to save. Shorten the plan before reviewing.",
  repository_owner_bootstrap_owner_controls_required: "Complete repository setup before approving activation. If the controls already exist, verify the checkout in Repository setup.",
  repository_owner_bootstrap_owner_controls_changed: "The source controls changed after setup was verified. Review the repository setup again before approving activation.",
  repository_owner_bootstrap_owner_readiness_unproven: "The saved setup has no verified checkout or merged source result. Review the original setup request.",
  repository_owner_bootstrap_setup_source_changed: "The registration or repository connection changed during review. Open the current onboarding record and review setup again.",
  repository_owner_bootstrap_setup_controls_unavailable: "Source controls could not be verified on the current default branch. Check the GitHub connection and review source controls again.",
  repository_private_source_unavailable: "Couldn’t check files in this private repository. Check the GitHub source connection and try again.",
  instance_records_source_identity_changed: "The repository connection differs from the workspace registration. Reopen onboarding and check the recorded repository.",
};
export class RepositoryBootstrapOosError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryAt: string | null;
  constructor(code: string, status = 502, retryAt: string | null = null) {
    super((Object.hasOwn(setupBlockerMessages, code) ? setupBlockerMessages[code] : undefined) ??
      (code === "repository_owner_bootstrap_provider_throttled" ? "GitHub temporarily limited repository reads."
      : code === "github_source_connection_required" ? "Allow the GitHub source connection to access this repository, then retry the same request."
      : code === "repository_owner_bootstrap_not_found" ? "No saved request was found for the current operator."
      : code === ownerBootstrapRevocationPending ? "Closure of temporary source access could not be confirmed. Check the original request before continuing."
      : code === "record_authority_unavailable"
        ? "Couldn’t verify the current workspace registration. Refresh it in Workspace Registry before retrying this request."
        : "Couldn’t verify repository setup. Check its workspace registration and GitHub connection before retrying."));
    this.code = code;
    this.status = status;
    this.retryAt = retryAt;
  }
}
export const bootstrapCanonicalDigest = (value: unknown): string => `sha256:${createHash("sha256").update(canonical(value)).digest("hex")}`;
export async function checkRepositoryOwnerControls(value: unknown, options: Options = {}) {
  const selection = closed(value, ["ownerRepo", "custodyRequestId"]);
  const owner = bootstrapOwner(selection.ownerRepo), custody = bootstrapId(selection.custodyRequestId);
  if (!custody.startsWith("repository-custody-request:")) throw new Error("Select the exact repository connection.");
  const result = closed(await request(`${base}/controls-readiness`, {
    owner_repo: owner, custody_request_id: custody,
  }, options), ["schema_version", "owner_repo", "custody_request_id", "ready"]);
  if (result.schema_version !== 1 || result.owner_repo !== owner || result.custody_request_id !== custody || result.ready !== true) {
    throw new RepositoryBootstrapOosError("repository_owner_controls_result_mismatch");
  }
  return { ready: true };
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(",")}}`;
  return JSON.stringify(value);
}
function preparationInput(value: unknown, config: ConsoleOosOperatorConfiguration) {
  const raw = object(value), operation = raw.operation ?? "bootstrap";
  if (!["bootstrap", "configure-verification"].includes(String(operation))) throw new Error("Unknown owner setup operation.");
  const intent = closed(value, ["ownerRepo", "custodyRequestId", "evidenceProfile", "applicationMarkers", "withCi", "nonce", ...(Object.hasOwn(raw, "operation") ? ["operation"] : []),
    ...(operation === "configure-verification" && raw.evidenceProfile !== null ? ["expectedProfileDigest"] : [])]);
  const owner = bootstrapOwner(intent.ownerRepo); bootstrapId(intent.custodyRequestId); bootstrapId(intent.nonce);
  if (operation === "configure-verification" && (Buffer.byteLength(JSON.stringify(intent)) > 60_000 ||
      Buffer.byteLength(JSON.stringify(intent.evidenceProfile, null, 2)) + 1 > 65_536)) {
    throw new RepositoryBootstrapOosError("repository_owner_bootstrap_plan_size", 413);
  }
  if (typeof intent.withCi !== "boolean" || !Array.isArray(intent.applicationMarkers) || intent.applicationMarkers.length > 48 || JSON.stringify(intent).length > 60_000) throw new Error("Select bounded actual project validation and source markers.");
  const profile = intent.evidenceProfile === null ? null : object(intent.evidenceProfile);
  if (profile && profile.owner_repo !== owner) throw new Error("The selected evidence profile belongs to another owner.");
  return { ...(operation === "configure-verification" && profile ? { expected_profile_digest: bootstrapDigest(intent.expectedProfileDigest) } : {}),
    ...(operation === "configure-verification" ? { operation } : {}), owner_repo: owner, custody_request_id: intent.custodyRequestId, evidence_profile: profile, application_markers: intent.applicationMarkers,
    with_ci: intent.withCi, decision_ref: `console-bootstrap:${bootstrapCanonicalDigest({ operator: config.operatorId, intent }).slice(7, 55)}` };
}
function knownFields(value: unknown, fields: string[]) {
  const item = object(value);
  if (Object.keys(item).some(key => !fields.includes(key))) throw new Error("Owner evidence contains unauthorized fields.");
  return item;
}
export async function prepareRepositoryBootstrap(value: unknown, options: Options = {}) {
  const config = options.config ?? resolveConsoleOosOperatorConfiguration(), input = preparationInput(value, config);
  const result = object(await request(`${base}/preparations`, input, { ...options, config }));
  knownFields(result, ["operation", "schema_version", "workflow_id", "caller_id", "operator_id", "decision_ref", "custody_request_id", "custody_receipt_digest", "owner_authority", "plan", "existing_owner_controls", "next_action", "authorization", "credential_issued", "read_authorization", "checkout_created", "canonical_mutation", "runtime_activation", "preparation_digest"]);
  const { preparation_digest: claimed, ...body } = result;
  if (result.schema_version !== 1 || result.workflow_id !== "repository-owner-bootstrap-preparation" || result.caller_id !== config.callerId || result.operator_id !== config.operatorId ||
      (result.operation ?? "bootstrap") !== (input.operation ?? "bootstrap") || result.custody_request_id !== input.custody_request_id || result.decision_ref !== input.decision_ref || result.authorization !== "preparation-only" ||
      ["checkout_created", "canonical_mutation", "runtime_activation"].some(key => result[key] !== false) || bootstrapCanonicalDigest(body) !== bootstrapDigest(claimed)) throw new Error("Owner preparation does not bind its exact server-derived intent.");
  const authority = object(result.owner_authority);
  knownFields(authority, ["inventory_entry_ref", "verification_setup_eligible", "canonical_authority", "record_ref", "policy_ref", "owner_repo", "intake_entry_ref", "provider_repository", "classification", "inventory_posture", "custody_receipt_digest", "source_bootstrap_eligible", "ordinary_source_eligible", "model_writes_allowed", "canonical_mutation", "runtime_activation"]);
  if (result.credential_issued === true) {
    const access = closed(result.read_authorization, ["scope", "credential_revoked"]);
    if (access.scope !== "trusted-owner-controls" || access.credential_revoked !== true) {
      throw new Error("Owner preparation requires a revoked read credential for the trusted controls.");
    }
  } else if (result.credential_issued !== false || result.read_authorization !== undefined) {
    throw new Error("Owner preparation reports inconsistent read-credential evidence.");
  }
  if (authority.canonical_authority !== undefined) {
    const native = closed(authority.canonical_authority, ["kind", "instance_id", "record_id"]);
    const reference = closed(authority.record_ref, ["version", "digest"]), policy = closed(authority.policy_ref, ["repo", "revision", "contract_digest"]);
    const entry = object(authority.inventory_entry_ref ?? authority.intake_entry_ref);
    if (native.kind !== "internal-instance-record" || typeof native.instance_id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(native.instance_id) ||
        native.record_id !== `repo:${input.owner_repo}` || !Number.isSafeInteger(reference.version) || Number(reference.version) < 1 ||
        reference.version !== entry.version || reference.digest !== entry.digest || policy.repo !== "workspace-governance" || !/^[0-9a-f]{40}$/.test(String(policy.revision)) ||
        result.credential_issued !== true) throw new Error("Private inspection must bind the current internal owner and its revoked read credential.");
    bootstrapDigest(reference.digest); bootstrapDigest(policy.contract_digest);
  } else if (authority.record_ref !== undefined || authority.policy_ref !== undefined) {
    throw new Error("A Git-backed owner cannot claim an internal record reference.");
  }
  if (authority.intake_entry_ref) knownFields(authority.intake_entry_ref, ["id", "version", "digest"]);
  if (authority.provider_repository) knownFields(authority.provider_repository, ["provider", "provider_repository_id", "full_name"]);
  const active = input.operation === "configure-verification";
  if (authority.owner_repo !== input.owner_repo || ["model_writes_allowed", "canonical_mutation", "runtime_activation"].some(key => authority[key] !== false)) throw new Error("Owner setup authority changed.");
  if (active) {
    if (authority.classification !== "active" || authority.inventory_posture !== "active" || authority.source_bootstrap_eligible !== false || authority.ordinary_source_eligible !== true || authority.verification_setup_eligible !== true || authority.intake_entry_ref !== null) throw new Error("Verification setup needs current active source-only authority.");
    const ref = closed(authority.inventory_entry_ref, ["id", "version", "digest"]);
    if (ref.id !== `repo:${input.owner_repo}` || !Number.isSafeInteger(ref.version) || Number(ref.version) < 1) throw new Error("Verification setup owner version is invalid.");
    bootstrapDigest(ref.digest);
  } else if (!["proposed", "admitted"].includes(String(authority.classification)) || authority.inventory_posture !== null || authority.source_bootstrap_eligible !== true || authority.ordinary_source_eligible !== false || authority.inventory_entry_ref !== undefined) throw new Error("Owner setup requires pre-Inventory source-only authority.");
  if (result.plan !== null) {
    const plan = object(result.plan), { plan_digest: claimedPlan, ...planBody } = plan;
    knownFields(plan, ["operation", "inventory_entry_ref", "schema_version", "workflow_id", "owner_repo", "provider_repository", "intake_entry_ref", "fetched_base", "template", "evidence_profile_digest", "application_markers", "ci_selected", "requires_workflow_permission", "source_change_required", "files", "model_invoked", "app_import", "canonical_mutation", "runtime_activation", "plan_digest"]);
    if (plan.provider_repository) knownFields(plan.provider_repository, ["provider", "provider_repository_id", "full_name"]);
    if (plan.intake_entry_ref) knownFields(plan.intake_entry_ref, ["id", "version", "digest"]);
    if (plan.template) knownFields(plan.template, ["id", "owner_repo", "digest"]);
    if (plan.owner_repo !== input.owner_repo || plan.ci_selected !== input.with_ci || bootstrapCanonicalDigest(planBody) !== bootstrapDigest(claimedPlan) ||
        ["model_invoked", "app_import", "canonical_mutation", "runtime_activation"].some(key => plan[key] !== false) || !Array.isArray(plan.files) || plan.files.length < (active ? 3 : ownerBootstrapFiles.length - 1) || plan.files.length > ownerBootstrapFiles.length) throw new Error("Trusted owner plan scope is invalid.");
    if (active && (input.evidence_profile === null || bootstrapCanonicalDigest(input.evidence_profile) !== plan.evidence_profile_digest)) {
      throw new Error("Review returned a different verification plan.");
    }
    const paths = new Set<string>();
    for (const value of plan.files) {
      const file = closed(value, ["path", "action", "mode", "content", "expected_digest", "content_digest"]);
      if (typeof file.path !== "string" || !ownerBootstrapFiles.includes(file.path) || paths.has(file.path) || file.mode !== "100644" || !["create", "replace", "unchanged"].includes(String(file.action)) ||
          (file.action === "replace" && ((active ? !ownerVerificationFiles.includes(file.path) : file.path !== "AGENTS.md") || !bootstrapDigest(file.expected_digest))) ||
          typeof file.content !== "string" || Buffer.byteLength(file.content) > 65_536 || `sha256:${createHash("sha256").update(file.content).digest("hex")}` !== bootstrapDigest(file.content_digest)) throw new Error("Owner plan escapes trusted finite regular files.");
      paths.add(file.path);
    }
    if (active && ((plan.operation !== "configure-verification") || bootstrapCanonicalDigest(plan.inventory_entry_ref) !== bootstrapCanonicalDigest(authority.inventory_entry_ref) || plan.intake_entry_ref !== null || plan.requires_workflow_permission !== false || plan.ci_selected !== false || plan.files.some(value => { const f = object(value); return f.action !== "unchanged" && !ownerVerificationFiles.includes(String(f.path)); }))) throw new Error("Active verification exceeds its finite authority.");
    const expected = ownerBootstrapFiles.filter(path => input.with_ci || path !== ".github/workflows/validate.yaml").sort();
    if (!active && [...paths].sort().join("\0") !== expected.join("\0")) throw new Error("Inspect the complete finite owner-control plan.");
  } else {
    const existing = knownFields(result.existing_owner_controls, ["status", "owner_repo", "fetched_base", "evidence_profile", "evidence_profile_digest", "source_change_required", "ci_present", "app_acceptance", "inventory_admission", "runtime_activation"]);
    if (existing.owner_repo !== input.owner_repo) throw new Error("Existing owner controls do not match this repository.");
    const profile = knownFields(existing.evidence_profile, ["schema_version", "profile_id", "owner_repo", "commands", "application_verification"]);
    if (!Array.isArray(profile.commands) || Buffer.byteLength(JSON.stringify(profile)) > 65_536 || profile.owner_repo !== input.owner_repo ||
        (active && bootstrapDigest(existing.evidence_profile_digest) !== bootstrapCanonicalDigest(profile))) {
      throw new Error("The repository or revision of this plan could not be verified.");
    }
    for (const check of profile.commands) knownFields(check, ["id", "kind", "name", "executable", "args", "fidelity", "conformance_binding", "timeout_seconds", "conformance_case_ids", "scope"]);
  }
  return result;
}
export async function listRepositoryBootstraps(owner: string, options: Options & {cursor?:string|null} = {}) {
  bootstrapOwner(owner);
  const query=new URLSearchParams({owner_repo:owner,limit:"25",view:"register"});if(options.cursor)query.set("cursor",options.cursor);
  let raw:Record<string,unknown>;
  try {raw=object(await request(`${base}/requests?${query}`,undefined,options,`oos://repository-owner-bootstrap/${owner}`));}
  catch(error){
    if(options.cursor || !(error instanceof RepositoryBootstrapOosError) || error.status!==400 || error.code!=="repository_owner_bootstrap_query_invalid")throw error;
    query.delete("view");raw=object(await request(`${base}/requests?${query}`,undefined,options,`oos://repository-owner-bootstrap/${owner}`));
  }
  const paged=Object.hasOwn(raw,"next_cursor");
  const value = closed(raw, ["schema_version", "workflow_id", "owner_repo", "pending_request", "records", ...(paged?["next_cursor"]:[])]);
  if(paged&&value.next_cursor!==null&&(typeof value.next_cursor!=="string"||!/^[A-Za-z0-9_-]{1,2048}$/.test(value.next_cursor)))throw new Error("Retained setup continuation is invalid.");
  if (value.schema_version !== 1 || value.workflow_id !== "repository-owner-bootstrap-list" || value.owner_repo !== owner || !Array.isArray(value.records) || value.records.length > 100) throw new Error("Retained owner setup list is invalid.");
  const project = (item: unknown) => { const record = projectOwnerBootstrap(item); if (record.ownerRepo !== owner) throw new Error("Owner setup list includes another repository."); return record; };
  return { records: value.records.map(project), pendingRequest: value.pending_request === null ? null : project(value.pending_request),nextCursor:paged?value.next_cursor as string|null:null,historyPagingAvailable:paged };
}
export async function readRepositoryBootstrap(id: string, options: Options = {}) {
  const raw = object(await request(requestPath(id), undefined, options, `oos://repository-owner-bootstrap/requests/${id}`));
  const result = projectOwnerBootstrap(raw);
  if (result.requestId !== id) throw new Error("Owner setup returned another request.");
  for (const value of [...Object.values(object(raw.source_delivery)), ...(raw.existing_checkout ? [raw.existing_checkout] : []), ...(raw.cancellation ? [raw.cancellation] : [])]) {
    const control = object(value);
    if (bootstrapCanonicalDigest(control.command) !== bootstrapDigest(control.command_digest)) throw new Error("Retained source command digest changed.");
  }
  const completion = ownerCompletion(raw, result);
  return completion ? { ...result, completion } : result;
}

function ownerCompletion(raw: Record<string, unknown>, result: OwnerBootstrapSummary): OwnerBootstrapSummary["completion"] {
  if (result.state !== "succeeded" || !raw.binding) return undefined;
  const binding = object(raw.binding);
  const delivery = raw.source_delivery ? object(raw.source_delivery) : {};
  const close = delivery.close;
  const cleanup = close ? object(close).cleanup : null;
  const checkout = raw.existing_checkout ? object(raw.existing_checkout) : null;
  const receipt = result.sessionId && cleanup ? object(cleanup).readback : checkout?.receipt;
  if (!receipt || typeof receipt !== "object") return undefined;
  const {receipt_digest, ...facts} = object(receipt);
  const revision = facts.canonical_commit;
  if (typeof receipt_digest !== "string" || bootstrapCanonicalDigest(facts) !== receipt_digest ||
      facts.schema_version !== 1 || facts.owner_repo !== result.ownerRepo || !binding.provider_repository ||
      !facts.provider_repository || bootstrapCanonicalDigest(facts.provider_repository) !== bootstrapCanonicalDigest(binding.provider_repository) ||
      typeof revision !== "string" || !/^[0-9a-f]{40}$/.test(revision) ||
      facts.app_acceptance !== false || facts.inventory_admission !== false || facts.runtime_activation !== false) return undefined;
  if (result.sessionId) {
    const merge = delivery.merge ? object(delivery.merge).pull_request : null;
    const revocation = close ? object(close).revocation : null;
    const published = result.sourceDelivery.publish?.pullRequest;
    if (result.sourceDelivery.close?.state !== "succeeded" || result.sourceDelivery.merge?.state !== "succeeded" || !close || !cleanup || !merge ||
        object(cleanup).complete !== true || object(merge).merge_commit !== revision || object(merge).state !== "merged" ||
        !revocation || object(revocation).state !== "succeeded" || !published || object(merge).url !== published.url || object(merge).head_commit !== published.head_commit ||
        facts.scope !== "trusted-owner-controls-only" || facts.session_id !== result.sessionId) return undefined;
    return {method: "protected-merge", revision, receiptDigest: receipt_digest, temporaryAccessClosed: true};
  }
  if (checkout?.state !== "succeeded" || facts.scope !== "existing-owner-checkout-only" || facts.source_request_id !== result.requestId || facts.source_changed !== false) return undefined;
  const access = facts.read_authorization;
  return {method: "existing-checkout", revision, receiptDigest: receipt_digest,
    temporaryAccessClosed: Boolean(access && object(access).scope === "repository-checkout" && object(access).credential_revoked === true)};
}
export async function createRepositoryBootstrap(value: unknown, options: Options = {}) {
  const intent = closed(value, ["preparationIntent", "expectedPreparationDigest", "requestId", "workflowApproved", "requestedAt"]);
  bootstrapId(intent.requestId); bootstrapTime(intent.requestedAt);
  const config = options.config ?? resolveConsoleOosOperatorConfiguration(), preparation = await prepareRepositoryBootstrap(intent.preparationIntent, { ...options, config });
  if (preparation.operation === "configure-verification" && preparation.preparation_digest !== bootstrapDigest(intent.expectedPreparationDigest)) {
    throw new RepositoryBootstrapOosError("repository_owner_bootstrap_preparation_stale", 409);
  }
  if (preparation.preparation_digest !== bootstrapDigest(intent.expectedPreparationDigest) || typeof intent.workflowApproved !== "boolean") throw new Error("Owner preparation changed after review.");
  const plan = preparation.plan === null ? null : object(preparation.plan), workflowNeeded = plan?.requires_workflow_permission === true;
  if (workflowNeeded !== intent.workflowApproved) throw new Error("Confirm workflow writing separately only when the exact plan creates CI.");
  const body = { schema_version: 1, request_id: intent.requestId, preparation_input: preparationInput(intent.preparationIntent, config), expected_preparation_digest: preparation.preparation_digest,
    workflow_approval_ref: workflowNeeded ? `console-workflow:${bootstrapCanonicalDigest({ operator: config.operatorId, request: intent }).slice(7, 55)}` : null, requested_at: intent.requestedAt };
  const returned = object(await request(`${base}/requests`, body, { ...options, config }));
  if (bootstrapCanonicalDigest(returned.request) !== bootstrapCanonicalDigest(body)) throw new Error("Owner setup did not retain the exact reviewed request.");
  return readRepositoryBootstrap(String(intent.requestId), { ...options, config });
}
export async function readRepositoryBootstrapDraft(id: string, options: Options = {}) {
  const current = await readRepositoryBootstrap(id, options), raw = closed(await request(`${requestPath(id)}/draft`, undefined, options, `oos://repository-owner-bootstrap/requests/${id}/draft`), ["schema_version", "workflow_id", "request_id", "revision", "digest", "change_set"]);
  const change = object(raw.change_set);
  if (raw.schema_version !== 1 || raw.workflow_id !== "repository-owner-bootstrap-draft" || raw.request_id !== id || raw.revision !== current.sourceRevision || raw.digest !== current.draft?.digest || bootstrapCanonicalDigest(change) !== raw.digest || change.session_id !== current.sessionId || !Array.isArray(change.operations) || change.operations.length > ownerBootstrapFiles.length) throw new Error("Owner draft does not bind the actual current request and digest.");
  for (const value of change.operations) { const file = closed(value, ["action", "path", "content", "expected_digest"]);
    if (!["create", "replace"].includes(String(file.action)) || (file.action === "create" ? file.expected_digest !== null : (current.operation === "configure-verification" ? !ownerVerificationFiles.includes(String(file.path)) : file.path !== "AGENTS.md") || !bootstrapDigest(file.expected_digest)) || typeof file.path !== "string" || !(current.operation === "configure-verification" ? ownerVerificationFiles : ownerBootstrapFiles).includes(file.path) || typeof file.content !== "string" || Buffer.byteLength(file.content) > 65_536) throw new Error("Owner draft escapes trusted control scope."); }
  return raw;
}
export async function commandRepositoryBootstrap(id: string, value: unknown, options: Options = {}) {
  const intent = closed(value, ["action", "expectedRevision", "commandId", "requestedAt", "sourceIntentRef", "acceptedDigest", "reason"]);
  const actions = ["session", "existing-checkout", "cancel-unapplied", "accept", "recover", "publish", "review", "merge", "close"];
  if (!actions.includes(String(intent.action))) throw new Error("Select one bounded owner setup action.");
  bootstrapId(intent.commandId); bootstrapTime(intent.requestedAt); bootstrapTime(intent.expectedRevision);
  const current = await readRepositoryBootstrap(id, options), action = String(intent.action);
  if (["succeeded", "cancelled"].includes(current.state)) return current;
  const original = action === "existing-checkout" ? current.existingCheckout : action === "cancel-unapplied" ? current.cancellation : current.sourceDelivery[action];
  if (original?.state === "succeeded") return current;
  const revision = ["existing-checkout", "cancel-unapplied", "session"].includes(action) ? current.revision : current.sourceRevision;
  if (!original && intent.expectedRevision !== revision) throw new Error("Owner setup changed after review; refresh the original request.");
  const command = { schema_version: 1, command_id: `console-owner:${bootstrapCanonicalDigest({ request: id, nonce: intent.commandId }).slice(7, 55)}`, expected_revision: revision, requested_at: intent.requestedAt };
  const source = () => { const ref = bootstrapId(intent.sourceIntentRef); if (!ref.startsWith("source-intent:")) throw new Error("Explicit exact source approval required."); return ref; };
  let body: unknown;
  if (action === "session") body = { schema_version: 1, command_id: command.command_id, requested_at: command.requested_at, source_intent_ref: source() };
  else if (action === "existing-checkout") body = original?.command ?? command;
  else if (action === "cancel-unapplied") {
    if (!original && (typeof intent.reason !== "string" || intent.reason.trim().length < 20 || intent.reason.length > 4096)) throw new Error("Provide an explicit bounded cancellation reason.");
    body = original?.command ?? { ...command, reason: intent.reason };
  } else if (action === "accept") {
    const draft = await readRepositoryBootstrapDraft(id, options);
    if (draft.digest !== bootstrapDigest(intent.acceptedDigest) || draft.revision !== intent.expectedRevision) throw new Error("Inspect the exact current trusted draft before acceptance.");
    body = { command: { ...command, accepted_change_set_digest: draft.digest }, source_intent_ref: source() };
  } else if (action === "recover") body = { command, source_intent_ref: source() };
  else {
    const pr = current.sourceDelivery.publish?.pullRequest;
    if (action !== "publish" && !pr) throw new Error("The exact retained owner PR is required before review or merge.");
    body = { command: original?.command ?? { ...command, expected_pull_request: action === "publish" ? null : pr }, ...(action === "publish" ? { source_intent_ref: source() } : {}) };
  }
  try {
    await request(`${requestPath(id)}/${action}`, body, options);
  } catch (error) {
    if (action !== "close" || !(error instanceof RepositoryBootstrapOosError) || error.code !== ownerBootstrapRevocationPending) throw error;
    const result = await readRepositoryBootstrap(id, options);
    if (result.temporaryAccessClosing || result.completion) return result;
    throw error;
  }
  return readRepositoryBootstrap(id, options);
}
async function knownOwnerFailure(response: Response, closing: boolean): Promise<{code:string;retryAt?:string} | null> {
  const reader = response.body?.getReader(); if (!reader) return null;
  const chunks: Uint8Array[] = []; let length = 0;
  try {
    while (true) { const { done, value } = await reader.read(); if (done) break; length += value.length;
      if (length > 4096) { await reader.cancel(); return null; } chunks.push(value); }
    const payload: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const value = object(payload);
    const code = value.error;
    if (code === "repository_owner_bootstrap_provider_throttled" && response.status === 429) {
      const retryAt = value.details && typeof value.details === "object" ? object(value.details).retry_at : null;
      return typeof retryAt === "string" && Number.isFinite(Date.parse(retryAt)) &&
        new Date(retryAt).toISOString() === retryAt ? { code, retryAt } : { code };
    }
    if (code === "github_source_connection_required" && response.status === 403) return { code };
    if (code === "repository_owner_bootstrap_not_found" && response.status === 404) return { code };
    if (closing && code === ownerBootstrapRevocationPending && response.status === 409) return { code };
    return typeof code === "string" && (Object.hasOwn(setupBlockerMessages, code) || code === "record_authority_unavailable" ||
      code === "repository_owner_bootstrap_query_invalid") ? { code } : null;
  } catch { return null; }
  finally { reader.releaseLock(); }
}
async function request(path: string, body: unknown, options: Options, recordRef?: string) {
  const config = options.config ?? resolveConsoleOosOperatorConfiguration();
  let response: Response;
  try { response = await (options.fetchImpl ?? fetch)(`${config.baseUrl}${path}`, {
    method: body === undefined ? "GET" : "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(body === undefined ? 12000 : 120000),
    headers: { ...(recordRef ? consoleSourceProjectionHeaders() : { Accept: "application/json" }), ...consoleMutationAttributionHeaders(), "Content-Type": "application/json",
      "x-oos-caller-id": config.callerId, "x-oos-caller-secret": config.callerSecret, "x-oos-operator-id": config.operatorId },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }); } catch { throw new RepositoryBootstrapOosError("repository_bootstrap_owner_unavailable"); }
  if (!response.ok) {
    const failure = await knownOwnerFailure(response, path.endsWith("/close"));
    throw new RepositoryBootstrapOosError(failure?.code ?? "repository_bootstrap_owner_rejected", response.status, failure?.retryAt);
  }
  const reader = response.body?.getReader(); if (!reader) throw new RepositoryBootstrapOosError("repository_bootstrap_response_empty");
  const chunks: Uint8Array[] = []; let length = 0;
  try { while (true) { const { done, value } = await reader.read(); if (done) break; length += value.length;
    if (length > 1_048_576) { await reader.cancel(); throw new RepositoryBootstrapOosError("repository_bootstrap_response_large"); } chunks.push(value); } }
  finally { reader.releaseLock(); }
  const payload: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  return recordRef ? acceptCurrentConsoleSourceProjection(payload, { authority: "operator-orchestration-service", sourceOwner: "operator-orchestration-service", recordRef }) : payload;
}
