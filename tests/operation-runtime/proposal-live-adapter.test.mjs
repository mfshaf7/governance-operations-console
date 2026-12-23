import {sampleIntakeRequest} from "../support/intake-request.mjs";
import { proposalRequiredMove } from "../../src/domain-workspaces/proposal/read-model/proposal-required-move.ts";
import { proposalStatusPillLabel } from "../../src/domain-workspaces/proposal/presentation/shared/proposal-display-model.ts";
import { proposalWorkflowClosed } from "../../src/domain-workspaces/proposal/domain/proposal-types.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { proposalCompletionRecord } from "../support/proposal-completion-fixture.mjs";

import {
  projectPreparedProposalHandoff,
  projectProposalCanonicalDrafts,
  projectProposalLiveRecords,
} from "../../src/domain-workspaces/proposal/live-runtime/proposal-live-projection.ts";
import {
  assertProposalTargetApplicationResult,
  assertProposalOosHistory,
} from "../../src/domain-workspaces/proposal/live-runtime/proposal-live-contract.ts";
import {
  applyProposalCommand,
  applyProposalDeliveryHandoff,
  listProposalRegister,
  readProposalLiveRecord,
  readProposalTargetApplication,
  readProposalHistoryPage,
  captureProposal,
  lookupCapturedProposal,
  proposalTargetApplicationId,
  ProposalOosError,
  startProposalTargetApplication,
  resolveProposalRepositoryGate,
} from "../../src/domain-workspaces/proposal/server/proposal-oos-client.ts";
import {
  assertCanonicalSourceRequest,
  canonicalSourceResponse,
} from "../support/console-source-projection.mjs";

const env = {
  GOVERNANCE_CONSOLE_OPERATOR_ID: "operator:console-owner",
  OOS_BASE_URL: "http://127.0.0.1:8080",
  OOS_CALLER_ID: "governance-operations-console",
  OOS_CALLER_SECRET: "test-only-secret",
};

test("Studio incubation submits the existing/resolved owner command; unsupported Prototype no-source input never reaches OOS", async () => {
  const request={commandId:"proposal-command:idea-851:disposition:studio",proposalId:"idea-851",
    source:{projectionState:"current",recordRef:"openproject://work_packages/851",recordVersion:"version-17",status:"triaged"},
    payload:{step:"disposition",decision:{outcome:"accepted",notes:"Explore in Studio.",advisorDraft:"",advisorPrompt:""},
      route:{routeTarget:"Prototype",rationale:"Use the existing incubation repository.",repoMode:"existing",repoOwner:"workspace-prototype-studio",repoRef:"repo://workspace-prototype-studio"}}};
  let calls=0;
  const result=await applyProposalCommand(request,{env,fetchImpl:async(url,init)=>{
    calls++;assert.equal(new URL(url).pathname,"/v1/proposals/idea-851/commands");
    const body=JSON.parse(init.body);
    assert.deepEqual(body.command.route.source_custody,{classification:"existing-repo",owner:"workspace-prototype-studio",
      rationale:"The selected route uses an existing owner repository.",repository_gate_state:"resolved",repository_mode:"existing",source_ref:"repo://workspace-prototype-studio"});
    const output=proposalCommandResult();output.command_id=request.commandId;
    output.projection={...output.projection,status:"accepted",route:body.command.route};
    output.event={...output.event,command_id:request.commandId,event_type:"disposition-recorded",status_before:"triaged",status_after:"accepted"};
    output.history.events=[output.event];
    return jsonResponse(output,201);
  }});
  assert.equal(result.projection.route.source_custody.source_ref,request.payload.route.repoRef);
  assert.equal(calls,1);
  const invalid=structuredClone(request);invalid.payload.route={...invalid.payload.route,repoMode:"not-required",repoOwner:"",repoRef:""};
  await assert.rejects(applyProposalCommand(invalid,{env,fetchImpl:async()=>{throw new Error("Unsupported source choice reached OOS");}}),
    error=>error instanceof ProposalOosError && error.code==="proposal_prototype_source_home_required");
});
const handoffRef19 = "proposal-handoff:idea-851:version-19";
test("recorded triage knowledge retains its canonical version separately from later local disposition fields", () => {
  const record = proposalCompletionRecord({ triage_summary: "Accepted scope: local-only notes; no cloud synchronization." });
  const model = projectProposalLiveRecords([record]);
  const proposal = model[0];
  assert.deepEqual(proposal.recordedTriage, { summary: record.projection.triage_summary,
    sourceRef: record.projection.record_ref, sourceRevision: record.projection.record_version });
  const absent = structuredClone(record); absent.projection.triage_summary = null;
  assert.equal(projectProposalLiveRecords([absent])[0].recordedTriage, undefined);
});
const handoffRef21 = "proposal-handoff:idea-851:version-21";

function registerResponse(records, {selection={query:"",status:"all",ingress:"all"},next_cursor=null,source_total=records.length}={}) {
  return canonicalSourceResponse({schema_version:1,workflow_id:"proposal-register",selector:selection,source_total,next_cursor,
    records:records.map(record=>({...record,summaryOnly:true,history:{...record.history,events:[],next_cursor:null}}))},
    {recordRef:"openproject://projects/workspace-proposals",sourceOwner:"workspace-proposals"});
}

test("bounded register retains downstream Delivery truth without opening histories or another overview",async()=>{
 for(const sourceState of ["current","unavailable"]){
  const records=Array.from({length:21},(_,index)=>({...proposalCompletionRecord({status:"accepted",proposal_id:`idea-${851+index}`,
    record_ref:`openproject://work_packages/${851+index}`,delivery_ref:`openproject://work_packages/${1901+index}`}),
    deliveryLink:{recordRef:`openproject://work_packages/${1901+index}`,sourceState,status:sourceState==="current"?(index<18?"done":"retired"):null}}));
  let calls=0;
  const {records:read}=await listProposalRegister(undefined,null,{env,fetchImpl:async(url,init)=>{
    calls++;assert.equal(new URL(url).pathname,"/v1/proposals/register");assert.equal(init.method,"GET");assertCanonicalSourceRequest(init);
    return registerResponse(records);
  }});
  assert.equal(calls,1);assert.equal(read.length,21);assert.ok(read.every(row=>row.summaryOnly && row.history.events.length===0));
  const surface=projectProposalLiveRecords(read);
  assert.equal(surface.filter(row=>row.status==="retired").length,sourceState==="current"?3:0);
  assert.equal(surface.filter(row=>row.status==="ready-to-route").length,0);
  assert.equal(surface.filter(row=>row.status==="waiting-on-source").length,sourceState==="unavailable"?21:0);
  assert.ok(surface.every(proposalWorkflowClosed), "an unavailable Delivery status does not reopen its Proposal");
 }
 await assert.rejects(listProposalRegister(undefined,null,{env,fetchImpl:async()=>jsonResponse({error:"forbidden",message:"Access denied."},403)}),error=>error.status===403);
});

test("register sends the exact scoped selection/cursor and rejects malformed or mixed pages",async()=>{
 const selection={query:"OLDER",status:"captured",ingress:"system"};
 const record=proposalCompletionRecord({status:"captured"});
 const result=await listProposalRegister(selection,"opaque:page-2",{env,fetchImpl:async(url,init)=>{
   const parsed=new URL(url);assert.equal(parsed.pathname,"/v1/proposals/register");assert.deepEqual(Object.fromEntries(parsed.searchParams),{...selection,cursor:"opaque:page-2"});
   assertCanonicalSourceRequest(init);return registerResponse([record],{selection:{...selection,query:"older"},next_cursor:"opaque:page-3",source_total:301});
 }});
 assert.equal(result.page.source_total,301);assert.equal(result.page.next_cursor,"opaque:page-3");
 for(const kind of ["duplicate","selector","history","version","oversize"]){
  await assert.rejects(listProposalRegister(undefined,null,{env,fetchImpl:async()=>{
   const response=registerResponse([record]);const value=await response.json(),body=value.projection;
   if(kind==="duplicate")body.records.push(body.records[0]);
   if(kind==="selector")body.selector.query="another";
   if(kind==="history")body.records[0].summaryOnly=false;
   if(kind==="version")body.records[0].history.record_version="version-999";
   if(kind==="oversize")body.records=Array.from({length:26},()=>body.records[0]);
   return jsonResponse(value);
  }}), { code: "proposal_register_invalid" });
 }
});

test("selected source and history use exact identities and reject mismatched versions",async()=>{
 for(const corrupt of [false,true]){
  const record=proposalCompletionRecord();record.history.next_cursor="activity-page:2";
  if(corrupt)record.history.record_version="another-version";
  const fetchImpl=async(url,init)=>{
   assertCanonicalSourceRequest(init);const parsed=new URL(url);
   if(parsed.pathname.endsWith("/history")){assert.equal(parsed.searchParams.get("cursor"),"activity-page:2");return canonicalSourceResponse({...record.history,proposal_id:corrupt?"idea-852":"idea-851"},{recordRef:record.projection.record_ref,sourceOwner:"workspace-proposals"});}
   assert.equal(parsed.searchParams.get("include_history"),"true");
   return canonicalSourceResponse({schema_version:1,workflow_id:"proposal-read-snapshot",created_at:"2026-06-20T08:00:00Z",projection:record.projection,history:record.history},{recordRef:record.projection.record_ref,sourceOwner:"workspace-proposals"});
  };
  if (corrupt) {
    await assert.rejects(readProposalLiveRecord("idea-851", { env, fetchImpl }), { code: "proposal_snapshot_invalid" });
    await assert.rejects(readProposalHistoryPage("idea-851", "activity-page:2", { env, fetchImpl }), { code: "proposal_history_invalid" });
  }
  else{const value=await readProposalLiveRecord("idea-851",{env,fetchImpl});assert.equal(value.summaryOnly,false);assert.equal(value.creationKnown,true);assert.equal(value.createdAt,"2026-06-20T08:00:00Z");assert.equal((await readProposalHistoryPage("idea-851","activity-page:2",{env,fetchImpl})).next_cursor,"activity-page:2");}
 }
});

test("capture checks original source identity before creating; found and unavailable never create another",async()=>{
 const request={requestId:"proposal-capture:synthetic-stable",title:"A simple idea",body:"Original useful context."};
 for(const outcome of ["missing","found","unavailable","conflict"]){
  const calls=[];
  const fetchImpl=async(url,init)=>{const path=new URL(url).pathname,body=JSON.parse(init.body);calls.push({path,body});
   if(path==="/v1/ideas/lookup"){
    if(outcome==="missing")return jsonResponse({error:"idea_not_found",message:"No matching idea."},404);
    if(outcome==="unavailable")return jsonResponse({error:"backend_unavailable",message:"Backlog unavailable."},503);
    return jsonResponse({idea_id:"idea-851",title:request.title,body:outcome==="conflict"?"Another intent":request.body});
   }
   assert.equal(path,"/v1/ideas/capture");return jsonResponse({idea_id:"idea-852"},201);
  };
  if(["unavailable","conflict"].includes(outcome))await assert.rejects(captureProposal(request,{env,fetchImpl}),error=>error.code===(outcome==="unavailable"?"proposal_capture_not_submitted":"proposal_capture_conflict"));
  else assert.equal(await captureProposal(request,{env,fetchImpl}),outcome==="found"?"idea-851":"idea-852");
  assert.equal(calls.length,outcome==="missing"?2:1);
  assert.equal(calls[0].body.source.native_ref.request_id,request.requestId);
  if(outcome==="missing")assert.deepEqual(calls[0].body.source,calls[1].body.source);
 }
 const missing=await lookupCapturedProposal(request,{env,fetchImpl:async()=>jsonResponse({error:"idea_not_found",message:"No matching idea."},404)});
 assert.deepEqual(missing,{status:"not-found",proposalId:null});
});

test("Repository gate adapter binds successful owner receipt, preserves source and returns durable resolution", async () => {
  const intent = { proposalId: "idea-851", recordRef: "openproject://work_packages/851", recordVersion: "version-17",
    custodyRequestId: "repository-custody-request:todo", custodyReceiptRef: { uri: "oos://receipts/repository-custody/todo.json", digest: `sha256:${"a".repeat(64)}` }, notes: "Use the reviewed private repository." };
  const requests = [];
  function resultFor(request) {
    const resolution = { resolution_id: request.resolution_id, custody_request_id: request.custody_request_id,
      receipt_ref: `repository-resolution:idea-851:${"c".repeat(64)}`, source_version: request.source.record_version,
      proposal_id: request.proposal_id, repository_request_ref: request.repository_request_ref,
      resolved_owner: "repo:todo", resolved_repo_ref: "https://github.com/example-workspace/todo",
      recorded_at: "2026-10-15T20:00:00Z", notes: request.notes, custody_receipt_ref: request.custody_receipt_ref };
    const projection = proposalProjection({ record_version: "version-18", status: "accepted",
      route: { target: "prototype", rationale: "Original accepted Prototype decision.", source_custody: {
        classification: "new-repo-required", repository_mode: "new", repository_gate_state: "resolved", owner: resolution.resolved_owner,
        source_ref: resolution.resolved_repo_ref, rationale: request.notes } }, repository_resolution: resolution, repository_resolution_history_pending: false });
    const event = { schema_version: 1, event_id: "proposal-event:idea-851:resolution", event_type: "repository-gate-resolved",
      proposal_id: request.proposal_id, command_id: request.resolution_id, record_version: "version-18",
      actor: { id: "governance-operations-console", kind: "operator" }, occurred_at: resolution.recorded_at,
      receipt_refs: [resolution.receipt_ref], summary: request.notes, repository_resolution: resolution };
    return { schema_version: 1, command_id: request.resolution_id, replayed: false,
      receipt: { owner: "operator-orchestration-service", receipt_ref: resolution.receipt_ref, recorded_at: resolution.recorded_at, record_ref: intent.recordRef, record_version: "version-18" },
      projection, event, history: { schema_version: 1, proposal_id: intent.proposalId, record_version: "version-18", events: [event], next_cursor: null } };
  }
  const fetchImpl = async (url, init) => {
    assert.match(String(url), /\/v1\/proposals\/idea-851\/repository-resolution$/);
    const request = JSON.parse(init.body); requests.push(request);
    assert.equal(request.operator.id, "governance-operations-console");
    assert.equal(request.source.record_version, intent.recordVersion);
    assert.equal(request.resolved_owner, undefined);
    return jsonResponse(resultFor(request), 201);
  };
  const result = await resolveProposalRepositoryGate(intent, { env, fetchImpl });
  await resolveProposalRepositoryGate(intent, { env, fetchImpl });
  assert.equal(requests[0].resolution_id, requests[1].resolution_id);
  const drafts = projectProposalCanonicalDrafts([{ projection: result.projection, history: result.history, createdAt: result.projection.updated_at }]);
  assert.equal(drafts.repositoryGateResolutions["idea-851"].receiptId, result.receipt.receipt_ref);
  const pending = { ...result.projection, repository_resolution_history_pending: true };
  const [awaiting, confirmed] = projectProposalLiveRecords([pending, result.projection].map(projection =>
    ({ projection, history:result.history, createdAt:projection.updated_at })));
  assert.equal(awaiting.status, "waiting-on-repository");
  assert.equal(awaiting.repoGate.state, "blocked");
  assert.equal(proposalStatusPillLabel(awaiting), "Confirm repo");
  assert.equal(proposalRequiredMove(awaiting).target, "handoff");
  assert.match(proposalRequiredMove(awaiting).description, /existing request/);
  assert.equal(proposalStatusPillLabel(confirmed), "Review");
  assert.equal(confirmed.status, "ready-to-route");
  assert.equal(projectProposalCanonicalDrafts([{ projection: pending, history: result.history, createdAt: pending.updated_at }]).repositoryGateResolutions["idea-851"], undefined);
  const invalidResolution = { code: "proposal_repository_resolution_invalid" };
  for (const [corrupt, reason] of [
    [(value) => { value.projection.repository_resolution.custody_receipt_ref.digest = `sha256:${"b".repeat(64)}`; }, invalidResolution],
    [(value) => { value.event.command_id = "wrong-resolution"; }, /event binding is invalid/],
    [(value) => { value.projection.repository_resolution_history_pending = true; }, invalidResolution],
    [(value) => { delete value.projection.repository_resolution; }, invalidResolution],
    [(value) => { value.receipt.owner = "wrong-owner"; }, invalidResolution],
    [(value) => { value.receipt.record_ref = "openproject://work_packages/852"; }, invalidResolution],
    [(value) => { value.receipt.record_version = "version-19"; }, invalidResolution],
  ]) {
    await assert.rejects(resolveProposalRepositoryGate(intent, { env, fetchImpl: async (_url, init) => {
      const value = resultFor(JSON.parse(init.body)); corrupt(value); return jsonResponse(value);
    } }), reason);
  }
});

test("case:console-proposal-adapter-positive projects OOS truth and submits a version-bound command", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ init, url: String(url) });
    if (new URL(url).pathname === "/v1/proposals/register") {
      assertCanonicalSourceRequest(init);
      return registerResponse([{createdAt:"2026-08-16T00:00:00Z",projection:proposalProjection(),history:proposalHistory()}]);
    }
    if (String(url).endsWith("/projection?include_history=true")) {
      assertCanonicalSourceRequest(init);
      return canonicalSourceResponse({ schema_version: 1, workflow_id: "proposal-read-snapshot",
        projection: proposalProjection(), history: proposalHistory() }, {
        recordRef: "openproject://work_packages/851", sourceOwner: "workspace-proposals",
      });
    }
    if (String(url).endsWith("/projection")) {
      assertCanonicalSourceRequest(init);
      return canonicalSourceResponse(proposalProjection(), {
        recordRef: "openproject://work_packages/851",
        sourceOwner: "workspace-proposals",
      });
    }
    if (String(url).endsWith("/history")) {
      assertCanonicalSourceRequest(init);
      return canonicalSourceResponse(proposalHistory(), {
        recordRef: "openproject://work_packages/851",
        sourceOwner: "workspace-proposals",
      });
    }
    if (String(url).endsWith("/commands")) {
      const command = JSON.parse(String(init.body));
      assert.equal(command.authority.mutation_adapter, "operator-orchestration-service");
      assert.equal(command.operator.id, "governance-operations-console");
      assert.equal(command.operator.handle, undefined);
      assert.equal(command.source.record_version, "version-17");
      assert.equal(command.command.type, "triage");
      return jsonResponse(proposalCommandResult(), 201);
    }
    throw new Error(`Unexpected request ${url}`);
  };

  const { records: liveRecords } = await listProposalRegister(undefined, null, { env, fetchImpl });
  const [surfaceRecord] = projectProposalLiveRecords(liveRecords);
  const drafts = projectProposalCanonicalDrafts(liveRecords);

  assert.equal(surfaceRecord.id, "idea-851");
  assert.equal(surfaceRecord.status, "captured");
  assert.equal(drafts.triageDrafts["idea-851"], undefined);
  assert.equal(calls[0].init.headers["x-oos-caller-secret"], "test-only-secret");

  const result = await applyProposalCommand(
    {
      commandId: "proposal-command:idea-851:triage:test",
      payload: {
        advisorDraft: "",
        advisorPrompt: "",
        step: "triage",
        summary: "Ready for disposition.",
      },
      proposalId: "idea-851",
      source: {
        projectionState: "current",
        recordRef: "openproject://work_packages/851",
        recordVersion: "version-17",
        status: "captured",
      },
    },
    { env, fetchImpl },
  );
  assert.equal(result.projection.status, "triaged");
  assert.equal(result.receipt.owner, "operator-orchestration-service");
});

test("case:console-proposal-adapter-negative fails closed without fixture or direct OpenProject fallback", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push([init.method, String(url)]);
    return jsonResponse({ code: "proposal_version_stale", error: "Refresh required." }, 409);
  };

  await assert.rejects(
    applyProposalCommand(
      {
        commandId: "proposal-command:idea-851:triage:stale",
        payload: {
          advisorDraft: "",
          advisorPrompt: "",
          step: "triage",
          summary: "Stale command.",
        },
        proposalId: "idea-851",
        source: {
          projectionState: "current",
          recordRef: "openproject://work_packages/851",
          recordVersion: "version-16",
          status: "captured",
        },
      },
      { env, fetchImpl },
    ),
    (error) =>
      error instanceof ProposalOosError &&
      error.status === 409 &&
      error.code === "proposal_version_stale",
  );

  assert.deepEqual(calls, [["POST", env.OOS_BASE_URL + "/v1/proposals/idea-851/commands"]]);

  // The browser's recovery action is exercised in proposal-usability.spec.mjs.
  const clientSource = readFileSync(
    new URL(
      "../../src/domain-workspaces/proposal/live-runtime/use-proposal-live-runtime.ts",
      import.meta.url,
    ),
    "utf8",
  );
  assert.doesNotMatch(clientSource, /proposalWorkspace(ReadModel|Scenarios)/);
  assert.doesNotMatch(clientSource, /openproject/i);
});

test("case:console-proposal-delivery-application submits a stable version-bound application", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ init, url: String(url) });
    return jsonResponse(sampleIntakeRequest(), 202);
  };

  const result = await applyProposalDeliveryHandoff(
    {
      proposalId: "idea-851",
      source: {
        handoffPacketRef: handoffRef19,
        recordRef: "openproject://work_packages/851",
        recordVersion: "version-19",
        status: "accepted",
      },
    },
    { env, fetchImpl },
  );

  const {kind,application} = JSON.parse(String(calls[0].init.body));
  assert.equal(kind,"proposal");
  assert.equal(
    calls[0].url,
    "http://127.0.0.1:8080/v1/delivery-intake/requests",
  );
  assert.equal(application.application_id, "proposal-application:851:delivery-1");
  assert.equal(application.operator.id, "governance-operations-console");
  assert.equal(application.operator.handle, undefined);
  assert.equal(application.source.handoff_packet_ref, handoffRef19);
  assert.equal(application.source.record_version, "version-19");
  assert.equal(result.status,"pending");
  assert.equal(result.target_ref,null);
});

test("case:console-proposal-delivery-application rejects an unproven target result", async () => {
  const malformed = proposalHandoffApplicationResult();
  malformed.projection.handoff.target_record_ref =
    "openproject://work_packages/902";

  await assert.rejects(
    applyProposalDeliveryHandoff(
      {
        proposalId: "idea-851",
        source: {
          handoffPacketRef: handoffRef19,
          recordRef: "openproject://work_packages/851",
          recordVersion: "version-19",
          status: "accepted",
        },
      },
      { env, fetchImpl: async () => jsonResponse(malformed, 201) },
    ),
    /Delivery request could not be verified/i,
  );
});

test("case:proposal-target-console-protocol-positive prepares, submits, and projects the exact target review", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ init, url: String(url) });
    if (String(url).endsWith("/projection")) {
      assertCanonicalSourceRequest(init);
      return canonicalSourceResponse(proposalProjection({
        body: "Explore the accepted Proposal in Prototype Studio.",
        handoff: {
          packet_ref: handoffRef21,
          state: "ready",
          target_receipt_ref: null,
          target_record_ref: null,
        },
        record_version: "version-21",
        route: prototypeRoute(),
        status: "accepted",
        title: "Sample Tool",
      }), {
        recordRef: "openproject://work_packages/851",
        sourceOwner: "workspace-proposals",
      });
    }
    if (String(url).endsWith("/preparations")) {
      assert.deepEqual(JSON.parse(String(init.body)), {
        proposal_id: "idea-851",
      });
      return jsonResponse(proposalTargetPreparation());
    }
    if (String(url).endsWith("/v1/proposal-target-applications")) {
      const command = JSON.parse(String(init.body));
      assert.equal(command.application_id, "proposal-prototype-application:proposal-851:851");
      assert.deepEqual(command.prototype, {
        id: "prototype:proposal-851",
      });
      assert.equal(command.proposal.record_version, "version-21");
      assert.deepEqual(Object.keys(command.proposal).sort(), [
        "handoff_packet_digest",
        "handoff_packet_ref",
        "proposal_id",
        "record_ref",
        "record_version",
      ]);
      assert.equal(command.target.authority_revision, "1".repeat(40));
      return jsonResponse(proposalTargetResult({ status: "accepted" }), 202);
    }
    if (String(url).endsWith("/continue")) {
      assert.equal(String(init.body), "{}");
      return jsonResponse(proposalTargetResult({ status: "review-required" }));
    }
    throw new Error(`Unexpected request ${url}`);
  };

  const result = await startProposalTargetApplication({
    proposalId: "idea-851",
    source: {
      handoffPacketRef: handoffRef21,
      recordRef: "openproject://work_packages/851",
      recordVersion: "version-21",
      status: "accepted",
    },
  }, { env, fetchImpl });

  assert.equal(result.status, "review-required");
  assert.equal(result.next_action, "review-and-merge");
  assert.equal(result.review.repository, "workspace-prototype-studio");
  assert.equal(result.review.number, 7);
  assert.equal(result.canonical_target_mutation, false);
  assert.equal(calls.length, 4);
});

test("case:proposal-target-console-protocol-negative blocks unresolved custody and false success", async () => {
  let calls = 0;
  const fetchImpl = async (_url, init) => {
    calls += 1;
    assertCanonicalSourceRequest(init);
    return canonicalSourceResponse(proposalProjection({
      handoff: {
        packet_ref: handoffRef21,
        state: "ready",
        target_receipt_ref: null,
        target_record_ref: null,
      },
      record_version: "version-21",
      route: {
        ...prototypeRoute(),
        source_custody: {
          ...prototypeRoute().source_custody,
          owner: null,
          repository_gate_state: "pending",
          source_ref: null,
        },
      },
      status: "accepted",
    }), {
      recordRef: "openproject://work_packages/851",
      sourceOwner: "workspace-proposals",
    });
  };
  await assert.rejects(
    startProposalTargetApplication({
      proposalId: "idea-851",
      source: {
        handoffPacketRef: handoffRef21,
        recordRef: "openproject://work_packages/851",
        recordVersion: "version-21",
        status: "accepted",
      },
    }, { env, fetchImpl }),
    (error) => error instanceof ProposalOosError &&
      error.code === "proposal_target_source_stale" && error.status === 409,
  );
  assert.equal(calls, 1);

  const falseSuccess = proposalTargetResult({ status: "succeeded" });
  falseSuccess.target_result = null;
  falseSuccess.proposal_acknowledgement = null;
  await assert.rejects(
    async () => assertProposalTargetApplicationResult(falseSuccess),
    /success evidence is incomplete/i,
  );
});

test("canonical live projection drives triage, route, gate, and history state", () => {
  const record = {
    createdAt: "2026-08-16T00:00:00Z",
    history: proposalHistory({ disposition: true, triage: true }),
    projection: proposalProjection({
      decision_notes: "Accept into Prototype exploration.",
      route: {
        rationale: "Validate the product boundary before Delivery.",
        source_custody: {
          classification: "existing-repo",
          owner: "workspace-prototype-studio",
          rationale: "Existing source custody is resolved.",
          repository_gate_state: "resolved",
          repository_mode: "existing",
          source_ref: "repo://workspace-prototype-studio",
        },
        target: "prototype",
      },
      status: "accepted",
      triage_summary: "The proposal is bounded enough for disposition.",
    }),
  };
  const [surfaceRecord] = projectProposalLiveRecords([record]);
  const drafts = projectProposalCanonicalDrafts([record]);

  assert.equal(surfaceRecord.status, "ready-to-route");
  assert.equal(surfaceRecord.repoGate.state, "clear");
  assert.equal(drafts.triageDrafts["idea-851"].appliedAt, "2026-08-16T01:00:00Z");
  assert.equal(drafts.decisionDrafts["idea-851"].outcome, "accepted");
  assert.equal(drafts.routeSelectionDrafts["idea-851"].routeTarget, "Prototype");
  assert.equal(drafts.repositoryGateResolutions["idea-851"].result, "resolved");
});

test("Delivery handoff stays actionable until target application is proven", () => {
  const route = {
    rationale: "The accepted proposal is ready for Delivery.",
    source_custody: {
      classification: "existing-repo",
      owner: "governance-operations-console",
      rationale: "Existing source custody is resolved.",
      repository_gate_state: "resolved",
      repository_mode: "existing",
      source_ref: "repo://governance-operations-console",
    },
    target: "delivery",
  };
  const preparedEvent = proposalEvent({
    event_id: "proposal-event:851:handoff-prepared",
    event_type: "handoff-prepared",
    record_version: "version-20",
    occurred_at: "2026-08-16T03:00:00Z",
    receipt_refs: ["proposal-receipt:851:handoff-prepared"],
    status_after: "accepted",
    status_before: "accepted",
    summary: "Prepared the Delivery handoff.",
  });
  const preparedRecord = {
    createdAt: "2026-08-16T00:00:00Z",
    history: {
      events: [preparedEvent],
      next_cursor: null,
      proposal_id: "idea-851",
      record_version: "version-20",
      schema_version: 1,
    },
    projection: proposalProjection({
      handoff: {
        packet_ref: handoffRef19,
        state: "ready",
        target_receipt_ref: null,
        target_record_ref: null,
      },
      record_version: "version-20",
      route,
      status: "accepted",
    }),
  };

  const [preparedSurface] = projectProposalLiveRecords([preparedRecord]);
  const preparedDraft = projectProposalCanonicalDrafts([preparedRecord])
    .handoffDrafts["idea-851"];
  assert.equal(preparedSurface.status, "ready-to-route");
  assert.equal(preparedDraft.appliedAt, undefined);

  const appliedEvent = proposalEvent({
    event_id: "proposal-event:851:handoff-applied",
    event_type: "handoff-applied",
    occurred_at: "2026-08-16T04:00:00Z",
    receipt_refs: ["proposal-target-receipt:idea-851:abc123"],
    status_after: "accepted",
    status_before: "accepted",
    summary: "Applied the prepared Proposal handoff to Delivery.",
  });
  const appliedRecord = {
    ...preparedRecord,
    history: {
      ...preparedRecord.history,
      events: [preparedEvent, appliedEvent],
      record_version: "version-21",
    },
    projection: proposalProjection({
      handoff: {
        packet_ref: handoffRef19,
        state: "applied",
        target_receipt_ref: "proposal-target-receipt:idea-851:abc123",
        target_record_ref: "openproject://work_packages/901",
      },
      record_version: "version-21",
      route,
      status: "accepted",
    }),
  };
  const [appliedSurface] = projectProposalLiveRecords([appliedRecord]);
  const appliedDraft = projectProposalCanonicalDrafts([appliedRecord])
    .handoffDrafts["idea-851"];
  assert.equal(appliedSurface.status, "done");
  assert.deepEqual(projectPreparedProposalHandoff(appliedRecord), { notes: preparedEvent.summary, excerpt: false });
  assert.deepEqual(projectPreparedProposalHandoff({
    ...appliedRecord, history: { ...appliedRecord.history, events: [{ ...preparedEvent, record_version: "version-18" }, appliedEvent] },
  }), { notes: null, excerpt: false });
  assert.deepEqual(projectPreparedProposalHandoff({
    ...appliedRecord, history: { ...appliedRecord.history, events: [{ ...preparedEvent, summary: "n".repeat(1_000) }, appliedEvent] },
  }), { notes: "n".repeat(1_000), excerpt: true });
  assert.equal(appliedDraft.appliedAt, "2026-08-16T04:00:00Z");
  assert.equal(
    appliedDraft.appliedReceiptId,
    "proposal-target-receipt:idea-851:abc123",
  );
});

test("Prototype handoff stays actionable until OOS records the target acknowledgement", () => {
  const preparedEvent = proposalEvent({
    event_id: "proposal-event:851:handoff-prepared",
    event_type: "handoff-prepared",
    occurred_at: "2026-08-16T03:00:00Z",
    receipt_refs: ["proposal-receipt:851:handoff-prepared"],
    status_after: "accepted",
    status_before: "accepted",
    summary: "Prepared the Prototype handoff.",
  });
  const preparedRecord = {
    createdAt: "2026-08-16T00:00:00Z",
    history: {
      events: [preparedEvent],
      next_cursor: null,
      proposal_id: "idea-851",
      record_version: "version-21",
      schema_version: 1,
    },
    projection: proposalProjection({
      handoff: {
        packet_ref: handoffRef21,
        state: "ready",
        target_receipt_ref: null,
        target_record_ref: null,
      },
      record_version: "version-21",
      route: prototypeRoute(),
      status: "accepted",
    }),
  };
  const preparedDraft = projectProposalCanonicalDrafts([preparedRecord])
    .handoffDrafts["idea-851"];
  assert.equal(preparedDraft.appliedAt, undefined);

  const receiptRef = `proposal-prototype-target-receipt:proposal-851:${"8".repeat(64)}`;
  const appliedEvent = proposalEvent({
    event_id: "proposal-event:851:handoff-applied",
    event_type: "handoff-applied",
    occurred_at: "2026-08-16T04:00:00Z",
    receipt_refs: [receiptRef],
    status_after: "accepted",
    status_before: "accepted",
    summary: "Applied the prepared Proposal handoff to Prototype Studio.",
  });
  const appliedRecord = {
    ...preparedRecord,
    history: {
      ...preparedRecord.history,
      events: [preparedEvent, appliedEvent],
      record_version: "version-22",
    },
    projection: proposalProjection({
      handoff: {
        packet_ref: handoffRef21,
        state: "applied",
        target_receipt_ref: receiptRef,
        target_record_ref: "record://prototype-captures/proposal-851",
      },
      record_version: "version-22",
      route: prototypeRoute(),
      status: "accepted",
    }),
  };
  const appliedDraft = projectProposalCanonicalDrafts([appliedRecord])
    .handoffDrafts["idea-851"];
  assert.equal(appliedDraft.appliedAt, "2026-08-16T04:00:00Z");
  assert.equal(appliedDraft.appliedReceiptId, receiptRef);
});

function proposalProjection(overrides = {}) {
  return {
    body: "Build the live Proposal integration.",
    decision_notes: null,
    handoff: {
      packet_ref: null,
      state: "not-requested",
      target_receipt_ref: null,
      target_record_ref: null,
    },
    last_event_ref: null,
    projection_state: "current",
    proposal_id: "idea-851",
    record_project: "workspace-proposals",
    record_ref: "openproject://work_packages/851",
    record_system: "openproject",
    record_version: "version-17",
    route: null,
    schema_version: 1,
    source: {
      context_ref: { request_id: "request-851" },
      ingress: "console",
      native_ref: { request_id: "request-851" },
      surface: "governance-operations-console",
    },
    status: "captured",
    title: "Live Proposal integration",
    triage_summary: null,
    updated_at: "2026-08-16T00:00:00Z",
    ...overrides,
  };
}

function proposalHistory({ disposition = false, triage = false } = {}) {
  const events = [];
  if (triage) {
    events.push(proposalEvent({
      event_id: "proposal-event:851:triage",
      event_type: "triaged",
      occurred_at: "2026-08-16T01:00:00Z",
      receipt_refs: ["proposal-receipt:851:triage"],
      status_after: "triaged",
      status_before: "captured",
      summary: "The proposal is bounded enough for disposition.",
    }));
  }
  if (disposition) {
    events.push(proposalEvent({
      event_id: "proposal-event:851:disposition",
      event_type: "disposition-recorded",
      occurred_at: "2026-08-16T02:00:00Z",
      receipt_refs: ["proposal-receipt:851:disposition"],
      status_after: "accepted",
      status_before: "triaged",
      summary: "Accepted into Prototype.",
    }));
  }
  return {
    events,
    next_cursor: null,
    proposal_id: "idea-851",
    record_version: "version-17",
    schema_version: 1,
  };
}

function proposalEvent(overrides) {
  return {
    actor: { id: "operator:console-owner", kind: "operator" },
    command_id: "proposal-command:851:test",
    proposal_id: "idea-851",
    record_version: "version-17",
    schema_version: 1,
    ...overrides,
  };
}

function proposalCommandResult() {
  const projection = proposalProjection({
    last_event_ref: "proposal-event:851:triage",
    record_version: "version-18",
    status: "triaged",
    triage_summary: "Ready for disposition.",
    updated_at: "2026-08-16T01:00:00Z",
  });
  const event = proposalEvent({
    event_id: "proposal-event:851:triage",
    event_type: "triaged",
    occurred_at: "2026-08-16T01:00:00Z",
    receipt_refs: ["proposal-receipt:851:triage"],
    status_after: "triaged",
    status_before: "captured",
    summary: "Ready for disposition.",
  });
  return {
    command_id: "proposal-command:idea-851:triage:test",
    event,
    history: {
      events: [event],
      next_cursor: null,
      proposal_id: "idea-851",
      record_version: "version-18",
      schema_version: 1,
    },
    projection,
    receipt: {
      owner: "operator-orchestration-service",
      receipt_ref: "proposal-receipt:851:triage",
      recorded_at: "2026-08-16T01:00:00Z",
      record_ref: "openproject://work_packages/851",
      record_version: "version-18",
    },
    replayed: false,
    schema_version: 1,
  };
}

function proposalHandoffApplicationResult() {
  const projection = proposalProjection({
    decision_notes: "Accepted for governed Delivery.",
    handoff: {
      packet_ref: handoffRef21,
      state: "applied",
      target_receipt_ref: "proposal-target-receipt:idea-851:abc123",
      target_record_ref: "openproject://work_packages/901",
    },
    last_event_ref: "proposal-event:851:handoff-applied",
    record_version: "version-21",
    route: {
      rationale: "The accepted proposal is ready for Delivery.",
      source_custody: {
        classification: "existing-repo",
        owner: "governance-operations-console",
        rationale: "Existing source custody is resolved.",
        repository_gate_state: "resolved",
        repository_mode: "existing",
        source_ref: "repo://governance-operations-console",
      },
      target: "delivery",
    },
    status: "accepted",
    updated_at: "2026-08-16T04:00:00Z",
  });
  const event = proposalEvent({
    event_id: "proposal-event:851:handoff-applied",
    event_type: "handoff-applied",
    occurred_at: "2026-08-16T04:00:00Z",
    receipt_refs: ["proposal-target-receipt:idea-851:abc123"],
    status_after: "accepted",
    status_before: "accepted",
    summary: "Applied the prepared Proposal handoff to Delivery.",
  });
  return {
    application_id: "proposal-application:851:delivery-1",
    event,
    history: {
      events: [event],
      next_cursor: null,
      proposal_id: "idea-851",
      record_version: "version-21",
      schema_version: 1,
    },
    projection,
    receipt: {
      owner: "operator-orchestration-service",
      receipt_ref: "proposal-target-receipt:idea-851:abc123",
      recorded_at: "2026-08-16T04:00:00Z",
      source_record_ref: "openproject://work_packages/851",
      source_record_version: "version-21",
      target_record_ref: "openproject://work_packages/901",
      target_record_system: "openproject",
    },
    replayed: false,
    schema_version: 1,
  };
}

function prototypeRoute() {
  return {
    rationale: "Explore the accepted Proposal before Delivery commitment.",
    source_custody: {
      classification: "existing-repo",
      owner: "workspace-prototype-studio",
      rationale: "Prototype Studio owns the exploring capture.",
      repository_gate_state: "resolved",
      repository_mode: "existing",
      source_ref: "repo://workspace-prototype-studio",
    },
    target: "prototype",
  };
}

function proposalTargetPreparation() {
  return {
    schema_version: 1,
    workflow_id: "proposal-target-application",
    proposal: {
      proposal_id: "idea-851",
      record_ref: "openproject://work_packages/851",
      record_version: "version-21",
      handoff_packet_ref: handoffRef21,
      handoff_packet_digest: `sha256:${"3".repeat(64)}`,
      route: prototypeRoute(),
    },
    prototype_id: "prototype:proposal-851",
    authority_revision: "1".repeat(40),
    expected_state: {
      source_revision: "1".repeat(40),
      registry_digest: `sha256:${"2".repeat(64)}`,
      record_present: false,
      record_digest: null,
    },
    canonical_authority: {
      repo: "workspace-prototype-studio",
      branch: "main",
      record_root: "records/prototype-captures",
    },
    canonical_mutation: false,
  };
}

function proposalTargetResult({ status }) {
  const succeeded = status === "succeeded";
  const reviewRequired = status === "review-required";
  const receipt = {
    owner: "workspace-prototype-studio",
    prototype_id: "prototype:proposal-851",
    receipt_ref: `proposal-prototype-target-receipt:proposal-851:${"8".repeat(64)}`,
    recorded_at: "2026-10-04T18:00:00Z",
    target_record_ref: "record://prototype-captures/proposal-851",
  };
  return {
    schema_version: 1,
    workflow_id: "proposal-target-application",
    application_id: proposalTargetApplicationId("idea-851"),
    proposal_id: "idea-851",
    prototype_id: "prototype:proposal-851",
    session_ref: "console-session:idea-851:version-21",
    execution_ref: "console:proposal-target:idea-851:version-21",
    status,
    next_action: succeeded
      ? "prototype-landing"
      : reviewRequired
        ? "review-and-merge"
        : "continue",
    revision: reviewRequired ? 3 : 1,
    proposal: proposalTargetPreparation().proposal,
    target: {
      authority_revision: "1".repeat(40),
      expected_state: proposalTargetPreparation().expected_state,
    },
    preparation: reviewRequired
      ? {
          branch: `proposal-target/${"4".repeat(64)}`,
          base_commit: "1".repeat(40),
          file_count: 2,
          changed_paths: ["record.json", "history.json"],
          content_digest: `sha256:${"5".repeat(64)}`,
        }
      : null,
    review: reviewRequired
      ? {
          repository: "workspace-prototype-studio",
          number: 7,
          state: "open",
          branch: `proposal-target/${"4".repeat(64)}`,
          base_branch: "main",
          base_commit: "1".repeat(40),
          head_commit: "6".repeat(40),
          merged: false,
          merge_commit: null,
          human_reviewed: false,
        }
      : null,
    target_result: succeeded
      ? { receipt, result_digest: `sha256:${"9".repeat(64)}` }
      : null,
    proposal_acknowledgement: succeeded
      ? {
          replayed: false,
          projection: proposalProjection({
            handoff: {
              packet_ref: handoffRef21,
              state: "applied",
              target_receipt_ref: receipt.receipt_ref,
              target_record_ref: receipt.target_record_ref,
            },
            record_version: "version-22",
            route: prototypeRoute(),
            status: "accepted",
          }),
        }
      : null,
    failure: null,
    history: [{
      sequence: 1,
      at: "2026-10-04T18:00:00Z",
      status,
      details: null,
    }],
    canonical_target_mutation: succeeded,
    proposal_mutation: succeeded,
    runtime_activation: false,
  };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}


test("original event decisions accept the owner Unicode character limit and reject malformed history",()=>{
 const record=proposalCompletionRecord(),route=prototypeRoute();
 const event={schema_version:1,event_id:"event:original-decision",proposal_id:record.projection.proposal_id,record_version:record.projection.record_version,event_type:"disposition-recorded",status_before:"triaged",status_after:"accepted",actor:{kind:"operator",id:"original-reviewer"},receipt_refs:[],command_id:"command:original",summary:"Original summary",occurred_at:"2026-06-21T08:00:00Z",decision:{type:"disposition",outcome:"accepted",notes:"😀".repeat(2000),route}};
 const history={...record.history,events:[event]};assert.equal(assertProposalOosHistory(history),history);
 for (const [corrupt, reason] of [
  [value => { value.events[0].decision.notes += "x"; }, /Original decision evidence is invalid/],
  [value => { value.events[0].actor = null; }, /event does not satisfy the live contract/],
  [value => { value.events[0].proposal_id = "idea-852"; }, /conflicting event identities/],
  [value => { value.events.push(value.events[0]); }, /conflicting event identities/],
  [value => { value.next_cursor = "not-history"; }, /history does not satisfy the live contract/],
  [value => { value.events[0].decision.route.target = "unknown"; }, /Original decision evidence is invalid/],
 ]) {
  const value = structuredClone(history);
  corrupt(value);
  assert.throws(() => assertProposalOosHistory(value), reason);
 }
});

test("only verified caller-bound Proposal responses distinguish a new handoff from a retained review", async () => {
  const id = proposalTargetApplicationId("idea-851");
  const { record_version, record_ref, handoff_packet_ref } = proposalTargetPreparation().proposal;
  const empty = {schema_version:1, workflow_id:"proposal-target-application", status:"not-started",
    application_id:id, proposal_id:"idea-851", record_ref, record_version, handoff_packet_ref};
  function read(value) {
    return readProposalTargetApplication("idea-851", {env, fetchImpl: async (url, init) => {
      assert.equal(init.method, "GET");
      assert.equal(new URL(url).search, "?check=proposal");
      assert.equal(new URL(url).pathname, "/v1/proposal-target-applications/" + encodeURIComponent(id));
      return value instanceof Response ? value : canonicalSourceResponse(value, {
        recordRef:"oos://proposal-target-applications/" + id, sourceOwner:"operator-orchestration-service",
      });
    }});
  }
  const prior = proposalTargetResult({status:"review-required"});
  assert.deepEqual(await read(empty),empty);
  assert.deepEqual(await read(prior),prior);
  for (const value of [
    {...empty, application_id:id+"7"}, {...empty, handoff_packet_ref:""}, {...empty, extra:true},
    {...prior, proposal:{...prior.proposal, proposal_id:"idea-853"}}, {...prior, history:[]},
  ]) await assert.rejects(read(value), /could not be matched to this proposal/);
  await assert.rejects(read(jsonResponse(empty)), {status:502,code:"source_authority_invalid"});
  await assert.rejects(read(jsonResponse({code:"proposal_target_not_found"},404)), {status:404,code:"proposal_target_not_found"});
});

test("new capture cannot bypass the title limit, but an existing original remains recoverable", async () => {
  const title = "📌".repeat(120);
  const request = {requestId:"proposal-capture:limit", title: title + "x", body:"Keep this full description."};
  const writes = [];
  const fetchImpl = async (url, init) => {
    if (new URL(url).pathname === "/v1/ideas/lookup") return jsonResponse({error:"idea_not_found"},404);
    writes.push(JSON.parse(init.body));
    return jsonResponse({idea_id:"idea-852"},201);
  };
  await assert.rejects(captureProposal(request,{env,fetchImpl}), e => e.status === 400 && e.code === "proposal_title_invalid" && /120/.test(e.message));
  assert.deepEqual(writes, []);
  const found = await lookupCapturedProposal(request, {env,fetchImpl:async()=>jsonResponse({...request,idea_id:"idea-851"})});
  assert.equal(found.proposalId, "idea-851");
  assert.equal(await captureProposal({...request,title},{env,fetchImpl}), "idea-852");
  assert.deepEqual(writes.map(row=>[row.title,row.body]), [[title, request.body]]);
});

test("capture checks the description before contacting the service and allows lookup of a longer original", async () => {
  const body = "🌱".repeat(4096);
  const request = {requestId:"proposal-capture:description", title:"Weekly review", body: body + "x"};
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push(JSON.parse(init.body));
    if (new URL(url).pathname === "/v1/ideas/lookup") return jsonResponse({error:"idea_not_found"},404);
    return jsonResponse({idea_id:"idea-852"},201);
  };
  await assert.rejects(captureProposal(request,{env,fetchImpl}), {status:400,code:"proposal_description_invalid"});
  assert.deepEqual(calls, []);
  assert.equal((await lookupCapturedProposal(request, {env,fetchImpl:async()=>jsonResponse({...request,idea_id:"idea-851"})})).proposalId, "idea-851");
  assert.equal(await captureProposal({...request,body},{env,fetchImpl}), "idea-852");
  assert.equal(calls[1].body, body);
});

test("a Delivery link keeps the Proposal closed without claiming a transfer was recorded", async () => {
  const {proposalRequiredMove} = await import("../../src/domain-workspaces/proposal/read-model/proposal-required-move.ts");
  const move = proposalRequiredMove({status:"waiting-on-source",projectionState:"current",repoGate:{},
    deliveryLink:{recordRef:"openproject://work_packages/71",sourceState:"unavailable"}});
  assert.equal(move.target,"history");
  assert.match(move.description,/links to Delivery/);
  assert.doesNotMatch(move.description,/handoff is recorded/i);
});
