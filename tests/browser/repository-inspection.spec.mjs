import { preparation as instancePreparation, result as instanceResult, bind as bindInstance } from "../support/instance-intake-fixture.mjs";
import {test,expect} from "@playwright/test";
import {providerLookupFor,lifecycleAuditFor} from "../support/repository-history-fixture.mjs";
import {proposalCompletionRecord} from "../support/proposal-completion-fixture.mjs";
import {execFileSync} from "node:child_process";
import {createRequire} from "node:module";
const {workspaceRegistryFixture}=createRequire(import.meta.url)("../../src/workspace-registry/fixtures/workspace-registry.fixture.ts");
const fixtures=JSON.parse(execFileSync(process.execPath,["--experimental-strip-types","--disable-warning=MODULE_TYPELESS_PACKAGE_JSON","--input-type=module","-e",
 "import {repositoryUiFixture} from './tests/support/repository-ui-fixture.mjs'; process.stdout.write(JSON.stringify({own:await repositoryUiFixture(),other:await repositoryUiFixture({proposalId:'idea-852'}),standalone:await repositoryUiFixture({proposalId:null})}));"],{encoding:"utf8"}));
const fixture=fixtures.own;
if(fixture.capabilities.mode!=="live")throw new Error("Repository UI fixture must provide complete synthetic runtime configuration.");
const {projectRepositoryProvisioningResults,projectRepositoryCustodyResults,repositoryProvisionedRecordId}=createRequire(import.meta.url)("../../src/domain-workspaces/repository/live-runtime/repository-custody-live-projection.ts");
const {projectRepositoryCurrentInventory}=createRequire(import.meta.url)("../../src/domain-workspaces/repository/live-runtime/repository-inventory-live-projection.ts");
const {projectCanonicalRepositoryGateRequests,repositoryRequestState}=createRequire(import.meta.url)("../../src/domain-workspaces/operation-integrations/proposal-repository-live-projection.ts");
const {repositoryMatchesSelection,repositoryRegisterStatuses}=createRequire(import.meta.url)("../../src/domain-workspaces/repository/read-model/repository-register-selection.ts");
const base=process.env.CONSOLE_TEST_BASE_URL??"http://127.0.0.1:4317";
test.use({viewport:{width:1700,height:1000},actionTimeout:15000});test.setTimeout(90000);

function custodyPageFor(route, records) {
 const query=new URL(route.request().url()).searchParams;
 let selected=records.filter(record=>(!query.has('provider_repository_id')||record.provider_readback?.repository_identity.provider_repository_id===query.get('provider_repository_id'))&&(!query.has('proposal_id')||record.request.correlation.correlation_id===`repo-request://proposal/${query.get('proposal_id')}`));
 if(query.get('view')==='register')selected=[...new Map(selected.filter(record=>record.status==='succeeded').map(record=>[record.provider_readback.repository_identity.provider_repository_id,record])).values()];
 return route.fulfill({json:{schema_version:1,mode:'live',status:'current',error:null,records:selected,next_cursor:null}});
}

async function setup(page,{empty=false,lifecycle="unavailable",posture="active",requests="pending",custodyOrigin="own",intakeAvailable=true,inventoryAvailable=true,runtimeMode="live",intakeOwners=false,provisionAvailable=true,linkAvailable=true,internalRegistration=null,proposalPages=false}={}){
 const f=structuredClone(fixtures[custodyOrigin]),writes=[];
 const existingOwner=structuredClone(f.continuity.inventory[0]);
 if(posture==="unregistered")f.continuity.inventory=[];
 else {f.continuity.inventory[0].posture=posture;f.continuity.inventory[0].retired_collection=posture==="retired";}
 if(intakeOwners)for(const name of ['example-checks','example-security'])f.continuity.inventory.push({...structuredClone(existingOwner),name,record_id:`repo:${name}`,lineage:{...existingOwner.lineage,source_ref:`repo:${name}`}});
 f.capabilities.mode=runtimeMode;
 if(runtimeMode==='disconnected-preview')f.capabilities={artifactType:'console-runtime-capability-projection',schemaVersion:1,mode:'disconnected-preview',capabilities:[]};
 if(!intakeAvailable)f.capabilities.capabilities.find(item=>item.id==="workspace-intake").mutation.state="unavailable";
 if(!provisionAvailable)f.capabilities.capabilities.find(item=>item.id==="repository-provisioning").mutation.state="unavailable";
 if(!linkAvailable)f.capabilities.capabilities.find(item=>item.id==="repository-custody").mutation.state="unavailable";
 await page.route("**/api/**",r=>["GET","HEAD","OPTIONS"].includes(r.request().method())?r.continue():(writes.push(r.request().url()),r.abort()));
 await page.route("**/api/proposals/*/repository-readiness",r=>r.fulfill({json:{ready:true}}));
 await page.route("**/api/console/capabilities",r=>r.fulfill({json:f.capabilities}));
 await page.route("**/api/repositories/custody/connections",route=>{
   const account = f.result.request.target.owner;
   const id = `github:${account}`;
   const ref = {uri:'https://binding.test/synthetic',digest:`sha256:${'a'.repeat(64)}`};
   return route.fulfill({json:{schema_version:1,default_connection_id:id,connections:[{id,account,account_id:'1234',
     account_type:'organization',capabilities:{metadata:true,provisioning:true,lifecycle:true},
     credential_bindings:{metadata:ref,provisioning:ref,lifecycle:ref}}]}});
 });
 await page.route("**/api/workspace-registry/repository-status?*",r=>{
  if(internalRegistration==='unavailable')return r.fulfill({status:503,json:{error:'Synthetic registration unavailable'}});
  if(!internalRegistration)return r.fulfill({json:{schema_version:1,mode:'not-configured',projected_at:new Date().toISOString()}});
  const names=new URL(r.request().url()).searchParams.getAll('name');
  const readback=f.result.provider_readback;
  return r.fulfill({json:{schema_version:1,mode:'current',authority:{kind:'internal-instance-record',instance_id:'synthetic-installation'},
   record_ids:names.map(name=>`repo:${name}`),records:[{record_id:'repo:synthetic-source',version:7,record_digest:`sha256:${'a'.repeat(64)}`,
    phase:['proposed','admitted'].includes(internalRegistration)?'intake':'inventory',status:internalRegistration,
    provider_repository:{provider:'github',provider_repository_id:readback.repository_identity.provider_repository_id,full_name:`${readback.canonical_owner}/${readback.canonical_name}`}}],
   projected_at:new Date().toISOString(),projection_digest:`sha256:${'b'.repeat(64)}`}});
 });
 await page.route(url=>url.pathname==='/api/workspace-registry',r=>{
  const registry=structuredClone(workspaceRegistryFixture);registry.authority_revision=f.continuity.authority.revision;registry.eligible_promotions=[];
  registry.records=f.continuity.inventory.map(row=>({id:row.record_id,name:row.name,kind:row.kind,version:row.record_version,record_digest:row.record_digest,posture:row.posture,maturity:null,owner_refs:[row.name],lineage:row.lineage,last_mutation:{action:row.last_mutation.action,applied_at:row.last_mutation.applied_at,id:row.last_mutation.id,readiness_ref:row.last_mutation.readiness_ref,request_ref:row.last_mutation.request_ref}}));
  return r.fulfill({json:registry});
 });
 await page.route('**/api/repositories/register?*',r=>{
  if(internalRegistration==='unavailable')return r.fulfill({status:503,json:{error:'Synthetic register source unavailable'}});
  const q=new URL(r.request().url()).searchParams,selection={query:q.get('q')??'',status:q.get('status')??'all',account:q.get('account')??'all'};
  const raw=empty?[]:[f.result],projected=projectRepositoryCustodyResults(projectRepositoryProvisioningResults([],Object.fromEntries(raw.map(row=>[row.request.request_id,row]))),Object.fromEntries(raw.map(row=>[repositoryProvisionedRecordId(row),row])));
  const registrations=internalRegistration?{mode:'current',instanceId:'synthetic-installation',recordIds:projected.map(row=>row.custody.workspaceOwnerRef),records:[{record_id:'repo:synthetic-source',version:7,record_digest:`sha256:${'a'.repeat(64)}`,phase:['proposed','admitted'].includes(internalRegistration)?'intake':'inventory',status:internalRegistration,provider_repository:{provider:'github',provider_repository_id:f.result.provider_readback.repository_identity.provider_repository_id,full_name:`${f.result.provider_readback.canonical_owner}/${f.result.provider_readback.canonical_name}`}}]}:{mode:'not-configured'};
  const records=projectRepositoryCurrentInventory(projected,inventoryAvailable?f.continuity:null,registrations).filter(row=>repositoryMatchesSelection(row,selection));
  if(q.get("view")==="summary"){
    const counts=Object.fromEntries(repositoryRegisterStatuses.map(status=>[status,0]));
    for(const row of records)counts[row.admissionState]++;
    return r.fulfill({json:{counts,next_cursor:null}});
  }
  return r.fulfill({json:{mode:'live',status:'current',error:null,records,page:{selection,next_cursor:null,total:null}}});
 });
 await page.route("**/api/workspace-continuity",r=>inventoryAvailable?r.fulfill({json:f.continuity}):r.fulfill({status:503,json:{error:"Synthetic inventory unavailable"}}));
 await page.route("**/api/workspace-intake/requests?*",r=>r.fulfill({json:{schema_version:1,workflow_id:"workspace-intake",
  target:{kind:"repo",name:"synthetic-source",record_id:"repo:synthetic-source"},custody_request_id:f.result.request.request_id,
  revision:0,pending_request_count:0,updated_at:null,records:[],next_cursor:null}}));
 await page.route("**/api/repositories/custody/provider-repository?*",r=>r.fulfill({json:providerLookupFor(f.result)}));
 await page.route("**/api/repositories/custody/requests*",r=>{
  const query=new URL(r.request().url()).searchParams;
  const records=(empty?[]:[f.result]).filter(record=>(!query.has('provider_repository_id')||record.provider_readback?.repository_identity.provider_repository_id===query.get('provider_repository_id'))&&(!query.has('proposal_id')||record.request.correlation.correlation_id===`repo-request://proposal/${query.get('proposal_id')}`));
  return r.fulfill({json:{schema_version:1,mode:"live",status:"current",error:null,records,next_cursor:null}});
 });
 const resolution={resolution_id:"resolution:test",custody_request_id:f.result.request.request_id,receipt_ref:"receipt://test",proposal_id:f.gate.projection.proposal_id,
  source_version:"version-16",repository_request_ref:`repo-request://proposal/${f.gate.projection.proposal_id}`,
  resolved_owner:"repo:synthetic-source",resolved_repo_ref:f.result.provider_readback.canonical_url,recorded_at:"2026-06-21T09:00:00Z",notes:"Original confirmation notes",custody_receipt_ref:f.result.receipt_ref};
 if(["resolved","recovery","implemented"].includes(requests)){
  Object.assign(f.gate.projection,{repository_resolution:resolution,repository_resolution_history_pending:requests==="recovery"});
  Object.assign(f.gate.projection.route.source_custody,{repository_gate_state:"resolved",owner:resolution.resolved_owner,source_ref:resolution.resolved_repo_ref});
  if(requests==="implemented")f.gate.projection.status="implemented";
 }
 if(requests==="stale")f.gate.projection.projection_state="stale";
 if(requests==="source-resolved")Object.assign(f.gate.projection.route.source_custody,{repository_gate_state:"resolved",owner:resolution.resolved_owner,source_ref:resolution.resolved_repo_ref});
 if(requests==="triaged")Object.assign(f.gate.projection,{status:"triaged",route:null,decision_notes:null});
 await page.route('**/api/repositories/requests/register?*',r=>{
  if(requests==='offline'||proposalPages==='incomplete')return r.fulfill({status:503,json:{error:'Synthetic request source unavailable'}});
  const q=new URL(r.request().url()).searchParams,selection={query:q.get('q')??'',status:q.get('status')??'attention'};
  const records=projectCanonicalRepositoryGateRequests({mode:'live',status:'current',error:null,observedAt:new Date().toISOString(),records:requests==='none'?[]:[f.gate]}).filter(row=>(selection.status==='all'||(selection.status==='attention'?repositoryRequestState(row)!=='resolved':repositoryRequestState(row)===selection.status))&&(!selection.query||JSON.stringify(row).toLowerCase().includes(selection.query)));
  return r.fulfill({json:{mode:'live',status:'current',error:null,records,page:{selection,next_cursor:null,total:null}}});
 });
 await page.route(url=>url.pathname==='/api/proposals',r=>{
  if(requests==='offline')return r.fulfill({status:503,json:{error:'Synthetic owner unavailable'}});
  if(!proposalPages)return r.fulfill({json:{mode:'live',status:'current',error:null,observedAt:new Date().toISOString(),records:requests==='none'?[]:[f.gate]}});
  const second=new URL(r.request().url()).searchParams.has('cursor');
  if(second&&proposalPages==='incomplete')return r.fulfill({status:503,json:{error:'Synthetic later page unavailable'}});
  const records=second?[{...f.gate,summaryOnly:true,history:{...f.gate.history,events:[],next_cursor:null}}]:Array.from({length:25},(_,i)=>{
   const record=proposalCompletionRecord({proposal_id:`idea-${i+1}`,record_ref:`openproject://work_packages/${i+1}`,title:`Synthetic completed idea ${i+1}`,status:'implemented'});
   return {...record,summaryOnly:true,history:{...record.history,proposal_id:record.projection.proposal_id,events:[],next_cursor:null}};
  });
  return r.fulfill({json:{mode:'live',status:'current',error:null,observedAt:new Date().toISOString(),records,page:{selector:{query:'',status:'all',ingress:'all'},source_total:26,next_cursor:second?null:'page-two'}}});
 });
 await page.route('**/api/proposals/idea-851',r=>r.fulfill({json:{...f.gate,summaryOnly:false}}));
 await page.route("**/api/repositories/lifecycle/repositories/**",r=>lifecycle==="unavailable"
  ?r.fulfill({status:503,json:{mode:"live",status:"offline",retryable:false,code:"repository_lifecycle_runtime_not_configured",error:"The repository lifecycle runtime is not configured."}})
  :r.fulfill({json:{mode:"live",status:"not-initialized",audit:null,error:null,observedAt:new Date().toISOString()}}));
 await page.goto(base,{waitUntil:"domcontentloaded"});
 await page.waitForFunction(()=>{const n=document.querySelector('button[title="Open REPOSITORY"]'),k=n&&Object.keys(n).find(k=>k.startsWith('__reactProps$'));return Boolean(k&&n[k].onClick)},null,{timeout:60000});
 await page.locator('button[title="Open REPOSITORY"]').click();
 if(!empty && runtimeMode==='disconnected-preview')await expect(page.locator('tbody tr').first()).toBeVisible({timeout:60000});
 else if(internalRegistration==='unavailable')await expect(page.getByRole('button',{name:'Retry loading repositories',exact:true})).toBeVisible();
 else if(!empty)await expect(page.getByRole("row").filter({hasText:"synthetic-source"})).toBeVisible({timeout:60000});
 await expect(page.getByRole("radio",{name:/^Requests/})).toBeVisible();
 return {...f,writes,resolution};
}

test("Repository keeps the shared two-panel overview and its register/selected layout at supported widths",async({page})=>{
 const {writes}=await setup(page);const control=page.getByRole("dialog",{name:"Repositories",exact:true});
 await expect(control.locator('[data-teras-record-control-overview-grid="true"]')).toHaveCount(1);
 await expect(control.locator('[data-teras-record-control-overview-grid="true"] > *')).toHaveCount(2);
 await expect(control.getByRole("heading",{name:"Synthetic pending repository gate",exact:true})).toHaveCount(0);
 for(const width of [1200,1440,1700,1920]){
  await page.setViewportSize({width,height:1000});
  const selected=control.locator('[data-repository-selected-launcher="true"]');
  const box=await selected.boundingBox();
  for(const button of await selected.getByRole("button").all()){
   const b=await button.boundingBox();expect(b.x).toBeGreaterThanOrEqual(box.x);expect(b.x+b.width).toBeLessThanOrEqual(box.x+box.width+1);
  }
 }
 expect(writes).toEqual([]);
});

test("live registration hands the exact repository from Control to the single Registry onboarding path",async({page})=>{
 const {writes,result}=await setup(page,{posture:"unregistered"});const journalReads=[];
 page.on("request",r=>{if(new URL(r.url()).pathname==="/api/workspace-intake/requests")journalReads.push(r.url());});
 await page.getByRole('dialog',{name:'Repositories',exact:true}).getByRole('button',{name:'Continue onboarding in Registry',exact:true}).click();
 const onboarding=page.getByRole('dialog',{name:'Repository onboarding',exact:true});
 await expect(onboarding.getByRole('table',{name:'Repository onboarding status'})).toContainText('Visibility');
 await page.setViewportSize({width:2560,height:1440});
 await page.screenshot({path:test.info().outputPath('repository-onboarding-desktop.png'),animations:'disabled'});
 await onboarding.getByRole('button',{name:'Continue onboarding',exact:true}).click();
 const intake=page.getByRole('dialog',{name:'Repository onboarding details',exact:true});
 await expect(intake.getByRole('button',{name:'Review onboarding',exact:true})).toBeEnabled();
 await page.screenshot({path:test.info().outputPath('repository-onboarding-details-desktop.png'),animations:'disabled'});
 expect(new URL(journalReads.at(-1)).searchParams.get('custody_request_id')).toBe(result.request.request_id);
 expect(new URL(journalReads.at(-1)).searchParams.get('target_name')).toBe('synthetic-source');
 await intake.getByRole('button',{name:'Back to onboarding',exact:true}).click();
 await expect(onboarding).toBeVisible();
 await expect(page.locator('[data-repository-admission-run-modal]')).toHaveCount(0);expect(writes).toEqual([]);
});

test("unavailable registration explains the blocker and preserves read-only inspection without local fallback",async({page})=>{
 const {writes}=await setup(page,{posture:"unregistered",intakeAvailable:false});
 const control=page.getByRole("dialog",{name:"Repositories",exact:true});
 const reason="Workspace registration is unavailable with the current connection or permissions.";
 await expect(control.getByRole("button",{name:"Continue onboarding in Registry",exact:true})).toBeDisabled();
 await expect(control.getByText(reason,{exact:true})).toBeVisible();
 await control.getByRole("button",{name:"Inspect Repository",exact:true}).click();
 const details=page.getByRole("dialog",{name:"Repository details",exact:true});
 await expect(details.getByText(reason,{exact:true})).toBeVisible();
 await expect(details.getByRole("button",{name:"Continue onboarding in Registry",exact:true})).toBeDisabled();
 await expect(details.getByRole("button",{name:"Start Admission Review",exact:true})).toHaveCount(0);
 await expect(page.getByRole("button",{name:"Run Local Admission Review",exact:true})).toHaveCount(0);
 expect(writes).toEqual([]);
});

test("missing current Inventory cannot revive the local admission route",async({page})=>{
 const {writes}=await setup(page,{inventoryAvailable:false});
 const control=page.getByRole("dialog",{name:"Repositories",exact:true});
 await expect(control.getByRole("button",{name:"Continue onboarding in Registry",exact:true})).toHaveCount(0);
 await control.getByRole("row").filter({hasText:"synthetic-source"}).getByRole("button",{name:"Inspect",exact:true}).click();
 const details=page.locator('[data-repository-detail-modal]');
 await expect(details.getByText("Unknown",{exact:true})).toBeVisible();
 await expect(page.getByRole("button",{name:"Start Admission Review",exact:true})).toHaveCount(0);
 await expect(page.getByRole("button",{name:"Run Local Admission Review",exact:true})).toHaveCount(0);
 expect(writes).toEqual([]);
});

test('disconnected repository inspection cannot execute the retired admission demonstration',async({page},info)=>{
 const {writes}=await setup(page,{runtimeMode:'disconnected-preview'});
 await page.getByRole('dialog',{name:'Repositories',exact:true}).getByRole('button',{name:/Review Admission|Review Repository|Inspect Repository/}).first().click();
 await expect(page.getByRole('button',{name:'Start Admission Review',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Run Local Admission Review',exact:true})).toHaveCount(0);
 await expect(page.locator('[data-repository-custody-dialog]')).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Record Gate Resolution',exact:true})).toHaveCount(0);
 await page.setViewportSize({width:2560,height:1440});
 await page.screenshot({path:info.outputPath('55-read-only-repository-inspection.png'),animations:'disabled'});
 expect(writes).toEqual([]);
});

test("retained identity-bound provisioning history reports unavailable lifecycle coverage honestly",async({page})=>{
 const {writes}=await setup(page);
 await page.getByRole("button",{name:"Review Repository",exact:true}).click();
 await page.getByRole("button",{name:"View History",exact:true}).click();
 const history=page.getByRole("dialog",{name:"Repository History",exact:true});
 await expect(history.getByText("Repository creation",{exact:true})).toBeVisible();
 await expect(history.getByText("Some history sources are unavailable.",{exact:false})).toBeVisible();
 await expect(history.getByText("No Repository receipts are recorded.",{exact:true})).toHaveCount(0);
  await expect(history.getByRole("status").filter({hasText:"1 event"})).toBeVisible();
  await expect(history.getByText(/Partial history\. Some history sources are unavailable/)).toBeVisible();
 await expect(history.getByRole('button',{name:'Retry',exact:true})).toHaveCount(0);
 await expect(history.getByRole('button',{name:'Refresh history',exact:true})).toHaveCount(0);
 for(const width of [1200,1440,1700,1920]){
  await page.setViewportSize({width,height:1000});
  const overflow=await history.evaluate(n=>({client:n.clientWidth,scroll:n.scrollWidth}));expect(overflow.scroll).toBeLessThanOrEqual(overflow.client+1);
 }
 expect(writes).toEqual([]);
});

for(const lifecycle of ["unavailable","not-initialized"])test(`lifecycle ${lifecycle} preserves verified states and gates GitHub actions`,async({page})=>{
 const {writes}=await setup(page,{lifecycle});
 await page.getByRole("button",{name:"Review Repository",exact:true}).click();
 await page.getByRole("button",{name:"Manage Lifecycle",exact:true}).click();
 const dialog=page.getByRole("dialog",{name:"Repository Lifecycle",exact:true});
 const archive=dialog.getByRole("radio",{name:/^Archive on GitHub/});
 const review=dialog.getByRole("button",{name:"Review action",exact:true});
 await expect(dialog.getByRole("table",{name:"Current repository state"})).toContainText("Active");
 await expect(review).toBeDisabled();
 if(lifecycle==="unavailable"){
  await expect(archive).toBeDisabled();
  await expect(dialog).toContainText("The repository lifecycle runtime is not configured.");
 }else{
  await archive.click();
  await expect(review).toBeEnabled();
 }
 expect(writes).toEqual([]);
});

test("canonical gate dialog remains usable with an empty repository register",async({page})=>{
 const {writes}=await setup(page,{empty:true});
 await page.getByRole("radio",{name:/^Requests/}).click();
 await page.locator('[data-repository-requests-surface] tbody').getByRole("button",{name:'Inspect',exact:true}).first().click();
 const gate=page.getByRole("dialog",{name:"Repository request",exact:true});
 await expect(gate.getByRole("heading",{name:"Synthetic pending repository gate",exact:true})).toBeVisible();
 await expect(gate.getByRole("button",{name:"Confirm repository",exact:true})).toHaveCount(0);
 await expect(gate.getByRole("textbox",{name:"Repository resolution notes",exact:true})).toHaveCount(0);
 await expect(gate.getByRole("button",{name:"Create repository for this request",exact:true})).toBeVisible();
 await gate.getByRole("button",{name:"Back to Requests",exact:true}).click();
 await page.getByRole("radio",{name:"Repositories",exact:true}).click();
 await expect(page.getByRole("button",{name:"Create repository",exact:true})).toBeEnabled();
 await page.getByRole("button",{name:"Create repository",exact:true}).click();
 await expect(page.getByRole("dialog",{name:"Create a repository",exact:true})).toBeVisible();
 expect(writes).toEqual([]);
});

test("moving the gate to its dialog preserves custody selection and unrecorded-draft protection",async({page},info)=>{
 const {result,writes}=await setup(page);
 await page.getByRole("radio",{name:/^Requests/}).click();
 await page.locator('[data-repository-requests-surface] tbody').getByRole("button",{name:'Inspect',exact:true}).first().click();
 const gate=page.getByRole("dialog",{name:"Repository request",exact:true});
 await expect(gate.getByRole("button",{name:"Created repository",exact:true})).toHaveCount(0);
 await expect(gate.getByRole("link",{name:"synthetic-workspace/synthetic-source",exact:true})).toHaveAttribute("href",result.provider_readback.canonical_url);
 await expect(gate.getByRole("button",{name:"Create repository for this request",exact:true})).toHaveCount(0);
 await gate.getByRole("textbox",{name:"Repository resolution notes",exact:true}).fill("Use this repository for the Proposal.");
 await expect(gate.getByRole("button",{name:"Confirm repository",exact:true})).toBeDisabled();
 await page.route("**/api/proposals/*/repository-readiness",route=>{
   expect(route.request().postDataJSON()).toMatchObject({proposalId:'idea-851',custodyRequestId:result.request.request_id});
   return route.fulfill({status:409,json:{code:'proposal_repository_onboarding_required',error:'Complete repository onboarding in Workspace Registry before using this repository.'}});
 });
 await gate.getByRole("button",{name:"Check repository readiness",exact:true}).click();
 await expect(gate.getByRole("heading",{name:"Onboarding required",exact:true})).toBeVisible();
 await expect(gate.getByRole("button",{name:"Confirm repository",exact:true})).toBeDisabled();
 await expect(gate.getByRole("button",{name:"Continue onboarding in Registry",exact:true})).toBeVisible();
 await page.setViewportSize({width:2560,height:1440});
 await gate.getByRole("heading",{name:"Onboarding required",exact:true}).scrollIntoViewIfNeeded();
 await page.screenshot({path:info.outputPath('27-confirmation-blocked-by-readiness.png'),animations:'disabled'});
 await gate.getByRole("button",{name:"Continue onboarding in Registry",exact:true}).click();
 await page.getByRole("alertdialog",{name:"Discard request changes?",exact:true})
   .getByRole("button",{name:/Keep Editing/i}).click();
 await expect(gate.getByRole("textbox",{name:"Repository resolution notes",exact:true})).toHaveValue("Use this repository for the Proposal.");
 await page.unroute("**/api/proposals/*/repository-readiness");
 await page.route("**/api/proposals/*/repository-readiness",route=>route.fulfill({json:{ready:true}}));
 await gate.getByRole("button",{name:"Check readiness again",exact:true}).click();
 await expect(gate.getByRole("button",{name:"Confirm repository",exact:true})).toBeEnabled();
 await expect(gate.getByRole("heading",{name:"Repository ready for this Proposal",exact:true})).toBeVisible();
 await page.screenshot({path:info.outputPath("27-ready-for-confirmation.png"),animations:"disabled"});
 await gate.getByRole("button",{name:"Back to Requests",exact:true}).click();
 const guard=page.getByRole("alertdialog",{name:"Discard request changes?",exact:true});
 await expect(guard).toBeVisible();await guard.getByRole("button",{name:/Keep Editing/i}).click();
 await expect(gate.getByRole("textbox",{name:"Repository resolution notes",exact:true})).toHaveValue("Use this repository for the Proposal.");
 expect(writes).toEqual([]);
});

test("Repository filters, details and View records use the same selected owner record",async({page})=>{
 const {writes}=await setup(page);const control=page.getByRole("dialog",{name:"Repositories",exact:true});
 await control.getByRole("button",{name:"Filter repository status",exact:true}).click();
 await page.getByRole("option",{name:"Registered",exact:true}).click();
 const search=control.getByRole("searchbox",{name:"Search repositories",exact:true});
 await search.fill("absent-synthetic-name");await expect(control.locator("tbody tr")).toHaveCount(0);
 await search.fill("synthetic-source");const row=control.getByRole("row").filter({hasText:"synthetic-source"});
 await expect(row).toBeVisible();await control.screenshot({path:test.info().outputPath("repository-control.png")});
 await row.getByRole("button",{name:"Review",exact:true}).click();
 const details=page.getByRole("dialog",{name:"Repository details",exact:true});await expect(details).toBeVisible();
 await details.getByRole("button",{name:"View records",exact:true}).click();
 await expect(page.getByRole("dialog",{name:"Repository records",exact:true})).toContainText("synthetic-source");
 await page.keyboard.press("Escape");await expect(details).toBeVisible();expect(writes).toEqual([]);
});

test("Proposal returns to the same handoff only after exact repository confirmation",async({page})=>{
 const {writes,gate:source,resolution}=await setup(page);
 await page.getByRole("dialog",{name:"Repositories",exact:true}).getByRole("button",{name:"Close modal",exact:true}).click();
 await page.locator('button[title="Open PROPOSAL"]').click();
 await page.getByRole("row").filter({hasText:"Synthetic pending repository gate"}).click();
 await page.locator('[data-proposal-open-hub-action="true"]').click();
 await page.locator('[data-proposal-hub-primary-action="true"]').click();
 const handoff=page.getByRole("dialog",{name:"Proposal Handoff",exact:true});
 const handoffGate=handoff.getByRole("region",{name:"Before handing off",exact:true});
 await expect(handoffGate).toContainText("Confirm synthetic-workspace/synthetic-source in Repositories to continue.");
 await expect(handoff.getByRole("table",{name:"Handoff summary facts"})).toContainText("synthetic-workspace/synthetic-source");
 await expect(handoff.getByRole("textbox",{name:"Handoff notes",exact:true})).toHaveCount(0);
 await handoffGate.getByRole("button",{name:"Open repository request",exact:true}).click();
 const gate=page.getByRole("dialog",{name:"Repository request",exact:true});
 await expect(gate.getByRole("heading",{name:"Synthetic pending repository gate",exact:true})).toBeVisible();
 await gate.getByText("Technical details",{exact:true}).click();
 await expect(gate).toContainText("idea-851 / version-17");
 await expect(gate.getByRole("button",{name:"Return to Handoff",exact:true})).toHaveCount(0);
 let confirmations=0;
 await page.route("**/api/proposals/idea-851/repository-resolution", async route=>{
  const intent=route.request().postDataJSON();
  expect(intent.proposalId).toBe("idea-851");
  expect(intent.recordVersion).toBe("version-17");
  confirmations++;
  const at="2026-06-21T09:00:00Z";
  const proof={...resolution,source_version:"version-17",notes:intent.notes};
  const event={event_id:"proposal-event:idea-851:owner-confirmed",event_type:"repository-gate-resolved",occurred_at:at,
    actor:{id:"operator:repository-test",kind:"operator"},command_id:proof.resolution_id,receipt_refs:[proof.receipt_ref],
    proposal_id:"idea-851",record_version:"version-18",schema_version:1,status_after:"accepted",status_before:"accepted",
    summary:intent.notes,repository_resolution:proof};
  Object.assign(source.projection,{record_version:"version-18",repository_resolution:proof,repository_resolution_history_pending:false});
  Object.assign(source.projection.route.source_custody,{repository_gate_state:"resolved",owner:proof.resolved_owner,source_ref:proof.resolved_repo_ref});
  Object.assign(source.history,{record_version:"version-18",events:[...source.history.events,event]});
  await route.fulfill({json:{schema_version:1,command_id:proof.resolution_id,event,history:source.history,projection:source.projection,replayed:false,
    receipt:{owner:"operator-orchestration-service",receipt_ref:proof.receipt_ref,recorded_at:at,record_ref:source.projection.record_ref,record_version:"version-18"}}});
 });
 await gate.getByRole("textbox",{name:"Repository resolution notes",exact:true}).fill("This verified repository fulfils this request.");
 await gate.getByRole("button",{name:"Check repository readiness",exact:true}).click();
 await gate.getByRole("button",{name:"Confirm repository",exact:true}).click();
 await gate.getByRole("button",{name:"Return to Handoff",exact:true}).click();
 await expect(handoff).toContainText("Synthetic pending repository gate");
 await expect(handoff.getByRole("table",{name:"Handoff summary facts"}).getByRole("link", {name: "synthetic-workspace/synthetic-source"})).toHaveAttribute("href", resolution.resolved_repo_ref);
 await expect(handoff.getByRole("textbox",{name:"Handoff notes",exact:true})).toBeEditable();
 await expect(handoff.getByRole("button",{name:"Open repository request",exact:true})).toHaveCount(0);
 expect(confirmations).toBe(1);
 expect(writes).toEqual([]);
});

test("retired Repository details preserve read-only inspection and offer only the restore boundary",async({page})=>{
 const {writes}=await setup(page,{posture:"retired"});
 await page.getByRole("row").filter({hasText:"synthetic-source"}).getByRole("button",{name:"Inspect",exact:true}).click();
 const details=page.getByRole("dialog",{name:"Repository details",exact:true});
 await expect(details.getByText("Retired",{exact:true})).toBeVisible();
 await details.getByRole("button",{name:"Manage Lifecycle",exact:true}).click();
 const lifecycle=page.getByRole("dialog",{name:"Repository Lifecycle",exact:true});
 await expect(lifecycle.getByRole("radio",{name:/^Restore workspace registration/})).toBeEnabled();
 await expect(lifecycle.getByRole("radio",{name:/^Archive on GitHub/})).toBeDisabled();
 await page.setViewportSize({width:2560,height:1440});
 await page.screenshot({path:test.info().outputPath('lifecycle-retired-desktop.png'),animations:'disabled'});
 expect(writes).toEqual([]);
});

test("reviewing retirement opens the exact Workspace Registry action", async ({page}) => {
 const {writes}=await setup(page,{lifecycle:"not-initialized"});
 const prepared=[];
 await page.route("**/api/workspace-registry/lifecycle/requests?*", route=>route.fulfill({json:{
  schema_version:1,workflow_id:"workspace-inventory-lifecycle",canonical_mutation:false,revision:0,pending_request_count:0,updated_at:null,records:[],next_cursor:null,
  target:{kind:"repo",name:"synthetic-source",record_id:"repo:synthetic-source"},
 }}));
 await page.route("**/api/workspace-registry/lifecycle/preparations", route=>{
  prepared.push(route.request().postDataJSON().target);
  return route.fulfill({status:503,json:{error:"Synthetic preparation stopped before submission"}});
 });
 await page.getByRole("button",{name:"Review Repository",exact:true}).click();
 await page.getByRole("button",{name:"Manage Lifecycle",exact:true}).click();
 const lifecycle=page.getByRole("dialog",{name:"Repository Lifecycle",exact:true});
 await lifecycle.getByRole("radio",{name:/^Retire workspace registration/}).click();
 await lifecycle.getByRole("button",{name:"Review in Workspace Registry",exact:true}).click();
 await expect(lifecycle).toHaveCount(0);
 await expect(page.getByRole("dialog",{name:"Workspace Registry",exact:true})).toBeVisible();
 await expect.poll(()=>prepared).toEqual([{kind:"repo",name:"synthetic-source",record_id:"repo:synthetic-source"}]);
 expect(writes).toEqual([]);
});

test("provisioning remains reachable and retained provisioning requests remain inspectable",async({page})=>{
 const {writes}=await setup(page);
 await page.getByRole("button",{name:"Create repository",exact:true}).click();
 const request=page.getByRole("dialog",{name:"Create a repository",exact:true});
 await expect(request).toBeVisible();
 await request.getByRole("button",{name:"Repository request",exact:true}).click();
 await expect(page.getByRole("option",{name:/synthetic-source.*Completed/})).toBeVisible();
 expect(writes).toEqual([]);
});

test("completed repository requests are immutable readback and do not request fresh approval",async({page})=>{
 const {writes}=await setup(page);
 const control=page.getByRole("dialog",{name:"Repositories",exact:true});
 await expect(control.getByText("Workspace registration complete",{exact:true})).toBeVisible();
 await expect(control.locator('[data-repository-intake-open]')).toHaveCount(0);
 await expect(control.locator('[data-teras-record-control-overview-grid]').getByRole('button',{name:'Proposal requests',exact:true})).toHaveCount(0);
 await control.getByRole('button',{name:'Create repository',exact:true}).click();
 let request=page.getByRole('dialog',{name:'Create a repository',exact:true});
 await request.getByRole('button',{name:'Repository request',exact:true}).click();
 await page.getByRole('option',{name:/synthetic-source.*Completed/}).click();
 request=page.getByRole('dialog',{name:'Repository request',exact:true});
 await expect(request.getByRole('heading',{name:'Repository created',exact:true})).toBeVisible();
 await expect(request.getByRole('textbox')).toHaveCount(0);
 await expect(request.locator('[data-repository-request-submit]')).toHaveCount(0);
 await expect(request.getByText('Required',{exact:true})).toHaveCount(0);
 expect(writes).toEqual([]);
});

test("Proposal requests open from the workspace header outside repository creation",async({page})=>{
 const {writes}=await setup(page);
 const control=page.getByRole('dialog',{name:'Repositories',exact:true});
 await expect(control.locator('[data-teras-record-control-overview-grid]').getByRole('button',{name:'Proposal requests',exact:true})).toHaveCount(0);
 await control.getByRole('radio',{name:/^Requests/}).click();
 await control.locator('[data-repository-requests-surface] tbody').getByRole('button',{name:'Inspect',exact:true}).first().click();
 const requests=page.getByRole('dialog',{name:'Repository request',exact:true});
 await expect(requests.getByRole('heading',{name:'Synthetic pending repository gate',exact:true})).toBeVisible();
 expect(writes).toEqual([]);
});

test("switching repository requests preserves unsaved input until explicit discard",async({page})=>{
 const {writes}=await setup(page);
 await page.getByRole('button',{name:'Create repository',exact:true}).click();
 const request=page.getByRole('dialog',{name:'Create a repository',exact:true});
 await request.getByRole('textbox',{name:'Repository name',exact:true}).fill('new-unsaved-repository');
 const switchRequest=async()=>{
  await request.getByRole('button',{name:'Repository request',exact:true}).click();
  await page.getByRole('option',{name:/synthetic-source.*Completed/}).click();
  return page.getByRole('alertdialog',{name:'Switch repository request?',exact:true});
 };
 let guard=await switchRequest();await expect(guard).toBeVisible();
 await guard.getByRole('button',{name:'Keep Editing',exact:true}).click();
 await expect(request.getByRole('textbox',{name:'Repository name',exact:true})).toHaveValue('new-unsaved-repository');
 guard=await switchRequest();await guard.getByRole('button',{name:'Discard draft',exact:true}).click();
 await expect(page.getByRole('dialog',{name:'Repository request',exact:true}).getByRole('heading',{name:'Repository created',exact:true})).toBeVisible();
 expect(writes).toEqual([]);
});

for(const requests of ["resolved","implemented"])test(`resolved request history survives ${requests} without inflating attention`,async({page})=>{
 const {writes}=await setup(page,{requests});
 const control=page.getByRole('dialog',{name:'Repositories',exact:true});
 await expect(control.locator('[data-repository-request-count]')).toHaveText('(0)');
 await control.getByRole('radio',{name:/^Requests/}).click();
 await expect(control.getByText('No repository requests need attention.',{exact:false})).toBeVisible();
 await control.getByRole('button',{name:'Filter request status',exact:true}).click();
 await page.getByRole('option',{name:'Resolved requests',exact:true}).click();
 await control.getByRole('row').filter({hasText:'Synthetic pending repository gate'}).getByRole('button',{name:'Inspect',exact:true}).click();
 const confirmation=page.getByRole('dialog',{name:'Repository request',exact:true});
 await expect(confirmation.getByText('The repository requirement has been confirmed.',{exact:true})).toBeVisible();
 await expect(confirmation.getByRole('textbox')).toHaveCount(0);
 await expect(confirmation.getByRole('button',{name:'Confirm repository',exact:true})).toHaveCount(0);
 await confirmation.getByRole('button',{name:'Back to Requests',exact:true}).click();
 await control.getByRole('button',{name:'Open Proposal',exact:true}).click();
 const proposal=page.getByRole('dialog',{name:'Proposal Control',exact:true});
 await expect(proposal.getByRole('row').filter({hasText:'Synthetic pending repository gate'})).toBeVisible();
 expect(writes).toEqual([]);
});

test('resolved source decision without a historical receipt remains inspectable and cannot recreate repository work',async({page})=>{
 const {writes,result}=await setup(page,{requests:'source-resolved'});
 const control=page.getByRole('dialog',{name:'Repositories',exact:true});
 await expect(control.locator('[data-repository-request-count]')).toHaveText('(0)');
 await control.getByRole('radio',{name:/^Requests/}).click();
 await expect(control.getByText('No repository requests need attention.',{exact:false})).toBeVisible();
 await control.getByRole('button',{name:'Filter request status',exact:true}).click();await page.getByRole('option',{name:'Resolved requests',exact:true}).click();
 await control.getByRole('button',{name:'View recorded decision',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Repository request',exact:true});
 await expect(dialog).toContainText('original confirmation receipt is not available');
 await expect(dialog).toContainText(result.provider_readback.canonical_url);
 await expect(dialog.getByRole('button',{name:'Create repository for this request',exact:true})).toHaveCount(0);
 await expect(dialog.getByRole('button',{name:'Confirm repository',exact:true})).toHaveCount(0);expect(writes).toEqual([]);
});

test('incomplete request coverage never presents a first-page empty result as no outstanding work',async({page})=>{
 const {writes}=await setup(page,{proposalPages:'incomplete'});
 const control=page.getByRole('dialog',{name:'Repositories',exact:true});
 await expect(control.locator('[data-repository-request-count]')).toHaveText('(—)');
 await control.getByRole('radio',{name:/^Requests/}).click();
 await expect(control.getByRole('navigation',{name:'Repository requests pages',exact:true}).getByRole('alert')).toContainText('Synthetic request source unavailable');
 await expect(control.getByText('No repository requests need attention.',{exact:false})).toHaveCount(0);
 expect(writes).toEqual([]);
});

test('repository requests beyond the first Proposal page remain reachable and inspect original source lazily',async({page})=>{
 const {writes}=await setup(page,{proposalPages:true});
 const control=page.getByRole('dialog',{name:'Repositories',exact:true});
 await expect(control.locator('[data-repository-request-count]')).toHaveText('(1)');
 await control.getByRole('radio',{name:/^Requests/}).click();
 await control.getByRole('row').filter({hasText:'Synthetic pending repository gate'}).getByRole('button',{name:'Inspect',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Repository request',exact:true});
 await expect(dialog.getByRole('button',{name:'Confirm repository',exact:true})).toBeDisabled();
 await dialog.getByRole('textbox',{name:'Repository resolution notes',exact:true}).fill('Review only; no submission.');
 await dialog.getByRole('button',{name:'Check repository readiness',exact:true}).click();
 await expect(dialog.getByRole('button',{name:'Confirm repository',exact:true})).toBeEnabled();expect(writes).toEqual([]);
});

test('an inspected original stays independently reachable when a later request page read fails',async({page})=>{
 const {writes}=await setup(page,{proposalPages:true});let originals=0;
 page.on('request',r=>{if(new URL(r.url()).pathname==='/api/proposals/idea-851')originals++;});
 const control=page.getByRole('dialog',{name:'Repositories',exact:true});
 await control.getByRole('radio',{name:/^Requests/}).click();
 await control.getByRole('row').filter({hasText:'Synthetic pending repository gate'}).getByRole('button',{name:'Inspect',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Repository request',exact:true});
 await expect(dialog.getByRole('textbox',{name:'Repository resolution notes',exact:true})).toBeEnabled();
 await dialog.getByRole('button',{name:'Back to Requests',exact:true}).click();
 await page.route('**/api/repositories/requests/register?*',r=>r.fulfill({status:503,json:{error:'Synthetic request page unavailable'}}));
 await control.getByRole('searchbox', {name:'Search repository requests'}).fill('pending');
 await expect(control.getByRole('navigation',{name:'Repository requests pages',exact:true}).getByRole('alert')).toContainText('Synthetic request page unavailable');
 await expect(control.locator('[data-repository-request-count]')).toHaveText('(1)');
 await expect(control.locator('[data-repository-requests-surface] tbody tr')).toHaveCount(0);
 await expect(control.getByText('Read-only',{exact:true}).first()).toBeVisible();
 await control.getByRole('button',{name:'Review request',exact:true}).click();
 await expect.poll(()=>originals).toBeGreaterThanOrEqual(2);
 await expect(dialog.getByRole('textbox',{name:'Repository resolution notes',exact:true})).toBeEnabled();
 expect(writes).toEqual([]);
});

for(const requests of ['stale','offline'])test(`${requests} request source cannot claim zero attention or enable confirmation`,async({page})=>{
 const {writes}=await setup(page,{requests});
 const control=page.getByRole('dialog',{name:'Repositories',exact:true});
 await expect(control.locator('[data-repository-request-count]')).toHaveText('(—)');
 await control.getByRole('radio',{name:/^Requests/}).click();
 await expect(control.getByText('Current request count is unavailable.',{exact:false})).toBeVisible();
 if(requests==='stale'){
  await expect(control.getByText('The request source is unavailable or incomplete. Refresh to check for current requests.',{exact:true})).toBeVisible();
  await expect(control.locator('tbody tr')).toHaveCount(0);
  await expect(control.getByText('No repository requests need attention. Resolved requests remain available in history.',{exact:true})).toHaveCount(0);
  await expect(control.getByRole('button',{name:'Confirm repository',exact:true})).toHaveCount(0);
 }
 for(const width of [1280,1700]){
  await page.setViewportSize({width,height:width===1280?800:1000});
  expect(await control.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
  await control.screenshot({path:test.info().outputPath(`request-source-${requests}-${width}.png`)});
 }
 expect(writes).toEqual([]);
});

test('interrupted confirmation preserves the original owner inputs and exact source version',async({page})=>{
 const {writes,result}=await setup(page,{requests:'recovery'});
 const control=page.getByRole('dialog',{name:'Repositories',exact:true});
 await expect(control.locator('[data-repository-request-count]')).toHaveText('(1)');
 await control.getByRole('radio',{name:/^Requests/}).click();
 await control.locator('tbody').getByRole('button',{name:'Inspect',exact:true}).click();
 const confirmation=page.getByRole('dialog',{name:'Repository request',exact:true});
 await expect(confirmation.getByRole('textbox',{name:'Repository resolution notes',exact:true})).toHaveValue('Original confirmation notes');
 await expect(confirmation.getByRole('textbox',{name:'Repository resolution notes',exact:true})).toBeDisabled();
 let submitted, submissions = 0, originalReads = 0;
 page.on('request', request => {
   if (new URL(request.url()).pathname === '/api/proposals/idea-851' && request.method() === 'GET') originalReads++;
 });
 await page.route('**/api/proposals/*/repository-resolution',async r=>{
   submissions++;
   submitted = r.request().postDataJSON();
   await r.fulfill({status:503,json:{error:'Synthetic interrupted owner reply'}});
 });
 await confirmation.getByRole('button',{name:'Finish confirmation',exact:true}).click();
 await expect(confirmation.getByRole('alert')).toContainText('Synthetic interrupted owner reply');
 await expect(confirmation.getByRole('button',{name:'Finish confirmation',exact:true})).toBeDisabled();
 const readsBeforeCheck = originalReads;
 await confirmation.getByRole('button',{name:'Check confirmation',exact:true}).click();
 await expect.poll(() => originalReads).toBeGreaterThan(readsBeforeCheck);
 await expect(confirmation.getByRole('button',{name:'Finish confirmation',exact:true})).toBeEnabled();
 expect(submissions).toBe(1);
 expect(submitted).toEqual({proposalId:'idea-851',recordRef:'openproject://work_packages/851',recordVersion:'version-16',
  custodyRequestId:result.request.request_id,custodyReceiptRef:result.receipt_ref,notes:'Original confirmation notes'});
 expect(writes).toEqual([]);
});

for(const custodyOrigin of ['other','standalone'])test(`${custodyOrigin} repository is excluded and new creation automatically binds the selected request`,async({page})=>{
 const {writes,result}=await setup(page,{custodyOrigin});
 await page.getByRole('radio',{name:/^Requests/}).click();
 await page.locator('[data-repository-requests-surface] tbody').getByRole('button',{name:'Inspect',exact:true}).click();
 const confirmation=page.getByRole('dialog',{name:'Repository request',exact:true});
 await expect(confirmation.getByRole('button',{name:'Created repository',exact:true})).toHaveCount(0);
 await expect(confirmation.getByRole('button',{name:'Confirm repository',exact:true})).toHaveCount(0);
 await expect(confirmation.getByRole('textbox',{name:'Repository resolution notes',exact:true})).toHaveCount(0);
 await expect(confirmation.getByText(result.provider_readback.canonical_url,{exact:true})).toHaveCount(0);
 await confirmation.getByRole('button',{name:'Create repository for this request',exact:true}).click();
 const create=page.getByRole('dialog',{name:'Create a repository',exact:true});
 await expect(page.getByRole('alertdialog',{name:'Switch repository request?',exact:true})).toHaveCount(0);
 await expect(create.getByText('Synthetic pending repository gate',{exact:true})).toBeVisible();
 await expect(create.getByRole('textbox',{name:'Create under',exact:true})).toHaveAttribute('readonly','');
 await create.getByRole('textbox',{name:'Repository name',exact:true}).fill('new-request-source');
 await create.getByRole('textbox',{name:'Repository purpose',exact:true}).fill('New source created to fulfil this exact request.');
 await create.getByRole('button',{name:'Repository visibility',exact:true}).click();
 await page.getByRole('option',{name:'Private',exact:true}).click();
 await create.getByRole('button',{name:'Confirm provider baseline review',exact:true}).click();
 await create.getByRole('textbox',{name:'Provisioning approval note',exact:true}).fill('Approve creation for this exact Proposal request.');
 let submitted, submissions=0;
 const statusReads=[];
 await page.route('**/api/repositories/provisioning/requests',async r=>{
   submitted=r.request().postDataJSON();
   submissions++;
   await r.fulfill({status:503,json:{error:'Synthetic create unavailable',code:'synthetic_create_unavailable',mode:'live',status:'offline',retryable:false}});
 });
 await page.route('**/api/repositories/provisioning/requests/*',async r=>{
   statusReads.push(decodeURIComponent(new URL(r.request().url()).pathname.split('/').at(-1)));
   await r.fulfill({status:503,json:{error:'Original creation unavailable',code:'synthetic_status_unavailable',mode:'live',status:'offline',retryable:true}});
 });
 await create.locator('[data-repository-request-submit]').click();
 await expect.poll(()=>submitted?.proposalId).toBe('idea-851');
 expect(submitted.repositoryName).toBe('new-request-source');
 await create.getByRole('button',{name:'Check creation status',exact:true}).click();
 await expect(create.getByRole('alert')).toHaveText('Original creation unavailable');
 await expect(create.locator('[data-repository-request-submit]')).toHaveCount(0);
 expect(statusReads).toEqual([submitted.requestId]);
 expect(submissions).toBe(1);
 expect(writes).toEqual([]);
});

test('Proposal reuse chooses current Inventory and new-repository choice explains the separate request',async({page})=>{
 const {writes}=await setup(page,{requests:'triaged'});
 await page.getByRole('dialog',{name:'Repositories',exact:true}).getByRole('button',{name:'Close modal',exact:true}).click();
 await page.locator('button[title="Open PROPOSAL"]').click();
 await page.getByRole('row').filter({hasText:'Synthetic pending repository gate'}).click();
 await page.locator('[data-proposal-open-hub-action]').click();
 await page.locator('[data-proposal-hub-primary-action]').click();
 const disposition=page.getByRole('dialog',{name:'Proposal Disposition',exact:true});
 await disposition.getByRole('radio',{name:'Accept',exact:true}).click();
 await disposition.getByRole('radio',{name:'Existing Repo',exact:true}).click();
 await disposition.getByRole('button',{name:"Main implementation repository",exact:true}).click();
 await expect(page.getByRole('option',{name:'synthetic-source / repo:synthetic-source',exact:true})).toBeVisible();
 await expect(page.getByRole('option')).toHaveCount(2);
 await page.keyboard.press('Escape');
 await disposition.getByRole('radio',{name:'New Repo',exact:true}).click();
 await expect(disposition.getByText('Accepting this Proposal creates a request in Repositories.',{exact:false})).toBeVisible();
 expect(writes).toEqual([]);
});

async function openAttachmentRequest(page){
 await page.getByRole('radio',{name:/^Requests/}).click();
 await page.locator('[data-repository-requests-surface] tbody').getByRole('button',{name:'Inspect',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Repository request',exact:true});
 await dialog.getByRole('radio',{name:'Already created',exact:true}).click();
 return dialog;
}
const lookupFixture={schema_version:1,provider:'github',provider_host:'github.com',provider_repository_id:'123456789',owner:'example-org',name:'manual-source',canonical_url:'https://github.com/example-org/manual-source',visibility:'private',provider_lifecycle_state:'active',observed_at:'2026-11-03T08:00:00Z'};
function attachmentResponse(intent){
 return JSON.parse(execFileSync(process.execPath,['--experimental-strip-types','--disable-warning=MODULE_TYPELESS_PACKAGE_JSON','--input-type=module','-e',
  "import {attachmentFixture} from './tests/support/repository-attachment-fixture.mjs'; process.stdout.write(JSON.stringify(attachmentFixture(JSON.parse(process.argv[1]))));",JSON.stringify(intent)],{encoding:'utf8'}));
}

async function openStandaloneLink(page){
 const control=page.getByRole('dialog',{name:'Repositories',exact:true});
 await control.getByRole('radio',{name:'Repositories',exact:true}).click();
 await control.getByRole('button',{name:'Link existing repository',exact:true}).click();
 return page.getByRole('dialog',{name:'Link existing repository',exact:true});
}

test('standalone link works from an empty register without creation access and retains the actual result',async({page},testInfo)=>{
 const {writes}=await setup(page,{empty:true,requests:'none',provisionAvailable:false});
 let submitted,linked,release;
 await page.route('**/api/repositories/register?*',r=>{
  const q=new URL(r.request().url()).searchParams,selection={query:q.get('q')??'',status:q.get('status')??'all',account:q.get('account')??'all'};
  const source=linked?projectRepositoryCustodyResults([], {[linked.request.request_id]:linked}):[];
  const records=projectRepositoryCurrentInventory(source,fixture.continuity,{mode:'not-configured'}).filter(row=>repositoryMatchesSelection(row,selection));
  return r.fulfill({json:{mode:'live',status:'current',error:null,records,page:{selection,next_cursor:null,total:null}}});
 });
 await page.route('**/api/repositories/custody/provider-repository?*',r=>r.fulfill({json:lookupFixture}));
 await page.route(url=>url.pathname==='/api/repositories/custody/requests',async r=>{
  if(r.request().method()==='POST'){
   submitted=r.request().postDataJSON();linked=attachmentResponse(submitted);
   await new Promise(resolve=>{release=resolve});return r.fulfill({json:linked});
  }
  return custodyPageFor(r,linked?[linked]:[]);
 });
 const control=page.getByRole('dialog',{name:'Repositories',exact:true});
 await expect(control.getByRole('button',{name:'Create repository',exact:true})).toBeDisabled();
 await control.getByRole('searchbox',{name:'Search repositories',exact:true}).fill('unrelated previous search');
 const dialog=await openStandaloneLink(page);
 await dialog.getByRole('textbox',{name:'GitHub repository URL',exact:true}).fill(lookupFixture.canonical_url);
 await dialog.getByRole('button',{name:'Check repository',exact:true}).click();
 await expect(dialog.getByRole("link",{name:`${lookupFixture.owner}/${lookupFixture.name}`,exact:true})).toHaveAttribute("href",lookupFixture.canonical_url);
 await dialog.getByText('Workspace technical details',{exact:true}).click();
 await expect(dialog.getByRole('textbox',{name:'Workspace repository',exact:true})).toHaveValue('repo:example-org--manual-source');
 await expect(dialog.getByRole('textbox',{name:/provider.*id/i})).toHaveCount(0);
 await expect(dialog.getByRole('button',{name:'Confirm repository was created for this request',exact:true})).toHaveCount(0);
 await dialog.getByRole('textbox',{name:'Link approval',exact:true}).fill('Link this existing source repository for the workspace.');
 for(const width of [1280,1700]){
  await page.setViewportSize({width,height:1000});
  await dialog.screenshot({path:testInfo.outputPath(`standalone-link-${width}.png`)});
 }
 await dialog.getByRole('button',{name:'Verify and link repository',exact:true}).click();
 await expect.poll(()=>Boolean(release)).toBe(true);
 await expect(dialog.getByRole('button',{name:'Back to Repository',exact:true})).toBeDisabled();
 await expect(dialog.getByRole('textbox',{name:'GitHub repository URL',exact:true})).toBeDisabled();
 await page.keyboard.press('Escape');await expect(dialog).toBeVisible();release();
 await expect(dialog.getByRole('heading',{name:'Repository linked',exact:true})).toBeVisible();
 expect(submitted.providerRepositoryId).toBe(lookupFixture.provider_repository_id);
 expect(submitted.repositoryName).toBe(lookupFixture.name);expect(submitted.repositoryOwner).toBe(lookupFixture.owner);
 expect(submitted.proposalId).toBeUndefined();expect(submitted.createdForRequest).toBeUndefined();
 await expect(dialog.getByText('Workspace registration is a separate review',{exact:false})).toBeVisible();
 await dialog.getByRole('button',{name:'Open repository',exact:true}).click();
 await expect(dialog).toHaveCount(0);await expect(control.getByRole('row').filter({hasText:'manual-source'})).toBeVisible();
 expect(writes).toEqual([]);
});

test('standalone link reads the same request after a lost response without submitting again',async({page})=>{
 const {writes}=await setup(page,{empty:true,requests:'none'});const submissions=[], statusReads=[];
 await page.route('**/api/repositories/custody/provider-repository?*',r=>r.fulfill({json:lookupFixture}));
 await page.route(url=>url.pathname==='/api/repositories/custody/requests',r=>{
  if(r.request().method()!=='POST')return r.fallback();
  const input=r.request().postDataJSON();submissions.push(input);
  return r.fulfill({status:503,json:{mode:'live',status:'offline',code:'synthetic_link_unavailable',error:'Synthetic link unavailable',retryable:true}});
 });
 await page.route('**/api/repositories/custody/requests/*',r=>{
   const requestId=decodeURIComponent(new URL(r.request().url()).pathname.split('/').at(-1));
   statusReads.push(requestId);
   expect(requestId).toBe(submissions[0].requestId);
   return r.fulfill({json:attachmentResponse(submissions[0])});
 });
 const dialog=await openStandaloneLink(page);
 await dialog.getByRole('textbox',{name:'GitHub repository URL',exact:true}).fill(lookupFixture.canonical_url);
 await dialog.getByRole('button',{name:'Check repository',exact:true}).click();
 await dialog.getByRole('textbox',{name:'Link approval',exact:true}).fill('Approve this exact existing repository link.');
 await dialog.getByRole('button',{name:'Back to Repository',exact:true}).click();
 const guard=page.getByRole('alertdialog',{name:'Discard repository link draft?',exact:true});await expect(guard).toBeVisible();
 await guard.getByRole('button',{name:/Keep Editing/i}).click();
 await expect(dialog.getByRole('textbox',{name:'Link approval',exact:true})).toHaveValue('Approve this exact existing repository link.');
 await dialog.getByRole('button',{name:'Verify and link repository',exact:true}).click();
 await expect(dialog.getByText('Synthetic link unavailable',{exact:true})).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Verify and link repository',exact:true})).toBeDisabled();
 await dialog.getByRole('button',{name:'Check link status',exact:true}).click();
 await expect(dialog.getByRole('heading',{name:'Repository linked',exact:true})).toBeVisible();
 expect(submissions).toHaveLength(1);
 expect(statusReads).toEqual([submissions[0].requestId]);expect(writes).toEqual([]);
});

test('standalone link rejects mismatched and archived lookups and invalidates an edited URL',async({page})=>{
 const {writes}=await setup(page,{empty:true,requests:'none'});let lookups=0;
 await page.route('**/api/repositories/custody/provider-repository?*',r=>r.fulfill({json:++lookups===1
  ?{...lookupFixture,owner:'other-org',canonical_url:'https://github.com/other-org/manual-source'}
  :{...lookupFixture,provider_lifecycle_state:'archived'}}));
 const dialog=await openStandaloneLink(page);
 await dialog.getByRole('textbox',{name:'GitHub repository URL',exact:true}).fill(lookupFixture.canonical_url);
 await dialog.getByRole('button',{name:'Check repository',exact:true}).click();
 await expect(dialog.getByText('The lookup returned another repository.',{exact:true})).toBeVisible();
 await expect(dialog.getByRole('textbox',{name:'Link approval',exact:true})).toHaveCount(0);
 await dialog.getByRole('button',{name:'Check repository',exact:true}).click();
 await expect(dialog.getByText('Archived repositories cannot be linked.',{exact:false})).toBeVisible();
 await dialog.getByRole('textbox',{name:'Link approval',exact:true}).fill('Link this existing source repository for the workspace.');
 await expect(dialog.getByRole('button',{name:'Verify and link repository',exact:true})).toBeDisabled();
 await dialog.getByRole('textbox',{name:'GitHub repository URL',exact:true}).fill('https://github.com/example-org/another-source');
 await expect(dialog.getByRole('button',{name:'Verify and link repository',exact:true})).toHaveCount(0);
 expect(writes).toEqual([]);
});

test('standalone link opens a known recorded repository without creating another link request',async({page})=>{
 const {writes,result}=await setup(page,{requests:'none'});
 const dialog=await openStandaloneLink(page);
 await dialog.getByRole('textbox',{name:'GitHub repository URL',exact:true}).fill(result.provider_readback.canonical_url);
 await dialog.getByRole('button',{name:'Check repository',exact:true}).click();
 await expect(dialog.getByText('Already in Repositories',{exact:true})).toBeVisible();
 await expect(dialog.getByRole('textbox',{name:'Link approval',exact:true})).toHaveCount(0);
 await dialog.getByRole('button',{name:'Open repository',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 await expect(page.getByRole('dialog',{name:'Repositories',exact:true}).getByRole('row').filter({hasText:'synthetic-source'})).toBeVisible();
 expect(writes).toEqual([]);
});

test('standalone link allows lookup while missing approval authority blocks only submission',async({page})=>{
 const {writes}=await setup(page,{empty:true,requests:'none',linkAvailable:false});
 await page.route('**/api/repositories/custody/provider-repository?*',r=>r.fulfill({json:lookupFixture}));
 const dialog=await openStandaloneLink(page);
 await expect(dialog.getByText('The approval connection for linking existing repositories is not configured.',{exact:false})).toBeVisible();
 await dialog.getByRole('textbox',{name:'GitHub repository URL',exact:true}).fill(lookupFixture.canonical_url);
 await dialog.getByRole('button',{name:'Check repository',exact:true}).click();
 await expect(dialog.getByRole("link",{name:`${lookupFixture.owner}/${lookupFixture.name}`,exact:true})).toHaveAttribute("href",lookupFixture.canonical_url);
 await dialog.getByRole('textbox',{name:'Link approval',exact:true}).fill('Prepare this link while approval setup is unavailable.');
 await expect(dialog.getByRole('button',{name:'Verify and link repository',exact:true})).toBeDisabled();
 expect(writes).toEqual([]);
});

test('method choice keeps creation separate and preserves an attachment draft through switches and close guard',async({page})=>{
 const {writes,result}=await setup(page,{custodyOrigin:'standalone'});
 const dialog=await openAttachmentRequest(page);
 await expect(dialog.getByRole('button',{name:'Create repository for this request',exact:true})).toHaveCount(0);
 await dialog.getByRole('button',{name:'Repository to attach',exact:true}).click();
 await page.getByRole('option',{name:result.provider_readback.canonical_url,exact:true}).click();
 await dialog.getByRole('textbox',{name:'Attachment approval',exact:true}).fill('This repository was created manually for the requested project.');
 await expect(dialog.getByRole('button',{name:'Verify and attach repository',exact:true})).toBeDisabled();
 await dialog.getByRole('radio',{name:'Create new',exact:true}).click();
 await expect(dialog.getByRole('button',{name:'Create repository for this request',exact:true})).toBeVisible();
 await expect(dialog.getByRole('textbox',{name:'Attachment approval',exact:true})).toBeHidden();
 await dialog.getByRole('radio',{name:'Already created',exact:true}).click();
 await expect(dialog.getByRole('textbox',{name:'Attachment approval',exact:true})).toHaveValue('This repository was created manually for the requested project.');
 await dialog.getByRole('button',{name:'Back to Requests',exact:true}).click();
 const guard=page.getByRole('alertdialog',{name:'Discard request changes?',exact:true});await expect(guard).toBeVisible();
 await guard.getByRole('button',{name:/Keep Editing/i}).click();
 await expect(dialog.getByRole('textbox',{name:'Attachment approval',exact:true})).toHaveValue('This repository was created manually for the requested project.');
 expect(writes).toEqual([]);
});

test('manual repository URL resolves identity, requires purpose approval, attaches and survives reload as a verified result',async({page},info)=>{
 const {writes,result}=await setup(page,{custodyOrigin:'standalone'});
 let lookups=0,submitted,attached;
 await page.route('**/api/repositories/custody/provider-repository?*',r=>{lookups++;return r.fulfill({json:lookupFixture})});
 await page.route(url=>url.pathname==='/api/repositories/custody/requests',r=>r.request().method()==='POST'?(submitted=r.request().postDataJSON(),attached=attachmentResponse(submitted),r.fulfill({json:attached})):
  custodyPageFor(r,attached?[result,attached]:[result]));
 let noteReads=0;
 await page.route('**/api/repositories/custody/requests/*/attachment-note?*',route=>{
  const url=new URL(route.request().url());
  expect(url.searchParams.get('proposal_id')).toBe(submitted.proposalId);
  expect(url.searchParams.get('provider_repository_id')).toBe(submitted.providerRepositoryId);
  expect(decodeURIComponent(url.pathname.split('/').at(-2))).toBe(submitted.requestId);
  noteReads++;
  return route.fulfill({json:{note:submitted.approvalNote}});
 });
 let dialog=await openAttachmentRequest(page);
 await dialog.getByRole('button',{name:'Repository to attach',exact:true}).click();
 await page.getByRole('option',{name:'Enter a GitHub repository URL',exact:true}).click();
 await dialog.getByRole('textbox',{name:'GitHub repository URL',exact:true}).fill(lookupFixture.canonical_url);
 await dialog.getByRole('button',{name:'Check repository',exact:true}).click();
 await expect(dialog.getByRole("link",{name:`${lookupFixture.owner}/${lookupFixture.name}`,exact:true})).toHaveAttribute("href",lookupFixture.canonical_url);
 await dialog.getByRole('button',{name:'Attachment repository use',exact:true}).click();
 await expect(page.getByRole('option')).toHaveCount(2);
 await page.getByRole('option',{name:'Shared — several projects',exact:true}).click();
 await dialog.getByText("Workspace technical details",{exact:true}).click();
 await expect(dialog.getByRole('textbox',{name:"Attachment workspace repository",exact:true})).toHaveValue('repo:example-org--manual-source');
 await expect(dialog.getByRole('textbox',{name:/provider.*id/i})).toHaveCount(0);
 const approve=dialog.getByRole('button',{name:'Verify and attach repository',exact:true});
 await expect(approve).toBeDisabled();
 await dialog.getByRole('textbox',{name:'Attachment approval',exact:true}).fill('Manually created this private repository to fulfil this exact request.');
 await dialog.getByRole('button',{name:'Confirm repository was created for this request',exact:true}).click();
 await expect(approve).toBeEnabled();await approve.click();
 await expect(dialog.getByText('Attachment recorded',{exact:true})).toBeVisible();
 expect(submitted.custodyKind).toBe('shared-owner-repo');expect(submitted.proposalId).toBe('idea-851');expect(submitted.createdForRequest).toBe(true);expect(submitted.providerRepositoryId).toBe(lookupFixture.provider_repository_id);
 expect(lookups).toBe(1);
 await expect(dialog.getByRole('button',{name:'Confirm repository',exact:true})).toBeDisabled();
 await expect(dialog.getByRole('textbox',{name:'Repository resolution notes',exact:true})).toHaveValue('Manually created this private repository to fulfil this exact request.');
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>{const n=document.querySelector('button[title="Open REPOSITORY"]'),k=n&&Object.keys(n).find(k=>k.startsWith('__reactProps$'));return Boolean(k&&n[k].onClick)},null,{timeout:60000});
 await page.locator('button[title="Open REPOSITORY"]').click();
 await page.getByRole('radio',{name:/^Requests/}).click();
 await page.locator('[data-repository-requests-surface] tbody').getByRole('button',{name:'Inspect',exact:true}).click();
 dialog=page.getByRole('dialog',{name:'Repository request',exact:true});
 await expect(dialog.getByText('Attachment recorded',{exact:true})).toBeVisible();
 await expect(dialog.getByRole('textbox',{name:'Repository resolution notes',exact:true})).toHaveValue(submitted.approvalNote);
 expect(noteReads).toBeGreaterThanOrEqual(2);
 await expect(dialog.getByRole("link",{name:`${lookupFixture.owner}/${lookupFixture.name}`,exact:true})).toHaveAttribute("href",lookupFixture.canonical_url);
 await expect(dialog.getByRole('radiogroup',{name:'Repository method',exact:true})).toHaveCount(0);
 await page.setViewportSize({width:2560,height:1440});
 await page.screenshot({path:info.outputPath('26-attachment-note-restored.png'),animations:'disabled'});
 expect(writes).toEqual([]);
});

test('invalid or unavailable manual lookup cannot leave an attachable stale identity',async({page})=>{
 const {writes}=await setup(page,{custodyOrigin:'standalone'});let calls=0;
 await page.route('**/api/repositories/custody/provider-repository?*',r=>{calls++;return r.fulfill({status:403,json:{error:'Repository application cannot access this repository.'}})});
 const dialog=await openAttachmentRequest(page);
 await dialog.getByRole('button',{name:'Repository to attach',exact:true}).click();
 await page.getByRole('option',{name:'Enter a GitHub repository URL',exact:true}).click();
 const url=dialog.getByRole('textbox',{name:'GitHub repository URL',exact:true});
 await url.fill('https://outside.test/org/repo');await dialog.getByRole('button',{name:'Check repository',exact:true}).click();
 await expect(dialog.getByRole('alert')).toContainText('GitHub repository root');expect(calls).toBe(0);
 await url.fill(lookupFixture.canonical_url);await dialog.getByRole('button',{name:'Check repository',exact:true}).click();
 await expect(dialog.getByRole('alert')).toContainText('cannot access');expect(calls).toBe(1);
 await expect(dialog.getByRole('button',{name:'Verify and attach repository',exact:true})).toHaveCount(0);
 expect(writes).toEqual([]);
});


test('attachment with no known repositories opens URL entry directly',async({page})=>{
 const {writes}=await setup(page,{empty:true});
 const dialog=await openAttachmentRequest(page);
 await expect(dialog.getByRole('button',{name:'Repository to attach',exact:true})).toHaveCount(0);
 await expect(dialog.getByRole('textbox',{name:'GitHub repository URL',exact:true})).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Check repository',exact:true})).toBeDisabled();
 expect(writes).toEqual([]);
});

async function registrationForm(page,options={}){
 const state=await setup(page,{posture:'unregistered',...options});
 await page.getByRole('dialog',{name:'Repositories',exact:true}).getByRole('button',{name:'Continue onboarding in Registry',exact:true}).click();
 await page.getByRole('dialog',{name:'Repository onboarding',exact:true}).getByRole('button',{name:'Continue onboarding',exact:true}).click();
 const form=page.getByRole('dialog',{name:'Repository onboarding details',exact:true});
 await expect(form.getByRole('button',{name:'Review onboarding',exact:true})).toBeEnabled();
 return {...state,form};
}
async function chooseRegistration(page,form,label,option){
 await form.getByRole('button',{name:label,exact:true}).click();await page.getByRole('option',{name:option,exact:true}).click();
}
async function fillSourceRegistration(page,form){
 await chooseRegistration(page,form,'What will this repository contain?','Project source, notes or documentation');
 await chooseRegistration(page,form,'How are source changes checked?','This repository maintains its own checks');
 await chooseRegistration(page,form,'Is a separate security repository required?','No separate security repository required');
 await form.getByRole('textbox',{name:'Source-check notes (optional)',exact:true}).fill('Application behavior tests and source validation, maintained by this repository.');
}

test('internal registration keeps unsupported answers and explains the available source-only route',async({page})=>{
 const {form,writes}=await registrationForm(page,{internalRegistration:'proposed'});
 await expect(form).toContainText('This installation can register a project repository whose source checks live in that repository.');
 await fillSourceRegistration(page,form);
 const review=form.getByRole('button',{name:'Review onboarding',exact:true});
 await chooseRegistration(page,form,'How are source changes checked?','Reuse an existing shared check plan');
 await expect(review).toBeDisabled();
 await expect(form.getByRole('button',{name:'How are source changes checked?',exact:true})).toContainText('Reuse an existing shared check plan');
 await expect(form).toContainText('This setup supports checks maintained in this repository.');
 await expect(form.getByRole('button',{name:'Repository with the shared check plan',exact:true})).toHaveCount(0);
 await chooseRegistration(page,form,'How are source changes checked?','This repository maintains its own checks');
 await chooseRegistration(page,form,'Is a separate security repository required?','A separate security repository is required');
 await expect(review).toBeDisabled();
 await expect(form).toContainText('This setup cannot register a project that needs a separate security repository.');
 await expect(form.getByRole('button',{name:'Security repository',exact:true})).toHaveCount(0);
 await page.setViewportSize({width:2560,height:1440});
 await page.screenshot({path:test.info().outputPath('internal-registration-scope-desktop.png'),animations:'disabled'});
 await chooseRegistration(page,form,'Is a separate security repository required?','No separate security repository required');
 await expect(review).toBeEnabled();
 expect(writes).toEqual([]);
});

test('registration uses readable choices, preserves an edited draft and binds exact owner metadata without a classification write',async({page})=>{
 const {form,result,writes}=await registrationForm(page);const submitted=[];
 await page.route('**/api/workspace-intake/preparations',r=>{submitted.push(r.request().postDataJSON());return r.fulfill({status:503,json:{error:'Synthetic registration source unavailable'}});});
 await expect(form.getByRole('textbox',{name:'What is this repository for?',exact:true})).toHaveValue(result.request.provisioning.description);
 await expect(form.getByRole('button',{name:"Review repository setup",exact:true})).toHaveCount(0);
 await form.getByRole('button',{name:'Review onboarding',exact:true}).click();
 await expect(form.getByRole('alert')).toContainText('Choose a repository type');expect(submitted).toEqual([]);
 await fillSourceRegistration(page,form);
 await form.getByRole('button',{name:'Review onboarding',exact:true}).click();
 await expect(form.getByRole('alert')).toContainText('Synthetic registration source unavailable');
 expect(submitted).toHaveLength(1);expect(submitted[0].target).toEqual({kind:'repo',name:'synthetic-source'});
 const selection=submitted[0].repository_custody;
 expect(selection.request_id).toBe(result.request.request_id);
 expect(selection.requested_record).toMatchObject({kind:'repo',repo_class:'product-source',requires_security_bindings:false,security_owner:null,
  validation_behavior:{posture:'covered-by-owner-repo',wgcf_graph_role:'product-runtime-source',catalog_refs:[]}});
 expect(selection.requested_record.provider_repository).toBeUndefined();
 await form.getByRole('button',{name:'Back to onboarding',exact:true}).click();
 const guard=page.getByRole('alertdialog',{name:'Discard registration draft?',exact:true});await expect(guard).toBeVisible();
 await guard.getByRole('button',{name:/Keep Editing/i}).click();
 await expect(form.getByRole('textbox',{name:'Source-check notes (optional)',exact:true})).toHaveValue('Application behavior tests and source validation, maintained by this repository.');
 await form.getByRole('button',{name:'Close modal',exact:true}).click();await guard.getByRole('button',{name:/Discard Draft/i}).click();
 await page.getByRole('dialog',{name:'Repository onboarding',exact:true}).getByRole('button',{name:'Continue onboarding',exact:true}).click();
 await expect(form.getByRole('button',{name:'What will this repository contain?',exact:true})).toContainText('Choose a repository type');
 expect(writes).toEqual([]);
});

test('registered checks are collected from the selected owner and re-read before preparing the candidate',async({page})=>{
 const {form,writes}=await registrationForm(page,{intakeOwners:true});let reads=0,sourceFailed=false;const submitted=[];
 const plan=JSON.parse(execFileSync(process.execPath,['--experimental-strip-types','--disable-warning=MODULE_TYPELESS_PACKAGE_JSON','--input-type=module','-e',
  "import {workspaceRegistryFixture,workspaceInventoryLifecyclePreparationFixture} from './src/workspace-registry/fixtures/workspace-registry.fixture.ts';const row=workspaceRegistryFixture.records.find(r=>r.kind==='repo');const p=workspaceInventoryLifecyclePreparationFixture({...row,id:'repo:example-checks',name:'example-checks',posture:'active'});process.stdout.write(JSON.stringify(p));"],{encoding:'utf8'}));
 await page.route('**/api/workspace-registry/lifecycle/preparations',r=>{reads++;expect(r.request().postDataJSON().target).toEqual({kind:'repo',name:'example-checks',record_id:'repo:example-checks'});return sourceFailed?r.fulfill({status:503,json:{error:'Synthetic check owner unavailable'}}):r.fulfill({json:plan});});
 await page.route('**/api/workspace-intake/preparations',r=>{submitted.push(r.request().postDataJSON());return r.fulfill({status:503,json:{error:'Synthetic review unavailable'}});});
 await chooseRegistration(page,form,'What will this repository contain?','Project source, notes or documentation');
 await chooseRegistration(page,form,'How are source changes checked?','Reuse an existing shared check plan');
 await chooseRegistration(page,form,'Repository with the shared check plan','example-checks');
 await expect(form.getByText(plan.current_record.validation_behavior.notes,{exact:true})).toBeVisible();
 await chooseRegistration(page,form,'Is a separate security repository required?','No separate security repository required');
 await form.getByRole('button',{name:'Review onboarding',exact:true}).click();
 await expect(form.getByRole('alert')).toContainText('Synthetic review unavailable');
 expect(reads).toBe(2);expect(submitted).toHaveLength(1);
 expect(submitted[0].repository_custody.requested_record.validation_behavior.catalog_refs).toEqual(plan.current_record.validation_behavior.catalog_refs);
 expect(submitted[0].repository_custody.requested_record.validation_behavior.notes).toContain('not evidence that these checks have passed');
 sourceFailed=true;await form.getByRole('button',{name:'Refresh check plan',exact:true}).click();
 await expect(form.getByText("The repository's current validation setup could not be read. Your draft is kept; refresh its setup to continue.",{exact:true})).toBeVisible();
 await form.getByRole('button',{name:'Review onboarding',exact:true}).click();expect(submitted).toHaveLength(1);
 await expect(form.getByRole('button',{name:'Repository with the shared check plan',exact:true})).toContainText('example-checks');
 expect(writes).toEqual([]);
});

test('specialist registration exposes compatible roles, manual bindings and current security owner choices',async({page})=>{
 const {form,writes}=await registrationForm(page,{intakeOwners:true});
 await chooseRegistration(page,form,'What will this repository contain?','Project source, notes or documentation');
 await chooseRegistration(page,form,'How are source changes checked?','Plan a new validation runtime');
 await expect(form.getByRole('button',{name:'Workspace role',exact:true})).toBeVisible();
 await form.getByRole('button',{name:'Workspace role',exact:true}).click();
 await expect(page.getByRole('option',{name:'Product runtime source',exact:true})).toHaveCount(0);
 await page.getByRole('option',{name:'Context provider',exact:true}).click();
 await chooseRegistration(page,form,'Is a separate security repository required?','A separate security repository is required');
 await chooseRegistration(page,form,'Security repository','example-security');
 await chooseRegistration(page,form,'How are source changes checked?','Check an agreed service interface');
 await chooseRegistration(page,form,'Shared check plan details','Use explicitly reviewed check IDs');
 await form.getByRole('textbox',{name:'Existing shared check IDs',exact:true}).fill('contract-model');
 await form.getByRole('textbox',{name:'Source-check notes (optional)',exact:true}).fill('Owner-reviewed interface contract checks.');
 await form.getByText('Registration technical details',{exact:true}).click();
 await expect(form.getByText('contract-model',{exact:true})).toBeVisible();
 await expect(form.getByText('context-packet-provider',{exact:true})).toBeVisible();
 expect(writes).toEqual([]);
});

test('recorded classification returns to preserved details without an unsubmitted-draft warning',async({page})=>{
 const {form,result,writes}=await registrationForm(page);let acknowledged=null;
 const digest=`sha256:${'a'.repeat(64)}`;
 await page.route('**/api/workspace-intake/preparations',r=>{
  const input=r.request().postDataJSON(),target={kind:'repo',name:'synthetic-source',record_id:'repo:synthetic-source'};
  const source={class:'repository-custody',ref:`oos://repository-custody/requests/${encodeURIComponent(result.request.request_id)}/intake/${'a'.repeat(64)}`,digest};
  return r.fulfill({json:{schema_version:1,workflow_id:'workspace-intake',canonical_mutation:false,authority_revision:'b'.repeat(40),
   canonical_authority:{repo:'workspace-governance',branch:'main',path:'contracts/intake-register.yaml'},target,
   expected_state:{record_version:null,record_digest:null,register_digest:digest},source_candidate:{schema_version:1,artifact_type:'workspace-intake-source-candidate',candidate_digest:digest,
    source,target,requested_record:input.repository_custody.requested_record,evidence_refs:[source.ref]}}});
 });
 await page.route('**/api/workspace-intake/requests',r=>{
  const body=r.request().postDataJSON();acknowledged=body;
  return r.fulfill({json:{schema_version:1,workflow_id:'workspace-intake',request_id:body.request_id,revision:1,status:'accepted',canonical_mutation:false,
   history:[{sequence:1,status:'accepted',at:'2026-11-03T09:00:00Z',details:null}],next_action:'continue',receipt:null,review:null,failure:null,readback:null,readiness:null}});
 });
 await page.route('**/api/workspace-intake/requests?*',r=>r.fulfill({json:{schema_version:1,workflow_id:'workspace-intake',target:{kind:'repo',name:'synthetic-source',record_id:'repo:synthetic-source'},
  custody_request_id:result.request.request_id,revision:acknowledged?1:0,pending_request_count:acknowledged?1:0,updated_at:acknowledged?'2026-11-03T09:00:00Z':null,next_cursor:null,
  records:acknowledged?[{request_id:acknowledged.request_id,classification:'proposed',status:'accepted',revision:1,requested_at:'2026-11-03T09:00:00Z',updated_at:'2026-11-03T09:00:00Z',
   candidate:{schema_version:1,artifact_type:'workspace-intake-source-candidate',candidate_digest:digest,source:acknowledged.candidate.source,
    target:{kind:'repo',name:'synthetic-source',record_id:'repo:synthetic-source'},requested_record:acknowledged.candidate.requested_record,evidence_refs:acknowledged.candidate.evidence_refs}}]:[]}}));
 await fillSourceRegistration(page,form);await form.getByRole('button',{name:'Review onboarding',exact:true}).click();
 const decision=page.getByRole('dialog',{name:'Review repository onboarding',exact:true});
 await decision.getByRole('radio',{name:'Record for setup and review',exact:true}).click();
 await decision.getByRole('button',{name:'Confirm onboarding review',exact:true}).click();
 await decision.getByRole('button',{name:'Record for setup and review',exact:true}).click();
 const submitted=page.getByRole('dialog',{name:'Onboarding request submitted',exact:true});
 await submitted.getByRole('button',{name:'Back to onboarding details',exact:true}).click();
 await expect(form.getByText('A registration request is still pending. Open it below before starting another.',{exact:true})).toBeVisible();
 await form.getByRole('button',{name:'Back to onboarding',exact:true}).click();
 await expect(form).toHaveCount(0);await expect(page.getByRole('alertdialog',{name:'Discard registration draft?',exact:true})).toHaveCount(0);
 expect(acknowledged.decision).toBe('proposed');expect(writes).toEqual([]);
});

test('active repository verification loads existing controls and prepares manual checks without a new Intake decision',async({page})=>{
 const {writes}=await setup(page,{requests:'none'});const submitted=[];
 const profile={schema_version:1,owner_repo:'synthetic-source',profile_id:'owner-source-controls',application_verification:{mode:'unconfigured',manual_checks:[]},
  commands:[{id:'source-controls',kind:'validations',name:'Existing source controls',executable:'python3',args:['scripts/validate_owner.py','--repo-root','.'],fidelity:'filesystem',conformance_binding:'none',timeout_seconds:120,scope:'source-controls'}]};
 await page.route('**/api/repository-owner-bootstrap/requests?*',r=>r.fulfill({json:{mode:'live',projection:{records:[],pendingRequest:null}}}));
 await page.route('**/api/repository-owner-bootstrap/preparations',r=>{
  const input=r.request().postDataJSON();submitted.push(input);
  if(input.evidenceProfile===null)return r.fulfill({json:{mode:'live',projection:{existing_owner_controls:{evidence_profile:profile},plan:null,preparation_digest:`sha256:${'a'.repeat(64)}`}}});
  return r.fulfill({status:409,json:{mode:'live',error:'Synthetic review checkpoint: no source request submitted.'}});
 });
 const control=page.getByRole('dialog',{name:'Repositories',exact:true});
 await control.getByRole('button',{name:'Application verification',exact:true}).click();
 const form=page.locator('[data-surface-id="repository-owner-bootstrap"]');
 const dialog=page.getByRole('dialog',{name:'Application verification',exact:true});
 await expect(dialog.getByRole('heading',{name:'Application verification',exact:true})).toBeVisible();
 await expect(dialog.locator('header').getByText('synthetic-source',{exact:true})).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Previous requests',exact:true})).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Review verification change',exact:true})).toBeVisible();
 await dialog.getByRole('textbox',{name:'Check 1: action',exact:true}).fill('Add a task and refresh');
 await dialog.getByRole('textbox',{name:'Expected result',exact:true}).fill('The task remains visible');
 await dialog.getByRole('button',{name:'Back to Repository',exact:true}).click();
 const guard=page.getByRole('alertdialog',{name:'Discard verification draft?',exact:true});await expect(guard).toBeVisible();
 await guard.getByRole('button',{name:/Keep Editing/i}).click();
 await expect(dialog.getByRole('textbox',{name:'Check 1: action',exact:true})).toHaveValue('Add a task and refresh');
 await dialog.getByRole('button',{name:'Review verification change',exact:true}).click();
 await expect(dialog.getByText('Synthetic review checkpoint: no source request submitted.',{exact:true})).toBeVisible();
 expect(submitted).toHaveLength(2);expect(submitted[0].evidenceProfile).toBeNull();
 expect(submitted[1].operation).toBe('configure-verification');
 expect(submitted[1].evidenceProfile.application_verification).toEqual({mode:'manual',manual_checks:[{id:'manual-1',action:'Add a task and refresh',expected_result:'The task remains visible'}]});
 expect(submitted[1].evidenceProfile.commands).toEqual(profile.commands);expect(writes).toEqual([]);
});

test('verification history separates readable requests from the form and keeps exact source identities inspectable',async({page},testInfo)=>{
 const {writes}=await setup(page,{requests:'none'});
 const previous={operation:'bootstrap',requestId:'bootstrap-request:earlier-setup',ownerRepo:'synthetic-source',state:'succeeded',revision:'2026-11-01T09:00:00Z',sourceRevision:null,
  sourceStartDigest:`sha256:${'a'.repeat(64)}`,sessionId:'repository-bootstrap-session:earlier-setup',sourceIntentRef:null,
  nextAction:'owner-bootstrap-complete-application-unproven',draft:null,existingCheckout:null,cancellation:null,
  sourceDelivery:{publish:{state:'succeeded',command:{},pullRequest:{url:'https://github.com/example/synthetic-source/pull/7',head_commit:'b'.repeat(40)}}},
  completion:{method:'protected-merge',revision:'c'.repeat(40),receiptDigest:`sha256:${'d'.repeat(64)}`,temporaryAccessClosed:true}};
 const verification={...previous,operation:'configure-verification',requestId:'bootstrap-request:earlier-verification',state:'cancelled',revision:'2026-11-02T09:00:00Z',completion:undefined};
 const reads=[];
 await page.route('**/api/repository-owner-bootstrap/requests?*',r=>r.fulfill({json:{mode:'live',projection:{records:[verification,previous],pendingRequest:null}}}));
 await page.route('**/api/repository-owner-bootstrap/requests/*',r=>{
  const id=decodeURIComponent(new URL(r.request().url()).pathname.split('/').at(-1));reads.push(id);
  return r.fulfill({json:{mode:'live',projection:id===previous.requestId?previous:verification}});
 });
 await page.route('**/api/repository-owner-bootstrap/preparations',r=>r.fulfill({json:{mode:'live',projection:{existing_owner_controls:{evidence_profile:{profile_id:'owner-source-controls',commands:[],application_verification:{mode:'manual',manual_checks:[]}}}}}}));
 await page.getByRole('dialog',{name:'Repositories',exact:true}).getByRole('button',{name:'Application verification',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Application verification',exact:true});
 await dialog.getByRole('textbox',{name:'Check 1: action',exact:true}).fill('Draft change kept during inspection');
 await dialog.getByRole('button',{name:'Previous requests',exact:true}).click();
 const history=page.getByRole('dialog',{name:'Previous requests',exact:true});
 await expect(history.getByRole('button',{name:'Retry history',exact:true})).toHaveCount(0);
 await expect(history.getByRole('listitem')).toHaveCount(2);
 await expect(history.getByText('Completed',{exact:true})).toBeVisible();
 await expect(history.getByText('Cancelled',{exact:true})).toBeVisible();
 await expect(history.getByText(previous.requestId,{exact:true})).toHaveCount(0);
 await page.setViewportSize({width:2560,height:1440});
 await page.screenshot({path:testInfo.outputPath('setup-request-history-desktop.png'),animations:'disabled'});
 await history.getByRole('button',{name:'Inspect repository setup request 2',exact:true}).click();
 const detail=page.getByRole('dialog',{name:'Repository setup',exact:true});
 await expect(detail.getByRole('button',{name:'Resume request',exact:true})).toHaveCount(0);
 await expect(detail.getByRole('heading',{name:'Merged source verified',exact:true})).toBeVisible();
 await expect(detail).toContainText('Temporary source access is closed.');
 await expect(detail.getByRole('button',{name:'Open merged pull request',exact:true})).toBeVisible();
 await page.screenshot({path:testInfo.outputPath('setup-verified-source-desktop.png'),animations:'disabled'});
 await expect(detail.getByText(previous.requestId,{exact:true})).not.toBeVisible();
 const technical=detail.getByText('Technical details',{exact:true});
 await expect(technical).toHaveCount(1);
 await technical.click();
 await expect(detail.getByText(previous.requestId,{exact:true})).toBeVisible();
 await expect(detail.getByText(previous.completion.revision,{exact:true})).toBeVisible();
 await detail.getByRole('button',{name:'Back to requests',exact:true}).click();
 await expect(history.getByRole('listitem')).toHaveCount(2);
 await history.getByRole('button',{name:'Back to draft',exact:true}).click();
 await expect(dialog.getByRole('textbox',{name:'Check 1: action',exact:true})).toHaveValue('Draft change kept during inspection');
 expect(reads).toEqual([previous.requestId]);expect(writes).toEqual([]);
});

test('verification edits preserve saved IDs and keep drafts across mode switches', async ({page}, info) => {
 const {writes}=await setup(page,{requests:'none'});
 const profile={profile_id:'owner-source-controls',commands:[{
  id:'retained-command',kind:'tests',scope:'application',name:'Existing tests',executable:'npm',args:['test'],
  fidelity:'pure-unit',conformance_binding:'none',timeout_seconds:120,
 }],application_verification:{mode:'mixed',manual_checks:[
  {id:'retained-first',action:'Open the app',expected_result:'Home screen appears'},
  {id:'retained-second',action:'Save an item',expected_result:'It remains visible'},
 ]}};
 const preparations=[];
 await page.route('**/api/repository-owner-bootstrap/requests?*',r=>r.fulfill({json:{mode:'live',projection:{records:[],pendingRequest:null}}}));
 await page.route('**/api/repository-owner-bootstrap/preparations',r=>{
  const input=r.request().postDataJSON();
  if(input.evidenceProfile===null)return r.fulfill({json:{mode:'live',projection:{existing_owner_controls:{evidence_profile:profile}}}});
  preparations.push(input.evidenceProfile);return r.fulfill({status:409,json:{error:'Stopped after inspecting the exact draft.'}});
 });
 await page.getByRole('button',{name:'Application verification',exact:true}).click();
 const form=page.getByRole('dialog',{name:'Application verification',exact:true});
 const mode='How will you verify application behavior?';
 await expect(form.getByRole('table',{name:'Saved verification plan'})).toContainText('Both manual checks and automated tests');
 await form.getByRole('button',{name:'Remove selected check',exact:true}).click();
 const first=form.getByRole('textbox',{name:'Check 1: action',exact:true});
 await expect(first).toHaveValue('Save an item');
 await first.fill('Save the edited item');
 await form.getByRole('button',{name:'Add manual check',exact:true}).click();
 await form.getByRole('textbox',{name:'Check 2: action',exact:true}).fill('Refresh the app');
 await form.getByRole('textbox',{name:'Expected result',exact:true}).fill('The saved item remains');
 await chooseRegistration(page,form,mode,'Run existing automated tests');
 await expect(form.getByRole('textbox',{name:'Check 2: action',exact:true})).toHaveCount(0);
 await chooseRegistration(page,form,mode,'Both manual checks and automated tests');
 await expect(form.getByRole('textbox',{name:'Check 2: action',exact:true})).toHaveValue('Refresh the app');
 await page.setViewportSize({width:2560,height:1440});
 const body=form.locator('[data-teras-modal="repository-owner-bootstrap"] > div').first();
 await body.evaluate(element=>{element.scrollTop=0;});
 await expect(form.getByRole('table',{name:'Saved verification plan'})).toBeInViewport({ratio:1});
 const manualList=form.getByRole('list').filter({has:page.getByRole('button',{name:'Edit check 2',exact:true})});
 expect(await manualList.evaluate(element=>element.scrollHeight-element.clientHeight)).toBeLessThanOrEqual(1);
 await page.screenshot({path:info.outputPath('verification-plan-desktop.png'),animations:'disabled'});
 const review=form.getByRole('button',{name:'Review verification change',exact:true});
 await body.evaluate(element=>{element.scrollTop=element.scrollHeight;});
 await expect(review).toBeInViewport({ratio:1});
 await expect(form.getByRole('button',{name:'Back to Repository',exact:true})).toBeInViewport({ratio:1});
 await page.screenshot({path:info.outputPath('verification-plan-actions-desktop.png'),animations:'disabled'});
 await review.click();
 await expect(form.getByRole('alert')).toContainText('Stopped after inspecting the exact draft.');
 const [edited, added]=preparations[0].application_verification.manual_checks;
 expect(edited).toMatchObject({id:'retained-second',action:'Save the edited item'});
 expect(added).toMatchObject({id:expect.stringMatching(/^manual-[0-9a-f-]{36}$/),action:'Refresh the app'});
 expect(preparations[0].commands).toEqual(profile.commands);
 expect(writes).toEqual([]);
});

test('closing repository access shows its pending state and the verified result on the original request', async ({page}, info) => {
 const {writes}=await setup(page,{requests:'none'});
 const requestId='bootstrap-request:reviewed-verification';
 const revision='2026-11-12T09:00:00Z';
 const pullRequest={url:'https://github.com/example/synthetic-source/pull/7',head_commit:'b'.repeat(40)};
 const request={operation:'configure-verification',requestId,ownerRepo:'synthetic-source',state:'source-work',revision,sourceRevision:revision,
  nextAction:'owner-bootstrap-close-required',sessionId:'repository-bootstrap-session:reviewed-verification',
  draft:{state:'source-created',revision,digest:`sha256:${'a'.repeat(64)}`},existingCheckout:null,cancellation:null,
  sourceDelivery:{publish:{state:'succeeded',command:{command_id:'owner:publish'},pullRequest},merge:{state:'succeeded',command:{command_id:'owner:merge'}}}};
 let posts=0;
 await page.route('**/api/repository-owner-bootstrap/requests?*',r=>r.fulfill({json:{mode:'live',projection:{records:[request],pendingRequest:request.state==='succeeded'?null:request}}}));
 await page.route('**/api/repository-owner-bootstrap/requests/*',async route=>{
  expect(decodeURIComponent(new URL(route.request().url()).pathname.split('/').at(-1))).toBe(requestId);
  if(route.request().method()==='POST'){
   expect(route.request().postDataJSON().action).toBe('close');
   posts++;
   request.temporaryAccessClosing=posts===1;
   if(posts===2){
    request.state='succeeded';
    request.nextAction='owner-bootstrap-complete-application-unproven';
    request.completion={method:'protected-merge',revision:'c'.repeat(40),receiptDigest:`sha256:${'d'.repeat(64)}`,temporaryAccessClosed:true};
   }
  }
  return route.fulfill({json:{mode:'live',projection:request}});
 });
 await page.setViewportSize({width:2560,height:1440});
 await page.getByRole('button',{name:'Application verification',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Application verification',exact:true});
 await dialog.getByRole('button',{name:'Open application verification request',exact:true}).click();
 await dialog.getByRole('button',{name:'Verify merge and close access',exact:true}).click();
 await expect(dialog.getByText('Merged · closing access',{exact:true})).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Withdraw request',exact:true})).toHaveCount(0);
 await expect(dialog.getByText('Temporary source access is closed.',{exact:true})).toHaveCount(0);
 await expect(dialog.getByRole('alert')).toHaveCount(0);
 await page.screenshot({path:info.outputPath('52-access-closing.png'),animations:'disabled'});
 await dialog.getByRole('button',{name:'Check completion',exact:true}).click();
 await expect(dialog.getByText('Temporary source access is closed.',{exact:true})).toBeVisible();
 const technical=dialog.getByText('Technical details',{exact:true});
 await expect(technical).toHaveCount(1);
 await page.screenshot({path:info.outputPath('52-completed.png'),animations:'disabled'});
 await technical.click();
 await expect(dialog.getByText(request.completion.revision,{exact:true})).toBeVisible();
 await expect(dialog.getByText(requestId,{exact:true})).toBeVisible();
 expect(posts).toBe(2);
 expect(writes).toEqual([]);
});

test('a pending setup opens its exact operation and distinguishes withdrawal status from cleanup', async ({page}, info) => {
 const {writes}=await setup(page,{requests:'none'});
 const requestId='bootstrap-request:pending-setup';
 const request={operation:'bootstrap',requestId,ownerRepo:'synthetic-source',state:'existing-controls-inspected',revision:'2026-11-01T09:00:00Z',sourceRevision:null,
  sourceStartDigest:`sha256:${'a'.repeat(64)}`,sessionId:null,sourceIntentRef:null,nextAction:'owner-bootstrap-existing-checkout-required',draft:null,sourceDelivery:{},existingCheckout:null,cancellation:null};
 const reads=[],commands=[];
 await page.route('**/api/repository-owner-bootstrap/requests?*',r=>r.fulfill({json:{mode:'live',projection:{records:[request],pendingRequest:request}}}));
 await page.route('**/api/repository-owner-bootstrap/requests/*', async route=>{
  const id=decodeURIComponent(new URL(route.request().url()).pathname.split('/').at(-1));
  expect(id).toBe(requestId);
  if(route.request().method()==='GET') reads.push(id);
  else {
   commands.push(route.request().postDataJSON());
   request.cancellation={state:'unknown',command:{command_id:'owner:withdrawal'}};
   request.nextAction='owner-bootstrap-cancellation-recovery-required';
  }
  return route.fulfill({json:{mode:'live',projection:request}});
 });
 await page.getByRole('button',{name:'Application verification',exact:true}).click();
 const verification=page.getByRole('dialog',{name:'Application verification',exact:true});
 await expect(verification).toContainText('Finish or withdraw this repository setup before changing its verification plan.');
 await verification.getByRole('button',{name:'Open repository setup request',exact:true}).click();
 const setupDialog=page.getByRole('dialog',{name:'Repository setup',exact:true});
 await expect(setupDialog.getByRole('button',{name:'Verify repository checkout',exact:true})).toBeVisible();
 await setupDialog.getByRole('button',{name:'Withdraw request',exact:true}).click();
 const confirm=page.getByRole('alertdialog',{name:'Withdraw repository setup?',exact:true});
 await expect(confirm.getByRole('button',{name:'Confirm withdrawal',exact:true})).toBeDisabled();
 await confirm.getByRole('textbox',{name:'Withdrawal reason (at least 20 characters)',exact:true}).fill('This source setup is no longer required.');
 await page.setViewportSize({width:2560,height:1440});
 await page.screenshot({path:info.outputPath('setup-withdrawal-desktop.png'),animations:'disabled'});
 await confirm.getByRole('button',{name:'Confirm withdrawal',exact:true}).click();
 await setupDialog.getByRole('button',{name:'Check withdrawal status',exact:true}).click();
 await expect.poll(()=>reads.length).toBe(2);
 expect(commands).toHaveLength(1);
 await expect(setupDialog.getByRole('button',{name:'Continue withdrawal',exact:true})).toBeEnabled();
 expect(writes).toEqual([]);
});

test('History has no permanent refresh and replaces a failed provider section with centered read-only retry',async({page})=>{
 const {writes,result}=await setup(page);let lookups=0,pendingResolve;
 await page.route('**/api/repositories/custody/provider-repository?*',async route=>{
  lookups++;
  if(lookups>1)await new Promise(resolve=>{pendingResolve=resolve});
  if(lookups===2)return route.fulfill({status:503,json:{code:'repository_provider_unavailable',error:'Synthetic provider unavailable',retryable:true}});
  return route.fulfill({json:providerLookupFor(result,'archived')});
 });
 await page.route('**/api/repositories/lifecycle/repositories/**',route=>route.fulfill({json:{mode:'live',status:'current',audit:lifecycleAuditFor(result,'active'),error:null,observedAt:'2026-06-21T10:00:00Z'}}));
 await page.getByRole('button',{name:'Review Repository',exact:true}).click();
 const details=page.getByRole('dialog',{name:'Repository details',exact:true});
 await details.getByRole('button',{name:'View records',exact:true}).click();
 const records=page.getByRole('dialog',{name:'Repository records',exact:true});
 const checkGitHub=records.getByRole('button',{name:'Check GitHub status',exact:true});
 await expect(lookups).toBe(0);
 await checkGitHub.click();
 const history=page.getByRole('dialog',{name:'Repository History',exact:true});
 await expect(history.getByText('Archived',{exact:true})).toBeVisible();
 await expect(history.getByText('Registered',{exact:true}).first()).toBeVisible();
 await history.getByRole('button',{name:/Repository creation,/}).click();
 const event = history.getByRole('region',{name:'Event details',exact:true});
 await expect(event.getByRole('heading',{name:'Repository creation',exact:true})).toBeVisible();
 await event.getByText('Technical details',{exact:true}).click();
 await expect(event.getByText(result.receipt_ref.uri,{exact:true})).toBeVisible();
 await expect(history.getByText('No local admission receipt',{exact:true})).toHaveCount(0);
 await expect(history.getByRole('button',{name:'Refresh history',exact:true})).toHaveCount(0);
 await expect(history.getByRole('button',{name:'Retry',exact:true})).toHaveCount(0);
 await expect(history.getByText('No local setup receipt',{exact:true})).toHaveCount(0);
 for(const width of [1280,1700]){
  await page.setViewportSize({width,height:width===1280?800:1100});
  expect(await history.evaluate(n=>n.scrollWidth<=n.clientWidth+1)).toBe(true);
  await history.screenshot({path:test.info().outputPath(`history-${width}.png`)});
 }
 await history.getByRole('button',{name:'Close Repository history',exact:true}).click();
 await page.getByRole('button',{name:'Review Repository',exact:true}).click();
 await page.getByRole('button',{name:'View History',exact:true}).click();
 await expect(history.getByText('Refreshing',{exact:true})).toBeVisible();
 pendingResolve();
 const failure=history.getByRole('alert').filter({hasText:'GitHub status could not be loaded'});
 await expect(failure.getByRole('button',{name:'Retry',exact:true})).toBeVisible();
 await expect(history.getByText('Observed at',{exact:true})).toHaveCount(0);
 await failure.screenshot({path:test.info().outputPath('provider-retry.png')});
 await failure.getByRole('button',{name:'Retry',exact:true}).click();
 await expect(history.getByText('Reading GitHub status…',{exact:true})).toBeVisible();
 pendingResolve();
 await expect(history.getByText('Archived',{exact:true})).toBeVisible();
 await expect(history.getByRole('button',{name:'Retry',exact:true})).toHaveCount(0);
 expect(lookups).toBe(3);expect(writes).toEqual([]);
});

test('a temporary History source failure retains available events until Retry succeeds',async({page})=>{
 const {writes,result}=await setup(page);let reads=0,finish;
 await page.route('**/api/repositories/lifecycle/repositories/**',async route=>{
  reads++;
  if(reads>1)await new Promise(resolve=>{finish=resolve});
  return reads===1?route.fulfill({status:502,json:{mode:'live',status:'offline',retryable:true,code:'repository_lifecycle_oos_unavailable',error:'Synthetic connection interrupted'}})
   :route.fulfill({json:{mode:'live',status:'current',audit:lifecycleAuditFor(result),error:null,observedAt:'2026-06-21T10:00:00Z'}});
 });
 await page.getByRole('button',{name:'Review Repository',exact:true}).click();
 await page.getByRole('button',{name:'View History',exact:true}).click();
 const history=page.getByRole('dialog',{name:'Repository History',exact:true});
 const failure=history.getByRole('alert').filter({hasText:'History could not be loaded'});
 await expect(failure.getByRole('button',{name:'Retry',exact:true})).toBeVisible();
 await expect(history.getByRole('list',{name:'Repository receipt timeline'})).toContainText('Repository creation');
 const parent=failure.locator('..'),button=failure.getByRole('button',{name:'Retry',exact:true});
 const a=await parent.boundingBox(),b=await button.boundingBox();
 expect(Math.abs((b.x+b.width/2)-(a.x+a.width/2))).toBeLessThan(4);
 await history.screenshot({path:test.info().outputPath('history-retry.png')});
 await button.click();
 await expect(history.getByText(/Loading history|Reading the available history sources/).first()).toBeVisible();
 await expect(history.getByRole('list',{name:'Repository receipt timeline'})).toContainText('Repository creation');
 finish();
 await expect(history.getByText('Repository creation',{exact:true})).toBeVisible();
 await expect(history.getByRole('button',{name:'Retry',exact:true})).toHaveCount(0);
 expect(reads).toBe(2);expect(writes).toEqual([]);
});

test('missing GitHub reader setup explains the failure without offering Retry',async({page})=>{
 const {writes}=await setup(page);
 await page.route('**/api/repositories/custody/provider-repository?*',route=>route.fulfill({status:503,json:{code:'repository_provider_not_configured',retryable:false,error:'The provider identity is not active'}}));
 await page.getByRole('button',{name:'Review Repository',exact:true}).click();
 await page.getByRole('button',{name:'View History',exact:true}).click();
 const history=page.getByRole('dialog',{name:'Repository History',exact:true});
 await expect(history.getByText('GitHub connection needs setup',{exact:true})).toBeVisible();
 await expect(history.getByRole('button',{name:'Retry',exact:true})).toHaveCount(0);
 await expect(history.getByRole('button',{name:'Refresh history',exact:true})).toHaveCount(0);
 expect(writes).toEqual([]);
});

test('a repository in a different account explains the access boundary without offering Retry',async({page},info)=>{
 const {writes}=await setup(page);
 await page.route('**/api/repositories/custody/provider-repository?*',route=>route.fulfill({status:403,json:{code:'repository_provider_owner_not_admitted',retryable:false,error:'Outside the connected account'}}));
 await page.getByRole('button',{name:'Review Repository',exact:true}).click();
 await page.getByRole('button',{name:'View History',exact:true}).click();
 const history=page.getByRole('dialog',{name:'Repository History',exact:true});
 await expect(history.getByText('Different GitHub account',{exact:true})).toBeVisible();
 await expect(history.getByText('The current GitHub connection can’t read this repository. Connect its account or ask your workspace administrator for access.',{exact:true})).toBeVisible();
 await page.setViewportSize({width:2560,height:1440});
 await page.screenshot({path:info.outputPath('17-github-account-access.png'),animations:'disabled'});
 await expect(history.getByRole('button',{name:'Retry',exact:true})).toHaveCount(0);
 expect(writes).toEqual([]);
});


test("lifecycle separates GitHub from Workspace Registry and protects an unsent approval", async ({page}) => {
 const {writes}=await setup(page,{lifecycle:"not-initialized"});
 await page.getByRole("button",{name:"Review Repository",exact:true}).click();
 await page.getByRole("button",{name:"Manage Lifecycle",exact:true}).click();
 const dialog=page.getByRole("dialog",{name:"Repository Lifecycle",exact:true});
 await expect(dialog.getByRole("radiogroup",{name:"On GitHub",exact:true})).toBeVisible();
 await expect(dialog.getByRole("radiogroup",{name:"In this workspace",exact:true})).toBeVisible();
 await expect(dialog.getByRole("radio",{name:/Transfer Workspace Custody/})).toHaveCount(0);
 await dialog.getByRole("radio",{name:/^Archive on GitHub/}).click();
 await page.setViewportSize({width:2560,height:1440});
 await page.screenshot({path:test.info().outputPath('lifecycle-chooser-desktop.png'),animations:'disabled'});
 await dialog.getByRole("button",{name:"Review action",exact:true}).click();
 const note=dialog.getByRole("textbox",{name:"Approval note",exact:true});
 await note.fill("Reviewed the effect of archiving this repository.");
 await page.keyboard.press("Escape");
 const guard=page.getByRole("alertdialog",{name:"Discard lifecycle draft?",exact:true});
 await expect(guard).toBeVisible();
 await guard.getByRole("button",{name:"Keep Editing",exact:true}).click();
 await expect(note).toHaveValue("Reviewed the effect of archiving this repository.");
 await page.keyboard.press("Escape");
 await guard.getByRole("button",{name:"Discard draft",exact:true}).click();
 await expect(dialog).toHaveCount(0);
 expect(writes).toEqual([]);
});

test("lifecycle review retains input on back, invalidates edited confirmation and fits supported widths", async ({page}) => {
 const {writes}=await setup(page,{lifecycle:"not-initialized"});
 await page.getByRole("button",{name:"Review Repository",exact:true}).click();
 await page.getByRole("button",{name:"Manage Lifecycle",exact:true}).click();
 const dialog=page.getByRole("dialog",{name:"Repository Lifecycle",exact:true});
 await dialog.getByRole("radio",{name:/^Archive on GitHub/}).click();
 await dialog.getByRole("button",{name:"Review action",exact:true}).click();
 const note=dialog.getByRole("textbox",{name:"Approval note",exact:true});
 const confirm=dialog.getByRole("button",{name:"Confirm repository lifecycle action",exact:true});
 const apply=dialog.getByRole("button",{name:"Archive on GitHub",exact:true});
 await expect(apply).toBeDisabled();
 await expect(dialog.getByRole("radiogroup",{name:"Impact disposition",exact:true})).toHaveCount(0);
 await note.fill("Archive this synthetic repository after ownership review.");
 await confirm.click();await expect(apply).toBeEnabled();
 await note.fill("Updated reason for archiving this synthetic repository.");
 await expect(confirm).toHaveAttribute("aria-pressed","false");await expect(apply).toBeDisabled();
 await confirm.click();await expect(apply).toBeEnabled();
 await dialog.getByRole("button",{name:"Back",exact:true}).click();
 await dialog.getByRole("button",{name:"Review action",exact:true}).click();
 await expect(note).toHaveValue("Updated reason for archiving this synthetic repository.");
 for(const [width,height] of [[2560,1440]]) {
  await page.setViewportSize({width,height});
  await apply.scrollIntoViewIfNeeded();
  expect(await dialog.evaluate(n=>n.scrollWidth<=n.clientWidth+1)).toBe(true);
  const box=await apply.boundingBox();expect(box.y+box.height).toBeLessThanOrEqual(height+1);
  await page.screenshot({path:test.info().outputPath(`lifecycle-review-${width}.png`),animations:'disabled'});
 }
 expect(writes).toEqual([]);
});

test("lifecycle retains the original archive after a lost reply and checks it before retry", async ({page}) => {
 const {writes}=await setup(page,{lifecycle:"not-initialized"});
 let release;
 const commands=[],statusReads=[];
 await page.route("**/api/repositories/lifecycle/requests",async route=>{
  commands.push(route.request().postDataJSON());
  await new Promise(resolve=>{release=resolve});
  return route.fulfill({status:503,json:{mode:"live",status:"offline",code:"repository_lifecycle_oos_unavailable",retryable:true,error:"Synthetic acknowledgement unavailable"}});
 });
 await page.route("**/api/repositories/lifecycle/requests/*",route=>{
  expect(route.request().method()).toBe("GET");
  statusReads.push(decodeURIComponent(new URL(route.request().url()).pathname.split("/").at(-1)));
  return route.fulfill({status:503,json:{mode:"live",status:"offline",code:"repository_lifecycle_oos_unavailable",retryable:true,error:"Synthetic status unavailable"}});
 });
 await page.getByRole("button",{name:"Review Repository",exact:true}).click();
 await page.getByRole("button",{name:"Manage Lifecycle",exact:true}).click();
 const dialog=page.getByRole("dialog",{name:"Repository Lifecycle",exact:true});
 await dialog.getByRole("radio",{name:/^Archive on GitHub/}).click();
 await dialog.getByRole("button",{name:"Review action",exact:true}).click();
 await dialog.getByRole("textbox",{name:"Approval note",exact:true}).fill("Archive on GitHub after reviewing the exact repository.");
 await dialog.getByRole("button",{name:"Confirm repository lifecycle action",exact:true}).click();
 await dialog.getByRole("button",{name:"Archive on GitHub",exact:true}).click();
 await expect.poll(()=>commands.length).toBe(1);
 await expect(dialog.getByText("Archiving on GitHub…",{exact:true}).first()).toBeVisible();
 await page.keyboard.press("Escape");
 await expect(dialog).toBeVisible();
 release();
 await expect(dialog.getByText("Synthetic acknowledgement unavailable",{exact:true}).first()).toBeVisible();
 await page.setViewportSize({width:2560,height:1440});
 await page.screenshot({path:test.info().outputPath('lifecycle-interrupted-desktop.png'),animations:'disabled'});
 await dialog.getByRole("button",{name:"Back to register",exact:true}).click();
 await expect(dialog).toHaveCount(0);
 await page.getByRole("button",{name:"Review Repository",exact:true}).click();
 await page.getByRole("button",{name:"Manage Lifecycle",exact:true}).click();
 await dialog.getByRole("button",{name:"Check action status",exact:true}).click();
 await expect(dialog.getByText("Synthetic status unavailable",{exact:true}).first()).toBeVisible();
 expect(statusReads).toEqual([commands[0].requestId]);
 await expect(dialog.getByRole("button",{name:"Retry original action",exact:true})).toHaveCount(0);
 expect(commands).toHaveLength(1);
 expect(writes).toEqual([]);
});


test("lifecycle recorded blockers require a response and justification without changing owner authority", async ({page},info) => {
 const {writes,result}=await setup(page,{lifecycle:"not-initialized"});
 const audit=lifecycleAuditFor(result);audit.impact_summary.blocking_finding_count=1;audit.impact_summary.finding_count=1;
 await page.route("**/api/repositories/lifecycle/repositories/**",r=>r.fulfill({json:{mode:"live",status:"current",audit,error:null,observedAt:new Date().toISOString()}}));
 await page.getByRole("button",{name:"Review Repository",exact:true}).click();
 await page.getByRole("button",{name:"Manage Lifecycle",exact:true}).click();
 const dialog=page.getByRole("dialog",{name:"Repository Lifecycle",exact:true});
 await dialog.getByRole("radio",{name:/^Archive on GitHub/}).click();
 await dialog.getByRole("button",{name:"Review action",exact:true}).click();
 await expect(dialog.getByRole("radiogroup",{name:"Impact disposition",exact:true})).toBeVisible();
 await expect(dialog.getByText('The last impact check found 1 blocker. Review the blockers in History before choosing how to handle them.',{exact:true})).toBeVisible();
 await page.setViewportSize({width:2560,height:1440});
 await page.screenshot({path:info.outputPath('39-known-blocker.png'),animations:'disabled'});
 await dialog.getByRole("textbox",{name:"Approval note",exact:true}).fill("Review this synthetic archive after handling its recorded blocker.");
 await dialog.getByRole("button",{name:"Confirm repository lifecycle action",exact:true}).click();
 const apply=dialog.getByRole("button",{name:"Archive on GitHub",exact:true});await expect(apply).toBeDisabled();
 await dialog.getByRole("radio",{name:"Remove blocker",exact:true}).click();
 await dialog.getByRole("textbox",{name:"Impact justification",exact:true}).fill("Confirm ownership handoff before archiving this synthetic repository.");
 await dialog.getByRole("button",{name:"Confirm repository lifecycle action",exact:true}).click();
 await expect(apply).toBeEnabled();expect(writes).toEqual([]);
});


test("Repository review leads with identity, separates current status and explains its owner actions",async({page})=>{
 const {writes,result}=await setup(page,{requests:"none"});
 await page.getByRole("button",{name:"Review Repository",exact:true}).click();
 const review=page.getByRole("dialog",{name:"Repository details",exact:true});
 await expect(review.getByRole("heading",{name:"synthetic-source",exact:true})).toBeVisible();
 await expect(review.getByText(result.request.provisioning.description,{exact:true})).toHaveCount(1);
 const identity=review.locator("[data-repository-identity-panel]");
 await expect(identity.getByRole("heading",{name:"synthetic-source",exact:true})).toBeVisible();
 await expect(identity.getByText(result.request.provisioning.description,{exact:true})).toBeVisible();
 await expect(identity.getByText("Workspace repository",{exact:true})).toBeVisible();
 const link=identity.getByRole("link",{name:/^synthetic-workspace\/synthetic-source/});
 await expect(link).toHaveCSS("color","rgb(255, 193, 90)");
 await expect(link).toHaveCSS("text-decoration-line","underline");
 await expect(link).toHaveAttribute("href",result.provider_readback.canonical_url);
 await expect(link).toHaveAttribute("rel","noopener noreferrer");
 await expect(link).toHaveAttribute("target","_blank");
 await page.context().route(result.provider_readback.canonical_url,route=>route.fulfill({contentType:"text/html",body:"<title>Isolated GitHub link witness</title>"}));
 const opened=page.context().waitForEvent("page");await link.click();const external=await opened;
 await external.waitForLoadState("domcontentloaded");
 expect(external.url()).toBe(result.provider_readback.canonical_url);
 expect(await external.evaluate(()=>window.opener)).toBeNull();
 await external.close();await expect(review).toBeVisible();
 await expect(review.getByText("Registered",{exact:true})).toBeVisible();
 await expect(review.getByText("Not checked",{exact:true}).first()).toBeVisible();
 await expect(review.getByText("Platform authority",{exact:true})).not.toBeVisible();
 await expect(review.getByText("Not evaluated",{exact:true})).not.toBeVisible();
 await expect(review.getByText("Add this repository to Delivery or review its Catalog entry.",{exact:true})).toBeVisible();
 await expect(review.getByRole("button",{name:"Open Delivery Catalog",exact:true})).toBeVisible();
 await expect(review.getByRole("button",{name:"Manage Lifecycle",exact:true})).toBeVisible();
 await expect(review.locator('[data-repository-review-content] [data-treatment="rail"]')).toHaveCount(0);
 for(const [width,height] of [[1280,720],[1700,1000]]){
  await page.setViewportSize({width,height});
  await review.getByRole("button",{name:"Manage Lifecycle",exact:true}).scrollIntoViewIfNeeded();
  expect(await review.evaluate(n=>n.scrollWidth<=n.clientWidth+1)).toBe(true);
  const box=await review.getByRole("button",{name:"View History",exact:true}).boundingBox();expect(box.y+box.height).toBeLessThanOrEqual(height+1);
  await review.screenshot({path:test.info().outputPath(`repository-review-${width}.png`)});
 }
 await review.getByText("Technical details",{exact:true}).click();
 await expect(review.getByText("Not evaluated",{exact:true})).toBeVisible();
 const technical=review.getByRole("table",{name:"Repository technical details",exact:true});
 await expect(technical.getByRole("rowheader",{name:"Repository type",exact:true})).toBeVisible();
 await expect(technical.getByRole("button")).toHaveCount(0);
 const recordsButton=review.getByRole("button",{name:"View records",exact:true});
 await expect(recordsButton).toBeVisible();
 await recordsButton.focus();
 await page.keyboard.press("Enter");
 await expect(page.getByRole("dialog",{name:"Repository records",exact:true})).toBeVisible();
 await page.keyboard.press("Escape");
 await expect(recordsButton).toBeFocused();
 expect(writes).toEqual([]);
});

test("Repository review keeps unknown registration and unchecked GitHub separate without offering mutation",async({page})=>{
 const {writes}=await setup(page,{requests:"none",inventoryAvailable:false});
 await page.getByRole("row").filter({hasText:"synthetic-source"}).getByRole("button",{name:"Inspect",exact:true}).click();
 const review=page.getByRole("dialog",{name:"Repository details",exact:true});
 await expect(review.getByText("Unknown",{exact:true})).toBeVisible();
 await expect(review.getByText("Not checked",{exact:true}).first()).toBeVisible();
 await expect(review.getByText("Current workspace registration could not be verified.",{exact:true})).toBeVisible();
 await expect(review.getByRole("button",{name:"Manage Lifecycle",exact:true})).toHaveCount(0);
 await expect(review.getByRole("button",{name:"Continue onboarding in Registry",exact:true})).toHaveCount(0);
 await expect(review.getByRole("button",{name:"View History",exact:true})).toBeEnabled();
 expect(writes).toEqual([]);
});


test("Repository records explain creation, registration and GitHub in one dialog",async({page})=>{
 const {writes,result}=await setup(page,{requests:"none"});
 await page.getByRole("button",{name:"Review Repository",exact:true}).click();
 const review=page.getByRole("dialog",{name:"Repository details",exact:true});
 await page.setViewportSize({width:2560,height:1440});
 await page.screenshot({path:test.info().outputPath("12-repository-records-entry.png"),animations:"disabled"});
 await review.getByText("Technical details",{exact:true}).click();
 await page.screenshot({path:test.info().outputPath("12-repository-records-technical.png"),animations:"disabled"});
 await review.getByText("Technical details",{exact:true}).click();
 await review.getByRole("button",{name:"View records",exact:true}).click();
 const records=page.getByRole("dialog",{name:"Repository records",exact:true});
 const creation=records.getByRole("region",{name:"Creation record",exact:true});
 const registration=records.getByRole("region",{name:"Workspace registration",exact:true});
 const github=records.getByRole("region",{name:"GitHub status",exact:true});
 await expect(creation.getByText("Repository identity",{exact:true})).toBeVisible();
 await expect(creation.getByText("Verified at setup",{exact:true})).toBeVisible();
 await expect(creation.getByText("Setup confirmation",{exact:true})).toBeVisible();
 await expect(creation.getByText("These checks were recorded at setup. For a current GitHub check, open History.",{exact:true})).toBeVisible();
 const id=result.provider_readback.repository_identity.provider_repository_id;
 await expect(creation.getByText(id,{exact:true})).not.toBeVisible();
 for(const [width,height] of [[1280,720],[1700,1000]]){
  await page.setViewportSize({width,height});
  const content=records.locator("[data-teras-content-region]");
  expect(await content.evaluate(n=>n.scrollWidth<=n.clientWidth+1)).toBe(true);
  const [first,second,third]=await Promise.all([creation.boundingBox(),registration.boundingBox(),github.boundingBox()]);
  expect(first.y+first.height).toBeLessThan(second.y);
  expect(second.y+second.height).toBeLessThan(third.y);
 }
 await page.setViewportSize({width:2560,height:1440});
 const scrollRegion=records.locator("[data-teras-content-region]");
 expect(await scrollRegion.evaluate(n=>n.scrollHeight<=n.clientHeight+1)).toBe(true);
 await page.screenshot({path:test.info().outputPath("12-repository-records-dialog.png"),animations:"disabled"});
 await creation.getByText("Technical details",{exact:true}).click();
 await expect(creation.getByText(id,{exact:true})).toBeVisible();
 await expect(creation.getByText(result.receipt.receipt_id,{exact:true})).toBeVisible();
 await expect(registration.getByText("Registered",{exact:true})).toBeVisible();
 await expect(registration.getByText("This repository is included in the managed workspace.",{exact:true})).toBeVisible();
 await expect(registration.getByText("Authority revision",{exact:true})).not.toBeVisible();
 await expect(github.getByText("Not checked",{exact:true}).first()).toBeVisible();
 await expect(github.getByText("No current GitHub check is available here. Open History to check it.",{exact:true})).toBeVisible();
 await expect(github.getByRole("button",{name:"Check GitHub status",exact:true})).toBeVisible();
 await records.getByRole("button",{name:"Close repository records",exact:true}).click();
 await expect(review).toBeVisible();
 await expect(review.getByRole("button",{name:"View records",exact:true})).toBeFocused();
 expect(writes).toEqual([]);
});

test("Repository records preserve unavailable workspace registration as unverified",async({page})=>{
 const {writes}=await setup(page,{requests:"none",inventoryAvailable:false});
 await page.getByRole("row").filter({hasText:"synthetic-source"}).getByRole("button",{name:"Inspect",exact:true}).click();
 const review=page.getByRole("dialog",{name:"Repository details",exact:true});
 await review.getByRole("button",{name:"View records",exact:true}).click();
 const registration=page.getByRole("dialog",{name:"Repository records",exact:true})
  .getByRole("region",{name:"Workspace registration",exact:true});
 await expect(registration.getByText("Not verified",{exact:true})).toBeVisible();
 await expect(registration.getByText("Workspace registration could not be verified from this record.",{exact:true})).toBeVisible();
 await expect(registration.getByText("Not registered",{exact:true})).toHaveCount(0);
 expect(writes).toEqual([]);
});


for(const scenario of ['setup','activation','interrupted-save','missing-save','blocked'])test(`internal onboarding outcome directs ${scenario} without skipping the saved request`,async({page},info)=>{
 const {form,result,writes}=await registrationForm(page);let accepted=null,command=null,continued=0,submittedCount=0;const attempts=[];let releaseSave;const saveGate=new Promise(resolve=>{releaseSave=resolve;});
 await page.route('**/api/workspace-intake/preparations',r=>{
  const input=r.request().postDataJSON(),prepared=instancePreparation();
  prepared.target={kind:'repo',name:'synthetic-source',record_id:'repo:synthetic-source'};
  prepared.canonical_authority.record_id=prepared.target.record_id;
  prepared.custody_request_id=result.request.request_id;
  const {candidate_digest:_digest,...candidate}=prepared.source_candidate;
  candidate.target=prepared.target;candidate.requested_record={...input.repository_custody.requested_record,
   provider_repository:{provider:'github',provider_repository_id:String(result.provider_readback.repository_identity.provider_repository_id),full_name:result.provider_readback.canonical_owner+'/'+result.provider_readback.canonical_name}};
  prepared.source_candidate=bindInstance(candidate,'candidate_digest');
  return r.fulfill({json:prepared});
 });
 await page.route('**/api/workspace-intake/requests',async r=>{
  submittedCount++;attempts.push(r.request().postDataJSON());const intent=r.request().postDataJSON(),prepared=intent.reviewed_preparation;
  const request=bindInstance({schema_version:1,artifact_type:'instance-repository-intake-request',instance_id:prepared.canonical_authority.instance_id,
   custody_request_id:prepared.custody_request_id,request_id:intent.request_id,requested_at:'2026-11-04T01:00:00.000Z',requester_ref:'synthetic-console',
   source:intent.candidate.source,target:prepared.target,requested_record:intent.candidate.requested_record,requested_classification:intent.decision,
   action:'add',owner_route:'workspace-governance',expected_state:prepared.expected_state,policy_ref:prepared.policy_ref,idempotency_key:intent.request_id+':v1'},'request_digest');
  const decision=bindInstance({operator_acceptance:{operator_ref:'synthetic-console'},request_ref:{id:request.request_id,digest:request.request_digest}},'decision_digest');
  command={request,decision};accepted=instanceResult(command);if((scenario==='interrupted-save'||scenario==='missing-save')&&submittedCount===1){await saveGate;return r.abort('connectionfailed');}return r.fulfill({json:accepted});
 });
 await page.route('**/api/workspace-intake/requests/*',r=>scenario==='missing-save'&&submittedCount===1?r.fulfill({status:404,json:{code:'workspace_intake_not_found',error:'The original request was not recorded.'}}):r.fulfill({json:accepted}));
 await page.route('**/api/workspace-intake/requests/*/continue',r=>{continued++;const outcome=instanceResult(command,scenario==='blocked'?'requires-action':'succeeded');if(scenario==='blocked'){outcome.next_action='restore-dependency-and-retry';outcome.failure={code:'source_controls_missing',message:'Required repository review controls are missing. Complete repository setup, then continue this request.',retryable:true};}return r.fulfill({json:outcome});});
 await page.route('**/api/repository-owner-bootstrap/controls-readiness',r=>{
  expect(r.request().postDataJSON()).toEqual({ownerRepo:'synthetic-source',custodyRequestId:result.request.request_id});
  return r.fulfill({json:{mode:'live',projection:{ready:true}}});
 });
 await fillSourceRegistration(page,form);await form.getByRole('button',{name:'Review onboarding',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Review repository onboarding',exact:true});
 const choice=scenario==='activation'?'Approve for activation':'Record for setup and review';
 if(scenario==='activation'){
  await expect(dialog.getByRole('radio',{name:/^Approve for activation/})).toBeDisabled();
  await dialog.getByRole('button',{name:'Check source setup',exact:true}).click();
  await expect(dialog.getByRole('heading',{name:'Source setup verified',exact:true})).toBeVisible();
  await expect(dialog.getByText('Setup is verified. Choose Approve for activation to continue.',{exact:true})).toBeVisible();
  await page.setViewportSize({width:2560,height:1440});
  await page.screenshot({path:info.outputPath('44-current-source-setup-verified.png'),animations:'disabled'});
 }
 await dialog.getByRole('radio',{name:choice,exact:true}).click();
 await dialog.getByRole('button',{name:'Confirm onboarding review',exact:true}).click();
 await dialog.getByRole('button',{name:choice,exact:true}).click();
 if(scenario==='interrupted-save'||scenario==='missing-save'){
  await expect(dialog.getByText('Submitting onboarding decision…',{exact:true})).toBeVisible();
  releaseSave();
  await expect(dialog.getByRole('alert')).toContainText('The response was interrupted');
  await expect(dialog.getByRole('radio',{name:/^Approve for activation/})).toBeDisabled();
  await expect(dialog.getByRole('button',{name:'Retry same submission',exact:true})).toBeDisabled();
  if(scenario==='interrupted-save'){
   await dialog.getByRole('button',{name:'Back to onboarding details',exact:true}).click();
   const guard=page.getByRole('alertdialog',{name:'Leave this unconfirmed request?',exact:true});
   await expect(guard).toContainText('Leaving does not cancel it');
   await guard.getByRole('button',{name:/Keep Editing/i}).click();
   await expect(dialog.getByRole('button',{name:'Check Original Request',exact:true})).toBeEnabled();
  }
  await dialog.getByRole('button',{name:'Check Original Request',exact:true}).click();
  if(scenario==='missing-save'){
   await expect(dialog.getByRole('alert')).toContainText('The original request was not recorded');
   await dialog.getByRole('button',{name:'Retry same submission',exact:true}).click();
   expect(attempts[1]).toEqual(attempts[0]);
  }
 }
 const submitted=page.getByRole('dialog',{name:'Onboarding request submitted',exact:true});
 await expect(submitted.getByRole('button',{name:'Cancel Request',exact:true})).toBeVisible();
 await submitted.getByRole('button',{name:'Apply saved decision',exact:true}).click();
 if(scenario==='blocked'){
  const blocked=page.getByRole('dialog',{name:'Needs attention',exact:true});
  await expect(blocked.getByRole('alert')).toContainText('Required repository review controls are missing');
  await expect(blocked.getByRole('button',{name:'Review activation',exact:true})).toHaveCount(0);
  await expect(blocked.getByRole('button',{name:'Review repository setup',exact:true})).toHaveCount(0);
  await expect(blocked.getByRole('button',{name:'Retry saved request',exact:true})).toBeEnabled();
  expect(submittedCount).toBe(1);expect(continued).toBe(1);return;
 }
 const completed=page.getByRole('dialog',{name:'Onboarding decision recorded',exact:true});
 await expect(completed.getByRole('button',{name:'Cancel Request',exact:true})).toHaveCount(0);
 await expect(completed.getByRole('button',{name:'Open Review',exact:true})).toHaveCount(0);
 await expect(completed.getByRole('button',{name:scenario==='activation'?'Review activation':'Review repository setup',exact:true})).toBeVisible();
 await page.setViewportSize({width:2560,height:1440});
 await completed.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
 await page.screenshot({path:info.outputPath('internal-registration-completed.png')});
 expect(accepted.authority_kind).toBe('internal-instance-record');expect(continued).toBe(1);expect(submittedCount).toBe(scenario==='missing-save'?2:1);expect(writes).toEqual([]);
 await expect(completed).toContainText(scenario==='activation'?'Activate the repository in Workspace Registry to make it available for project work.':'Complete repository setup, then return for approval and activation.');
 if(scenario==='activation'){
  await completed.getByRole('button',{name:'Review activation',exact:true}).click();
  const registry=page.getByRole('dialog',{name:'Workspace Registry',exact:true});
  await expect(registry.getByRole('button',{name:/Eligible/})).toHaveAttribute('aria-current','page');
  await expect(registry).toContainText('This repository is no longer listed as eligible.');
  await expect(page.getByRole('dialog',{name:'Review Promotion',exact:true})).toHaveCount(0);
 }else{
  await page.route('**/api/repository-owner-bootstrap/requests?*',route=>route.fulfill({json:{mode:'live',projection:{records:[],pendingRequest:null}}}));
  await completed.getByRole('button',{name:'Review repository setup',exact:true}).click();
  const setupDialog=page.getByRole('dialog',{name:'Repository setup',exact:true});
  await expect(setupDialog).toBeVisible();
  if(scenario==='setup'){
   let read=0;
   await page.route('**/api/repository-owner-bootstrap/preparations',route=>{
    const body=route.request().postDataJSON();
    expect(body.ownerRepo).toBe('synthetic-source');
    expect(body.custodyRequestId).toBe(result.request.request_id);
    if(++read===1) return route.fulfill({status:503,json:{mode:'live',error:'Source controls could not be verified on the current default branch.'}});
    return route.fulfill({json:{mode:'live',projection:{plan:null,existing_owner_controls:{ci_present:true},preparation_digest:`sha256:${'a'.repeat(64)}`}}});
   });
   await setupDialog.getByRole('button',{name:'Review source controls',exact:true}).click();
   await expect(setupDialog.getByRole('alert')).toContainText('Source review unavailable');
   await setupDialog.getByRole('button',{name:'Retry setup review',exact:true}).click();
   await expect(setupDialog.getByRole('heading',{name:'Use existing source controls',exact:true})).toBeVisible();
   await expect(setupDialog.getByText('A validation workflow is already present.',{exact:false})).toBeVisible();
   await page.screenshot({path:info.outputPath('46-existing-controls-reuse.png'),animations:'disabled'});
   expect(read).toBe(2);
  }
 }
});


test('onboarding retries failed history, shows loading and restores completed answers without guessing decisions',async({page},info)=>{
 const {result,writes}=await setup(page,{posture:'unregistered',requests:'none'});
 let fail=true,releaseHistory;const wait=new Promise(resolve=>{releaseHistory=resolve;});
 const digest=`sha256:${'a'.repeat(64)}`,source={class:'repository-custody',ref:`oos://repository-custody/requests/${encodeURIComponent(result.request.request_id)}/intake/${'a'.repeat(64)}`,digest};
 const record={kind:'repo',repo_class:'product-source',notes:'Existing recorded application purpose.',requires_security_bindings:true,security_owner:'example-security',
  validation_behavior:{posture:'covered-by-owner-repo',wgcf_graph_role:'product-runtime-source',catalog_refs:[],notes:'Existing repository source checks.'}};
 await page.route('**/api/workspace-intake/requests?*',async r=>{
  if(fail)return r.fulfill({status:503,json:{error:'Synthetic onboarding history unavailable'}});
  await wait;
  return r.fulfill({json:{schema_version:1,workflow_id:'workspace-intake',target:{kind:'repo',name:'synthetic-source',record_id:'repo:synthetic-source'},custody_request_id:result.request.request_id,
   revision:2,pending_request_count:0,updated_at:'2026-11-04T01:00:00Z',next_cursor:null,records:[{request_id:'workspace-intake-request:recorded-answers',classification:'proposed',status:'succeeded',revision:2,requested_at:'2026-11-04T01:00:00Z',updated_at:'2026-11-04T01:00:00Z',candidate:{schema_version:1,artifact_type:'workspace-intake-source-candidate',candidate_digest:digest,source,target:{kind:'repo',name:'synthetic-source',record_id:'repo:synthetic-source'},requested_record:record,evidence_refs:[source.ref]}}]}});
 });
 await page.getByRole('dialog',{name:'Repositories',exact:true}).getByRole('button',{name:'Continue onboarding in Registry',exact:true}).click();
 await page.getByRole('dialog',{name:'Repository onboarding',exact:true}).getByRole('button',{name:'Continue onboarding',exact:true}).click();
 const form=page.getByRole('dialog',{name:'Repository onboarding details',exact:true});
 await expect(form.getByRole('button',{name:'Review onboarding',exact:true})).toBeDisabled();
 await expect(form.getByRole('button',{name:'Is a separate security repository required?',exact:true})).toContainText('Choose the security requirement');
 fail=false;await form.getByRole('button',{name:'Retry onboarding history',exact:true}).click();
 await expect(form.getByText('Loading onboarding history…',{exact:true})).toBeVisible();
 await expect(form.getByText('Recorded answers loaded',{exact:true})).toHaveCount(0);
 releaseHistory();
 await expect(form.getByText('Recorded answers loaded',{exact:true})).toBeVisible();
 await expect(form.getByRole('textbox',{name:'What is this repository for?',exact:true})).toHaveValue(record.notes);
 await page.setViewportSize({width:2560,height:1440});
 await page.screenshot({path:info.outputPath('42-onboarding-purpose.png'),animations:'disabled'});
 await expect(form.getByRole('button',{name:'Is a separate security repository required?',exact:true})).toContainText('A separate security repository is required');
 await expect(form.getByRole('textbox',{name:'Security repository name',exact:true})).toHaveValue('example-security');
 await form.getByRole('textbox',{name:'What is this repository for?',exact:true}).fill('Explicitly edited application purpose.');
 for(const width of [1280,1700]){
  await page.setViewportSize({width,height:1000});
  await form.screenshot({path:info.outputPath(`onboarding-details-${width}.png`)});
 }
 await form.getByRole('button',{name:'Back to onboarding',exact:true}).click();
 const guard=page.getByRole('alertdialog',{name:'Discard registration draft?',exact:true});
 await guard.getByRole('button',{name:/Keep Editing/i}).click();
 await expect(form.getByRole('textbox',{name:'What is this repository for?',exact:true})).toHaveValue('Explicitly edited application purpose.');
 expect(writes).toEqual([]);
});

test('internal repository registration controls admission and verification without a legacy Git row',async({page})=>{
 const {writes}=await setup(page,{posture:'unregistered',internalRegistration:'active',requests:'none'});
 const control=page.getByRole('dialog',{name:'Repositories',exact:true});
 await expect(control.getByRole('button',{name:'Review Repository',exact:true})).toBeEnabled();
 await expect(control.getByRole('button',{name:'Application verification',exact:true})).toBeEnabled();
 await expect(control.getByRole('button',{name:'Continue onboarding in Registry',exact:true})).toHaveCount(0);
 await control.getByRole('button',{name:'Review Repository',exact:true}).click();
 const details=page.getByRole('dialog',{name:'Repository details',exact:true});
 await expect(details.getByText('Registered',{exact:true})).toBeVisible();
 await details.screenshot({path:test.info().outputPath('internal-repository-details.png')});
 expect(writes).toEqual([]);
});

test('application verification retries history and eligibility independently before any submission', async ({page}) => {
 const {writes}=await setup(page,{requests:'none'});
 let historyReads=0,eligibilityReads=0;
 await page.route('**/api/repository-owner-bootstrap/requests?*', route => {
  historyReads++;
  return historyReads===1 ? route.fulfill({status:503,json:{error:'Synthetic history unavailable'}})
    : route.fulfill({json:{mode:'live',projection:{records:[],pendingRequest:null,nextCursor:null,historyPagingAvailable:true}}});
 });
 await page.route('**/api/repository-owner-bootstrap/preparations', route => {
  eligibilityReads++;
  expect(route.request().postDataJSON()).toMatchObject({operation:'configure-verification',evidenceProfile:null});
  return eligibilityReads===1 ? route.fulfill({status:503,json:{error:'Synthetic eligibility unavailable'}})
    : route.fulfill({status:409,json:{error:'This repository needs reviewed source controls before configuring verification.'}});
 });
 await page.getByRole('button',{name:'Application verification',exact:true}).click();
 const view=page.getByRole('dialog',{name:'Application verification',exact:true});
 const history=view.getByRole('button',{name:'Retry history',exact:true});
 await expect(history).toBeVisible();
 expect(eligibilityReads).toBe(0);
 await history.click();
 const retry=view.getByRole('button',{name:'Retry eligibility check',exact:true});
 await expect(retry).toBeVisible();
 await expect(history).toHaveCount(0);
 await expect(view.getByRole('button',{name:'Check original request',exact:true})).toHaveCount(0);
 await page.setViewportSize({width:2560,height:1440});
 await page.screenshot({path:test.info().outputPath('verification-eligibility-desktop.png'),animations:'disabled'});
 await retry.click();
 await expect(view.getByRole('alert')).toContainText('This repository needs reviewed source controls');
 await expect(retry).toHaveCount(0);
 expect(historyReads).toBe(2);
 expect(eligibilityReads).toBe(2);
 expect(writes).toEqual([]);
});

for(const recorded of [false,true])test(`verification shows action-specific waiting and recovers the ${recorded ? 'recorded' : 'missing'} original save`,async({page},testInfo)=>{
 const {writes}=await setup(page,{requests:'none'});
 const profile={profile_id:'owner-source-controls',commands:[],application_verification:{mode:'manual',manual_checks:[]}};
 const file='contracts/delivery-art-work-session/evidence-profile.json';
 const fileContent='{"application_verification":{"mode":"manual"}}';
 const saved={operation:'configure-verification',requestId:'',ownerRepo:'synthetic-source',state:'existing-controls-inspected',revision:'2026-11-05T09:00:00Z',sourceRevision:null,
  sourceStartDigest:`sha256:${'a'.repeat(64)}`,sessionId:null,sourceIntentRef:null,nextAction:'owner-bootstrap-existing-checkout-required',draft:null,sourceDelivery:{},existingCheckout:null,cancellation:null};
 let complete=false,releasePreparation,releaseSave;const posted=[],checked=[];
 await page.route('**/api/repository-owner-bootstrap/requests?*',r=>r.fulfill({json:{mode:'live',projection:{records:complete?[saved]:[],pendingRequest:null}}}));
 await page.route('**/api/repository-owner-bootstrap/requests/*',r=>{
  checked.push(decodeURIComponent(new URL(r.request().url()).pathname.split('/').at(-1)));
  return complete ? r.fulfill({json:{mode:'live',projection:saved}})
    : r.fulfill({status:404,json:{code:'repository_owner_bootstrap_not_found',error:'The original request was not recorded.'}});
 });
 await page.route('**/api/repository-owner-bootstrap/preparations',async r=>{
  const input=r.request().postDataJSON();
  if(input.evidenceProfile===null)return r.fulfill({json:{mode:'live',projection:{existing_owner_controls:{evidence_profile:profile}}}});
  await new Promise(resolve=>{releasePreparation=resolve;});
  return r.fulfill({json:{mode:'live',projection:{preparation_digest:`sha256:${'b'.repeat(64)}`,plan:{source_change_required:true,requires_workflow_permission:false,files:[{path:file,action:'replace',content:fileContent}]}}}});
 });
 await page.route('**/api/repository-owner-bootstrap/requests',async r=>{
  posted.push(r.request().postDataJSON());
  if(posted.length===1){
   await new Promise(resolve=>{releaseSave=resolve;});
   if(recorded){saved.requestId=posted[0].requestId;complete=true;}
   return r.abort('connectionreset');
  }
  saved.requestId=posted[0].requestId;complete=true;return r.fulfill({json:{mode:'live',projection:saved}});
 });
 await page.getByRole('dialog',{name:'Repositories',exact:true}).getByRole('button',{name:'Application verification',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Application verification',exact:true});
 await dialog.getByRole('textbox',{name:'Check 1: action',exact:true}).fill('Add a task and refresh');
 await dialog.getByRole('textbox',{name:'Expected result',exact:true}).fill('The task remains visible');
 await dialog.getByRole('button',{name:'Review verification change',exact:true}).click();
 await expect(dialog.getByText('Preparing changes for review…',{exact:true})).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Review verification change',exact:true})).toHaveAttribute('aria-busy','true');
 await expect(dialog.getByRole('textbox',{name:'Check 1: action',exact:true})).toBeDisabled();
 releasePreparation();
 await expect(dialog.getByText('Changes are ready for review. Nothing has been applied.',{exact:true})).toBeVisible();
 await expect(dialog.getByText(`sha256:${'b'.repeat(64)}`,{exact:true})).not.toBeVisible();
 await dialog.getByRole('button',{name:`View file ${file}`,exact:true}).click();
 const proposedFile=page.getByRole('dialog',{name:file,exact:true});
 await expect(proposedFile.getByText('Updated',{exact:true})).toBeVisible();
 await expect(proposedFile.locator('.cm-content')).toHaveAttribute('contenteditable','false');
 await expect(proposedFile.locator('.cm-content')).toHaveText(fileContent);
 if(recorded){
  await page.setViewportSize({width:2560,height:1440});
  await page.screenshot({path:test.info().outputPath('verification-file-desktop.png'),animations:'disabled'});
 }
 await proposedFile.getByRole('button',{name:'Back to files',exact:true}).click();
 await dialog.getByRole('button',{name:'Confirm verification change',exact:true}).click();
 await expect(dialog.getByText('Saving the verification request…',{exact:true})).toBeVisible();
 releaseSave();
 await expect(dialog.getByText('Outcome not confirmed',{exact:true})).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Confirm verification change',exact:true})).toBeDisabled();
 await expect(dialog.getByRole('textbox',{name:'Check 1: action',exact:true})).toHaveValue('Add a task and refresh');
 if(recorded){
  await page.screenshot({path:test.info().outputPath('verification-save-interrupted-desktop.png'),animations:'disabled'});
  await page.keyboard.press('Escape');
  const guard=page.getByRole('alertdialog',{name:'Leave this unconfirmed request?',exact:true});
  await guard.getByRole('button',{name:'Return to repository',exact:true}).click();
  await page.getByRole('dialog',{name:'Repositories',exact:true}).getByRole('button',{name:'Application verification',exact:true}).click();
 }
 await dialog.getByRole('button',{name:'Check original request',exact:true}).click();
 if(!recorded){
  await expect(dialog.getByText('The original request wasn’t saved. You can submit the same reviewed request again.',{exact:true})).toBeVisible();
  await page.setViewportSize({width:2560,height:1440});
  await page.screenshot({path:testInfo.outputPath('49-verification-original-not-saved.png'),animations:'disabled'});
  await dialog.getByRole('button',{name:'Retry same request',exact:true}).click();
  await expect(dialog.getByText('Request saved. Continue with the action shown below.',{exact:true})).toBeVisible();
  expect(posted[1]).toEqual(posted[0]);
 }
 await expect(dialog.getByRole('button',{name:'Verify repository checkout',exact:true})).toBeVisible();
 expect(posted).toHaveLength(recorded?1:2);
 expect(checked).toEqual([posted[0].requestId]);
 expect(writes).toEqual([]);
 for(const width of [1280,1700]){
  await page.setViewportSize({width,height:1000});
  const buttons=dialog.getByRole('button');const bounds=await dialog.boundingBox();
  for(const button of await buttons.all()){if(!await button.isVisible())continue;const b=await button.boundingBox();expect(b.x).toBeGreaterThanOrEqual(bounds.x);expect(b.x+b.width).toBeLessThanOrEqual(bounds.x+bounds.width+1);}
  await dialog.screenshot({path:testInfo.outputPath(`verification-feedback-${width}.png`)});
 }
});

test("Repository counts follow search and recover when it clears without changing columns",async({page})=>{
 const h=await setup(page);const control=page.getByRole("dialog",{name:"Repositories",exact:true});
 const metrics=control.locator('[data-teras-record-control-summary-panel] [data-teras-summary-value]');
 await expect.poll(()=>metrics.first().textContent()).not.toBe("—");const initial=await metrics.allTextContents();expect(Number(initial[0])).toBeGreaterThan(0);
 await expect(control.getByRole("columnheader")).toHaveText(["No.","Repository","Visibility","Status","Action"]);
 await control.getByRole("searchbox",{name:"Search repositories",exact:true}).fill("no-matching-repository-test");
 await expect(control.getByText("No repositories match this search and filters.",{exact:true})).toBeVisible();
 await expect(metrics).toHaveText(initial.map(()=>"0"));
 await control.getByRole("searchbox",{name:"Search repositories",exact:true}).clear();
 await expect(metrics).toHaveText(initial);
 await expect(control.getByRole("columnheader")).toHaveText(["No.","Repository","Visibility","Status","Action"]);
 expect(h.writes).toEqual([]);
});

test('onboarding request pages retain global pending protection and edited answers through back navigation and retry',async({page})=>{
 const {result,writes}=await setup(page,{posture:'unregistered',requests:'none'});let fail=false;const cursors=[];
 const digest=`sha256:${'a'.repeat(64)}`,source={class:'repository-custody',ref:`oos://repository-custody/requests/${encodeURIComponent(result.request.request_id)}/intake/${'a'.repeat(64)}`,digest};
 const candidate={schema_version:1,artifact_type:'workspace-intake-source-candidate',candidate_digest:digest,source,target:{kind:'repo',name:'synthetic-source',record_id:'repo:synthetic-source'},requested_record:{kind:'repo',repo_class:'product-source',notes:'Recorded application purpose.',requires_security_bindings:true,security_owner:'example-security',validation_behavior:{posture:'covered-by-owner-repo',wgcf_graph_role:'product-runtime-source',catalog_refs:[],notes:'Recorded source checks.'}},evidence_refs:[source.ref]};
 const records=Array.from({length:61},(_,i)=>({request_id:'workspace-intake-request:page-'+i,classification:'proposed',status:'succeeded',revision:2,requested_at:'2026-11-04T01:00:00Z',updated_at:'2026-11-04T01:00:00Z',candidate}));
 await page.route('**/api/workspace-intake/requests?*',r=>{if(fail)return r.fulfill({status:503,json:{error:'Synthetic history unavailable'}});const cursor=new URL(r.request().url()).searchParams.get('cursor'),offset=cursor?parseInt(cursor,16):0;cursors.push(offset);return r.fulfill({json:{schema_version:1,workflow_id:'workspace-intake',target:candidate.target,custody_request_id:result.request.request_id,revision:1000,pending_request_count:1,updated_at:'2026-11-04T01:00:00Z',next_cursor:offset+25<records.length?(offset+25).toString(16).padStart(64,'0'):null,records:records.slice(offset,offset+25)}});});
 await page.getByRole('dialog',{name:'Repositories',exact:true}).getByRole('button',{name:'Continue onboarding in Registry',exact:true}).click();await page.getByRole('dialog',{name:'Repository onboarding',exact:true}).getByRole('button',{name:'Continue onboarding',exact:true}).click();
 const form=page.getByRole('dialog',{name:'Repository onboarding details',exact:true}),pager=form.getByRole('navigation',{name:'Repository onboarding requests pages',exact:true});
 await expect(pager.getByRole('status')).toHaveText('Showing 1–25 · Page 1');await pager.getByRole('button',{name:'Repository onboarding requests rows per page',exact:true}).click();await page.getByRole('option',{name:'100',exact:true}).click();await expect(pager.getByRole('status')).toHaveText('Showing 1–61 · Page 1');await pager.getByRole('button',{name:'Repository onboarding requests rows per page',exact:true}).click();await page.getByRole('option',{name:'25',exact:true}).click();await expect(pager.getByRole('status')).toHaveText('Showing 1–25 · Page 1');await form.getByRole('textbox',{name:'What is this repository for?',exact:true}).fill('Keep these edited answers while paging.');await expect(form.getByRole('button',{name:'Review onboarding',exact:true})).toBeDisabled();
 await pager.getByRole('button',{name:'Next page',exact:true}).click();await expect(pager.getByRole('status')).toHaveText('Showing 26–50 · Page 2');await pager.getByRole('button',{name:'Next page',exact:true}).click();await expect(pager.getByRole('status')).toHaveText('Showing 51–61 · Page 3');await pager.getByRole('button',{name:'Previous',exact:true}).click();await expect(pager.getByRole('status')).toHaveText('Showing 26–50 · Page 2');
 await expect(form.getByRole('textbox',{name:'What is this repository for?',exact:true})).toHaveValue('Keep these edited answers while paging.');await expect(form.getByRole('button',{name:'Review onboarding',exact:true})).toBeDisabled();
 fail=true;await pager.getByRole('button',{name:'Next page',exact:true}).click();await expect(pager).toHaveCount(0);await expect(form.getByRole('button',{name:'Retry onboarding history',exact:true})).toBeVisible();fail=false;await form.getByRole('button',{name:'Retry onboarding history',exact:true}).click();await expect(pager.getByRole('status')).toHaveText('Showing 1–25 · Page 1');await expect(form.getByRole('textbox',{name:'What is this repository for?',exact:true})).toHaveValue('Keep these edited answers while paging.');expect(cursors).toContain(50);expect(writes).toEqual([]);
});

test('repository setup history pages independently of its pending original and discloses an older recent-only source',async({page})=>{
 const {writes}=await setup(page,{requests:'none'});let legacy=false;const cursors=[];
 const seed={operation:'configure-verification',requestId:'owner-bootstrap:pending-original',ownerRepo:'synthetic-source',state:'existing-controls-inspected',revision:'2026-11-05T09:00:00Z',sourceRevision:null,sourceStartDigest:`sha256:${'a'.repeat(64)}`,sessionId:null,sourceIntentRef:null,nextAction:'owner-bootstrap-existing-checkout-required',draft:null,sourceDelivery:{},existingCheckout:null,cancellation:null};
 const records=Array.from({length:61},(_,i)=>({...seed,requestId:'owner-bootstrap:page-'+i,state:'succeeded',nextAction:'complete'}));
 await page.route('**/api/repository-owner-bootstrap/requests?*',r=>{const offset=Number(new URL(r.request().url()).searchParams.get('cursor')??0);cursors.push(offset);return r.fulfill({json:{mode:'live',projection:{records:records.slice(offset,offset+25),pendingRequest:seed,nextCursor:legacy?null:offset+25<records.length?String(offset+25):null,historyPagingAvailable:!legacy}}});});
 await page.route('**/api/repository-owner-bootstrap/requests/*',r=>r.fulfill({json:{mode:'live',projection:seed}}));
 const openVerification=page.getByRole('dialog',{name:'Repositories',exact:true}).getByRole('button',{name:'Application verification',exact:true});
 await openVerification.click();
 const form=page.getByRole('dialog',{name:'Application verification',exact:true});
 const history=page.getByRole('dialog',{name:'Previous requests',exact:true});
 const pager=history.getByRole('navigation',{name:'Repository setup requests pages',exact:true});
 const openHistory=form.getByRole('button',{name:'Previous requests',exact:true});
 await openHistory.click();
 await expect(pager.getByRole('status')).toHaveText('Showing 1–25 · Page 1');
 const pageSize=pager.getByRole('button',{name:'Repository setup requests rows per page',exact:true});
 await pageSize.click();
 await page.getByRole('option',{name:'100',exact:true}).click();
 await expect(pager.getByRole('status')).toHaveText('Showing 1–61 · Page 1');
 await pageSize.click();
 await page.getByRole('option',{name:'25',exact:true}).click();
 await expect(pager.getByRole('status')).toHaveText('Showing 1–25 · Page 1');
 await pager.getByRole('button',{name:'Next page',exact:true}).click();
 await expect(pager.getByRole('status')).toHaveText('Showing 26–50 · Page 2');
 await pager.getByRole('button',{name:'Next page',exact:true}).click();
 await expect(pager.getByRole('status')).toHaveText('Showing 51–61 · Page 3');
 await pager.getByRole('button',{name:'Previous',exact:true}).click();
 await expect(pager.getByRole('status')).toHaveText('Showing 26–50 · Page 2');
 await history.getByRole('button',{name:'Back to draft',exact:true}).click();
 await openHistory.click();
 await expect(pager.getByRole('status')).toHaveText('Showing 26–50 · Page 2');
 await history.getByRole('button',{name:'Back to draft',exact:true}).click();
 await form.getByRole('button',{name:'Open application verification request',exact:true}).click();
 await form.getByText('Technical details',{exact:true}).click();
 await expect(form.getByText(seed.requestId,{exact:true})).toBeVisible();
 await form.getByRole('button',{name:'Back to Repository',exact:true}).click();
 legacy=true;
 await openVerification.click();
 await openHistory.click();
 await expect(history.getByText('Older request history is unavailable from this source.',{exact:true})).toBeVisible();
 await expect(history.getByRole('listitem')).toHaveCount(25);
 await expect(pager).toHaveCount(0);
 expect(cursors).toContain(50);expect(writes).toEqual([]);
});

test("repository timeline keeps its selection and discards superseded and denied pages",async({page})=>{
 const {result,writes}=await setup(page,{lifecycle:"not-initialized"});
 const cursors=["1".repeat(64),"2".repeat(64)];
 const reads=[];
 let deny=false;
 await page.route("**/api/repositories/custody/requests*",route=>{
  const query=new URL(route.request().url()).searchParams;
  if(query.get("view")!=="requests" || !query.has("provider_repository_id"))return route.fallback();
  const cursor=query.get("cursor");
  reads.push(cursor);
  if(deny || cursor===cursors[1])return route.fulfill({status:deny?403:400,json:{}});
  const offset=cursor===cursors[0]?25:0;
  const records=Array.from({length:25},(_,i)=>{
   const row=structuredClone(result),n=offset+i+1;
   row.request.request_id+="-"+n;
   row.receipt.receipt_id+="-"+n;
   row.receipt.completed_at=new Date(Date.UTC(2026,6,n,2)).toISOString();
   row.receipt_ref.digest=row.receipt.integrity.content_digest="sha256:"+n.toString(16).padStart(64,"0");
   row.receipt_ref.uri="oos://receipts/repository-custody/sample-"+n+".json";
   return row;
  });
  return route.fulfill({json:{schema_version:1,mode:"live",status:"current",records,next_cursor:cursors[offset/25],error:null}});
 });
 await page.getByRole("button",{name:"Review Repository",exact:true}).click();
 await page.getByRole("button",{name:"View History",exact:true}).click();
 const history=page.getByRole("dialog",{name:"Repository History",exact:true});
 const list=history.getByRole("list",{name:"Repository receipt timeline"});
 const events=list.getByRole("listitem");
 const end=()=>list.evaluate(el=>{el.scrollTop=el.scrollHeight});
 await expect(events).toHaveCount(26);
 const selected=events.nth(3).getByRole("button");
 await selected.click();
 await end();
 await expect(events).toHaveCount(51);
 await expect(selected).toHaveAttribute("aria-pressed","true");
 await end();
 await history.getByRole("button",{name:"Refresh history",exact:true}).click();
 await expect(events).toHaveCount(26);
 deny=true;
 await end();
 await expect(history.getByRole("alert")).toContainText("Check your sign-in");
 await expect(events).toHaveCount(0);
 expect(reads).toEqual([null,...cursors,null,cursors[0]]);
 expect(writes).toEqual([]);
});
