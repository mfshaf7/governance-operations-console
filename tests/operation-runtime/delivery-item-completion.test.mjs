import assert from "node:assert/strict";
import test from "node:test";
import { completionEvidence, assertCompletionContext, assertCompletedChildEvidence } from "../../src/domain-workspaces/delivery/live-runtime/delivery-item-completion-contract.ts";
import { readItemCompletionContext, submitItemCompletion } from "../../src/domain-workspaces/delivery/server/delivery-item-completion-client.ts";

const env = { OOS_BASE_URL: "http://127.0.0.1:8080", OOS_CALLER_ID: "governance-operations-console", OOS_CALLER_SECRET: "test-only", GOVERNANCE_CONSOLE_OPERATOR_ID: "operator:test-owner" };
const evidence = {
  completion_summary: "The native owner transfer and registration are complete.",
  changed_surfaces: "- Native owner records: transferred reviewed custody and registered the admitted product; source files are unchanged.",
  test_result_evidence: "- PASS: Independent browser recovered the original owner receipt without a write.",
  validation_evidence: "- PASS: Canonical owner readback and receipt confirm the completed domain outcome.",
};

function owner({ activeSource = false, missingCustody = false, foreignContext = false, done = false, badPost = false, evidenceRejection = false, reviewedChild } = {}) {
  const calls = [];
  let childId = 43;
  let updated = "2026-01-01T00:00:00.000Z";
  const options = { env, fetchImpl: async (url, init) => {
    calls.push({ method: init.method, path: new URL(url).pathname, body: init.body ? JSON.parse(init.body) : null });
    const target = new URL(url);
    if (target.pathname.endsWith("/continuation-context")) return Response.json({
      workflow_id: "delivery-work-item-continuation-context", work_item_id: "work-item-42", work_item_record_ref: "openproject://work_packages/42",
      source_session_present: missingCustody ? null : activeSource,
      ...(reviewedChild && target.searchParams.get("include_completed_child_evidence") === "true" ? {
        completed_child_evidence: { completed_child_count: 1, matched_child_count: 1, links: [
          { url: "https://github.com/example/owner/pull/433", work_items: [{ id: reviewedChild, subject: "Reviewed change" }] },
        ] },
      } : {}),
      continuation_context: { target_item: { id: foreignContext ? 43 : 42, record_ref: "openproject://work_packages/42", subject: "Accept the native transfer", type: reviewedChild ? "Feature" : "User story",
        status: done ? "done" : "new", owner_repo: "example-owner", updated_at: updated,
        blocked: false, dependency_blocked: false, ready_contract_satisfied: true, completion_narrative_contract_satisfied: true,
        completion_status_transition_available: !done, completion_evidence_present: done, completion_evidence_formatting_valid: done },
        previously_completed_related_items: reviewedChild ? [{ relation: "completed_child", item: {
          id: childId, parent_id: 42, status: "done", record_ref: `openproject://work_packages/${childId}`, subject: "Reviewed change",
        } }] : [],
        summary: { open_descendant_count: 0, open_child_count: 0, completed_related_count: 1 } },
    });
    assert.ok(url.endsWith("/complete") || url.endsWith("/stale-open-close"));
    if (evidenceRejection) return Response.json({
      error: "validation_failure", details: "completion_evidence_invalid", message: "Describe the changed outcome."
    }, { status: 422 });
    done = true;
    return Response.json({ workflow_id: url.endsWith("/complete") ? "delivery-work-item-complete" : "delivery-work-item-stale-open-close", work_item_id: "work-item-42", work_item_record_ref: "openproject://work_packages/42",
      work_item: { id: badPost ? 43 : 42, status: "done" } });
  } };
  return { calls, options, replaceChild(id) { childId = id; }, changeRevision() { updated = "2026-01-01T00:01:00.000Z"; } };
}

test("Feature evidence is fetched only on request and must bind to this Feature's children", async () => {
  const runtime = owner({ reviewedChild: 43 });
  const base = await readItemCompletionContext(42, runtime.options);
  assert.equal(base.completed_child_count, 1);
  assert.equal(base.completed_child_evidence, undefined);
  const reviewed = await readItemCompletionContext(42, { ...runtime.options, includeCompletedChildEvidence: true });
  assert.equal(reviewed.revision, base.revision);
  assert.equal(assertCompletionContext(reviewed).completed_child_evidence.links[0].work_items[0].id, 43);
  runtime.replaceChild(44);
  await assert.rejects(submitItemCompletion(42, { expectedRevision: base.revision, nonSourceConfirmed: true, evidence }, runtime.options),
    error => error.code === "delivery_completion_context_changed");
  assert.equal(runtime.calls.filter(call => call.method === "POST").length, 0);
  const foreign = owner({ reviewedChild: 44 });
  await assert.rejects(readItemCompletionContext(42, { ...foreign.options, includeCompletedChildEvidence: true }),
    error => error.code === "delivery_completion_child_evidence_invalid");
});

test("completion identifies a definitive evidence rejection from the native owner response", async () => {
  const runtime = owner({ evidenceRejection: true });
  const context = await readItemCompletionContext(42, runtime.options);
  await assert.rejects(submitItemCompletion(42, { expectedRevision: context.revision, nonSourceConfirmed: true, evidence }, runtime.options),
    error => error.status === 422 && error.code === "completion_evidence_invalid" && error.message === "Describe the changed outcome.");
  assert.equal(runtime.calls.filter(call => call.method === "POST").length, 1);
  assert.equal((await readItemCompletionContext(42, runtime.options)).status, "new");
});

test("non-source completion uses native context, one ordinary completion and canonical readback without source actions", async () => {
  const runtime = owner();
  const context = await readItemCompletionContext(42, runtime.options);
  const result = await submitItemCompletion(42, { expectedRevision: context.revision, nonSourceConfirmed: true, evidence }, runtime.options);
  assert.equal(result.outcome, "recorded"); assert.equal(result.context.status, "done"); assert.equal(result.context.completion_evidence_valid, true);
  const writes = runtime.calls.filter(call => call.method === "POST");
  assert.deepEqual(writes, [{ method: "POST", path: "/v1/delivery-work-items/42/complete", body: { input: evidence } }]);
  assert.ok(runtime.calls.every(call => !/start|merge|close|grant/.test(call.path)));
  assert.ok(runtime.calls.every(call => !call.path.endsWith("/work-session")));
});

test("active source sessions and changed canonical target cannot use non-source completion", async () => {
  for (const activeSource of [false, true]) {
    const runtime = owner({ activeSource }); const context = await readItemCompletionContext(42, runtime.options);
    if (!activeSource) runtime.changeRevision();
    await assert.rejects(submitItemCompletion(42, { expectedRevision: context.revision, nonSourceConfirmed: true, evidence }, runtime.options), /source session|target changed/);
    assert.equal(runtime.calls.filter(call => call.method === "POST").length, 0);
  }
});

test("foreign owner context and foreign completion response never become success", async () => {
  await assert.rejects(readItemCompletionContext(42, owner({ foreignContext: true }).options), /different work item/);
  const runtime = owner({ badPost: true }); const context = await readItemCompletionContext(42, runtime.options);
  await assert.rejects(submitItemCompletion(42, { expectedRevision: context.revision, nonSourceConfirmed: true, evidence }, runtime.options), /unconfirmed/);
});

test("non-source completion fails closed if source-session custody is unavailable", async () => {
  const runtime = owner({ missingCustody: true });
  await assert.rejects(
    submitItemCompletion(42, { expectedRevision: "sha256:" + "a".repeat(64), nonSourceConfirmed: true, evidence }, runtime.options),
    error => error.status === 503 && error.code === "delivery_completion_session_state_unavailable",
  );
  assert.equal(runtime.calls.filter(call => call.method === "POST").length, 0);
});

test("a cold read recovers existing canonical completion and does not repeat the write", async () => {
  const runtime = owner({ done: true }); const context = await readItemCompletionContext(42, runtime.options);
  assert.equal(context.status, "done");
  const result = await submitItemCompletion(42, { expectedRevision: context.revision, nonSourceConfirmed: true, evidence }, runtime.options);
  assert.equal(result.outcome, "already-complete"); assert.equal(runtime.calls.filter(call => call.method === "POST").length, 0);
});

test("evidence and explicit review fail before native mutation; no invented mandatory source file or optional note", async () => {
  assert.equal(completionEvidence(evidence).completion_note, "");
  assert.throws(() => completionEvidence({ ...evidence, test_result_evidence: "passed somehow" }), /bullet prefixes/);
  assert.throws(() => completionEvidence({ ...evidence, source_credential: "not-accepted" }), /evidence prose only/);
  const runtime = owner(); const context = await readItemCompletionContext(42, runtime.options);
  await assert.rejects(submitItemCompletion(42, { expectedRevision: context.revision, nonSourceConfirmed: false, evidence }, runtime.options), /Confirm/);
  await assert.rejects(submitItemCompletion(42, { expectedRevision: context.revision, nonSourceConfirmed: true, evidence, route: ["complete"] }, runtime.options), /existing native/);
  assert.throws(() => assertCompletionContext({ ...context, can_complete: true, source_session_active: true }), /contradicts/);
  assert.equal(runtime.calls.filter(call => call.method === "POST").length, 0);
});

test("completed-parent reconciliation uses the existing stale-open route and explicit justification", async () => {
  const runtime = owner(); const context = await readItemCompletionContext(42, runtime.options);
  const request = { expectedRevision: context.revision, nonSourceConfirmed: true, evidence, route: "stale-open-close" };
  await assert.rejects(submitItemCompletion(42, request, runtime.options), /explicit operator justification/);
  assert.equal(runtime.calls.filter(call => call.method === "POST").length, 0);
  const result = await submitItemCompletion(42, { ...request, staleOpenJustification: "Actual completed descendants satisfy the reviewed parent outcome." }, runtime.options);
  assert.equal(result.outcome, "recorded");
  const write = runtime.calls.find(call => call.method === "POST");
  assert.equal(write.path, "/v1/delivery-work-items/42/stale-open-close");
  assert.equal(write.body.input.stale_open_justification, "Actual completed descendants satisfy the reviewed parent outcome.");
});

test("native paragraph and flat-bullet formats reject the actual input miss before any request", () => {
  assert.throws(() => completionEvidence({ ...evidence, completion_summary: "- This outcome completed." }), /paragraph format/);
  assert.throws(() => completionEvidence({ ...evidence, changed_surfaces: "Product admission completed with its actual receipt." }), /flat bullets/);
  assert.equal(completionEvidence(evidence).changed_surfaces, evidence.changed_surfaces);
});

test("native ART can outlast the generic window and still return its actionable owner rejection", async t => {
  t.mock.method(AbortSignal, "timeout", ms => ms > 12_000
    ? new AbortController().signal : AbortSignal.abort(new DOMException("Generic request window elapsed", "TimeoutError")));
  const runtime = owner(); const read = runtime.options.fetchImpl; let writes = 0;
  const options = { ...runtime.options, fetchImpl: async (url, init) => {
    init.signal.throwIfAborted();
    if (init.method === "POST") {
      writes++;
      return Response.json({ code: "completion_evidence_invalid", error: "Changed surface paths must be code-formatted or markdown-linked." }, { status: 422 });
    }
    return read(url, init);
  } };
  const context = await readItemCompletionContext(42, options);
  await assert.rejects(submitItemCompletion(42, { expectedRevision: context.revision, nonSourceConfirmed: true, evidence }, options),
    error => error.code === "completion_evidence_invalid" && error.status === 422 && /code-formatted/.test(error.message));
  assert.equal(writes, 1);
});

test("archived child reviews are distinct from missing links and failed reads", () => {
  const evidence = {completed_child_count:2,matched_child_count:0,unavailable_child_count:1,archived_child_count:1,links:[]};
  assert.deepEqual(assertCompletedChildEvidence(evidence),evidence);
  for (const count of [0,2,-1,0.5,"1"]) {
    assert.throws(() => assertCompletedChildEvidence({...evidence,archived_child_count:count}), /Archived child evidence/);
  }
});

test("manual results use the current work item's saved plan, recheck before writing and keep private instructions local", async () => {
  const {readCompletionManualChecks}=await import("../../src/domain-workspaces/delivery/server/delivery-item-completion-client.ts");
  const {manualEvidence,savedManualChecks}=await import("../../src/domain-workspaces/delivery/live-runtime/manual-checks.ts");
  const runtime=owner();
  const context=await readItemCompletionContext(42,runtime.options);
  const plan={schema_version:1,owner_repo:"example-owner",profile_digest:"sha256:"+"b".repeat(64),
    manual_checks:[{id:"step-1",action:"Private test step",expected_result:"Confidential expectation"}]};
  let reads=0, current=plan;
  const options={env,fetchImpl:async(url,init)=>{
    if(!url.endsWith("/manual-checks"))return runtime.options.fetchImpl(url,init);
    assert.deepEqual(JSON.parse(init.body),{owner_repo:"example-owner"});reads++;
    return Response.json(current);
  }};
  const request={expectedRevision:context.revision};
  await assert.rejects(readCompletionManualChecks(42,{...request,owner_repo:"other"},options));
  assert.equal(reads,0);
  const loaded=await readCompletionManualChecks(42,request,options);
  const row={id:"step-1",result:"PASS",observation:"The task remained after refresh."};
  const review={profileDigest:loaded.profile_digest,results:[row]};
  for(const results of [[],[row,row],[{...row,id:"wrong"}],[{...row,result:""}],[{...row,observation:""}],[{...row,observation:"first\n- PASS: other"}]]){
    assert.throws(()=>manualEvidence(loaded,{...review,results}));
  }
  assert.throws(()=>savedManualChecks({...plan,commands:[]},"example-owner"));
  assert.throws(()=>savedManualChecks(plan,"other"));
  const lines=manualEvidence(loaded,review);
  const submit={...request,nonSourceConfirmed:true,manualReview:review,evidence:{...evidence,test_result_evidence:lines}};
  await assert.rejects(submitItemCompletion(42,{...submit,evidence},options),{code:"completion_evidence_invalid"});
  current={...plan,profile_digest:"sha256:"+"c".repeat(64)};
  await assert.rejects(submitItemCompletion(42,submit,options),{code:"manual_plan_changed"});
  assert.equal(runtime.calls.filter(c=>c.method==="POST").length,0);
  current=plan;
  const outcome=await submitItemCompletion(42,submit,options);
  assert.equal(outcome.outcome,"recorded");
  const writes=runtime.calls.filter(c=>c.method==="POST");
  assert.equal(writes.length,1);
  assert.equal(writes[0].body.input.test_result_evidence,lines);
  assert.match(lines,/PASS: Manual check 1 .*remained after refresh/);
  assert.doesNotMatch(JSON.stringify(writes[0]),/Private test|Confidential|step-1/);
});
