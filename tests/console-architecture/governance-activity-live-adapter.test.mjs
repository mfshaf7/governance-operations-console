import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import test from "node:test";

import {
  composeGovernanceActivity,
} from "../../src/governance-activity/governance-activity-composer.ts";
import {
  listOosGovernanceActivity,
} from "../../src/governance-activity/governance-activity-oos-client.ts";
import {
  listWgcfGovernanceActivity,
} from "../../src/governance-activity/governance-activity-wgcf-client.ts";

test("OOS workflow activity is authenticated, validated, and projected without rewriting owner facts", async (context) => {
  const requests = [];
  const server = createServer((request, response) => {
    requests.push({
      callerId: request.headers["x-oos-caller-id"],
      callerSecret: request.headers["x-oos-caller-secret"],
      url: request.url,
    });
    sendJson(response, oosPage());
  });
  const baseUrl = await listen(server);
  context.after(() => server.close());

  const result = await listOosGovernanceActivity({ env: liveEnv(baseUrl) });

  assert.equal(result.events.length, 1);
  assert.equal(result.events[0].eventId, "workflow-event:1");
  assert.deepEqual(result.events[0].nextActions, [
    { action: "inspect-receipt", ownerRef: "operator-orchestration-service", reviewAt: null },
  ]);
  assert.equal(result.sources[0].sourceId, "oos:lifecycle-transition");
  assert.deepEqual(requests, [{
    callerId: "governance-operations-console",
    callerSecret: "oos-test-secret",
    url: "/v1/workflow-activity?limit=100",
  }]);
});

test("WGCF history preserves authority, evidence routes, and explicit next action", async (context) => {
  const requests = [];
  const server = createServer((request, response) => {
    requests.push({
      callerId: request.headers["x-wgcf-caller-id"],
      callerSecret: request.headers["x-wgcf-caller-secret"],
      url: request.url,
    });
    sendJson(response, wgcfPage());
  });
  const baseUrl = await listen(server);
  context.after(() => server.close());

  const result = await listWgcfGovernanceActivity({
    env: liveEnv(baseUrl),
    now: new Date("2026-09-28T00:05:00.000Z"),
  });

  assert.equal(result.events.length, 1);
  assert.equal(result.events[0].eventId, "wgcf:wgh_test");
  assert.equal(result.events[0].receiptRef, "wgcf://receipts/readiness-1");
  assert.deepEqual(result.events[0].nextActions, [
    { action: "repair-source", ownerRef: "owner-repo", reviewAt: null },
  ]);
  assert.equal(result.events[0].source.authority, "workspace-governance-control-fabric");
  assert.deepEqual(requests, [{
    callerId: "governance-operations-console",
    callerSecret: "wgcf-test-secret",
    url: "/v1/governance-history?limit=100",
  }]);
});

test("live composition remains explicitly partial when one owner is not configured", async (context) => {
  const server = createServer((_request, response) => sendJson(response, oosPage()));
  const baseUrl = await listen(server);
  context.after(() => server.close());

  const result = await composeGovernanceActivity({
    env: {
      OOS_BASE_URL: baseUrl,
      OOS_CALLER_SECRET: "oos-test-secret",
    },
    now: new Date("2026-09-28T00:05:00.000Z"),
  });

  assert.equal(result.mode, "live");
  assert.equal(result.status, "partial");
  assert.equal(result.events.length, 1);
  assert.equal(result.sources.find((source) => source.owner === "workspace-governance-control-fabric")?.state, "unavailable");
});

test("no configured owner returns disconnected preview and configured failure never substitutes fixtures", async () => {
  const disconnected = await composeGovernanceActivity({ env: {} });
  assert.equal(disconnected.mode, "disconnected-preview");
  assert.deepEqual(disconnected.events, []);

  const unavailable = await composeGovernanceActivity({
    env: {
      OOS_BASE_URL: "http://127.0.0.1:1",
      OOS_CALLER_SECRET: "oos-test-secret",
    },
  });
  assert.equal(unavailable.mode, "live");
  assert.equal(unavailable.status, "offline");
  assert.deepEqual(unavailable.events, []);
});

test("malformed and conflicting owner projections fail closed", async (context) => {
  const malformedServer = createServer((_request, response) => {
    sendJson(response, { ...oosPage(), events: [{ event_id: "missing-contract" }] });
  });
  const malformedUrl = await listen(malformedServer);
  context.after(() => malformedServer.close());
  await assert.rejects(
    listOosGovernanceActivity({ env: liveEnv(malformedUrl) }),
    /invalid|must be an object/i,
  );

  const conflictServer = createServer((request, response) => {
    if (request.url.startsWith("/v1/workflow-activity")) {
      const page = oosPage();
      page.events[0].event_id = "wgcf:wgh_test";
      sendJson(response, page);
      return;
    }
    sendJson(response, wgcfPage());
  });
  const conflictUrl = await listen(conflictServer);
  context.after(() => conflictServer.close());
  await assert.rejects(
    composeGovernanceActivity({ env: liveEnv(conflictUrl) }),
    /conflicting owner projections/i,
  );
});

test("browser activity runtime cannot read owner credentials and exports bounded projection metadata", () => {
  const browserSource = readFileSync(
    new URL("../../src/governance-activity/use-governance-activity-runtime.ts", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(browserSource, /OOS_CALLER_SECRET|WGCF_CALLER_SECRET|x-oos-caller|x-wgcf-caller/);

  const panelSource = readFileSync(
    new URL("../../src/console-shell/activity/use-console-activity-controller.ts", import.meta.url),
    "utf8",
  );
  assert.match(panelSource, /projectionStatus:\s*currentPage\.status/);
  assert.match(panelSource, /sources:\s*currentPage\.sources/);
  assert.match(panelSource, /schemaVersion:\s*3/);
});

function oosPage() {
  return {
    positions: ["workflow_position"],
    artifact_type: "workflow-activity-page",
    events: [{
      action: { id: "transition.recorded", label: "Transition recorded" },
      actor: { kind: "agent", ref: "agent-gary" },
      causation_id: "command:1",
      category: "transition",
      correlation_id: "correlation:1",
      durability: "source-projected",
      event_id: "workflow-event:1",
      evidence_refs: ["oos://evidence/1"],
      next_actions: [{
        action: "inspect-receipt",
        owner_ref: "operator-orchestration-service",
        review_at: null,
      }],
      occurred_at: "2026-09-28T00:00:00.000Z",
      outcome: "succeeded",
      receipt_ref: "oos://receipt/1",
      source: {
        authority: "operator-orchestration-service",
        label: "Lifecycle transition",
        mode: "source-projected",
        owner: "operator-orchestration-service",
        ref: "lifecycle-transition:1",
        revision: "revision:1",
      },
      subject: { kind: "transition", label: "Proposal to Prototype", ref: "transition:1" },
      summary: "The transition was recorded.",
    }],
    filters: { category: null, outcome: null, source_id: null, subject_ref: null },
    next_cursor: null,
    observed_at: "2026-09-28T00:01:00.000Z",
    projection_status: "current",
    schema_version: 1,
    sources: [{
      authority: "operator-orchestration-service",
      error_code: null,
      event_count: 1,
      observed_at: "2026-09-28T00:01:00.000Z",
      owner: "operator-orchestration-service",
      source_id: "lifecycle-transition",
      source_revision: "revision:1",
      state: "current",
      truncated: false,
    }],
  };
}

function wgcfPage() {
  return {
    authority_boundary: authorityBoundary(),
    filters: { category: null, outcome: null, subject: null },
    page: { positions: ["governance_position"], has_more: false, limit: 100, next_cursor: null, returned: 1 },
    projection_state: "complete",
    records: [{
      action: "readiness-evaluated",
      actor: "agent-gary",
      authority_boundary: authorityBoundary(),
      category: "readiness",
      evidence_routes: [
        { ref: "wgcf://receipts/readiness-1", route_type: "readiness-receipt" },
        { ref: "wgcf://runs/readiness-1", route_type: "validation-run" },
      ],
      freshness: "current",
      history_id: "wgh_test",
      metadata: { correlation_id: "correlation:1" },
      next_action: { action: "repair-source", owner_repo: "owner-repo" },
      occurred_at: "2026-09-28T00:02:00.000Z",
      outcome: "blocked",
      source: "readiness-receipts",
      subject: "delivery-900",
      summary: "Readiness is blocked by stale source evidence.",
    }],
    schema_version: 1,
    sources: [{
      category: "readiness",
      id: "readiness-receipts",
      reason_code: null,
      scanned: 1,
      state: "available",
      truncated: false,
    }],
  };
}

function authorityBoundary() {
  return {
    approval_source: false,
    owner_repo: "workspace-governance-control-fabric",
    role: "runtime-evidence-projection",
  };
}

function liveEnv(baseUrl) {
  return {
    OOS_BASE_URL: baseUrl,
    OOS_CALLER_ID: "governance-operations-console",
    OOS_CALLER_SECRET: "oos-test-secret",
    WGCF_BASE_URL: baseUrl,
    WGCF_CALLER_ID: "governance-operations-console",
    WGCF_CALLER_SECRET: "wgcf-test-secret",
  };
}

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve(`http://127.0.0.1:${address.port}`);
    });
  });
}

function sendJson(response, value) {
  response.writeHead(200, { "Content-Type": "application/json" });
  response.end(JSON.stringify(value));
}

import { activitySelection } from "../../src/governance-activity/governance-activity-query.ts";
function exampleStreams({ workflow = 52, governance = 3, tied = false } = {}) {
  const calls = [];
  const fetchImpl = async url => {
    const u = new URL(url);
    calls.push(u);
    const workflowSource=u.pathname.includes("workflow-activity");
    const page=workflowSource?oosPage():wgcfPage();
    const rows=workflowSource?page.events:page.records;
    const size=Number(u.searchParams.get("limit"));
    const total=workflowSource?workflow:governance;
    const start=Number(u.searchParams.get("cursor")||0);
    const batch=Array.from({length:Math.min(size,total-start)},(_,i)=>{
      const index=start+i;
      const occurred_at=new Date(Date.UTC(2026,11,17,12,0,-(tied?0:workflowSource?index:index*300+1))).toISOString();
      return workflowSource ? {...rows[0],event_id:"workflow:"+index,occurred_at,summary:index===451?"Needle":"Event"}:
        {...rows[0],history_id:"wgh_"+index,occurred_at};
    });
    const positions=batch.map((_,i)=>String(start+i+1));
    const next=start+batch.length<total?positions.at(-1):null;
    if(workflowSource) Object.assign(page,{events:batch,positions,next_cursor:next});
    else {
      page.records=batch;
      Object.assign(page.page,{limit:size,positions,next_cursor:next,has_more:Boolean(next),returned:batch.length});
    }
    return Response.json(page);
  };
  return {calls,read:args=>composeGovernanceActivity({env:liveEnv("http://127.0.0.1:9999"),fetchImpl,
    selection:activitySelection(new URLSearchParams(args))})};
}

test("head requests eight per owner; skewed and tied streams advance only consumed positions",async()=>{
  for (const tied of [false,true]) {
    const {calls,read}=exampleStreams({tied});
    const head=await read({});
    assert.equal(head.events.length,8);assert.equal(calls.length,2);
    assert.ok(calls.every(u=>u.searchParams.get("limit")==="8"&&u.searchParams.get("window")==="true"));
    const all=[];let cursor;
    do {
      const page=await read({view:"history",...(cursor?{cursor}:{})});
      assert.ok(page.events.length<=25);
      all.push(...page.events);
      cursor=page.nextCursor;
      assert.ok(all.length<=55);
    } while(cursor);
    assert.equal(new Set(all.map(e=>e.eventId)).size,55);
    assert.equal(all.length,55);
    assert.deepEqual(head.events,all.slice(0,8));
    for(let i=1;i<all.length;i++)assert.ok(Date.parse(all[i-1].occurredAt)>=Date.parse(all[i].occurredAt));
  }
});

test("sparse search advances past empty windows, rejects changed filters and skips unselected owner",async()=>{
  const {calls,read}=exampleStreams({workflow:500});
  const args={view:"history",source:"operator-orchestration-service",q:"Needle",start:"2026-12-16T00:00:00.000Z"};
  const first=await read(args);
  assert.equal(first.events.length,0);assert.ok(first.nextCursor);
  assert.ok(calls.every(u=>u.pathname.includes("workflow-activity")&&u.searchParams.get("start")===args.start));
  await assert.rejects(read({...args,cursor:first.nextCursor, q:"changed"}),/Invalid activity/);
  const next=await read({...args,cursor:first.nextCursor});
  assert.deepEqual(next.events.map(e=>e.eventId),["workflow:451"]);
  assert.equal(next.nextCursor,null);
  for (const bad of ["view=history&start=2026-02-30T00:00:00.000Z","source=all","view=history&source=x","view=history&q=a&q=b","cursor=bogus","view=history&outcome=constructor"]) {
    assert.throws(()=>activitySelection(new URLSearchParams(bad)),/Invalid activity/);
  }
});

test("an authorization failure takes precedence over partial data", async()=>{
  await assert.rejects(composeGovernanceActivity({env:liveEnv("http://127.0.0.1:9999"),
    fetchImpl:async url=>url.includes("workflow-activity")?Response.json(oosPage()):Response.json({},{status:403})
  }),e=>e.status===403);
});

test("technical evidence reads only the chosen owner and rejects mismatched records", async () => {
  const { readActivityDetail } = await import("../../src/governance-activity/governance-activity-detail.ts");
  const calls = [];
  const options = { env: liveEnv("http://127.0.0.1:9999"), fetchImpl: async url => {
    calls.push(new URL(url));
    if (url.includes("workflow-activity")) return Response.json(oosPage());
    const { records, authority_boundary } = wgcfPage();
    return Response.json({ schema_version: 1, projection_state: "complete", authority_boundary, record: records[0] });
  }};
  const wgcf = new URLSearchParams({ view:"detail", source:"workspace-governance-control-fabric", id:"wgcf:wgh_test" });
  const workflow = new URLSearchParams({ view:"detail", source:"operator-orchestration-service", id:"workflow-event:1" });
  assert.equal((await readActivityDetail(wgcf, options)).receiptRef, "wgcf://receipts/readiness-1");
  assert.equal((await readActivityDetail(workflow, options)).id, "workflow-event:1");
  assert.equal(calls.length, 2);
  assert.equal(calls[0].pathname, "/v1/governance-history/wgh_test");
  assert.equal(calls[1].searchParams.get("event_id"), "workflow-event:1");
  wgcf.set("id", "wgcf:../secret");
  await assert.rejects(readActivityDetail(wgcf, options), e => e.status === 400);
  workflow.set("id", "other");
  await assert.rejects(readActivityDetail(workflow, options), /Unmatched/);
});

test("history can continue available events while missing coverage stays explicit", async () => {
  const env = { OOS_BASE_URL:"http://127.0.0.1:9999", OOS_CALLER_SECRET:"example" };
  const read = cursor => composeGovernanceActivity({env, selection:activitySelection(new URLSearchParams({
    view:"history", ...(cursor ? {cursor} : {}),
  })), fetchImpl:async url => {
    const page = oosPage(), more = new URL(url).searchParams.has("cursor");
    page.events = Array.from({length:more?1:25}, (_,i) => ({...page.events[0],event_id:"event:"+ (more?25:i)}));
    page.positions=page.events.map((_,i)=>String(more?26:i+1));
    page.next_cursor=more?null:"25";
    return Response.json(page);
  }});
  const first = await read();
  assert.equal(first.status, "partial");
  assert.ok(first.nextCursor);
  const last = await read(first.nextCursor);
  assert.equal(last.events.length, 1);
  assert.equal(last.status, "partial");
  assert.equal(last.nextCursor,null);
});

test("history narrows both streams on source words and keeps exact matching in the Console", async () => {
  const seen = [];
  async function read(q) {
    seen.length=0;
    return composeGovernanceActivity({env:liveEnv("http://127.0.0.1:9999"),
      selection:activitySelection(new URLSearchParams({view:"history",q})),
      fetchImpl:async (url,init)=>{
        assert.ok(!new URL(url).searchParams.has("q"));
        seen.push(init.headers["x-activity-contains"]);
        // Returning every row simulates a service without the additive hint.
        return Response.json(url.includes("workflow-activity")?oosPage():wgcfPage());
      }});
  }
  const receipt=await read("wgcf://receipts/readiness-1");
  assert.deepEqual(receipt.events.map(e=>e.eventId),["wgcf:wgh_test"]);
  assert.deepEqual(seen,["receipts","receipts"]);
  assert.equal((await read("readiness nonmatching")).events.length,0);
  for (const q of ["Recorded","Evidence access","Saved record access","Governance receipt","Delivery planning evidence","SHA256","例子"]) {
    await read(q);
    assert.deepEqual(seen,[undefined,undefined]);
  }
  await read("validation-readiness-f8ab23");
  assert.deepEqual(seen,["f8ab23","f8ab23"]);
});
