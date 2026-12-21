import assert from 'node:assert/strict';
import test from 'node:test';
import {proposalOverviewWindow} from '../../src/domain-workspaces/proposal/live-runtime/proposal-overview-window.ts';
import {readProposalCollection,proposalCollectionComplete} from '../../src/domain-workspaces/proposal/live-runtime/proposal-collection-read.ts';
import {projectCanonicalRepositoryGateRequests,repositoryRequestAttentionCount} from '../../src/domain-workspaces/operation-integrations/proposal-repository-live-projection.ts';
import {projectProposalOwnerAttention} from '../../src/domain-workspaces/proposal/read-model/attention-source.ts';
import {projectAgentOwnerSnapshot,buildAgentWorkspaceContext} from '../../src/console-shell/context/agent-workspace-context.ts';
import {proposalCompletionRecord} from '../support/proposal-completion-fixture.mjs';

function record(id,pending=false){
 const r=proposalCompletionRecord({proposal_id:`idea-${id}`,record_ref:`openproject://work_packages/${id}`,title:`Synthetic proposal ${id}`,status:pending?'accepted':'implemented',
  ...(pending?{route:{target:'prototype',rationale:'New source needed',source_custody:{classification:'new-repo-required',repository_mode:'new',repository_gate_state:'pending',owner:null,source_ref:null,rationale:'New source needed'}}}:{} )});
 r.history={...r.history,proposal_id:r.projection.proposal_id,events:[],next_cursor:null};r.summaryOnly=true;return r;
}
function page(records,next,total=26){return{mode:'live',status:'current',error:null,observedAt:new Date().toISOString(),records,page:{selector:{query:'',status:'all',ingress:'all'},source_total:total,next_cursor:next}};}
const first=()=>Array.from({length:25},(_,i)=>record(i+1));
test('later-page requests and required moves survive collection read while summaries never fetch history',async()=>{
 const reads=[],progress=[];
 const snapshot=await readProposalCollection(async(url)=>{reads.push(url);return Response.json(url.includes('cursor=')?page([record(26,true)],null):page(first(),'page-two'));},{onProgress:s=>progress.push(s)});
 assert.equal(reads.length,2);assert.match(reads[1],/cursor=page-two/);assert.equal(proposalCollectionComplete(snapshot),true);
 assert.equal(snapshot.records.length,26);assert.equal(progress.length,1);assert.equal(progress[0].coverage.complete,false);
 assert.equal(repositoryRequestAttentionCount(snapshot),1);assert.equal(projectCanonicalRepositoryGateRequests(snapshot).find(r=>r.proposalId==='idea-26')?.sourceCurrent,true);
 const attention=projectProposalOwnerAttention({state:'current',payload:snapshot,capturedAt:new Date().toISOString()});
 assert.ok(attention.candidates.some(c=>c.route.entryIntent.subjectRef==='idea-26'));
 assert.match(projectAgentOwnerSnapshot('proposals',snapshot,new Date().toISOString()).detail,/^26 proposals/);
 assert.ok(snapshot.records.every(r=>r.summaryOnly&&r.history.events.length===0));
});
test('an interrupted later page exposes partial coverage and never reports zero remaining requests',async()=>{
 let calls=0;const snapshot=await readProposalCollection(async()=>++calls===1?Response.json(page(first(),'page-two')):Response.json({error:'Temporary outage'},{status:503}));
 assert.equal(snapshot.coverage.complete,false);assert.equal(snapshot.records.length,25);assert.equal(repositoryRequestAttentionCount(snapshot),null);
 const summary=projectAgentOwnerSnapshot('proposals',snapshot,new Date().toISOString());assert.match(summary.detail,/^Partial: 25 of 26/);
 const context=buildAgentWorkspaceContext({proposals:summary},new Date().toISOString(),'PROPOSAL');assert.match(context.status,/incomplete/);assert.equal(context.displayTone,'warn');
});
for(const status of [401,403,409])test(`later-page refusal ${status} fails closed instead of exposing a combined current collection`,async()=>{
 let calls=0;await assert.rejects(()=>readProposalCollection(async()=>++calls===1?Response.json(page(first(),'page-two')):Response.json({},{status})),/could not be confirmed/);
});
for(const kind of ['repeat-cursor','duplicate-record','changed-total'])test(`collection refuses ${kind}`,async()=>{
 const reads=[];
 const second=page([record(kind==='duplicate-record'?1:26)],
   kind==='repeat-cursor'?'page-two':null,kind==='changed-total'?27:26);
 await assert.rejects(()=>readProposalCollection(async url=>{
   reads.push(url);
   if(reads.length===1)return Response.json(page(first(),'page-two'));
   if(reads.length===2)return Response.json(second);
   throw new Error('Unexpected page request');
 }),kind==='duplicate-record'?/returned a duplicate/:/changed or its continuation is invalid/);
 assert.equal(reads.length,2);
 assert.equal(new URL(reads[1],'http://localhost').searchParams.get('cursor'),'page-two');
});
test('collection memory budget is explicit partial coverage rather than a silently complete record ceiling',async()=>{
 const heavy=first();for(const r of heavy)r.projection.body='x'.repeat(60_000);
 const more=Array.from({length:15},(_,i)=>record(26+i));for(const r of more)r.projection.body='x'.repeat(60_000);
 let calls=0;const snapshot=await readProposalCollection(async()=>Response.json(++calls===1?page(heavy,'page-two',40):page(more,null,40)));
 assert.equal(snapshot.coverage.complete,false);assert.equal(snapshot.coverage.total,40);assert.equal(snapshot.coverage.next_cursor,'page-two');
 assert.match(snapshot.coverage.detail,/read budget/);assert.equal(repositoryRequestAttentionCount(snapshot),null);
});

test("a pending confirmation on a later page prevents reuse even if the source revision stays identical", async () => {
  const {conditionalRegisterRead} = await import("../../src/console-integration/registers/conditional-register-read.ts");
  const read = conditionalRegisterRead();
  const tag = "sha256:" + "4".repeat(64);
  let pending = true;
  const requests = [];
  const fetchPage = async (page, init) => {
    const version = init.headers.get("X-Proposal-Version");
    requests.push([page,version]);
    const headers = {"X-Proposal-Version":tag};
    if (page === "first") return version === tag ? new Response(null,{status:204,headers}) : Response.json(0,{headers});
    if (pending) headers["X-Proposal-Recheck"]="required";
    return Response.json(pending ? 1 : 0,{headers});
  };
  const countWaiting = () => read(fetchPage,new AbortController().signal,async transport => {
    await transport("first");
    return (await transport("second")).json();
  }, () => true);
  assert.equal(await countWaiting(),1);
  pending = false;
  assert.equal(await countWaiting(),0);
  assert.equal(await countWaiting(),0);
  assert.deepEqual(requests,[["first","check"],["second",tag],["first","check"],["second",tag],["first",tag]]);
});

test('overview coverage counts omitted completed proposals and keeps the last request and every action',async()=>{
 const action=record(3);
 action.projection.status='captured';
 const lifecycle={captured:1,implemented:99,triaged:0,accepted:0,parked:0,rejected:0};
 const records=[record(1),record(2),action];
 const start={...page(records,'last',101),...proposalOverviewWindow(records,true),lifecycle};
 assert.equal(start.records.length,2);
 assert.deepEqual(start.actions.map(a=>a.id),['idea-3']);
 const last={...page([record(101,true)],null,101),lifecycle:{...lifecycle,captured:0,implemented:0,accepted:1}};
 const snapshot=await readProposalCollection(async url=>{
   assert.equal(new URL(url,'http://localhost').searchParams.get('view'),'digest');
   return Response.json(url.includes('cursor=')?last:start);
 },{overview:true});
 assert.equal(proposalCollectionComplete(snapshot),true);
 assert.equal(snapshot.coverage.loaded,101);
 assert.deepEqual(snapshot.lifecycle,{...lifecycle,accepted:1});
 assert.equal(snapshot.records.length,3);
 assert.deepEqual(snapshot.actions.map(a=>a.id),['idea-3']);
 assert.equal(repositoryRequestAttentionCount(snapshot),1);
 assert.equal(projectCanonicalRepositoryGateRequests(snapshot)[0].proposalId,'idea-101');
 assert.equal(projectProposalOwnerAttention({state:'current',payload:snapshot,capturedAt:snapshot.observedAt}).candidates.length,2);
 await assert.rejects(readProposalCollection(async()=>Response.json({...start,page:{...start.page,next_cursor:null}}),{overview:true}),/does not cover/);
});

test('compact action points to the same record, command, and evidence as an ordinary overview row',async()=>{
 const original=[record(1),record(2),record(3),record(4),record(5)];
 for (const [i,status] of ['captured','triaged','accepted'].entries()) original[i+2].projection.status=status;
 const full=page(original,null,5);
 const compact=await readProposalCollection(async()=>Response.json({...full,...proposalOverviewWindow(original,true),
   lifecycle:{captured:1,triaged:1,accepted:1,rejected:0,implemented:2,parked:0}}),{overview:true});
 const candidates=payload=>projectProposalOwnerAttention({state:'current',payload,capturedAt:full.observedAt}).candidates;
 assert.equal(candidates(full).length,3);
 assert.deepEqual(candidates(compact),candidates(full));
});

test('a duplicate between a retained row and compact action cannot count as complete',async()=>{
 const records=[record(1),record(2),record(1)];
 records[2].projection.status='triaged';
 const response={...page([],null,3),...proposalOverviewWindow(records,true),
   lifecycle:{captured:0,triaged:1,accepted:0,rejected:0,implemented:2,parked:0}};
 await assert.rejects(readProposalCollection(async()=>Response.json(response),{overview:true}),/duplicate/);
});

test("large overviews keep totals independent of titles and verify every requested action page",async()=>{
  const total=10000;
  const lifecycle={captured:100,triaged:0,accepted:0,rejected:0,implemented:0,parked:0};
  let changed=false,denied=false;
  const fetchPage=async url=>{
    if(denied)return new Response(null,{status:403});
    const n=Number(new URL(url,"http://localhost").searchParams.get("cursor")??0);
    const actions=Array.from({length:100},(_,i)=>{
      const id=total-n*100-i;
      return {id:"idea-"+id,title:"🌱".repeat(200)+" "+id+(changed?" changed":""),status:"captured",
        version:"version-1",updatedAt:"2026-12-19T12:00:00Z"};
    });
    return Response.json({...page([],n<99?String(n+1):null,total),lifecycle,actions});
  };
  const snapshot=await readProposalCollection(fetchPage,{overview:true});
  assert.equal(snapshot.coverage.complete,true);
  assert.equal(snapshot.coverage.loaded,total);
  assert.equal(snapshot.lifecycle.captured,total);
  assert.equal(snapshot.actions.length,100);
  assert.equal(snapshot.actionPages.total,total);
  assert.ok(Buffer.byteLength(JSON.stringify(snapshot))<2097152);
  const read=signal=>snapshot.actionPages.read(99,signal,fetchPage);
  const last=await read(new AbortController().signal);
  assert.equal(last.length,100);
  assert.equal(last.at(-1).id,"idea-1");
  assert.equal(last.at(-1).title,"🌱".repeat(200)+" 1");
  changed=true;
  await assert.rejects(read(new AbortController().signal),/changed/i);
  denied=true;
  await assert.rejects(read(new AbortController().signal),{status:403});
});

test("an indexed overview preserves Focus order, later title matches and Pulse totals",async()=>{
  const {actionDigest}=await import("../../src/domain-workspaces/proposal/live-runtime/proposal-action-pages.ts");
  const {projectCommandCenterAttention}=await import("../../src/command-center/read-model/command-center-attention.ts");
  const {projectWorkspacePulseFromAttention}=await import("../../src/command-center/read-model/workspace-pulse.ts");
  const {rankAttention}=await import("../../src/command-center/read-model/attention-window.ts");
  const total=201, at=new Date().toISOString();
  const actions=Array.from({length:total},(_,i)=>({
    id:"idea-"+(total-i),updatedAt:at,title:i===total-1?"Last needle":"Review "+i,
    version:"version-1",status:"captured",
  }));
  const lifecycle={captured:total,implemented:0,accepted:0,rejected:0,triaged:0,parked:0};
  const calls=[];
  const fetchPage=async (url,init)=>{
    const n=Number(new URL(url,"http://localhost").searchParams.get("cursor")??0);
    const group=actions.slice(n*100,(n+1)*100);
    const indexed=new Headers(init.headers).get("X-Proposal-Actions")==="index";
    calls.push([n,indexed]);
    const data=indexed?{actionIndex:{items:group.map(({id,status})=>({id,status})),digest:await actionDigest(group)}}:{actions:group};
    return Response.json({...page([],n===2?null:String(n+1),total),lifecycle:{...lifecycle,captured:group.length},...data});
  };
  const snapshot=await readProposalCollection(fetchPage,{overview:true});
  assert.deepEqual(calls,[[0,false],[1,true],[2,true]]);
  const pages=snapshot.actionPages;
  const withPages={...snapshot,actionPages:{...pages,read:(n,signal)=>pages.read(n,signal,fetchPage)}};
  const attention=payload=>projectCommandCenterAttention([projectProposalOwnerAttention({state:"current",payload,capturedAt:at})],at);
  const actual=attention(withPages);
  const original=attention({...page([],null,total),lifecycle,actions,coverage:snapshot.coverage});
  assert.equal(original.candidates.length,total);
  assert.equal(projectWorkspacePulseFromAttention(actual).signals.find(s=>s.id==="required-decisions").value,String(total));
  const signal=new AbortController().signal;
  const read=await rankAttention(actual,{query:"",urgency:"all"},signal);
  assert.equal(calls.length,3);
  const visible=[];
  for (const offset of [0,100,200]) visible.push(...(await read(offset,signal)).rows);
  assert.deepEqual(visible,original.candidates);
  const search=await rankAttention(actual,{query:"needle",urgency:"all"},signal);
  const found=await search(0,signal);
  assert.equal(found.total,1);
  assert.equal(found.rows[0].route.entryIntent.subjectRef,"idea-1");
  assert.equal(found.rows[0].subject.title,"Last needle");
  const previous=calls.length;
  const high=await rankAttention(actual,{query:"needle",urgency:"high"},signal);
  assert.equal((await high(0,signal)).total,0);
  assert.equal(calls.length,previous);
  const failed=await readProposalCollection(async(url,init)=>url.includes("cursor")?new Response(null,{status:503}):fetchPage(url,init),{overview:true});
  assert.equal(failed.coverage.complete,false);
  assert.equal(repositoryRequestAttentionCount(failed),null);
  assert.equal(attention(failed).sources[0].source.freshness,"unverified");
});

test("one verified overview supplies separate counts, search, pages, and links without fetching the backlog",async()=>{
  const {readWorkspaceProposals}=await import("../../src/domain-workspaces/proposal/live-runtime/workspace-proposals.ts");
  const {rankAttention}=await import("../../src/command-center/read-model/attention-window.ts");
  const {projectCommandCenterAttention}=await import("../../src/command-center/read-model/command-center-attention.ts");
  const {projectWorkspacePulseFromAttention}=await import("../../src/command-center/read-model/workspace-pulse.ts");
  const {proposalHandoffPages}=await import("../../src/domain-workspaces/proposal/read-model/attention-source.ts");
  const revision="988dcd95-bc4d-4c37-bb09-5d6567b93ba1",signal=new AbortController().signal;
  const at=new Date().toISOString(),rows=Array.from({length:103},(_,i)=>({
    id:"idea-"+(101+i),title:i===102?"Late proposal":"Idea "+i,version:"version-1",updatedAt:at,
    status:i===0?"confirmation":i===1?"repository":"captured",
  }));
  const counts={review:101,repository:1,confirmation:1};
  const summary={schema_version:1,view:"workspace",revision,total:104,counts,handoffs:{prototype:0,delivery:1},
    examples:rows.slice(0,2).map(r=>({proposal_id:r.id,title:r.title})),
    lifecycle:{captured:101,accepted:2,implemented:1,triaged:0,parked:0,rejected:0}};
  const calls=[];
  const source=async url=>{
    const p=new URL(url,"http://localhost").searchParams;
    const view=p.get("view");
    calls.push(view);
    if(view==="workspace")return Response.json(summary);
    assert.equal(p.get("revision"),revision);
    if(view==="handoffs")return Response.json({schema_version:1,view,revision,counts:summary.handoffs,total:1,
      rows:[{id:"idea-2",version:"version-5",updatedAt:at,title:"Done",target:"delivery",reference:"openproject://work_packages/771",receipt:"receipt:2",packet:"packet:2"}]});
    assert.equal(view,"moves");
    const offset=Number(p.get("offset")),limit=Number(p.get("limit"));
    assert(limit>0&&limit<=100);
    const found=p.get("query")==="late";
    return Response.json({schema_version:1,view,revision,counts:found?{review:1,repository:0,confirmation:0}:counts,
      rows:found?rows.slice(-1):rows.slice(offset,offset+limit)});
  };
  const snapshot=await readWorkspaceProposals(source,signal);
  const attention=projectCommandCenterAttention([projectProposalOwnerAttention({state:"current",capturedAt:at,payload:snapshot})],at);
  const pulse=projectWorkspacePulseFromAttention(attention);
  assert.deepEqual(calls,["workspace"]);
  assert.equal(repositoryRequestAttentionCount(snapshot),2);
  assert.match(projectAgentOwnerSnapshot("proposals",snapshot,at).detail,/104 proposals.*Idea 0/);
  for (const [id,queue,n] of [["required-decisions","review",101],["active-operations","repository",1],["blocked-operations","confirmation",1]]){
    const item=pulse.signals.find(s=>s.id===id);
    assert.equal(item.value,String(n));
    const page=await (await rankAttention(item.reviewQueue,{query:"",urgency:"all",queue},signal))(0,signal);
    assert.equal(page.total,n);
    assert.equal(page.rows[0].route.entryIntent.target.id,queue==="review"?"workbench:proposal":"workbench:repository");
  }
  const opening=calls.length;
  const all=await rankAttention(attention,{query:"",urgency:"all"},signal);
  assert.deepEqual((await all(0,signal)).rows.map(r=>r.subject.ref),rows.slice(0,100).map(r=>r.id));
  assert.deepEqual(calls.slice(opening),["moves"],"one visible page can span all three Proposal queues");
  const between={...(await all(0,signal)).rows[0],attentionClass:"decision",candidateId:"other:decision"};
  const mixed=await rankAttention({...attention,candidates:[between]},{query:"",urgency:"all"},signal);
  const prior=calls.length;
  const first=await mixed(0,signal);
  assert.equal(first.total,104);
  assert.equal(first.rows[1],between);
  assert.deepEqual(first.rows.filter(r=>r!==between).map(r=>r.subject.ref),rows.slice(0,99).map(r=>r.id));
  assert.deepEqual(calls.slice(prior),["moves"]);
  assert.deepEqual((await mixed(100,signal)).rows.map(r=>r.subject.ref),rows.slice(99).map(r=>r.id));
  assert.deepEqual((await all(100,signal)).rows.map(r=>r.subject.ref),rows.slice(100).map(r=>r.id));
  const found=await (await rankAttention(attention,{query:"late",urgency:"all"},signal))(0,signal);
  assert.equal(found.rows[0].subject.ref,"idea-203");
  const handoff=await proposalHandoffPages(snapshot).read({query:"",offset:0,target:"delivery",limit:25},signal);
  assert.equal(handoff.rows[0].receiptRef,"receipt:2");
  assert.equal(handoff.rows[0].routeId,"proposal-to-delivery");
  await assert.rejects(readWorkspaceProposals(async()=>Response.json({...summary,total:103}),signal),/verified/);
  await assert.rejects(readWorkspaceProposals(async()=>new Response(null,{status:403}),signal),{status:403});
});
