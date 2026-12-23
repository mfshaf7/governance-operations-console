import{test,expect}from'../support/filled-surface-layout.mjs';
import{execFileSync}from'node:child_process';
import{requestProjection,requestSummary as profileRequestSummary}from'../support/model-profile-request-fixture.mjs';
const base=process.env.CONSOLE_TEST_BASE_URL??'http://127.0.0.1:4317';if(new URL(base).port==='3317')throw Error('Use isolated preview.');test.use({actionTimeout:15000});
if (!process.env.CONSOLE_BROWSER_SMOKE) test.use({viewport:{width:1700,height:1000}});test.setTimeout(90000);
const fixture=JSON.parse(execFileSync(process.execPath,['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON','--experimental-strip-types','--input-type=module','-e',`import{repositoryUiFixture}from'./tests/support/repository-ui-fixture.mjs';import{modelRuntimePreviewRegistry}from'./src/domain-workspaces/model-operations/read-model/fixtures/model-runtime.fixture.ts';import{modelConnectionsPreview,modelProfileRequestsPreview}from'./src/domain-workspaces/model-operations/read-model/fixtures/model-review-preview.fixture.ts';import{projectLiveModelOperationsReadModel}from'./src/domain-workspaces/model-operations/live-runtime/model-operations-live-projection.ts';const digest='sha256:'+'0'.repeat(64);process.stdout.write(JSON.stringify({capabilities:(await repositoryUiFixture()).capabilities,registry:modelRuntimePreviewRegistry(),connections:modelConnectionsPreview(),profileRequests:modelProfileRequestsPreview(),readModel:projectLiveModelOperationsReadModel({sourceProjection:{source:{source_version:'a'.repeat(40)},digest,profiles:[{profile_id:'sample-assistant-v1',lifecycle:'active',purpose:'planning',allowed_callers:['sample-project/planning'],selected_environments:['dev-integration'],activation:{activation_allowed:true,reason:'Sample policy'},security_review_ref:{uri:'review://sample',digest}}]}})}));`],{encoding:'utf8'}));
async function open(page){await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>{const n=document.querySelector('button[title="Open MODEL"]');return n&&Object.keys(n).some(k=>k.startsWith('__reactProps$'));});await page.locator('button[title="Open MODEL"]').click();return page.getByRole('dialog',{name:'Model Operations',exact:true});}
function liveSnapshot(){return{mode:'live',status:'current',observedAt:new Date().toISOString(),requests:[],source:{authority:'platform-engineering'},readModel:fixture.readModel};}
test('101-request history pages lazily, selected evidence loads once, and a failed history read leaves profiles usable',async({page})=>{
 const records=Array.from({length:101},(_,i)=>{const r=requestProjection({requestId:'model-profile-request:page-'+String(i).padStart(3,'0'),revision:3,reviewState:'under-review'});r.request.profile_intent.display_name='History request '+i;r.next_action='record-review-decision';return r;});let lists=0,details=0,failed=false;const cursors=[];
 await page.route('**/api/**',route=>{const req=route.request(),url=new URL(req.url()),path=url.pathname;if(!['GET','HEAD','OPTIONS'].includes(req.method()))throw Error('Read-only scenario');if(path==='/api/console/capabilities')return route.fulfill({json:fixture.capabilities});if(path==='/api/model-operations')return route.fulfill({json:liveSnapshot()});if(path==='/api/model-operations/requests'){lists++;if(failed)return route.fulfill({status:503,json:{error:'History read failed'}});const cursor=url.searchParams.get('cursor');cursors.push(cursor);const remaining=records.filter(r=>!cursor||r.request_id>cursor),rows=remaining.slice(0,25);return route.fulfill({json:{schema_version:1,requests:rows.map(profileRequestSummary),next_cursor:remaining.length>25?rows.at(-1).request_id:null}});}if(path.startsWith('/api/model-operations/requests/')&&!path.endsWith('/lifecycle')){details++;return route.fulfill({json:records.find(r=>r.request_id===decodeURIComponent(path.split('/').at(-1)))});}return route.continue();});
 const control=await open(page);await expect(control.locator('tbody tr')).toHaveCount(1);expect(lists).toBe(0);await control.getByRole('button',{name:'Manage Requests',exact:true}).click();const history=page.getByRole('dialog',{name:'Manage Requests',exact:true});await expect(history.getByRole('navigation',{name:'Profile requests pages',exact:true}).getByRole('status')).toContainText('Showing');expect(details).toBe(0);
 for(let i=0;i<4;i++){await history.getByRole('button',{name:'Next',exact:true}).click();await expect.poll(()=>lists).toBe(i+2);}await expect(history.getByRole('navigation',{name:'Profile requests pages',exact:true}).getByRole('status')).toHaveText('Showing 101–101 · Page 5');await history.getByRole('row').filter({hasText:'History request 100'}).getByRole('button',{name:'Inspect',exact:true}).click();await expect(history.getByRole('heading',{name:'History request 100',exact:true})).toBeVisible();expect(details).toBe(1);
 failed=true;await history.getByRole('button',{name:'Previous',exact:true}).click();await expect(history.getByRole('alert').filter({hasText:'Request history could not be loaded'})).toBeVisible();await expect(history.getByRole('heading',{name:'History request 100',exact:true})).toBeVisible();failed=false;await history.getByRole('button',{name:'Retry',exact:true}).click();await expect(history.getByRole('navigation',{name:'Profile requests pages',exact:true}).getByRole('status')).toContainText('Showing');await history.getByRole('button',{name:'Back to Purpose profiles',exact:true}).click();await expect(control.locator('tbody tr')).toHaveCount(1);await expect(control.getByRole('button',{name:'Request Profile',exact:true})).toBeEnabled();expect(cursors.length).toBe(6);expect(details).toBe(1);
});
test('record changes and reference lookup protect an unsaved review until explicit discard',async({page})=>{
 await page.route('**/api/**',route=>{const req=route.request(),path=new URL(req.url()).pathname;if(!['GET','HEAD','OPTIONS'].includes(req.method()))throw Error('Preview must not write');if(path==='/api/console/capabilities')return route.fulfill({json:fixture.capabilities});if(path==='/api/model-operations')return route.fulfill({json:liveSnapshot()});if(path==='/api/model-operations/requests')return route.fulfill({json:{schema_version:1,requests:fixture.profileRequests.map(profileRequestSummary),next_cursor:null}});if(path.startsWith('/api/model-operations/requests/'))return route.fulfill({json:fixture.profileRequests.find(row=>row.request_id===decodeURIComponent(path.split('/').at(-1)))});return route.fulfill({status:503,json:{error:'Unrelated synthetic owner unavailable'}});});const control=await open(page);await control.getByRole('button',{name:'Manage Requests',exact:true}).click();const history=page.getByRole('dialog',{name:'Manage Requests',exact:true});await history.getByRole('row').filter({hasText:'Sample profile review'}).getByRole('button',{name:'Inspect',exact:true}).click();await history.getByRole('button',{name:'Review action',exact:true}).click();await page.getByRole('option',{name:'Request changes',exact:true}).click();await history.getByRole('textbox',{name:'Review reason',exact:true}).fill('Keep this unsaved reason');await history.getByRole('textbox',{name:'Required change 1',exact:true}).fill('Preserve the requested change');await history.getByRole('button',{name:'Profile requests rows per page',exact:true}).click();await page.getByRole('option',{name:'50',exact:true}).click();await expect(history.getByRole('textbox',{name:'Review reason',exact:true})).toHaveValue('Keep this unsaved reason');await history.getByRole('row').filter({hasText:/Sample revised profile/}).getByRole('button',{name:'Inspect',exact:true}).click();let guard=page.getByRole('alertdialog',{name:'Discard this review draft?',exact:true});await guard.getByRole('button',{name:'Keep editing',exact:true}).click();await expect(history.getByRole('textbox',{name:'Review reason',exact:true})).toHaveValue('Keep this unsaved reason');await expect(history.getByRole('textbox',{name:'Required change 1',exact:true})).toHaveValue('Preserve the requested change');await history.getByRole('button',{name:'Find by reference',exact:true}).click();await history.getByRole('textbox',{name:'Original request reference',exact:true}).fill('model-profile-request:design-sample-2');await expect(history.getByRole('textbox',{name:'Review reason',exact:true})).toHaveValue('Keep this unsaved reason');await history.getByRole('button',{name:'Read original request',exact:true}).click();guard=page.getByRole('alertdialog',{name:'Discard this review draft?',exact:true});await guard.getByRole('button',{name:'Discard draft',exact:true}).click();await expect(history.getByRole('heading',{name:'Sample revised profile',exact:true})).toBeVisible();await expect(history.getByRole('textbox',{name:'Review reason',exact:true})).toHaveCount(0);
});
for(const action of['create','credentials'])test(`confirmed connection ${action} stays confirmed when current state and model register refresh fail`,async({page})=>{
 let confirmed=false,commands=0;const digest='sha256:'+'a'.repeat(64);await page.route('**/api/**',route=>{const req=route.request(),path=new URL(req.url()).pathname;if(path==='/api/console/capabilities')return route.fulfill({json:fixture.capabilities});if(path==='/api/model-operations')return route.fulfill({json:liveSnapshot()});if(path==='/api/model-operations/runtime/registry')return confirmed?route.fulfill({status:503,json:{error:'Register unavailable'}}):route.fulfill({json:fixture.registry});if(path==='/api/model-operations/runtime/requests')return route.fulfill({json:{requests:[],next_cursor:null}});if(path==='/api/model-operations/runtime/connections')return confirmed?route.fulfill({status:503,json:{error:'Current read failed'}}):route.fulfill({json:fixture.connections});if(path==='/api/model-operations/runtime/connections/'+(action==='create'?'commands':'credentials')){commands++;confirmed=true;const body=req.postDataJSON();return route.fulfill({json:{command_id:body.command_id,command_digest:digest,actor:'operator:workspace-owner',action:action==='create'?body.action:'connection.credentials',connection_id:action==='create'?'api-'+'b'.repeat(32):body.connection_id,previous_revision:1,revision:2,state_digest:digest,receipt_digest:digest}});}if(!['GET','HEAD','OPTIONS'].includes(req.method()))throw Error('Unexpected command');return route.continue();});const control=await open(page);await control.getByRole('radio',{name:'Models & routing',exact:true}).click();await control.getByRole('button',{name:'Models & connections',exact:true}).click();
 await page.getByRole('dialog',{name:'Model registrations',exact:true}).getByRole('button',{name:'Add / manage API connections',exact:true}).click();const form=page.getByRole('dialog',{name:'API connections',exact:true});if(action==='create'){await form.getByRole('textbox',{name:'Connection name',exact:true}).fill('Confirmed metadata change');await form.getByRole('button',{name:'Create named connection',exact:true}).click();}else{await form.getByRole('button',{name:'Named connection',exact:true}).click();await page.getByRole('option',{name:/Sample API connection/}).click();await form.getByRole('textbox',{name:'Replacement API key',exact:true}).fill('synthetic-key-for-test');await form.getByRole('button',{name:'Replace stored key',exact:true}).click();}await expect(form.getByText('Source confirmed · revision 2',{exact:true})).toBeVisible();await expect(form.getByRole('heading',{name:'Change saved',exact:true})).toBeVisible();await expect(form.getByRole('button',{name:'Retry connections',exact:true})).toBeEnabled();await expect(form.getByRole('button',{name:'Retry model register',exact:true})).toBeEnabled();await expect(form.getByText(/Connection completion is unconfirmed/)).toHaveCount(0);expect(commands).toBe(1);
});

test('initial purpose-profile loading does not announce a blocked or unavailable source',async({page})=>{
 let release;const gate=new Promise(resolve=>{release=resolve;});
 await page.route('**/api/**',async route=>{const req=route.request(),path=new URL(req.url()).pathname;if(!['GET','HEAD','OPTIONS'].includes(req.method()))throw Error('Read-only loading scenario');if(path==='/api/console/capabilities')return route.fulfill({json:fixture.capabilities});if(path==='/api/model-operations'){await gate;return route.fulfill({json:liveSnapshot()});}return route.continue();});
 try{const control=await open(page);await expect(control.getByText('Loading purpose profile summary…',{exact:true})).toBeVisible();await expect(control.getByRole('heading',{name:'Request path is unavailable',exact:true})).toHaveCount(0);await expect(control.getByText('Live Authority',{exact:true})).toHaveCount(0);release();await expect(control.locator('tbody tr')).toHaveCount(1);}finally{release();}
});

test('register recovery removes selected request details on access loss and never replays the review', async ({page}) => {
  const request = requestProjection({requestId:'model-profile-request:page-001',revision:3,reviewState:'under-review'});
  request.request.profile_intent.display_name='Protected request';
  request.next_action='record-review-decision';
  let status=503, originals=0, release, startDenial;
  const delayDenial = new Promise(resolve=>{startDenial=resolve;});
  const delayed = new Promise(resolve=>{release=resolve;});
  const reads=[], writes=[];
  await page.route('**/api/**', async route => {
    const req=route.request(), url=new URL(req.url()), path=url.pathname;
    if(req.method()!=='GET'){writes.push(path);return route.abort();}
    if(path==='/api/console/capabilities')return route.fulfill({json:fixture.capabilities});
    if(path==='/api/model-operations')return route.fulfill({json:liveSnapshot()});
    if(path==='/api/model-operations/requests'){
      reads.push(url.search);
      if(status===401)await delayDenial;
      if(status!==200)return route.fulfill({status,json:{error:'Unavailable'}});
      return route.fulfill({json:{schema_version:1,requests:[profileRequestSummary(request)],next_cursor:null}});
    }
    if(path.startsWith('/api/model-operations/requests/')&&!path.endsWith('/lifecycle')){
      originals++;
      if(originals===2){startDenial();await delayed;}
      return route.fulfill({json:request});
    }
    return route.continue();
  });
  const control=await open(page);
  await control.getByRole('button',{name:'Manage Requests',exact:true}).click();
  const history=page.getByRole('dialog',{name:'Manage Requests',exact:true});
  const body=history.locator('[data-teras-register-body]'), pages=history.getByRole('navigation',{name:'Profile requests pages'});
  const inspect=body.getByRole('button',{name:'Inspect',exact:true});
  const heading=history.getByRole('heading',{name:'Protected request',exact:true});
  await expect(body.getByRole('alert')).toContainText('Request history could not be loaded');
  await expect(pages).toHaveCount(0);
  status=200;
  await body.getByRole('button',{name:'Retry',exact:true}).click();
  await inspect.click();
  await expect(heading).toBeVisible();
  status=403;
  await history.getByLabel('Search profile requests',{exact:true}).fill('Protected');
  const check=body.getByRole('button',{name:'Check access again',exact:true});
  await expect(check).toBeVisible();
  await expect(pages).toHaveCount(0);
  await expect(heading).toHaveCount(0);
  await expect(inspect).toHaveCount(0);
  status=200;
  await check.press('Enter');
  await expect(inspect).toBeVisible();
  await expect(heading).toHaveCount(0);
  expect(reads).toEqual(['?limit=25','?limit=25','?q=Protected&limit=25','?q=Protected&limit=25']);
  expect(originals).toBe(1);
  const search=history.getByLabel('Search profile requests',{exact:true});
  await history.getByRole("button",{name:"Find by reference",exact:true}).click();
  await history.getByLabel("Original request reference",{exact:true}).fill(request.request_id);
  const pending=page.waitForResponse(r=>new URL(r.url()).pathname.startsWith('/api/model-operations/requests/'));
  status=401;
  await search.fill('Protected request');
  await history.getByRole('button',{name:'Read original request',exact:true}).click();
  await expect.poll(()=>originals).toBe(2);
  await expect(check).toBeEnabled();
  release();
  await (await pending).finished();
  await expect(heading).toHaveCount(0);
  status=200;
  await check.click();
  await expect(inspect).toBeVisible();
  await expect(heading).toHaveCount(0);
  expect(originals).toBe(2);
  expect(writes).toEqual([]);
});

// Exercise real read transitions. A failed GET carries no authority to retry a command.
async function openConnections(page, initial, connections = fixture.connections) {
  const statuses = [...initial], counts = { reads: 0, registry: 0, commands: 0 };
  await page.route("**/api/**", route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (request.method() !== "GET") {
      counts.commands++;
      return route.abort();
    }
    if (path === "/api/console/capabilities") return route.fulfill({ json: fixture.capabilities });
    if (path === "/api/model-operations") return route.fulfill({ json: liveSnapshot() });
    if (path === "/api/model-operations/runtime/registry") {
      counts.registry++;
      return route.fulfill({ json: fixture.registry });
    }
    if (path === "/api/model-operations/runtime/connections") {
      counts.reads++;
      const status = statuses.shift() ?? 200;
      return route.fulfill({ status, json: status === 200 ? connections : { error: "Unavailable" } });
    }
    return route.continue();
  });
  const control = await open(page);
  await control.getByRole("radio", { name: "Models & routing" }).click();
  await control.getByRole("button", { name: "Models & connections" }).click();
  await page.getByRole("dialog", { name: "Model registrations", exact: true })
    .getByRole("button", { name: "Add / manage API connections" }).click();
  return { form: page.getByRole("dialog", { name: "API connections", exact: true }), counts };
}

test("API connections recovers failed and denied first reads without commands", { tag: "@smoke" }, async ({ page }) => {
  const { form, counts } = await openConnections(page, [503, 403, 200]);
  const name = form.getByRole("textbox", { name: "Connection name" });
  const list = form.getByRole("button", { name: "Named connection", exact: true });
  await expect(form.getByRole("alert")).toContainText("Connections unavailable");
  const registry = counts.registry;
  await expect(list).toHaveCount(0);
  await expect(form.getByText(/Loading provider connections|Create a connection, then/i)).toHaveCount(0);
  await form.getByRole("button", { name: "Retry connections" }).press("Enter");
  await expect(form.getByRole("alert")).toContainText("Check your sign-in or permissions.");
  await expect(form.getByText(/Loading provider connections|Create a connection, then/i)).toHaveCount(0);
  await expect(name).toHaveCount(0);
  await form.getByRole("button", { name: "Check access again" }).press("Enter");
  await expect(name).toBeEditable();
  await expect(form.getByRole("alert")).toHaveCount(0);
  expect(counts).toEqual({ reads: 3, registry, commands: 0 });
});

test("connection refresh retains read-only state on outage and forgets a draft key on denial", async ({ page }) => {
  await page.clock.install();
  const { form, counts } = await openConnections(page, [200, 503, 401, 200]);
  const list = form.getByRole("button", { name: "Named connection", exact: true });
  const select = async () => {
    await list.click();
    await page.getByRole("option", { name: /Sample API connection/ }).click();
  };
  await select();
  const key = form.getByRole("textbox", { name: "Replacement API key" });
  await key.fill("unsubmitted-test-value");
  await page.clock.fastForward(16_000);
  await expect(form.getByRole("alert")).toContainText("Showing the last verified connections");
  await expect(list).toContainText("Sample API connection");
  await expect(form.getByRole("button", { name: "Replace stored key" })).toBeDisabled();
  await form.getByRole("button", { name: "Retry connections" }).press("Enter");
  await expect(form.getByRole("alert")).toContainText("Access denied");
  await expect(key).toHaveCount(0);
  await expect(form.getByText(/Sample API connection/)).toHaveCount(0);
  await form.getByRole("button", { name: "Check access again" }).press("Enter");
  await select();
  await expect(key).toHaveValue("");
  expect(counts.reads).toBe(4);
  expect(counts.commands).toBe(0);
});

test("API key clearance and removal require the same reviewed connection", {tag:"@smoke"}, async ({page}) => {
  await page.clock.install();
  const snapshot = structuredClone(fixture.connections);
  const { form, counts } = await openConnections(page, [200], snapshot);
  await form.getByRole("button", {name:"Named connection", exact:true}).click();
  await page.getByRole("option", {name:/Sample API connection/}).click();
  for (const [label, title, image] of [
    ["Disconnect & clear key", "Disconnect and clear its stored key?", "disconnect"],
    ["Remove connection", "Remove this named connection?", "remove"]
  ]) {
    const entry = form.getByRole("button", { name:label, exact:true });
    const guard = page.getByRole("alertdialog", { name:title, exact:true });
    await entry.click();
    await expect(guard).toBeVisible();
    await page.screenshot({path:test.info().outputPath(image+".png")});
    await expect(guard).toContainText("Sample API connection");
    await guard.getByRole("button", {name:"Cancel",exact:true}).press("Enter");
    await expect(guard).toHaveCount(0);
    await entry.click();
    const previous = counts.reads;
    snapshot.revision++;
    snapshot.connections[0].credential_generation = "sha256:" + String(snapshot.revision).padStart(64, "0");
    await page.clock.fastForward(16_000);
    await expect.poll(()=>counts.reads).toBeGreaterThan(previous);
    const changed = page.getByRole("dialog",{name:"Connection changed",exact:true});
    await expect(changed).toBeVisible();
    await expect(guard).toHaveCount(0);
    await page.screenshot({path:test.info().outputPath("connection-changed.png")});
    await changed.getByRole("button", {name:"Back to connections"}).click();
    await expect(guard).toHaveCount(0);
  }
  expect(counts.commands).toBe(0);
});

test("unregistering a connection requires no registered models and an unchanged review", async ({page}) => {
  await page.clock.install();
  const registry = structuredClone(fixture.registry), commands = [];
  await page.route("**/api/**", route=>{
    const request=route.request(),path=new URL(request.url()).pathname;
    if(request.method()!=="GET"){commands.push(path);return route.abort();}
    if(path==="/api/console/capabilities")return route.fulfill({json:fixture.capabilities});
    if(path==="/api/model-operations")return route.fulfill({json:liveSnapshot()});
    if(path==="/api/model-operations/runtime/registry")return route.fulfill({json:registry});
    if(path==="/api/model-operations/runtime/connections")return route.fulfill({json:fixture.connections});
    return route.continue();
  });
  const control = await open(page);
  await control.getByRole("radio", {name:"Models & routing"}).click();
  await control.getByRole("button", {name:"Models & connections"}).click();
  const form=page.getByRole("dialog",{name:"Model registrations",exact:true});
  const unregister=form.getByRole("button",{name:"Unregister connection",exact:true});
  await form.getByRole("button",{name:"Provider connection"}).click();
  await page.getByRole("option",{name:"Ollama",exact:true}).click();
  await expect(unregister).toBeDisabled();
  const config=registry.configuration;
  const [local]=config.configuration.default.fallbacks;
  config.configuration.default.fallbacks=[];
  delete config.configuration.models[local.model_id];
  registry.routing.configuration_revision=config.current_revision=++config.revision;
  await page.clock.fastForward(16_000);
  await unregister.click();
  const guard=page.getByRole("alertdialog",{name:"Unregister this connection?"});
  await expect(guard).toContainText("Ollama");
  await page.screenshot({path:test.info().outputPath("unregister.png")});
  await guard.getByRole("button",{name:"Cancel"}).click();
  await unregister.click();
  registry.routing.configuration_revision=config.current_revision=++config.revision;
  await page.clock.fastForward(16_000);
  await expect(guard).toBeHidden();
  const changed=page.getByRole("dialog",{name:"Registration changed",exact:true});
  await expect(changed).toContainText("Nothing was submitted.");
  await expect(changed.getByRole("button",{name:"Unregister connection"})).toHaveCount(0);
  await changed.getByRole("button",{name:"Back to registrations"}).click();
  expect(commands).toEqual([]);
});
