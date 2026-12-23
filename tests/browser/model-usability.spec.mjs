import {test,expect} from '../support/filled-surface-layout.mjs';
import { checkProfileDashboardSizing } from '../support/model-profile-dashboard-sizing.mjs';
import {requestProjection,requestSummary as profileRequestSummary} from '../support/model-profile-request-fixture.mjs';
import {execFileSync} from 'node:child_process';
const inputs=JSON.parse(execFileSync(process.execPath,['--experimental-strip-types','--disable-warning=MODULE_TYPELESS_PACKAGE_JSON','--input-type=module','-e',`import {repositoryUiFixture} from './tests/support/repository-ui-fixture.mjs';import {modelRuntimePreviewRegistry} from './src/domain-workspaces/model-operations/read-model/fixtures/model-runtime.fixture.ts';import {projectLiveModelOperationsReadModel} from './src/domain-workspaces/model-operations/live-runtime/model-operations-live-projection.ts';const zero='sha256:'+'0'.repeat(64);process.stdout.write(JSON.stringify({capabilities:(await repositoryUiFixture()).capabilities,registry:modelRuntimePreviewRegistry(),readModel:projectLiveModelOperationsReadModel({sourceProjection:{source:{source_version:'a'.repeat(40)},digest:zero,profiles:[{profile_id:'agent-console-assist-v1',lifecycle:'active',purpose:'agent-console-assist',allowed_callers:['governance-operations-console/agent-console'],selected_environments:['dev-integration'],activation:{activation_allowed:true,reason:'Accepted policy'},security_review_ref:{uri:'review://synthetic',digest:zero}}]}})}));`],{encoding:'utf8'}));
const base=process.env.CONSOLE_TEST_BASE_URL??'http://127.0.0.1:4317';
if(new URL(base).port==='3317')throw Error('Use isolated preview only.');
test.use({actionTimeout:15000});
if (!process.env.CONSOLE_BROWSER_SMOKE) test.use({viewport:{width:1700,height:1000}});test.setTimeout(90000);
const zero='sha256:'+'0'.repeat(64);
function policySnapshot(){return {mode:'live',status:'current',observedAt:new Date().toISOString(),source:{authority:'platform-engineering'},requests:[requestProjection({revision:2,reviewState:'submitted'})],readModel:structuredClone(inputs.readModel)};}
async function open(page,handler){
 const {capabilities}=inputs;let snapshot=policySnapshot();const writes=[];
 await page.route('**/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  if(handler&&await handler(route,{path,req,snapshot,writes}))return;
  if(!['GET','HEAD','OPTIONS'].includes(req.method())){writes.push({path,body:req.postDataJSON()});return route.abort();}
  if(path==='/api/console/capabilities')return route.fulfill({json:capabilities});
  if(path==='/api/model-operations')return route.fulfill({json:snapshot});
  if(path==='/api/model-operations/requests')return route.fulfill({json:{schema_version:1,requests:snapshot.requests.map(profileRequestSummary).sort((a,b)=>a.request_id.localeCompare(b.request_id)),next_cursor:null}});
  if(path.startsWith('/api/model-operations/requests/'))return route.fulfill({json:snapshot.requests.find(row=>row.request_id===decodeURIComponent(path.split('/').at(-1)))});
  if(path==='/api/model-operations/runtime/registry')return route.fulfill({json:inputs.registry});
  if(path==='/api/model-operations/runtime/requests')return route.fulfill({json:{requests:[],next_cursor:null}});
  return route.continue();
 });
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>{const n=document.querySelector('button[title="Open MODEL"]');return n&&Object.keys(n).some(k=>k.startsWith('__reactProps$'));});await page.locator('button[title="Open MODEL"]').click();
 const control=page.getByRole('dialog',{name:'Model Operations',exact:true});await expect(control.locator('tbody tr')).toHaveCount(1);return {control,writes};
}
async function fillRequest(page,control){
 await control.getByRole('button',{name:'Request Profile',exact:true}).click();const form=page.getByRole('dialog',{name:'Request purpose profile',exact:true});
 await form.getByRole('button',{name:'Console AI Capability',exact:true}).click();await page.getByRole('option',{name:'Integration maintainer — explicit references',exact:true}).click();
 for(const[label,value]of [['Profile name','Synthetic profile'],['Request description','Review a synthetic request.'],['Requesting repository','governance-operations-console'],['Registered callers','synthetic=governance-operations-console'],['Admitted context URI','context://synthetic'],['Admitted context digest',zero],['Output schema repo','governance-operations-console'],['Output schema path','contracts/test.json'],['Output schema version','v1'],['Review notes','Keep within permitted context.']])await form.getByRole('textbox',{name:label,exact:true}).fill(value);
 await form.getByRole('textbox',{name:'Why is this needed?',exact:true}).fill('Review this synthetic request only.');return form;
}
for(const width of [1280,1700])test(`policy dashboard and compact routing are readable at ${width}`,async({page})=>{
 await page.setViewportSize({width,height:width===1280?800:1000});const {control,writes}=await open(page);
 await control.getByRole('button',{name:'Open Profile Dashboard',exact:true}).click();const dashboard=page.getByRole('dialog',{name:'Model Profile Dashboard',exact:true});
 await expect(dashboard.getByText('Policy permits use',{exact:true})).toBeVisible();await expect(dashboard.getByText('Profile change evidence',{exact:true})).toBeVisible();await expect(dashboard.getByText('Platform-controlled',{exact:true})).toHaveCount(0);
 const content=dashboard.getByRole('region',{name:'Workflow eligibility and profile evidence'});await expect(content).toBeVisible();expect(await dashboard.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
 const reference=dashboard.getByRole('region',{name:'Profile reference',exact:true});
 await expect(reference.getByRole('table',{name:'Profile reference facts'})).toBeVisible();
 await expect(reference.getByText('platform-model-profile-source://'+'a'.repeat(40),{exact:true})).toBeVisible();
 await expect(reference.locator('details')).toHaveCount(0);
 const actions=reference.locator(':scope > [data-teras-action-row="true"]:last-child');
 await expect(actions.getByRole('button')).toHaveText(['Inspect policy','Inspect activation','Inspect evidence']);
 await dashboard.screenshot({path:test.info().outputPath('dashboard.png')});
 await dashboard.getByRole('button',{name:'View routing',exact:true}).click();await expect(dashboard).toHaveCount(0);
 await control.getByRole('button',{name:'All workflows',exact:true}).click();
 await expect(control.getByRole('columnheader',{name:'Reasoning / thinking',exact:true})).toBeVisible();await expect(control.getByRole('row').filter({has:page.getByRole('cell',{name:'System default',exact:true})})).toContainText('High');
 await control.getByRole('row').filter({has:page.getByRole('cell',{name:'System default',exact:true})}).click();
 await control.screenshot({path:test.info().outputPath('routing-register.png')});await control.getByRole('button',{name:'Review routing',exact:true}).click();const routing=page.getByRole('dialog',{name:'Workflow routing',exact:true});
 await expect(routing.locator('[data-height="content"][data-width="standard"]')).toHaveCount(1);const box=await routing.locator('[data-width="standard"]').boundingBox();expect(box.width).toBeLessThanOrEqual(753);expect(await routing.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
 await routing.screenshot({path:test.info().outputPath('routing-dialog.png')});expect(writes).toEqual([]);
});
test.describe('Model Profile desktop sizing',()=>{
test.use({viewport:{width:2560,height:1440},deviceScaleFactor:1});
test('profile dashboard closes to the selected capability without a second return button',async({page})=>{
 const {control,writes}=await open(page,async(route,{path,snapshot,req})=>{
  if(path!=='/api/model-operations'||req.method()!=='GET')return false;
  const policy=snapshot.readModel.profiles[0].policy;
  const selected=inputs.registry.capabilities[1];
  policy.capabilityId=selected.capability_id;
  policy.profileId=selected.selected_profile_id;
  await route.fulfill({json:snapshot});
  return true;
 });
 await control.getByRole('radio',{name:'Models & routing',exact:true}).click();
 await control.getByRole('button',{name:'Choose permission profile'}).click();
 const chooser=page.getByRole('dialog',{name:'Permission profile selection',exact:true});
 await chooser.getByRole('button',{name:'Console AI Capability'}).click();
 await page.getByRole('option',{name:'Sample Assistant',exact:true}).click();
 const modal=page.locator('[data-teras-modal="model-profile-dashboard"]');
 for(const useEscape of [false,true]){
  await chooser.getByRole('button',{name:'View current profile'}).click();
  await expect(modal).toBeVisible();
  await expect(modal.locator(':scope > header button')).toHaveCount(1);
  await expect(modal.locator(':scope > footer')).toHaveCount(0);
  await expect(modal.getByRole('button',{name:/^Back to/i})).toHaveCount(0);
  if(useEscape){
   await modal.getByRole('button',{name:'View routing'}).click();
   const back=control.locator('[data-teras-modal="model-operations-control"] > footer').getByRole('button',{name:'Back to profile',exact:true});
   await expect(back).toBeInViewport({ratio:1});
   await back.click();
   await expect(modal).toBeVisible();
   await page.keyboard.press('Escape');
  }else await modal.getByRole('button',{name:'Close modal'}).click();
  await expect(chooser).toBeVisible();
  await expect(chooser).toContainText('Sample Assistant');
 }
 expect(writes).toEqual([]);
});
test('workflow refresh scrolls the right column without resizing Model Profile',async({page})=>{
 await page.clock.install();
 let count=1;
 const {control,writes}=await open(page,async(route,{path,snapshot})=>{
  if(path!=='/api/model-operations'||route.request().method()!=='GET')return false;
  const profile=snapshot.readModel.profiles[0],consumer=profile.consumers[0];
  profile.consumers=Array.from({length:count},(_,index)=>({
   ...consumer,callerId:'sample/workflow-'+index,callerWorkflow:'Workflow '+(index+1),
  }));
  profile.policy.allowedCallers=profile.consumers.map(row=>row.callerId);
  await route.fulfill({json:snapshot});
  return true;
 });
 await control.getByRole('button',{name:'Open Profile Dashboard',exact:true}).click();
 const modal=page.locator('[data-teras-modal="model-profile-dashboard"]');
 await expect(modal).toBeVisible();
 await page.evaluate(()=>document.fonts.ready);
 const before=await modal.boundingBox();
 count=15;
 await page.clock.fastForward(16000);
 await expect(modal.getByText('15 listed',{exact:true})).toBeVisible();
 expect(await checkProfileDashboardSizing(page)).toEqual(before);
 expect(writes).toEqual([]);
});
});
test('failed background profile poll fails closed and offers a working retry',async({page})=>{
 await page.clock.install();let fail=false;const {control,writes}=await open(page,async(route,{path})=>{if(path==='/api/model-operations'&&fail){await route.abort();return true;}return false;});
 fail=true;await page.clock.fastForward(16000);await expect(control.getByRole('button',{name:'Retry',exact:true})).toBeVisible();await expect(control.locator('tbody tr')).toHaveCount(0);await expect(control.getByRole('button',{name:'Request Profile',exact:true})).toBeDisabled();
 fail=false;await control.getByRole('button',{name:'Retry',exact:true}).click();await expect(control.locator('tbody tr')).toHaveCount(1);expect(writes).toEqual([]);
});
test('submission cannot close while pending; unknown result recovers the same request without resending',async({page})=>{
 let release;const hold=new Promise(r=>{release=r;});let original;
 const {control,writes}=await open(page,async(route,{path,req,writes})=>{
  if(path==='/api/model-operations'&&req.method()==='POST'){original=req.postDataJSON();writes.push(original);await hold;await route.abort();return true;}
  if(original&&path==='/api/model-operations/requests/'+encodeURIComponent(original.requestId)){await route.fulfill({json:requestProjection({requestId:original.requestId,revision:2,reviewState:'submitted'})});return true;}
  return false;
 });
 try{const form=await fillRequest(page,control);await form.getByRole('button',{name:'Submit Request',exact:true}).click();await expect(form.getByText('Recording profile request…',{exact:true})).toBeVisible();
 await expect(form.getByRole('button',{name:'Back to Purpose profiles',exact:true})).toBeDisabled();await page.keyboard.press('Escape');await expect(form).toBeVisible();expect(writes.length).toBe(1);release();
 await expect(form.getByText('Result not confirmed',{exact:true})).toBeVisible();await expect(form.getByRole('button',{name:'Submit Request',exact:true})).toBeDisabled();await form.getByRole('button',{name:'Check original request',exact:true}).click();const history=page.getByRole('dialog',{name:'Manage Requests',exact:true});await expect(history.getByText(original.requestId,{exact:true})).toHaveCount(1);expect(writes.length).toBe(1);
 }finally{release();}
});
test('successful submission remains successful when its separate register refresh fails',async({page})=>{
 let submitted=false;const {control,writes}=await open(page,async(route,{path,req,writes})=>{
 if(path==='/api/model-operations'&&req.method()==='POST'){const draft=req.postDataJSON();writes.push(draft);submitted=true;await route.fulfill({json:requestProjection({requestId:draft.requestId,revision:2,reviewState:'submitted'})});return true;}
 if(path==='/api/model-operations'&&submitted){await route.abort();return true;}return false;});
 const form=await fillRequest(page,control);await form.getByRole('button',{name:'Submit Request',exact:true}).click();await expect(page.getByRole('dialog',{name:'Request submitted',exact:true})).toBeVisible();
 const result = page.getByRole('dialog',{name:'Request submitted',exact:true});
 await expect(result.getByRole('button',{name:'Back to Purpose profiles',exact:true})).toBeFocused();
 await expect(result.getByText('Console test',{exact:true})).toBeVisible();
 await expect(form.getByText('Result not confirmed',{exact:true})).toHaveCount(0);expect(writes.length).toBe(1);
});
test('compact routing keeps four fallbacks reachable and preserves the unsaved-draft guard',async({page})=>{
 await page.setViewportSize({width:1280,height:800});const {control,writes}=await open(page);await control.getByRole('radio',{name:'Models & routing',exact:true}).click();await control.getByRole('button',{name:'Review routing',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Workflow routing',exact:true});for(let i=0;i<3;i++)await dialog.getByRole('button',{name:'Add fallback',exact:true}).click();
 await expect(dialog.getByRole('button',{name:'Remove fallback',exact:true})).toHaveCount(4);await expect(dialog.getByRole('button',{name:'Add fallback',exact:true})).toBeDisabled();await dialog.getByRole('button',{name:'Save routing',exact:true}).scrollIntoViewIfNeeded();await expect(dialog.getByRole('button',{name:'Save routing',exact:true})).toBeDisabled();
 const scrollbar=await dialog.getByRole('button',{name:'Save routing',exact:true}).evaluate(button=>{let node=button.parentElement;while(node){const style=getComputedStyle(node);if(style.overflowY==='auto'&&node.scrollHeight>node.clientHeight+1)return {width:style.scrollbarWidth,color:style.scrollbarColor};node=node.parentElement;}return null;});
 expect(scrollbar).not.toBeNull();expect(scrollbar.width).toBe('thin');expect(scrollbar.color).not.toBe('auto');
 await dialog.screenshot({path:test.info().outputPath('routing-scrollbar.png')});
 await dialog.getByRole('button',{name:'Back to Models & routing',exact:true}).click();const guard=page.getByRole('alertdialog',{name:'Discard unsaved changes?',exact:true});await expect(guard).toBeVisible();await guard.getByRole('button',{name:'Keep editing',exact:true}).click();await expect(dialog.getByRole('button',{name:'Remove fallback',exact:true})).toHaveCount(4);
 await dialog.getByRole('button',{name:'Back to Models & routing',exact:true}).click();await guard.getByRole('button',{name:'Discard draft',exact:true}).click();await expect(dialog).toHaveCount(0);expect(writes).toEqual([]);
});
test('API connection continuation selects its exact source connection in model registrations',async({page})=>{
 const id='api-'+'a'.repeat(32),maturity={experimental:true,qualification:'real-account-verification-pending'};
 const registry=structuredClone(inputs.registry);registry.backends.push({backend_id:id,provider:'claude-api',allowed_tasks:registry.tasks,registered:false,account_login_supported:false,availability:'not-probed',catalogue_supported:true,verification_max_tokens:4096,...maturity});
 const presets=[['claude-api','Claude API','https://api.anthropic.com'],['deepseek-api','DeepSeek API','https://api.deepseek.com'],['glm-api','GLM · Z.AI Standard API','https://api.z.ai']].map(([provider,label,endpoint_origin])=>({provider,label,endpoint_origin,catalogue_supported:provider!=='glm-api',...maturity}));
 const {control,writes}=await open(page,async(route,{path})=>{
 if(path==='/api/model-operations/runtime/registry'){await route.fulfill({json:registry});return true;}
 if(path==='/api/model-operations/runtime/connections'){await route.fulfill({json:{revision:1,presets,connections:[{connection_id:id,provider:'claude-api',name:'Synthetic connected provider',state:'active',credential_generation:zero,credential_present:true,pending_operation:null,updated_at:'2026-11-06T00:00:00Z',...maturity}]}});return true;}return false;});
 await control.getByRole('radio',{name:'Models & routing',exact:true}).click();await control.getByRole('button',{name:'Models & connections',exact:true}).click();
 await page.getByRole('dialog',{name:'Model registrations',exact:true}).getByRole('button',{name:'Add / manage API connections',exact:true}).click();const dialog=page.getByRole('dialog',{name:'API connections',exact:true});await dialog.getByRole('button',{name:'Named connection',exact:true}).click();await page.getByRole('option',{name:/Synthetic connected provider/}).click();await dialog.getByRole('button',{name:'Continue to model registration',exact:true}).click();
 const registration=page.getByRole('dialog',{name:'Model registrations',exact:true});await expect(registration.getByRole('button',{name:'Provider connection',exact:true})).toContainText('Synthetic connected provider');await expect(registration.getByRole('button',{name:'Register connection',exact:true})).toBeEnabled();await expect(registration).toContainText('Experimental');expect(writes).toEqual([]);
});
test('recorded policy references fill explicitly while keeping new purpose choices',async({page})=>{
 const {control,writes}=await open(page);await control.getByRole('button',{name:'Request Profile',exact:true}).click();const form=page.getByRole('dialog',{name:'Request purpose profile',exact:true});await form.getByRole('textbox',{name:'Profile name',exact:true}).fill('New purpose kept');
 await form.getByRole('button',{name:'Console AI Capability',exact:true}).click();await page.getByRole('option',{name:'Integration maintainer — explicit references',exact:true}).click();await form.getByRole('button',{name:'Recorded policy references',exact:true}).click();await page.getByRole('option',{name:/Console test/}).click();await expect(form.getByRole('textbox',{name:'Admitted context URI',exact:true})).toHaveValue('');await form.getByRole('button',{name:'Fill policy references',exact:true}).click();await expect(form.getByRole('textbox',{name:'Admitted context URI',exact:true})).toHaveValue('https://context.local/test');await expect(form.getByRole('textbox',{name:'Profile name',exact:true})).toHaveValue('New purpose kept');await expect(form.getByRole('textbox',{name:'Request description',exact:true})).toHaveValue('');expect(writes).toEqual([]);
});

test('register recovery keeps routing rows and moves Retry to the body for a search without rows',async({page})=>{
  await page.clock.install();
  let failed=false;
  const {control,writes}=await open(page,async(route,{path})=>{
    if(path==='/api/model-operations/runtime/registry' && failed){
      await route.fulfill({status:503,json:{error:'Unavailable'}});return true;
    }
    return false;
  });
  await control.getByRole('radio',{name:'Models & routing',exact:true}).click();
  const rows=control.getByRole('table',{name:'AI workflow routing'});
  const pages=control.getByRole('navigation',{name:'Workflow routing pages'});
  const body=control.locator('[data-teras-register-body]');
  await expect(rows).toBeVisible();
  failed=true;
  await page.clock.fastForward(16000);
  await expect(rows).toBeVisible();
  await expect(pages.getByRole('button',{name:'Retry',exact:true})).toBeVisible();
  await expect(control.getByText('The model service did not return the current configuration.',{exact:true})).toHaveCount(1);
  const search=control.getByLabel('Search workflows',{exact:true});
  await search.fill('nonexistent search');
  await expect(pages).toHaveCount(0);
  const retry=body.getByRole('button',{name:'Retry',exact:true});
  await expect(retry).toBeVisible();
  failed=false;
  await retry.click();
  await expect(body.getByText('No workflows match these filters.',{exact:true})).toBeVisible();
  await search.clear();
  await expect(rows).toBeVisible();
  expect(writes).toEqual([]);
});

test('Ollama inspection retries the catalogue alone and distinguishes no models from a failed read', async ({page})=>{
 let reads=0,profiles=0;
 const {control,writes}=await open(page,async(route,{path,req})=>{
  if(path==='/api/model-operations') profiles++;
  if(path!=='/api/model-operations/runtime/catalogue')return false;
  expect(req.method()).toBe('GET');
  expect(new URL(req.url()).searchParams.get('backend_id')).toBe('sample-local');
  reads++;
  await route.fulfill(reads===1?{status:503,json:{error:'unavailable'}}:{json:{backend_id:'sample-local',models:[]}});
  return true;
 });
 await control.getByRole('radio',{name:'Models & routing'}).click();
 await control.getByRole('button',{name:'Models & connections'}).click();
 const models=page.getByRole('dialog',{name:'Model registrations'});
 await models.getByRole('button',{name:'Provider connection',exact:true}).click();
 await page.getByRole('option',{name:'Ollama',exact:true}).click();
 const before=profiles;
 await models.getByRole('button',{name:'Inspect runtime',exact:true}).click();
 const runtime=page.getByRole('dialog',{name:'Local model runtime'});
 await expect(runtime.getByText('Local runtime unavailable',{exact:true})).toBeVisible();
 await expect(runtime.getByText('No local models were reported.')).toHaveCount(0);
 await runtime.getByRole('button',{name:'Retry runtime inventory'}).click();
 await expect(runtime.getByText('No local models were reported.')).toBeVisible();
 expect(reads).toBe(2);
 expect(profiles).toBe(before);
 expect(writes).toEqual([]);
});

test("a denied routing refresh hides the operation and discards an outstanding detail reply", async ({ page }) => {
  await page.clock.install();
  const id = "operation:denial-check";
  const summary = { request_id: id, state: "retryable", action: "backend.register", target: "private-backend",
    updated_at: "2026-01-01T01:00:00Z" };
  const detail = { schema_version: 1, workflow_id: "model-operations", request_id: id, revision: 2,
    request: { schema_version: 1, request_id: id, idempotency_key: id, expected_configuration_revision: 0,
      action: summary.action, input: { backend_id: summary.target } },
    state: summary.state, owner_command_id: "command:sample", attempt: 1,
    owner_receipt: null, applied_configuration: null, account_login: null, failure: null, next_action: "retry-or-cancel",
    history: [{ sequence: 1, type: "owner-unavailable", state: summary.state, occurred_at: summary.updated_at }] };
  let denied = false, reads = 0, release;
  const held = new Promise(resolve => { release = resolve; });
  const { control, writes } = await open(page, async (route, { path, req }) => {
    if (req.method() !== "GET") return false;
    if (path === "/api/model-operations/runtime/registry" && denied) {
      await route.fulfill({ status: 403, json: { error: "Session no longer authorized" } });
    } else if (path === "/api/model-operations/runtime/requests") {
      await route.fulfill({ json: { requests: [summary], next_cursor: null } });
    } else if (decodeURIComponent(path) === "/api/model-operations/runtime/requests/" + id) {
      if (++reads === 2) await held;
      await route.fulfill({ json: detail });
    } else return false;
    return true;
  });
  await control.getByRole("radio", { name: "Models & routing" }).click();
  await control.getByRole("button", { name: "Operation history" }).click();
  const history = page.getByRole("dialog", { name: "Model operation history" });
  await history.getByText(summary.target, { exact: true }).click();
  await expect(history.getByText("Current operation", { exact: true })).toBeVisible();
  await history.getByRole("button", { name: "Check original request" }).click();
  await expect.poll(() => reads).toBe(2);
  denied = true;
  await page.clock.fastForward(16_000);
  const retry = control.getByRole("button", { name: "Check access again" });
  await expect(retry).toBeVisible();
  await expect(history).toHaveCount(0);
  const completed = page.waitForResponse(r => decodeURIComponent(r.url()).endsWith("/requests/" + id));
  release();
  await (await completed).finished();
  denied = false;
  await retry.click();
  await expect(history.getByRole("button", { name: "Check original request" })).toBeVisible();
  await expect(history.getByText("Current operation", { exact: true })).toHaveCount(0);
  await history.getByRole("button", { name: "Check original request" }).click();
  await expect(history.getByText("Current operation", { exact: true })).toBeVisible();
  expect(reads).toBe(3);
  expect(writes).toEqual([]);
});

test("a denied registration catalogue keeps the selected backend and retries only discovery", async ({ page }) => {
  let reads = 0, registry = 0;
  const { control, writes } = await open(page, async (route, { path, req }) => {
    if (path === "/api/model-operations/runtime/registry") registry++;
    if (path !== "/api/model-operations/runtime/catalogue") return false;
    expect(req.method()).toBe("GET");
    expect(new URL(req.url()).searchParams.get("backend_id")).toBe("sample-local");
    await route.fulfill(++reads === 1 ? { status: 403, json: { error: "Unavailable" } }
      : { json: { backend_id: "sample-local", models: [] } });
    return true;
  });
  await control.getByRole("radio", { name: "Models & routing" }).click();
  await control.getByRole("button", { name: "Models & connections" }).click();
  const models = page.getByRole("dialog", { name: "Model registrations" });
  await models.getByRole("button", { name: "Provider connection" }).click();
  await page.getByRole("option", { name: "Ollama", exact: true }).click();
  await models.getByRole("button", { name: "Register model", exact: true }).click();
  const register = page.getByRole("dialog", { name: "Register model", exact: true });
  const before = registry;
  await register.getByRole("button", { name: "Discover models" }).click();
  await expect(register.getByRole("alert")).toContainText("Access denied");
  await expect(register.getByText(/No eligible unregistered models/)).toHaveCount(0);
  await register.getByRole("button", { name: "Check access again" }).press("Enter");
  await expect(register.getByText(/No eligible unregistered models/)).toBeVisible();
  expect([reads, registry]).toEqual([2, before]);
  expect(writes).toEqual([]);
});

test("version comparison drops the saved snapshot when routing access is lost", async ({ page }) => {
  await page.clock.install();
  let denied = false, reads = 0;
  const { control, writes } = await open(page, async (route, { path }) => {
    if (path === "/api/model-operations/runtime/registry" && denied) {
      await route.fulfill({ status: 403, json: { error: "Denied" } });
      return true;
    }
    if (path !== "/api/model-operations/runtime/configuration/0") return false;
    reads++;
    const current = inputs.registry.configuration;
    const earlier = structuredClone({ ...current, ...current.history[0] });
    earlier.configuration.default.primary.effort = "medium";
    await route.fulfill({ json: earlier });
    return true;
  });
  const restore = page.getByRole("button", { name: "Restore configuration", exact: true });
  const compare = async () => {
    await control.getByRole("button", { name: "Versions", exact: true }).click();
    const versions = page.getByRole("dialog", { name: "Configuration versions" });
    await versions.getByRole("button", { name: "Previous version" }).click();
    await page.getByRole("option", { name: "Version 0" }).click();
    await versions.getByRole("button", { name: "Compare versions" }).click();
    await expect(restore).toBeEnabled();
  };
  await control.getByRole("radio", { name: "Models & routing" }).click();
  await compare();
  denied = true;
  await page.clock.fastForward(16_000);
  const check = control.getByRole("button", { name: "Check access again" });
  await expect(check).toBeVisible();
  await expect(restore).toHaveCount(0);
  denied = false;
  await check.press("Enter");
  await expect(control.getByRole("button", { name: "Versions", exact: true })).toBeVisible();
  await expect(restore).toHaveCount(0);
  expect(reads).toBe(1);
  await compare();
  expect(reads).toBe(2);
  expect(writes).toEqual([]);
});

test('routing and registration expire the same evidence without a new read or write', {tag:'@smoke'}, async ({page}) => {
  const now = Date.parse('2026-12-21T04:00:00Z');
  await page.clock.install({time: now - 60000});
  const registry = structuredClone(inputs.registry);
  const { revision, digest, configuration } = registry.configuration;
  const route = configuration.default;
  const cloud = route.primary;
  const local = route.fallbacks[0];
  route.primary = local;
  route.fallbacks = [cloud];
  const at = delta => new Date(now + delta).toISOString();
  registry.health = {
    configuration_revision: revision, configuration_digest: digest,
    checked_at: at(-4000), expires_at: at(10000),
    backends: [{backend_id:'sample-cloud', state:'available', code:'connection-verified'},
      {backend_id:'sample-local', state:'available', code:'metadata-available'}],
    models: [
      {model_id: cloud.model_id, state: 'available', code: 'recent-model-success',
        observed_runtime_version: 'Sample runtime', observed_model_digest: null,
        last_success: {kind: 'verification', at: at(-895000), reference: zero}},
      {model_id: local.model_id, state:'available', code:'metadata-matched',
        observed_runtime_version: 'Sample runtime', observed_model_digest:null, last_success:null},
    ],
  };
  let reads = 0;
  const {control,writes} = await open(page, async (route,{path,req}) => {
    if (path !== '/api/model-operations/runtime/registry' || req.method() !== 'GET') return false;
    reads++;
    await route.fulfill({json: registry});
    return true;
  });
  await page.clock.pauseAt(now);
  await control.getByRole('radio',{name:'Models & routing'}).click();
  const selected = control.locator('[data-teras-selected-panel="compact"]').filter({hasText:'Selected routing'});
  const value = text => selected.getByText(text,{exact:true}).locator('..').locator('strong');
  const count = value('Fallbacks with recent success');
  await expect(count).toHaveText('1');
  await expect(value('Primary health')).toHaveText('Verification needed');
  const initialReads = reads;
  await page.clock.fastForward(5001);
  await expect(count).toHaveText('0');
  await expect(value('Saved fallbacks')).toHaveText('1');
  await control.getByRole('button',{name:'Models & connections'}).click();
  const dialog = page.getByRole('dialog',{name:'Model registrations',exact:true});
  const details = dialog.locator('[data-model-registration-selection]');
  const models = dialog.getByRole('table',{name:'Registered models'});
  await expect(dialog.getByText('Connection verified',{exact:true})).toBeVisible();
  await expect(models).toContainText('Verification needed');
  await expect(details).toContainText('Verification needed');
  await expect(details).toContainText('Verification · stale');
  await page.clock.fastForward(5000);
  await expect(details).toContainText('Health unknown');
  await expect(models).toContainText('Health unknown');
  await expect(dialog.getByText('Connection verified',{exact:true})).toHaveCount(0);
  await dialog.getByRole('button',{name:'Back to Models & routing',exact:true}).click();
  await expect(count).toHaveText('Unknown');
  await expect(value('Saved fallbacks')).toHaveText('1');
  expect(reads).toBe(initialReads);
  expect(writes).toEqual([]);
});

test("policy rollback confirmation identifies the approved request and cancels without a write", async({page})=>{
  const record=requestProjection({revision:6,reviewState:"approved",fulfillmentState:"applied"});
  const id=record.request_id;
  const {control,writes}=await open(page,async(route,{path,req,snapshot})=>{
    if(req.method()!=="GET")return false;
    if(path==="/api/model-operations")snapshot.requests=[record];
    if(!path.endsWith("/lifecycle"))return false;
    const security={request_id:id,revision:record.revision,prepared:true,authorized:false,required:false,acceptance:null};
    const operation={request_id:id,operation_digest:zero,state:"verified",runtime_state:"active",source_applied:true,
      next_action:"complete",rollback_available:true,
      history:[
        {state:"source-applied",recorded_at:"2026-10-08T17:00:00Z",detail:"The reviewed policy was applied."},
        {state:"verified",recorded_at:"2026-10-08T17:01:00Z",detail:"The running policy was verified."}
      ],review:{head:"a".repeat(40),number:1,url:"https://github.com/mfshaf7/platform-engineering/pull/1"}};
    await route.fulfill({json:new URL(req.url()).searchParams.has("view")?security:operation});
    return true;
  });
  await control.getByRole("button",{name:"Manage Requests",exact:true}).click();
  const history=page.getByRole("dialog",{name:"Manage Requests",exact:true});
  await history.getByRole("row").filter({hasText:"Console test"}).getByRole("button",{name:"Inspect",exact:true}).click();
  await expect(history.getByRole("heading",{name:"Review request",exact:true})).toHaveCount(0);
  await expect(history.getByRole("button",{name:"Roll back this policy change"})).toHaveCount(0);
  await history.getByRole("button",{name:"View implementation",exact:true}).click();
  const implementation=page.getByRole("dialog",{name:"Profile implementation",exact:true});
  const rollback=implementation.getByRole("button",{name:"Roll back this policy change",exact:true});
  await expect(implementation.getByRole("button",{name:"Verify implementation",exact:true})).toBeVisible();
  await expect(implementation.getByText("The running policy was verified.",{exact:true})).toBeVisible();
  await rollback.click();
  const dialog=page.getByRole("dialog",{name:"Roll back this policy change?",exact:true});
  await expect(dialog).toContainText("Console test");
  await expect(dialog).toContainText(id);
  await expect(dialog.getByRole("button",{name:"Roll back policy"})).toBeEnabled();
  await page.screenshot({path:test.info().outputPath("rollback.png")});
  await dialog.getByRole("button",{name:"Cancel"}).press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(rollback).toBeEnabled();
  await implementation.getByRole("button",{name:"Back to request",exact:true}).click();
  await expect(history.getByRole("button",{name:"View implementation"})).toBeVisible();
  expect(writes).toEqual([]);
});

test("retryable operation cancellation requires a second action on the reviewed revision", async ({ page }) => {
  const id = "operation:cancel-check";
  const summary = { request_id: id, state: "retryable", action: "backend.register", target: "private-backend",
    updated_at: "2026-01-01T01:00:00Z" };
  const detail = { schema_version: 1, workflow_id: "model-operations", request_id: id, revision: 2,
    request: { schema_version: 1, request_id: id, idempotency_key: id, expected_configuration_revision: 0,
      action: summary.action, input: { backend_id: summary.target } },
    state: summary.state, owner_command_id: "command:sample", attempt: 1,
    owner_receipt: null, applied_configuration: null, account_login: null, failure: null, next_action: "retry-or-cancel",
    history: [{ sequence: 1, type: "owner-unavailable", state: summary.state, occurred_at: summary.updated_at }] };
  const endpoint = "/api/model-operations/runtime/requests";
  const { control, writes } = await open(page, async (route, { path, req, writes }) => {
    if (path === endpoint) {
      await route.fulfill({ json: { requests: [summary], next_cursor: null } });
    } else if (decodeURIComponent(path) === endpoint + "/" + id) {
      await route.fulfill({ json: detail });
    } else if (decodeURIComponent(path) === endpoint + "/" + id + "/controls" && req.method() === "POST") {
      writes.push(req.postDataJSON());
      await route.fulfill({ json: { ...detail, state: "cancelled", revision: 3, next_action: "complete",
        history: [...detail.history, { sequence: 2, type: "cancelled", state: "cancelled", occurred_at: "2026-01-01T01:02:00Z" }] } });
    } else return false;
    return true;
  });
  await control.getByRole("radio", { name: "Models & routing" }).click();
  await control.getByRole("button", { name: "Operation history" }).click();
  const history = page.getByRole("dialog", { name: "Model operation history" });
  await history.getByText(summary.target, { exact: true }).click();
  const cancel = history.getByRole("button", { name: "Cancel operation", exact: true });
  const question = page.getByRole("alertdialog", { name: "Cancel this operation?" });
  const keep = question.getByRole("button", { name: "Keep operation" });
  await cancel.click();
  await expect(keep).toBeFocused();
  await expect(question).toContainText(summary.target);
  await page.keyboard.press("Escape");
  await expect(question).toBeHidden();
  await cancel.click();
  await keep.click();
  expect(writes).toEqual([]);
  await cancel.click();
  await question.getByRole("button", { name: "Cancel operation", exact: true }).click();
  await expect(question).toBeHidden();
  await expect(cancel).toBeHidden();
  expect(writes).toEqual([expect.objectContaining({ action: "cancel", expected_revision: detail.revision })]);
});
