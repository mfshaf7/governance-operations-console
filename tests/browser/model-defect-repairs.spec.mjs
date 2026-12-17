import{test,expect}from'../support/filled-surface-layout.mjs';
import{execFileSync}from'node:child_process';
import{requestProjection,requestSummary as profileRequestSummary}from'../support/model-profile-request-fixture.mjs';
const base=process.env.CONSOLE_TEST_BASE_URL??'http://127.0.0.1:4317';if(new URL(base).port==='3317')throw Error('Use isolated preview.');test.use({viewport:{width:1700,height:1000},actionTimeout:15000});test.setTimeout(90000);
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
 await page.route('**/api/**',route=>{const req=route.request(),path=new URL(req.url()).pathname;if(!['GET','HEAD','OPTIONS'].includes(req.method()))throw Error('Preview must not write');if(path==='/api/console/capabilities')return route.fulfill({json:fixture.capabilities});if(path==='/api/model-operations')return route.fulfill({json:liveSnapshot()});if(path==='/api/model-operations/requests')return route.fulfill({json:{schema_version:1,requests:fixture.profileRequests.map(profileRequestSummary),next_cursor:null}});if(path.startsWith('/api/model-operations/requests/'))return route.fulfill({json:fixture.profileRequests.find(row=>row.request_id===decodeURIComponent(path.split('/').at(-1)))});return route.fulfill({status:503,json:{error:'Unrelated synthetic owner unavailable'}});});const control=await open(page);await control.getByRole('button',{name:'Manage Requests',exact:true}).click();const history=page.getByRole('dialog',{name:'Manage Requests',exact:true});await history.getByRole('row').filter({hasText:'Sample profile review'}).getByRole('button',{name:'Inspect',exact:true}).click();await history.getByRole('button',{name:'Review action',exact:true}).click();await page.getByRole('option',{name:'Request changes',exact:true}).click();await history.getByRole('textbox',{name:'Review reason',exact:true}).fill('Keep this unsaved reason');await history.getByRole('textbox',{name:'Required change 1',exact:true}).fill('Preserve the requested change');await history.getByRole('button',{name:'Profile requests rows per page',exact:true}).click();await page.getByRole('option',{name:'50',exact:true}).click();await expect(history.getByRole('textbox',{name:'Review reason',exact:true})).toHaveValue('Keep this unsaved reason');await history.getByRole('row').filter({hasText:/Sample revised profile/}).getByRole('button',{name:'Inspect',exact:true}).click();let guard=page.getByRole('alertdialog',{name:'Discard this review draft?',exact:true});await guard.getByRole('button',{name:'Keep Editing',exact:true}).click();await expect(history.getByRole('textbox',{name:'Review reason',exact:true})).toHaveValue('Keep this unsaved reason');await expect(history.getByRole('textbox',{name:'Required change 1',exact:true})).toHaveValue('Preserve the requested change');await history.getByRole('button',{name:'Find by reference',exact:true}).click();await history.getByRole('textbox',{name:'Original request reference',exact:true}).fill('model-profile-request:design-sample-2');await expect(history.getByRole('textbox',{name:'Review reason',exact:true})).toHaveValue('Keep this unsaved reason');await history.getByRole('button',{name:'Read original request',exact:true}).click();guard=page.getByRole('alertdialog',{name:'Discard this review draft?',exact:true});await guard.getByRole('button',{name:'Discard draft',exact:true}).click();await expect(history.getByRole('heading',{name:'Sample revised profile',exact:true})).toBeVisible();await expect(history.getByRole('textbox',{name:'Review reason',exact:true})).toHaveCount(0);
});
for(const action of['create','credentials'])test(`confirmed connection ${action} stays confirmed when current state and model register refresh fail`,async({page})=>{
 let confirmed=false,commands=0;const digest='sha256:'+'a'.repeat(64);await page.route('**/api/**',route=>{const req=route.request(),path=new URL(req.url()).pathname;if(path==='/api/console/capabilities')return route.fulfill({json:fixture.capabilities});if(path==='/api/model-operations')return route.fulfill({json:liveSnapshot()});if(path==='/api/model-operations/runtime/registry')return confirmed?route.fulfill({status:503,json:{error:'Register unavailable'}}):route.fulfill({json:fixture.registry});if(path==='/api/model-operations/runtime/requests')return route.fulfill({json:{requests:[],next_cursor:null}});if(path==='/api/model-operations/runtime/connections')return confirmed?route.fulfill({status:503,json:{error:'Current read failed'}}):route.fulfill({json:fixture.connections});if(path==='/api/model-operations/runtime/connections/'+(action==='create'?'commands':'credentials')){commands++;confirmed=true;const body=req.postDataJSON();return route.fulfill({json:{command_id:body.command_id,command_digest:digest,actor:'operator:workspace-owner',action:action==='create'?body.action:'connection.credentials',connection_id:action==='create'?'api-'+'b'.repeat(32):body.connection_id,previous_revision:1,revision:2,state_digest:digest,receipt_digest:digest}});}if(!['GET','HEAD','OPTIONS'].includes(req.method()))throw Error('Unexpected command');return route.continue();});const control=await open(page);await control.getByRole('radio',{name:'Models & routing',exact:true}).click();await control.getByRole('button',{name:'Models & connections',exact:true}).click();
 await page.getByRole('dialog',{name:'Model registrations',exact:true}).getByRole('button',{name:'Add / manage API connections',exact:true}).click();const form=page.getByRole('dialog',{name:'API connections',exact:true});if(action==='create'){await form.getByRole('textbox',{name:'Connection name',exact:true}).fill('Confirmed metadata change');await form.getByRole('button',{name:'Create named connection',exact:true}).click();}else{await form.getByRole('button',{name:'Named connection',exact:true}).click();await page.getByRole('option',{name:/Sample API connection/}).click();await form.getByRole('textbox',{name:'Replacement API key',exact:true}).fill('synthetic-key-for-test');await form.getByRole('button',{name:'Replace stored key',exact:true}).click();}await expect(form.getByText('Source confirmed · revision 2',{exact:true})).toBeVisible();await expect(form.getByText('Current connection state could not be refreshed. Retry the read before changing connections.',{exact:true})).toBeVisible();await expect(form.getByText('The operation is confirmed, but the model register could not be refreshed.',{exact:true})).toBeVisible();await expect(form.getByText(/Connection completion is unconfirmed/)).toHaveCount(0);expect(commands).toBe(1);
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
  expect(reads).toEqual(['','','?q=Protected','?q=Protected']);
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
