import {repositoryRegisterFacts} from "../../src/domain-workspaces/repository/live-runtime/repository-custody-live-projection.ts";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import test from "node:test";
import {repositoryUiFixture} from "../support/repository-ui-fixture.mjs";
import {readCommittedRepositoryStatus} from "../../src/domain-workspaces/repository/server/repository-registration-read.ts";
import {readRepositoryRegister} from "../../src/domain-workspaces/repository/server/repository-register-query.ts";
import {repositoryStage, onboardingAction} from "../../src/domain-workspaces/repository/read-model/repository-register-selection.ts";

const sha = text => createHash("sha256").update(text).digest("hex");
const sorted = obj => Array.isArray(obj) ? obj.map(sorted) :
  obj && typeof obj === "object" ? Object.fromEntries(Object.keys(obj).sort().map(k => [k, sorted(obj[k])])) : obj;
const revision = "a".repeat(40);

test("a verified registration reply must cover exactly the selected repositories", async () => {
  const names = ["example", "existing", "unknown"];
  const [review, active, absent] = names.map(name => sha("repo:" + name));
  const selection = [active, review, absent].sort();
  const records = selection.map(key => key === active ?
    {key, phase:"inventory", version:2, status:"active", lifecycle:"platform-integrated"} :
    key === review ? {key, phase:"intake", version:1, status:"admitted"} : {key, phase:"absent"});
  const read = (change = {}, badDigest = false) => readCommittedRepositoryStatus(names, {
    config:{baseUrl:"https://service.invalid", callerId:"reader", callerSecret:"synthetic"},
    fetchImpl:async (url, options) => {
      const params = new URL(url).searchParams;
      assert.equal(params.get("view"), "repositories");
      assert.deepEqual(params.getAll("key"), selection);
      assert(!names.some(name => url.includes(name)));
      assert.equal(options.headers["x-wgcf-caller-id"], "reader");
      const body = {schema_version:1, artifact_type:"workspace-repository-statuses", projection_state:"current",
        authority_revision:revision, selection, records, ...change};
      return Response.json({...body, projection_digest:"sha256:" + sha(badDigest ? "wrong" : JSON.stringify(sorted(body)))});
    },
  });
  assert.deepEqual(await read(), {authority:{revision},
    inventory:[{kind:"repo",record_id:"repo:existing",record_version:2,posture:"active",lifecycle:"platform-integrated"}],
    intake:[{kind:"repo",name:"example",status:"admitted"}]});
  for (const change of [{selection:[...selection].reverse()}, {projection_state:"stale"}, {authority_revision:""},
    {records:records.slice(1)}, {records:[records[1], ...records.slice(1)]},
    {records:records.map(r => r.key === absent ? {...r,status:"active"} : r)}]) {
    await assert.rejects(read(change), /could not be verified/);
  }
  await assert.rejects(read({}, true));
});

const {result, continuity} = await repositoryUiFixture();
const registration = async () => ({schema_version:1,mode:"not-configured",projected_at:"2026-12-20T00:00:00Z"});

test("stage labels distinguish review from activation and both remain onboarding", async () => {
  const name = result.request.requested_custody.workspace_owner_ref.slice(5);
  for (const [status,label,button] of [["proposed","Review pending","Continue review in Registry"],
    ["admitted","Activation required","Review activation in Registry"]]) {
    const read = q => readRepositoryRegister(new URLSearchParams({q}),undefined,{
      readInventory:async () => ({authority:{revision}, inventory:[], intake:[{kind:"repo",name,status}]}),
      readCustody:async () => ({records:[repositoryRegisterFacts(result)],next_cursor:null}), readRegistrations:registration});
    for (const term of [label,"Onboarding","Private"]) {
      const {records:[record],page} = await read(term);
      assert.equal(record.admissionState,"ready");
      assert.equal(repositoryStage(record),label);
      assert.equal(onboardingAction(record),button);
      assert.equal(page.counts.ready,1);
      assert.equal(page.count_cursor,null);
    }
    assert.equal((await read("Registered")).records.length,0);
  }
});

test("counts continue after inspected pages and refuse a changed registration version", async () => {
  const visits = [];
  let current = revision;
  const source = {
    readInventory:async names => {
      assert.equal(names.length,25);
      return {...continuity,authority:{revision:current}};
    },
    readRegistrations:registration,
    readCustody:async cursor => {
      const start = Number(cursor);
      visits.push(start);
      const records = Array.from({length:25},(_,i) => {
        const entry = structuredClone(result);
        const name = "workspace-" + (i+start);
        entry.request.request_id = name;
        entry.request.requested_custody.workspace_owner_ref = "repo:" + name;
        entry.provider_readback.repository_identity.provider_repository_id = String(90000+i+start);
        entry.provider_readback.canonical_name = name;
        return entry;
      });
      return {records:records.map(repositoryRegisterFacts), next_cursor:start < 100 ? String(start+25) : null};
    },
  };
  const read = (params,signal) => readRepositoryRegister(new URLSearchParams(params),signal,source);
  const {page} = await read({});
  assert.equal(page.counts.ready,25);
  const rest = {view:"summary", cursor:page.count_cursor};
  const totals = await read(rest);
  assert.equal(totals.counts.ready,100);
  assert.equal(totals.next_cursor,null);
  assert.deepEqual(visits,[0,25,50,75,100]);
  await assert.rejects(read({...rest,q:"changed"}),/different search/);
  await assert.rejects(read({},AbortSignal.abort()),{name:"AbortError"});
  assert.equal(visits.length,5);
  current = "b".repeat(40);
  await assert.rejects(read(rest),{status:409});
  await assert.rejects(read({cursor:page.next_cursor}),{status:409});
});

test("verified list entries match the full setup, preserve private search and reject mixed or stale pages", async () => {
  const {listRepositoryRegisterRows} = await import("../../src/domain-workspaces/repository/server/repository-custody-oos-client.ts");
  const {canonicalSourceResponse,assertCanonicalSourceRequest} = await import("../support/console-source-projection.mjs");
  const {projectRepositoryRegisterRow,projectRepositoryProvisioningResults} = await import(
    "../../src/domain-workspaces/repository/live-runtime/repository-custody-live-projection.ts");
  const env = {OOS_CALLER_ID:"governance-operations-console",OOS_BASE_URL:"http://127.0.0.1:8080",
    GOVERNANCE_CONSOLE_OPERATOR_ID:"operator:example",OOS_CALLER_SECRET:"test-only"};
  const row = repositoryRegisterFacts(result);
  const page = {schema_version:1,view:"register-rows",records:[row],next_cursor:null};
  const cursor = "a".repeat(64);
  const read = (body, {at=null,bound=at,freshnessState="current",denied=false}={}) =>
    listRepositoryRegisterRows(at,{env,fetchImpl:async (url,init)=>{
      assert.equal(new URL(url).searchParams.get("view"),"register-rows");
      assert.equal(new URL(url).searchParams.get("cursor"),at);
      assertCanonicalSourceRequest(init);
      if (denied) return Response.json({message:"Access changed"},{status:403});
      const query = (bound ? "cursor="+bound+"&" : "") + "limit=25&view=register-rows";
      return canonicalSourceResponse(body,{
        recordRef:"oos://repository-custody/requests", sourceOwner:"operator-orchestration-service",
        sourceRef:"oos://v1/repository-custody/requests?view="+sha(query),
      },{freshnessState});
    }});
  const {records} = await read(page);
  const projected = projectRepositoryRegisterRow(records[0]);
  assert.deepEqual(projected,projectRepositoryProvisioningResults([],{result})[0]);
  assert.equal(projected.custody.verifiedRequestId,result.request.request_id);
  assert.deepEqual(await read(page,{at:cursor}),{records,next_cursor:null});
  await assert.rejects(read(page,{at:cursor,bound:null}),/binding/);
  await assert.rejects(read(page,{freshnessState:"stale"}));
  await assert.rejects(read(page,{denied:true}),{status:403});
  for(const invalid of [
    {...page,view:"register"},{...page,records:[row,row]},
    {...page,records:[{...row,approval_ref:{}}]},
    {...page,records:[{...row,url:"https://github.com/other/other"}]},
    {...page,records:[{...row,provider_repository_id:""}]},
    {...page,records:[{...row,visibility:"unknown"}]},
    {...page,records:[{...row,receipt_id:""}]},
    {...page,records:[{...row,owner:"../elsewhere"}]},
    {...page,next_cursor:cursor},
  ]) await assert.rejects(read(invalid),{code:"repository_custody_page_invalid"});
});
