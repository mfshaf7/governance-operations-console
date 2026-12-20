import assert from "node:assert/strict";
import test from "node:test";
import {createPriorityIndex} from "../../src/domain-workspaces/proposal/server/proposal-priority-index.ts";
import {actionDigest, proposalActionPages} from "../../src/domain-workspaces/proposal/live-runtime/proposal-action-pages.ts";
import {projectProposalOwnerAttention} from "../../src/domain-workspaces/proposal/read-model/attention-source.ts";
import {projectCommandCenterAttention} from "../../src/command-center/read-model/command-center-attention.ts";
import {matchesAttention, rankAttention} from "../../src/command-center/read-model/attention-window.ts";

const at = new Date().toISOString();
const actions = Array.from({length:10000}, (_,i) => ({
  title:i === 9997 ? "Late Ω🌱 NeedLe + %_#" : "Project name " + i, id:"idea-"+(10000-i),
  status:["captured","ready-to-route","triaged"][i%3], updatedAt:at, version:"version-7",
}));
const tag = "sha256:" + "a".repeat(64);
const signal = new AbortController().signal;
const keys = actions.map(({id,status})=>({id,status}));
const first = actions.slice(0,100);
const pages = await Promise.all(Array.from({length:100},async (_,i)=>({
  start:i*100,cursor:i ? String(i) : null,digest:await actionDigest(actions.slice(i*100,i*100+100))
})));
const signature = await actionDigest(pages.map(p=>p.digest));
const lifecycle = {captured:3334,triaged:3333,accepted:3333,implemented:0,parked:0,rejected:0};
function snapshot(extra) {
  const payload = {mode:"live",status:"current",observedAt:at,records:[],lifecycle,
    coverage:{complete:true,loaded:10000,total:10000,next_cursor:null,detail:null},...extra};
  return projectProposalOwnerAttention({state:"current",payload,capturedAt:at});
}

test("a complete overview narrows a late match and preserves the original Focus fields, order, links and totals",async()=>{
  const cache = createPriorityIndex();
  try {
    for (const [i,p] of pages.entries()) {
      assert.equal(cache.lookup("scope",signature),null);
      await cache.add("scope",p.cursor,pages[i+1]?.cursor ?? null,actions.slice(p.start,p.start+100),p.digest,false);
    }
    const index = cache.lookup("scope",signature);
    assert.equal(index.size,10000);
    assert.equal(cache.lookup("other",signature),null);
    assert.equal(cache.lookup("scope","b".repeat(64)),null);
    assert.deepEqual(index.search("needle"),{examined:1,matches:[9997]});
    assert.deepEqual(index.search("absent-unique"),{examined:0,matches:[]});
    const handle = proposalActionPages(keys,pages,10000,first,tag);
    const requests = [];
    const transport = async (url,{headers,signal})=>{
      assert.equal(url,"/api/proposals?view=priorities");
      assert.equal(headers["X-Proposal-Version"],tag);
      assert.equal(headers["X-Proposal-Index"],signature);
      signal.throwIfAborted();
      const q = headers["X-Proposal-Query"];
      const positions = headers["X-Proposal-Positions"]?.split(",").map(Number);
      requests.push(q ? "search" : "page");
      const matches = q && index.search(decodeURIComponent(q)).matches;
      if (positions) assert(positions.length<=100);
      const result = positions ? {actions:index.page(positions)} : {matches,total:matches.length};
      return Response.json({...result,size:index.size},{headers:{"X-Proposal-Version":tag,"X-Proposal-Index":signature}});
    };
    const full = snapshot({actions});
    // A retained row shares the same sort range as the indexed rows.
    const extra = {...full.candidates[1],candidateId:"proposal:idea-305a:proposal.triage",
      dedupeKey:"extra",subject:{...full.candidates[1].subject,title:"Another project name"}};
    const reference = projectCommandCenterAttention([{...full,candidates:[...full.candidates,extra]}],at);
    const deferred = snapshot({actionPages:{...handle,
      search:(q,s)=>handle.search(q,s,transport),
      select:(p,s)=>handle.select(p,s,transport),
      read:()=>assert.fail("a warm query must not read source pages")}});
    const actual = projectCommandCenterAttention([{...deferred,candidates:[extra]}],at);
    for (const query of ["needle","🌱","ω🌱","%_#","+","id","idea-73","review","workspace-proposals",
        "workspace proposals","start triage","record disposition","review handoff","project name","not in title"]) {
      requests.length = 0;
      const filter = {query,urgency:"all"};
      const expected = reference.candidates.filter(c=>matchesAttention(c,filter));
      const read = await rankAttention(actual,filter,signal);
      const offsets = [...new Set([0,100,Math.max(0,Math.floor((expected.length-1)/100)*100)])];
      for (const offset of offsets) {
        const view = await read(offset,signal);
        assert.equal(view.total,expected.length,query);
        assert.deepEqual(view.rows,expected.slice(offset,offset+100),query);
      }
      assert.equal(requests.filter(r=>r==="search").length,1);
      assert(requests.length <= 1+offsets.length);
    }
    // A server restart between the search and the page read keeps the
    // existing order, and only the matched source page is read again.
    const backfill = [];
    const evicted = snapshot({actionPages:{...handle,
      search:(q,s)=>handle.search(q,s,transport),
      select:async()=>null,
      read:async i=>{backfill.push(i);return actions.slice(i*100,(i+1)*100);}}});
    const page = await rankAttention(projectCommandCenterAttention([evicted],at),{query:"needle",urgency:"all"},signal);
    const result = await page(0,signal);
    assert.deepEqual(result.rows,full.candidates.filter(c=>c.subject.ref==="idea-3"));
    assert.deepEqual(backfill,[99]);
    const before = requests.length;
    const high = await rankAttention(actual,{query:"late",urgency:"high"},signal);
    assert.equal((await high(0,signal)).total,0);
    assert.equal(requests.length,before);
  } finally { cache.drop(); }
});

test("a partial, expired, unconfirmed or over-budget index cannot answer even an empty search",async t=>{
  t.mock.timers.enable({apis:["Date"],now:1});
  const index = createPriorityIndex();
  const signature = await actionDigest(["one","two"]);
  const start = () => index.add("A",null,"next",first,"one",false);
  try {
    await start();
    await index.add("A","wrong",null,first,"two",false);
    assert.equal(index.lookup("A",signature),null);
    await index.add("A","next",null,first,"two",true);
    assert.equal(index.lookup("A",signature),null);
    await start();
    await index.add("A","next",null,first,"two",false);
    assert.equal(index.lookup("A",signature).size,200);
    t.mock.timers.tick(300000);
    assert.equal(index.lookup("A",signature),null);
    await start();
    await index.add("A","next",null,[{...actions[0],title:"a".repeat(4000001)}],"two",false);
    assert.equal(index.lookup("A",signature),null);
  } finally { index.drop(); }
});

test("only a confirmed miss falls back, while denial, change, interruption and invalid matches fail closed",async()=>{
  const handle = proposalActionPages(keys,pages,10000,first,tag);
  const reply = (data,signatureValue=signature) => async ()=>Response.json({size:keys.length,...data},
    {headers:{"X-Proposal-Index":signatureValue,"X-Proposal-Version":tag}});
  assert.equal(await handle.search("late",signal,reply({available:false})),null);
  assert.equal(await handle.select([1],signal,reply({available:false})),null);
  for (const status of [401,403,409,503]) {
    const denied = async()=>new Response(null,{status});
    await assert.rejects(handle.search("late",signal,denied),{status});
    await assert.rejects(handle.select([1],signal,denied),{status});
  }
  for (const data of [{matches:[1,1],total:2},{matches:[-1],total:1},{matches:[10000],total:1},
    {matches:[0],total:0},{matches:[],total:0,size:1}])
    await assert.rejects(handle.search("late",signal,reply(data)),{status:409});
  await assert.rejects(handle.search("late",signal,reply({matches:[],total:0},"x")),{status:409});
  await assert.rejects(handle.select([5],signal,reply({actions:[actions[4]]})),{status:409});
  await assert.rejects(handle.search("late",AbortSignal.abort(),()=>assert.fail("cancelled")),{name:"AbortError"});
});

test("varied long titles, short queries and bucket collisions retain exact literal search",async()=>{
  const cache = createPriorityIndex();
  try {
    let seed = 37;
    const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
    const varied = actions.map((a,i)=>({...a,title:i===12 ? "项目 🌱 Ω" :
      Array.from({length:120},()=>alphabet[(seed = seed * 16807 % 2147483647) % alphabet.length]).join("")}));
    const digests = [];
    for (let start=0;start<varied.length;start+=100) {
      const slice = varied.slice(start,start+100);
      const digest = await actionDigest(slice);
      digests.push(digest);
      await cache.add("scope",start ? String(start) : null,start+100 < varied.length ? String(start+100) : null,slice,digest,false);
    }
    const index = cache.lookup("scope",await actionDigest(digests));
    assert.equal(index.size,10000);
    // ID, title and label matches can overlap. Validate the exact union.
    for (const query of ["x","x1","xy2","mxcf","🌱","项目","ω","%","idea-577","01"]) {
      const expected = varied.flatMap((r,i)=>r.id.includes(query)||r.title.toLowerCase().includes(query)?[i]:[]);
      assert.deepEqual(index.search(query).matches.sort((a,b)=>a-b),expected,query);
    }
  } finally { cache.drop(); }
});
