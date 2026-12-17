import assert from "node:assert/strict";
import {projectAgentOwnerSnapshot} from "../../src/console-shell/context/agent-workspace-context.ts";
import test from "node:test";
import {ownerAttentionSnapshot,ownerActionCandidate} from "../../src/console-integration/live-attention.ts";
import {projectCommandCenterAttention} from "../../src/command-center/read-model/command-center-attention.ts";
import {projectWorkspacePulseFromAttention} from "../../src/command-center/read-model/workspace-pulse.ts";
import {activityPresentation,isRoutineActivityRead} from "../../src/console-shell/activity/console-activity-view-model.ts";
import {readActivityHistory,activityRange,appendHistory} from "../../src/console-shell/activity/activity-history-page.ts";

const now=Date.parse("2026-10-01T00:00:00Z");
const registration={id:"proposal",label:"Proposal",disposition:"admitted",reason:"Owner actions"};
test("pending owner reads are loading, failed reads are unavailable, and neither invents a zero complete workspace",()=>{
 const pending=ownerAttentionSnapshot(registration,undefined,"owner",()=>[],now);
 assert.equal(pending.source.freshness,"loading");
 const pulse=projectWorkspacePulseFromAttention(projectCommandCenterAttention([pending],new Date(now).toISOString()));
 assert.equal(pulse.posture.id,"loading");assert.match(pulse.signals.find(s=>s.id==="source-coverage").detail,/loading/);assert.equal(pulse.signals.find(s=>s.id==="required-decisions").value,"0+");
 const failed=ownerAttentionSnapshot(registration,{state:"unavailable",capturedAt:new Date(now).toISOString(),payload:null},"owner",()=>[],now);
 assert.equal(failed.source.freshness,"unavailable");assert.equal(projectWorkspacePulseFromAttention(projectCommandCenterAttention([failed],new Date(now).toISOString())).posture.id,"unavailable");
});
const event=(id="event:1")=>({action:{id:"wgcf.ledger.artifact-registry-read",label:"Artifact.Registry.Read"},actor:{kind:"system",ref:"operator-orchestration-service"},causationId:null,category:"state-change",correlationId:null,durability:"source-projected",eventId:id,evidenceRefs:["wgcf://receipts/original"],occurredAt:"2026-10-01T00:00:00Z",outcome:"informational",receiptRef:null,source:{owner:"workspace-governance-control-fabric",authority:"workspace-governance-control-fabric",label:"WGCF governance",ref:"wgcf://history/1",mode:"source-projected"},subject:{kind:"ledger",label:"wgcf://artifacts/delivery-art/sha256/"+"a".repeat(64),ref:"wgcf://artifacts/delivery-art/sha256/"+"a".repeat(64)},summary:"Original immutable technical summary"});
const snapshot=(events,continuations=[])=>({events,continuations,error:null,mode:"live",status:"current",sources:[],observedAt:"2026-10-01T00:00:00Z",truncated:continuations.length>0});
test("activity explains known evidence type without inventing a project and retains original facts",()=>{
 const original=event(),before=structuredClone(original),display=activityPresentation(original);
 assert.match(display.subject,/^Delivery planning evidence · sha256:a{12}…$/);assert.match(display.action,/Saved record access/);assert.doesNotMatch(display.title,/[a-f0-9]{64}/);assert.match(display.summary,/does not provide a project name/);assert.deepEqual(original,before);assert.equal(display.category,"Evidence access");
 assert.equal(isRoutineActivityRead(original),true);
 for(const outcome of ["failed","blocked","stale"])assert.equal(isRoutineActivityRead({...original,outcome}),false);
 assert.equal(isRoutineActivityRead({...original,nextActions:[{action:"repair",ownerRef:"owner",reviewAt:null}]}),false);
 const named={...original,subject:{...original.subject,label:"Actual owner project name"}};assert.equal(activityPresentation(named).subject,"Actual owner project name");
});
test("history binds selection and continuation, never overwrites retained evidence on failure",async()=>{
 const selection={query:"search",source:"all",outcome:"all",includeRoutine:true};
 let url;
 const read=async (status,data)=>readActivityHistory(selection,"after",undefined,async path=>{
   url=path; return Response.json(data,{status});
 });
 const head=snapshot([event("head")]);
 const more=await read(200,{...snapshot([event("older")]),nextCursor:"next"});
 assert.equal(new URL(url,"http://localhost").searchParams.get("cursor"),"after");
 assert.equal(new URL(url,"http://localhost").searchParams.get("q"),"search");
 assert.deepEqual(appendHistory(head,more).events.map(e=>e.eventId),["head","older"]);
 await assert.rejects(read(503,{}),/unavailable/);
 await assert.rejects(read(403,{}),error=>error.constructor.name==="ActivityAccessError");
 await assert.rejects(read(200,{...more,nextCursor:"after"}),/did not advance/);
 assert.throws(()=>appendHistory(head,snapshot([{...event("head"),summary:"changed"}])),/Conflicting/);
 assert.deepEqual(head.events.map(e=>e.eventId),["head"]);
 const large=Array.from({length:200},(_,i)=>event(String(i)));
 const retained=appendHistory(snapshot(large),more);
 assert.equal(retained.events.length,200); assert.equal(retained.events[0].eventId,"1");
 const overlap=appendHistory(snapshot(large),snapshot([large.at(-1),event("older")]));
 assert.equal(overlap.added,1);
 assert.deepEqual(overlap.events,retained.events);
 assert.equal(appendHistory(head,snapshot([event("head")])).added,0);
});
test("time presets anchor at selection and custom UTC ranges exclude the end",()=>{
 const t=Date.parse("2026-12-17T00:00:00Z");
 for(const hours of [1,24,168,720]){
   const range=activityRange(String(hours),"","",t);
   assert.equal(Date.parse(range.end)-Date.parse(range.start),hours*3600000);
 }
 assert.ok(activityRange("custom","2026-12-17T08:00","2026-12-17T07:00",t).error);
 assert.equal(activityRange("custom","2026-12-17T08:00","2026-12-17T08:05",t).start,"2026-12-17T08:00:00.000Z");
});

test("fresh owner reads preserve stale item truth, disable its route and qualify aggregate coverage",()=>{
 const capturedAt=new Date(now).toISOString();
 for(const freshness of ["stale","unverified","unavailable","loading"]){
  const original=ownerActionCandidate({id:"move:stale",title:"Retained item",subjectRef:"record:retained",move:"Inspect",reason:"Current item truth is not verified.",owner:"owner",observedAt:capturedAt,target:{id:"console",kind:"workspace",workspaceId:"console"}});
  original.source.freshness=freshness;
  const source=ownerAttentionSnapshot(registration,{state:"current",capturedAt,payload:{}},"owner",()=>[original],now);
  assert.equal(source.candidates[0].source.freshness,freshness);assert.equal(source.source.freshness,"unverified");
  const attention=projectCommandCenterAttention([source],capturedAt);
  assert.equal(attention.candidates[0].route.availability,"unavailable");
  const pulse=projectWorkspacePulseFromAttention(attention);
  assert.equal(pulse.signals.find(s=>s.id==="active-operations").value,"1+");
  if(freshness!=="loading")assert.equal(pulse.signals.find(s=>s.id==="active-operations").tone,freshness==="unavailable"?"danger":"stale");
  assert.notEqual(pulse.signals.find(s=>s.id==="source-coverage").stateLabel,"CURRENT");
 }
});


test("Agent Console summaries qualify the same partial collections as the visible overview",()=>{
 const capturedAt=new Date(now).toISOString();
 const cases=[
  ["prototypes",{mode:"live",coverage:{complete:false},projection:{readModel:{records:[]}}}],
  ["orchestration",{mode:"live",definitions:[],runs:Array.from({length:100},()=>({state:"completed"}))}],
  ["platform",{mode:"live",catalog:{freshness:"current",subjects:[]},operations:Array.from({length:200},()=>({state:"succeeded"}))}],
  ["lifecycle",{mode:"live",transitions:[],truncated:true}],
 ];
 for(const [source,payload] of cases){const projected=projectAgentOwnerSnapshot(source,payload,capturedAt);assert.equal(projected.state,"current");assert.equal(projected.partial,true);}
});
