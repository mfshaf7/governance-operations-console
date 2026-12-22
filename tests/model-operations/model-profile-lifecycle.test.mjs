import test from 'node:test';import assert from 'node:assert/strict';
import {assertProfileLifecycleOperation,assertProfileLifecyclePreparation} from '../../src/domain-workspaces/model-operations/work-model/profile-requests/model-profile-lifecycle-contract.ts';
import {profileLifecycleOperationMetadata,profilePolicyChangeMetadata} from '../../src/domain-workspaces/model-operations/presentation/shared/model-profile-lifecycle-view-model.ts';
const hash='sha256:'+'a'.repeat(64),requestId='model-profile-request:controlled';
const operation={request_id:requestId,state:'runtime-unverified',source_applied:true,runtime_state:'unverified',next_action:'reconcile',operation_digest:hash,error:null,history:[{state:'source-applied',recorded_at:'2026-11-06T00:00:00Z',detail:'Exact source readback succeeded.'}],review:{url:'https://github.com/mfshaf7/platform-engineering/pull/42',number:42,head:'a'.repeat(40)}};
test('source application never becomes a running success through the lifecycle adapter',()=>{
 const value=assertProfileLifecycleOperation(operation,requestId);const metadata=profileLifecycleOperationMetadata(value);
 assert.equal(metadata.find(row=>row.label==='Source applied').value,'Confirmed');assert.equal(metadata.find(row=>row.label==='Running policy').value,'unverified');
 assert.throws(()=>assertProfileLifecycleOperation({...operation,request_id:'model-profile-request:other'},requestId), /original implementation result/);
 assert.throws(()=>assertProfileLifecycleOperation({...operation,review:{...operation.review,url:'https://github.com.example.test/mfshaf7/platform-engineering/pull/42'}},requestId), /exact source review reference/);
 assert.throws(()=>assertProfileLifecycleOperation({...operation,operation_digest:'not-a-digest'},requestId), /original implementation result/);
 assert.throws(()=>assertProfileLifecycleOperation({...operation,state:'verified',runtime_state:'unverified',next_action:'complete'},requestId), /contradictory implementation/);
 assert.throws(()=>assertProfileLifecycleOperation({...operation,source_applied:false},requestId), /did not confirm source application/);
});
test('policy preparation binds the requested profile, action and exact source before submission',()=>{
 const prepared={schema_version:1,profile_id:'sample-v1',intent:'amend',preparation_digest:hash,current_state:'active',result_state:'suspended',affected_workflows:['sample/planning'],security_acceptance_required:false,impact:'Policy change suspends permission.',source_version:'a'.repeat(40),editable_policy:{allowed_data_scope:['Admitted context.'],runtime_limits:{max_output_tokens:4000}}};
 assert.equal(assertProfileLifecyclePreparation(prepared,'sample-v1','amend').result_state,'suspended');
 assert.throws(()=>assertProfileLifecyclePreparation(prepared,'other-v1','amend'), /did not confirm this exact profile action/);assert.throws(()=>assertProfileLifecyclePreparation(prepared,'sample-v1','activate'), /did not confirm this exact profile action/);
 assert.deepEqual(profilePolicyChangeMetadata({field:'max_output_tokens',label:'Response token limit',before:4000,after:3000}),[{label:'Current',value:'4000'},{label:'Requested',value:'3000'}]);
});

import { runProfileAction } from '../../src/domain-workspaces/model-operations/live-runtime/model-profile-operation-result.ts';
import { profileRollbackVerified } from '../../src/domain-workspaces/model-operations/presentation/shared/model-profile-lifecycle-view-model.ts';

const applied = { ...operation, state:'verified', next_action:'complete', runtime_state:'active' };
const restored = { ...applied, operation_digest:'sha256:'+'b'.repeat(64), runtime_state:'removed',
  history:[...operation.history, {...operation.history[0], state:'authoring'}, operation.history[0]] };

test('rollback is shown only with a second verified application on the same request', () => {
  assert.equal(profileRollbackVerified(applied), false);
  assert.equal(profileRollbackVerified({...restored,state:'runtime-unverified'}), false);
  assert.equal(profileLifecycleOperationMetadata(restored)[0].value, 'Rolled back');
  assert.equal(profileLifecycleOperationMetadata(restored)[2].value, 'removed');
});

test('a lost rollback response follows the original request without trusting its old success or replaying the command', async t => {
  const calls = [];
  const replies = [502, applied, {...operation,state:'authoring',operation_digest:'sha256:'+'c'.repeat(64)}, 503, restored];
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    calls.push({path,method:options.method,body:options.body});
    const reply = replies.shift();
    return typeof reply === 'number' ? Response.json({error:'lost reply'},{status:reply}) : Response.json(reply);
  });
  let following = 0;
  const result = await runProfileAction(requestId,'restore',hash,()=>following++,new AbortController().signal,async()=>{});
  assert.deepEqual(result,restored);
  assert.equal(following,1);
  assert.deepEqual(calls.map(call=>call.method), ['POST','GET','GET','GET','GET']);
  assert.ok(calls.every(call=>call.path==='/api/model-operations/requests/'+encodeURIComponent(requestId)+'/lifecycle'));
  assert.deepEqual(JSON.parse(calls[0].body).input,{action:'restore',expected_operation_digest:hash});
});

test('explicit denial stops immediately and a disconnected check can be cancelled', async t => {
  let reads=0;
  const controller = new AbortController();
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({error:'declined'},{status:403}));
  await assert.rejects(runProfileAction(requestId,'approve-merge',hash,()=>reads++,controller.signal), /declined/);
  assert.equal(reads,0);
  assert.equal(fetch.mock.callCount(),1);
  fetch.mock.mockImplementation(async () => {throw new TypeError('disconnected');});
  await assert.rejects(runProfileAction(requestId,'approve-merge',hash,()=>controller.abort(),controller.signal),{name:'AbortError'});
  assert.equal(fetch.mock.callCount(),2);
});

test('unchanged evidence stays unconfirmed after bounded reads', async t => {
  const methods=[];
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    methods.push(options.method);
    return options.method==='GET'?Response.json(applied):Response.json({}, {status:504});
  });
  await assert.rejects(runProfileAction(requestId,'restore',hash,()=>{},new AbortController().signal,async()=>{}),/still unconfirmed/);
  assert.equal(methods.filter(method=>method==='POST').length,1);
  assert.equal(methods.length,26);
});
