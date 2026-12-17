import test from "node:test";
import assert from "node:assert/strict";
import { matchingProfile, linkedTasks } from "../../src/domain-workspaces/model-operations/work-model/model-navigation.ts";
import { modelOperationReturn } from "../../src/domain-workspaces/model-operations/presentation/surface/model-operation-return.ts";

const key = {profileId:"restricted",capabilityId:"writer"};
const registry = {
  capabilities:[{capability_id:"writer",profiles:[{profile_id:"restricted"},{profile_id:"primary"}]}],
  tasks:["writer/review","writer/compose","writer-extra/review","writer/","writer/review/detail"],
  backends:[{backend_id:"local"}],
  configuration:{configuration:{models:{base:{backend_id:"local",model:"small"}}}}
};
test("A profile link matches both identities even when the display name is shared",()=>{
  const profile={policy:{...key,displayName:"Editor"}};
  const rows=[{policy:{...profile.policy,capabilityId:"unrelated"}},profile];
  assert.equal(matchingProfile(rows,key),profile);
  assert.equal(matchingProfile(rows.slice(0,1),key),null);
});
test("Permission profiles share the exact capability workflows, never a prefix match",()=>{
  for(const profileId of ["primary","restricted"]) {
    assert.deepEqual(linkedTasks(registry,{...key,profileId}),["writer/review","writer/compose"]);
  }
  assert.deepEqual(linkedTasks(registry,{...key,profileId:"removed"}),[]);
  assert.deepEqual(linkedTasks({...registry,capabilities:[]},key),[]);
  assert.deepEqual(linkedTasks({...registry,capabilities:undefined},key),[]);
});
const go={route:scope=>scope,profile:id=>id,registration:(id,model)=>[id,model],versions:()=>"versions"};
const link=(action,input={},origin=null)=>modelOperationReturn(registry,
  {request_id:"registered",request:{action,input}},origin,go,["writer/review"]);
test("A settings save only returns to a known workflow from the same submission",()=>{
  const origin={id:"registered",scope:"writer/review"};
  assert.equal(link("routing.save",{},origin).resume(),origin.scope);
  assert.equal(link("routing.save",{},{...origin,id:"previous"}),undefined);
  assert.equal(link("routing.save",{},{...origin,scope:"removed"}),undefined);
  assert.equal(link("routing.save"),undefined);
  assert.equal(link("routing.rollback").resume(),"versions");
});
test("A result only links to a model, connection or capability that still exists",()=>{
  assert.deepEqual(link("model.register",{backend_id:"local",model:"small"}).resume(),["local","small"]);
  assert.equal(link("model.register",{backend_id:"removed",model:"small"}),undefined);
  assert.equal(link("model.register",{backend_id:"local",model:"removed"}).label,"View connection");
  assert.equal(link("profile.assign",{capability_id:"writer"}).resume(),"writer");
  assert.equal(link("profile.assign",{capability_id:"removed"}),undefined);
});
