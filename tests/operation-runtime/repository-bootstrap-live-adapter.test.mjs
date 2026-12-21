import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { assertCanonicalSourceRequest, canonicalSourceResponse } from "../support/console-source-projection.mjs";
import { bootstrapCanonicalDigest as digest, prepareRepositoryBootstrap, listRepositoryBootstraps, readRepositoryBootstrap,
  readRepositoryBootstrapDraft, commandRepositoryBootstrap } from "../../src/domain-workspaces/repository/server/repository-bootstrap-oos-client.ts";
import { ownerBootstrapFiles } from "../../src/domain-workspaces/repository/live-runtime/repository-bootstrap-contract.ts";
const time = "2026-10-19T01:00:00.000Z", later = "2026-10-19T01:01:00.000Z", id = "bootstrap-request:fixture", owner = "example-owner";
const config = { baseUrl: "http://127.0.0.1:8080", callerId: "governance-operations-console", callerSecret: "test-server-only-secret", operatorId: "operator:owner" };
const testProfile = { schema_version: 1, owner_repo: owner, profile_id: "owner-source-controls",
  application_verification: {mode:"unconfigured",manual_checks:[]}, commands:Array.from({length:33},(_,i)=>({
    id:"control-"+i,kind:"validations",name:"Source diff",executable:"git",args:["diff","--check"],
    fidelity:"real-git",conformance_binding:"none",scope:"source-controls",timeout_seconds:120,
  })) };
const source = "source-intent:fixture", recordRef = `oos://repository-owner-bootstrap/requests/${id}`;
function raw() { return { schema_version: 1, workflow_id: "repository-owner-bootstrap", request_id: id, owner_repo: owner, state: "source-work", revision: later,
  created_at: time, updated_at: later, session_id: "repository-bootstrap-session:fixture", source_intent_ref: source, source_start_digest: digest("start"),
  next_action: { code: "owner-bootstrap-draft-acceptance-required", authority: "operator-orchestration-service" }, source_delivery: {},
  draft: { state: "draft-ready", digest: digest(change()), revision: time }, app_acceptance: false, inventory_admission: false, runtime_activation: false,
  private_fixture_diagnostic: "not-projected" }; }
function change() { return { schema_version: 1, session_id: "repository-bootstrap-session:fixture", operations: [{ action: "create", path: "AGENTS.md", content: "# Inert fixture controls\n", expected_digest: null }] }; }
function intent(action, extra = {}) { return { action, expectedRevision: time, commandId: "browser:fixture", requestedAt: later, sourceIntentRef: source, acceptedDigest: null, reason: null, ...extra }; }
const response = (value, suffix = "") => canonicalSourceResponse(value, { recordRef: `${recordRef}${suffix}`, sourceOwner: "operator-orchestration-service" });

test("repository bootstrap GET requires negotiated current authority and curates source metadata", async () => {
  const result = await readRepositoryBootstrap(id, { config, fetchImpl: async (url, init) => {
    assert.equal(String(url).endsWith(encodeURIComponent(id)), true); assertCanonicalSourceRequest(init);
    assert.equal(init.redirect, "error"); assert.equal(init.headers["x-oos-operator-id"], config.operatorId); return response(raw());
  } });
  assert.equal(result.sourceRevision, time); assert.equal(result.revision, later);
  assert.doesNotMatch(JSON.stringify(result), /not-projected|test-server-only-secret/);
  await assert.rejects(readRepositoryBootstrap(id, { config, fetchImpl: async () => Response.json(raw()) }), { code: "source_authority_invalid" });
  await assert.rejects(readRepositoryBootstrap(id, { config, fetchImpl: async () => response({ ...raw(), app_acceptance: true }) }), /Owner controls are not/);
  await assert.rejects(readRepositoryBootstrap(id, { config, fetchImpl: async () => canonicalSourceResponse(raw(), { recordRef, sourceOwner: "fixture" }) }), { code: "source_authority_conflict" });
});
test("cold list keeps the actual off-page pending request without source bodies", async () => {
  const body = { schema_version: 1, workflow_id: "repository-owner-bootstrap-list", owner_repo: owner, pending_request: raw(), records: [] };
  const result = await listRepositoryBootstraps(owner, { config, fetchImpl: async () => canonicalSourceResponse(body, { recordRef: `oos://repository-owner-bootstrap/${owner}`, sourceOwner: "operator-orchestration-service" }) });
  assert.equal(result.pendingRequest.requestId, id); assert.equal(result.records.length, 0);
});
test("only the authenticated owner's exact absent result preserves the retryable absence code", async () => {
  await assert.rejects(readRepositoryBootstrap(id, { config, fetchImpl: async (url, init) => {
    assert.match(String(url), /\/requests\/bootstrap-request%3Afixture$/);
    assert.equal(init.headers["x-oos-operator-id"], config.operatorId);
    return Response.json({ error: "repository_owner_bootstrap_not_found" }, { status: 404 });
  }}), error => error.status === 404 && error.code === "repository_owner_bootstrap_not_found");
  await assert.rejects(readRepositoryBootstrap(id, { config, fetchImpl: async () =>
    Response.json({ error: "repository_owner_bootstrap_not_found" }, { status: 403 }) }),
    error => error.status === 403 && error.code === "repository_bootstrap_owner_rejected");
});
test("completion evidence requires the exact merged source, cleanup and confirmed source access closure", async () => {
  const body = raw();
  body.state = "succeeded";
  const provider = {provider:"github",provider_repository_id:"12345",full_name:`example/${owner}`};
  body.binding = {operator_secret:"not-projected", provider_repository:provider};
  const revision = "a".repeat(40);
  const pr = {url:`https://github.com/example/${owner}/pull/7`,head_commit:"b".repeat(40),merge_commit:revision,state:"merged"};
  const receipt = {schema_version:1,scope:"trusted-owner-controls-only",owner_repo:owner,session_id:body.session_id,
    provider_repository:provider,canonical_commit:revision,app_acceptance:false,inventory_admission:false,runtime_activation:false};
  const verified = {...receipt,receipt_digest:digest(receipt)};
  const delivery = (action, expected) => {
    const command = {schema_version:1,command_id:`console-owner:${action}`,expected_revision:time,requested_at:later,expected_pull_request:expected};
    return {state:"succeeded",command_id:command.command_id,command,command_digest:digest(command),pull_request:pr};
  };
  const expected = {url:pr.url,head_commit:pr.head_commit};
  body.source_delivery = {publish:delivery("publish",null),merge:delivery("merge",expected),close:{...delivery("close",expected),
    revocation:{state:"succeeded"},cleanup:{complete:true,readback:verified}}};
  const read = () => readRepositoryBootstrap(id,{config,fetchImpl:async()=>response(body)});
  const result = await read();
  assert.deepEqual(result.completion,{method:"protected-merge",revision,receiptDigest:verified.receipt_digest,temporaryAccessClosed:true});
  assert.doesNotMatch(JSON.stringify(result), /operator_secret|provider_repository_id/);
  body.source_delivery.close.revocation.state = "unknown";
  assert.equal((await read()).completion, undefined);
  body.source_delivery.close.revocation.state = "succeeded";
  body.source_delivery.merge.pull_request = {...pr,merge_commit:"c".repeat(40)};
  assert.equal((await read()).completion, undefined);
});
test("finish reads the original request and continues its retained close after Platform queues revocation", async () => {
  const body = raw();
  const pr = { url: `https://github.com/example/${owner}/pull/7`, head_commit: "b".repeat(40) };
  const control = (action, expected) => {
    const command = { schema_version: 1, command_id: `owner:${action}`, expected_revision: time, requested_at: later, expected_pull_request: expected };
    return { state: "succeeded", command_id: command.command_id, command, command_digest: digest(command), pull_request: pr };
  };
  body.next_action.code = "owner-bootstrap-close-required";
  body.source_delivery = { publish: control("publish", null), merge: control("merge", pr) };
  const code = "repository_owner_bootstrap_revocation_pending";
  const calls = [], commands = [];
  const options = { config, fetchImpl: async (_url, init) => {
    calls.push(init.method);
    if (init.method === "GET") return response(body);
    const { command } = JSON.parse(init.body);
    commands.push(command);
    if (commands.length === 1) {
      body.source_delivery.close = { state: "unknown", command_id: command.command_id, command,
        command_digest: digest(command), revocation: { state: "queued" }, failure: { code, message: "broker-only detail" } };
      return Response.json({ error: code }, { status: 409 });
    }
    if (body.source_delivery.close.revocation.state === "failed") return Response.json({ error: code }, { status: 409 });
    body.state = "succeeded";
    body.next_action.code = "owner-bootstrap-complete-application-unproven";
    body.source_delivery.close.state = "succeeded";
    return Response.json({});
  } };
  const pending = await commandRepositoryBootstrap(id, intent("close"), options);
  assert.deepEqual(calls, ["GET", "POST", "GET"]);
  assert.equal(pending.temporaryAccessClosing, true);
  assert.equal(pending.completion, undefined);
  assert.doesNotMatch(JSON.stringify(pending), /broker-only detail/);
  body.source_delivery.close.revocation.state = "failed";
  await assert.rejects(commandRepositoryBootstrap(id, intent("close", { commandId: "browser:retry" }), options),
    error => error.code === code && !error.message.includes("GitHub"));
  body.source_delivery.close.revocation.state = "running";
  const finished = await commandRepositoryBootstrap(id, intent("close", { commandId: "browser:new-attempt" }), options);
  assert.deepEqual(commands, [commands[0], commands[0], commands[0]]);
  assert.equal(finished.state, "succeeded");
  assert.equal(finished.temporaryAccessClosing, undefined);
});
test("trusted draft is bound to exact source and permits only finite creates or digest-bound guidance repair", async () => {
  const body = { schema_version: 1, workflow_id: "repository-owner-bootstrap-draft", request_id: id, revision: time, digest: digest(change()), change_set: change() };
  const options = { config, fetchImpl: async url => {
    const current = raw(); current.draft.digest = body.digest;
    return String(url).endsWith("/draft") ? response(body, "/draft") : response(current);
  } };
  assert.equal((await readRepositoryBootstrapDraft(id, options)).digest, body.digest);
  body.change_set.operations[0].action = "replace";
  body.change_set.operations[0].expected_digest = digest("original guidance");
  body.digest = digest(body.change_set);
  assert.equal((await readRepositoryBootstrapDraft(id, options)).digest, body.digest);
  body.change_set.operations[0].path = "app/main.mjs"; body.digest = digest(body.change_set);
  await assert.rejects(readRepositoryBootstrapDraft(id, options), /Owner draft escapes/);
  body.change_set.operations[0].path = "Makefile"; body.digest = digest(body.change_set);
  await assert.rejects(readRepositoryBootstrapDraft(id, options), /Owner draft escapes/);
});
test("uncertain publication reuses the original retained command across a newer request revision", async () => {
  const value = raw(), original = { schema_version: 1, command_id: "command:original", expected_revision: time, requested_at: time, expected_pull_request: null };
  value.source_delivery.publish = { state: "unknown", command_id: original.command_id, command: original, command_digest: digest(original) };
  let sent;
  await commandRepositoryBootstrap(id, intent("publish", { expectedRevision: later }), { config, fetchImpl: async (_url, init) => {
    if (init.method === "POST") { sent = JSON.parse(init.body); return Response.json({}); } return response(value);
  } });
  assert.deepEqual(sent.command, original); assert.equal(sent.source_intent_ref, source);
});
test("uncertain existing checkout and cancellation use their retained commands rather than a new UI timestamp", async () => {
  for (const action of ["existing-checkout", "cancel-unapplied"]) {
    const value = raw(); value.session_id = null; value.draft = null;
    const original = { schema_version: 1, command_id: "command:original", expected_revision: time, requested_at: time,
      ...(action === "cancel-unapplied" ? { reason: "Withdraw the unchanged original unapplied repository setup." } : {}) };
    value[action === "existing-checkout" ? "existing_checkout" : "cancellation"] = { state: "unknown", command: original, command_digest: digest(original) };
    let sent;
    await commandRepositoryBootstrap(id, intent(action, { expectedRevision: later, reason: "Recover the original cancellation without replacing its bound source." }), { config, fetchImpl: async (_url, init) => {
      if (init.method === "POST") { sent = JSON.parse(init.body); return Response.json({}); } return response(value);
    } });
    assert.deepEqual(sent, original);
  }
});
test("terminal requests and stale reviewed state cannot dispatch replacement source work", async () => {
  for (const state of ["succeeded", "cancelled", "source-work"]) {
    let writes = 0;
    const operation = commandRepositoryBootstrap(id, intent("publish", { expectedRevision: later }), { config, fetchImpl: async (_url, init) => {
      if (init.method === "POST") writes++; return response({ ...raw(), state });
    } });
    if (state === "source-work") await assert.rejects(operation, /changed after review/); else assert.equal((await operation).state, state);
    assert.equal(writes, 0);
  }
});
test("preparation derives operator decision server-side and verifies raw-byte template file digests", async () => {
  const selected = { ownerRepo: owner, custodyRequestId: "custody:fixture", evidenceProfile: { owner_repo: owner }, applicationMarkers: ["app/main.mjs"], withCi: false, nonce: "review:fixture" };
  const prepare = async (url, init) => {
    const input = JSON.parse(init.body); assert.equal(Object.hasOwn(input, "operator_id"), false); assert.match(input.decision_ref, /^console-bootstrap:/);
    const files = ownerBootstrapFiles.filter(path => path !== ".github/workflows/validate.yaml").map(path => ({ path, action: "create", mode: "100644", content: "# inert fixture\n", expected_digest: null, content_digest: `sha256:${createHash("sha256").update("# inert fixture\n").digest("hex")}` }));
    const plan = { owner_repo: owner, ci_selected: false, files, model_invoked: false, app_import: false, canonical_mutation: false, runtime_activation: false };
    const body = { schema_version: 1, workflow_id: "repository-owner-bootstrap-preparation", caller_id: config.callerId, operator_id: config.operatorId,
      custody_request_id: input.custody_request_id, decision_ref: input.decision_ref, authorization: "preparation-only", credential_issued: false, checkout_created: false,
      canonical_mutation: false, runtime_activation: false, owner_authority: { owner_repo: owner, classification: "proposed", inventory_posture: null, source_bootstrap_eligible: true,
        ordinary_source_eligible: false, model_writes_allowed: false, canonical_mutation: false, runtime_activation: false }, plan: { ...plan, plan_digest: digest(plan) } };
    return Response.json({ ...body, preparation_digest: digest(body) });
  };
  assert.equal((await prepareRepositoryBootstrap(selected, { config, fetchImpl: prepare })).plan.files.length, ownerBootstrapFiles.length - 1);
  const withAuthority = classification => async (url, init) => {
    const result = await (await prepare(url, init)).json();
    result.owner_authority.classification = classification;
    const { preparation_digest: ignored, ...body } = result;
    return Response.json({ ...body, preparation_digest: digest(body) });
  };
  assert.equal((await prepareRepositoryBootstrap(selected, { config, fetchImpl: withAuthority("admitted") })).owner_authority.classification, "admitted");
  await assert.rejects(prepareRepositoryBootstrap(selected, { config, fetchImpl: withAuthority("active") }), /pre-Inventory/);
  await assert.rejects(prepareRepositoryBootstrap({ ...selected, operatorId: "attacker" }, { config, fetchImpl: prepare }), /unauthorized fields/);
});
test("provider failures and oversized responses never expose private diagnostics", async () => {
  await assert.rejects(readRepositoryBootstrap(id, { config, fetchImpl: async () => Response.json({ message: "private provider detail" }, { status: 503 }) }), error => !error.message.includes("private provider"));
  await assert.rejects(readRepositoryBootstrap(id, { config, fetchImpl: async () => new Response("x".repeat(1_048_577)) }), error => error.code === "repository_bootstrap_response_large");
});

test("native owner inspection accepts only its exact internal reference and a revoked read credential", async () => {
  const selected = { ownerRepo: owner, custodyRequestId: "custody:fixture", evidenceProfile: null, applicationMarkers: [], withCi: false, nonce: "review:native", operation: "configure-verification" };
  const fetchFor = mutate => async (_url, init) => {
    const input = JSON.parse(init.body), entry = { id: `repo:${owner}`, version: 3, digest: digest("native-record") };
    const body = { schema_version: 1, workflow_id: "repository-owner-bootstrap-preparation", operation: "configure-verification", caller_id: config.callerId, operator_id: config.operatorId,
      decision_ref: input.decision_ref, custody_request_id: input.custody_request_id, custody_receipt_digest: digest("custody"), plan: null,
      owner_authority: { owner_repo: owner, classification: "active", inventory_posture: "active", intake_entry_ref: null, inventory_entry_ref: entry,
        canonical_authority: { kind: "internal-instance-record", instance_id: "synthetic-installation", record_id: entry.id }, record_ref: { version: entry.version, digest: entry.digest },
        policy_ref: { repo: "workspace-governance", revision: "a".repeat(40), contract_digest: digest("native-policy") },
        source_bootstrap_eligible: false, verification_setup_eligible: true, ordinary_source_eligible: true, model_writes_allowed: false, canonical_mutation: false, runtime_activation: false },
      existing_owner_controls: { owner_repo: owner, evidence_profile: testProfile, evidence_profile_digest: digest(testProfile) },
      next_action: "configure-application-verification", authorization: "preparation-only", credential_issued: true,
      read_authorization: { scope: "trusted-owner-controls", credential_revoked: true }, checkout_created: false, canonical_mutation: false, runtime_activation: false };
    mutate?.(body);
    return Response.json({ ...body, preparation_digest: digest(body) });
  };
  const current = await prepareRepositoryBootstrap(selected, { config, fetchImpl: fetchFor() });
  assert.equal(current.existing_owner_controls.evidence_profile.commands.length,33);
  assert.equal(current.credential_issued, true); assert.equal(current.read_authorization.credential_revoked, true);
  assert.equal(current.checkout_created, false); assert.equal(current.canonical_mutation, false);
  for (const [mutate, expectedFailure] of [
    [v => { v.read_authorization.credential_revoked = false; }, /requires a revoked read/],
    [v => { delete v.read_authorization; }, /malformed evidence/],
    [v => { v.credential_issued = false; }, /inconsistent read-credential/],
    [v => { v.owner_authority.record_ref.version++; }, /Private inspection must bind/],
    [v => { v.owner_authority.canonical_authority.record_id = "repo:another-owner"; }, /Private inspection must bind/],
    [v => { v.token = "must-not-return"; }, /unauthorized fields/],
  ]) {
    await assert.rejects(prepareRepositoryBootstrap(selected, { config, fetchImpl: fetchFor(mutate) }), expectedFailure);
  }
});

test("a known record-authority blocker is named safely, while unknown, malformed and oversized owner errors stay opaque", async () => {
  await assert.rejects(readRepositoryBootstrap(id, { config, fetchImpl: async () => Response.json({
    error: "record_authority_unavailable", message: "private backend detail", details: { secret: "must-not-project" },
  }, { status: 409 }) }), error => error.code === "record_authority_unavailable" &&
    /workspace registration.*Workspace Registry/.test(error.message) && !/private|must-not-project/.test(error.message));
  for (const body of ['{"error":"unknown-owner-error","message":"private backend detail"}', 'broken-json',
    JSON.stringify({ error: "record_authority_unavailable", message: "x".repeat(4096) })]) {
    await assert.rejects(readRepositoryBootstrap(id, { config, fetchImpl: async () => new Response(body, { status: 409 }) }),
      error => error.code === "repository_bootstrap_owner_rejected" && !/private|xxx|broken-json/.test(error.message));
  }
  let cancelled = false;
  const stream = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(4097)); }, cancel() { cancelled = true; } });
  await assert.rejects(readRepositoryBootstrap(id, { config, fetchImpl: async () => new Response(stream, { status: 503 }) }),
    error => error.code === "repository_bootstrap_owner_rejected");
  assert.equal(cancelled, true);
});

test("GitHub throttling exposes the typed retry time and no provider detail", async () => {
  const retryAt = "2026-11-22T14:00:00.000Z";
  await assert.rejects(readRepositoryBootstrap(id,{config,fetchImpl:async()=>Response.json({
    error:"repository_owner_bootstrap_provider_throttled",message:"opaque detail",
    details:{retry_at:retryAt},
  },{status:429})}),error=>error.code==="repository_owner_bootstrap_provider_throttled" &&
    error.retryAt===retryAt && /GitHub temporarily limited/.test(error.message) && !error.message.includes("opaque"));
});

test("a missing GitHub source grant gives the setup user an actionable message", async () => {
  await assert.rejects(readRepositoryBootstrap(id, { config, fetchImpl: async () => Response.json({
    error: "github_source_connection_required", message: "opaque provider text",
  }, { status: 403 }) }), error => error.code === "github_source_connection_required" &&
    error.status === 403 && /GitHub source connection to access this repository/.test(error.message) && !error.message.includes("opaque"));
});

test("an active owner reads its current unconfigured plan using Inventory authority without provider writes", async () => {
  const selected = { ownerRepo: owner, custodyRequestId: "custody:fixture", evidenceProfile: null, applicationMarkers: [], withCi: false, nonce: "review:verification", operation: "configure-verification" };
  let readAuthorization;
  const fetchImpl = async (_url, init) => {
    const input = JSON.parse(init.body);
    assert.equal(input.operation, "configure-verification"); assert.equal(input.evidence_profile, null); assert.deepEqual(input.application_markers, []);
    const body = { schema_version: 1, workflow_id: "repository-owner-bootstrap-preparation", operation: "configure-verification", caller_id: config.callerId, operator_id: config.operatorId,
      decision_ref: input.decision_ref, custody_request_id: input.custody_request_id, custody_receipt_digest: digest("custody"), plan: null,
      owner_authority: { owner_repo: owner, classification: "active", inventory_posture: "active", intake_entry_ref: null,
        inventory_entry_ref: { id: `repo:${owner}`, version: 1, digest: digest("inventory") }, source_bootstrap_eligible: false, verification_setup_eligible: true,
        ordinary_source_eligible: true, model_writes_allowed: false, canonical_mutation: false, runtime_activation: false },
      existing_owner_controls: { owner_repo: owner, evidence_profile: testProfile, evidence_profile_digest: digest(testProfile) },
      next_action: "configure-application-verification", authorization: "preparation-only", credential_issued: readAuthorization !== undefined,
      ...(readAuthorization === undefined ? {} : { read_authorization: readAuthorization }),
      checkout_created: false, canonical_mutation: false, runtime_activation: false };
    return Response.json({ ...body, preparation_digest: digest(body) });
  };
  const result = await prepareRepositoryBootstrap(selected, { config, fetchImpl });
  assert.equal(result.plan, null); assert.equal(result.owner_authority.intake_entry_ref, null);
  readAuthorization = { scope: "trusted-owner-controls", credential_revoked: true };
  const authenticated = await prepareRepositoryBootstrap(selected, { config, fetchImpl });
  assert.equal(authenticated.credential_issued, true);
  assert.deepEqual(authenticated.read_authorization, readAuthorization);
  for (const invalid of [{ ...readAuthorization, credential_revoked: false },
    { ...readAuthorization, scope: "repository-checkout" }]) {
    readAuthorization = invalid;
    await assert.rejects(prepareRepositoryBootstrap(selected, { config, fetchImpl }), /requires a revoked read/);
  }
  await assert.rejects(prepareRepositoryBootstrap({ ...selected, operation: "other" }, { config, fetchImpl }), /Unknown owner setup/);
});

test("setup register view exposes source continuation and only the exact old-owner rejection permits a first-page compatibility read",async()=>{
 const body={schema_version:1,workflow_id:"repository-owner-bootstrap-list",owner_repo:owner,pending_request:raw(),records:[],next_cursor:null};
 const paths=[];
 const current=await listRepositoryBootstraps(owner,{config,fetchImpl:async url=>{paths.push(new URL(url).searchParams.get("view"));return canonicalSourceResponse(body,{recordRef:`oos://repository-owner-bootstrap/${owner}`,sourceOwner:"operator-orchestration-service"});}});
 assert.equal(current.historyPagingAvailable,true);assert.equal(current.nextCursor,null);assert.deepEqual(paths,["register"]);
 const {next_cursor,...legacy}=body;let calls=0;
 const old=await listRepositoryBootstraps(owner,{config,fetchImpl:async url=>{calls++;return new URL(url).searchParams.has("view")?Response.json({error:"repository_owner_bootstrap_query_invalid"},{status:400}):canonicalSourceResponse(legacy,{recordRef:`oos://repository-owner-bootstrap/${owner}`,sourceOwner:"operator-orchestration-service"});}});
 assert.equal(old.historyPagingAvailable,false);assert.equal(calls,2);
 for(const status of [401,403]){let denied=0;await assert.rejects(listRepositoryBootstraps(owner,{config,fetchImpl:async()=>{denied++;return Response.json({error:"denied"},{status});}}), { code: "repository_bootstrap_owner_rejected", status });assert.equal(denied,1);}
 let cursorReads=0;await assert.rejects(listRepositoryBootstraps(owner,{config,cursor:"retained-cursor",fetchImpl:async()=>{cursorReads++;return Response.json({error:"repository_owner_bootstrap_query_invalid"},{status:400});}}), { code: "repository_owner_bootstrap_query_invalid" });assert.equal(cursorReads,1);
});

test("a verification edit keeps independent controls and reports only the actual changes", async () => {
  const {verificationProfile,verificationIssue,verificationChanges} = await import("../../src/domain-workspaces/repository/domain/verification-plan.ts");
  const testCommand = {...testProfile.commands[0], id:"app",kind:"tests", scope:"application",executable:"node",
    name:"Example", args:["-e","const n = 1;\nconsole.log(n)"]};
  const before = {...testProfile, commands:[testProfile.commands[0],testCommand,...testProfile.commands.slice(1)],
    application_verification:{mode:"mixed",manual_checks:[{id:"create",action:"Create an item",expected_result:"It stays visible"}]}};
  const editor = [{...testCommand,original:testCommand,timeout:"120"}];
  const manual = [{id:"create",action:"Create an item",expected:"It stays visible"}];
  const unchanged=verificationProfile(before,"mixed",manual,editor);
  assert.deepEqual(unchanged,before);
  assert.deepEqual(verificationChanges(before,unchanged),[]);
  const edited=verificationProfile(before,"manual",[{...manual[0],action:"Save an item"}],editor);
  assert.deepEqual(edited.commands,testProfile.commands);
  const changes=verificationChanges(before,edited);
  assert.deepEqual(changes.map(change=>change.kind),["Changed","Removed"]);
  assert.match(changes[0].detail,/Create an item/);
  assert.doesNotMatch(changes[0].detail,/It stays visible/);
  for(const length of [2048,2049]){
    const draft=verificationProfile(before,"mixed",[{...manual[0],expected:"🦊".repeat(length)}],editor);
    assert.equal(verificationIssue(draft,{evidenceProfile:draft})===null,length===2048);
  }
  assert.match(verificationIssue(edited,{tooLarge:"🦊".repeat(16000)}),/size limit/);
});
