import test from 'node:test';
import assert from 'node:assert/strict';
import {proposalPageReader} from '../../src/domain-workspaces/proposal/live-runtime/proposal-register-page.ts';
import {proposalRegisterStatuses} from '../../src/domain-workspaces/proposal/domain/proposal-types.ts';
import {proposalCompletionRecord} from '../support/proposal-completion-fixture.mjs';

const selection = {query:'example', status:'all', ingress:'all'};
const item = id => ({...proposalCompletionRecord({proposal_id:'idea-'+id, record_ref:'openproject://work_packages/'+id}), summaryOnly:true});
const tally = n => Object.fromEntries(proposalRegisterStatuses.map(state=>[state,state==='done'?n:0]));
function result(records,next=null,total=701,selector=selection) {
  return {mode:'live',status:'current',observedAt:new Date().toISOString(),records,error:null,
    page:{selector,source_total:total,next_cursor:next},counts:tally(records.length)};
}
const signal = () => new AbortController().signal;

test('a late match and an exhausted search finish without an empty intermediate result',async()=>{
  for(const end of [[],[item(701)]]){
    const calls=[],reports=[];
    const value=await proposalPageReader().read(selection,25,null,signal(),false,n=>reports.push(n),assert.fail,async url=>{
      const page=Number(new URL(url,'http://localhost').searchParams.get('cursor')??1);
      calls.push(page);
      return Response.json(page===8?result(end):result([],String(page+1)));
    });
    assert.deepEqual(calls,[1,2,3,4,5,6,7,8]);
    assert.deepEqual(value.records,end);
    assert.equal(value.page.next_cursor,null);
    assert.deepEqual(reports,[tally(end.length)]);
  }
});

test('counting after page one transfers no additional records, paging delivers each result once',async()=>{
  const items=Array.from({length:103},(_,i)=>item(i+1));
  for(const size of [25,50,100]){
    const reader=proposalPageReader(),counts=Promise.withResolvers(),seen=[];
    let cursor=null,checks=0;
    do {
      const page=await reader.read(selection,size,cursor,signal(),false,counts.resolve,assert.fail,async(url,{headers})=>{
        const tail=url.includes('cursor=');
        if(headers.has('X-Proposal-Counts')){
          assert.equal(tail,true);
          checks++;
          return Response.json({...result([],null,103),counts:tally(3)});
        }
        return Response.json(tail?result(items.slice(100),null,103):result(items.slice(0,100),'more',103));
      });
      assert.equal(page.records.length,Math.min(size,103-seen.length));
      seen.push(...page.records);
      cursor=page.page.next_cursor;
    }while(cursor);
    assert.deepEqual(await counts.promise,tally(103));
    assert.equal(checks,1);
    assert.deepEqual(seen,items);
  }
});

test('a silent refresh reuses only a confirmed page, explicit retries and denials drop it',async()=>{
  const reader=proposalPageReader(),selector={...selection,query:''},tag='sha256:'+'a'.repeat(64);
  const headers={'X-Proposal-Version':tag},checks=[];
  const read=(force,status)=>reader.read(selector,25,null,signal(),force,assert.fail,assert.fail,async(_,init)=>{
    checks.push(init.headers.get('X-Proposal-Version'));
    return status===200?Response.json(result([item(1)],null,1,selector),{headers}):new Response(null,{status,headers});
  });
  const first=await read(false,200);
  assert.deepEqual(await read(false,204),first);
  await read(true,200);
  await assert.rejects(read(false,403),{status:403});
  await read(false,200);
  assert.deepEqual(checks,['check',tag,'check',tag,'check']);
});

test('a failed or denied background count cannot turn a partial sum into the final total',async()=>{
  for(const status of [503,403]){
    const event=Promise.withResolvers();
    const page=await proposalPageReader().read(selection,25,null,signal(),false,event.resolve,()=>event.resolve('denied'),
      async url=>url.includes('cursor=')?new Response(null,{status}):
        Response.json(result(Array.from({length:25},(_,i)=>item(i+1)),'tail')));
    assert.equal(page.records.length,25);
    assert.equal(await event.promise,status===403?'denied':null);
  }
});

test('only a complete search with no outstanding confirmation may skip the next download',async()=>{
  const reader=proposalPageReader(),tag='sha256:'+'c'.repeat(64),checks=[],reports=[];
  async function read(change,force=false) {
    return reader.read(selection,25,null,signal(),force,counts=>reports.push(counts),assert.fail,async(_,init)=>{
      const probe=init.headers.get('X-Proposal-Version');
      checks.push(probe);
      const headers=new Headers({'X-Proposal-Version':tag});
      if(probe===tag)return new Response(null,{status:204,headers});
      if(change)headers.set('X-Proposal-Recheck','required');
      return Response.json(result([item(change?2:1)],null,1),{headers});
    });
  }
  const first=await read(false);
  assert.deepEqual(await read(false),first);
  const forced=await read(true,true);
  assert.equal(forced.records[0].projection.proposal_id,'idea-2');
  const after=await read(false);
  assert.equal(after.records[0].projection.proposal_id,'idea-1');
  assert.deepEqual(checks,['check',tag,'check','check']);
  assert.deepEqual(reports,[tally(1),tally(1),tally(1),tally(1)]);
});

test('an abandoned search cannot replace the next search totals or reuse its previous version',async()=>{
  const reader=proposalPageReader(),wait=Promise.withResolvers(),counts=[];
  const first=await reader.read(selection,25,null,signal(),false,n=>counts.push(n),assert.fail,async url=>{
    if(url.includes('cursor='))return wait.promise;
    return Response.json(result(Array.from({length:25},(_,i)=>item(i+1)),'tail'));
  });
  assert.equal(first.records.length,25);
  const next=await reader.read(selection,25,null,signal(),false,n=>counts.push(n),assert.fail,
    async()=>Response.json(result([],null,0)));
  wait.resolve(Response.json({...result([],null),counts:tally(100)}));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(next.records.length,0);
  assert.deepEqual(counts,[tally(0)]);
});

test('clearing search to spaces uses the unfiltered opening for all page sizes',async()=>{
  for (const size of [25,50,100]) {
    const calls=[];
    const response=await proposalPageReader().read({...selection,query:'  \u00a0  '},size,null,signal(),false,assert.fail,assert.fail,
      async (url,{headers})=>{
        calls.push([url,headers.get("X-Proposal-Counts")]);
        return Response.json({...result([item(1)],null,1,{...selection,query:''}),
          openingSummary:{counts:tally(1),next_cursor:null,total:1}});
      },true);
    assert.deepEqual(calls,[[`/api/proposals?first=${size}`,'include']]);
    assert.equal(response.records[0].projection.proposal_id,'idea-1');
  }
});
