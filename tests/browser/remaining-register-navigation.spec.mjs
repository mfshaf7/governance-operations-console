import {test,expect} from '../support/filled-surface-layout.mjs';
import {execFileSync} from 'node:child_process';
import {ownerWorkspace} from '../support/orchestration-ui-fixture.mjs';
const base=process.env.CONSOLE_TEST_BASE_URL??'http://127.0.0.1:4317';
if(new URL(base).port==='3317')throw Error('Use isolated preview.');
test.setTimeout(90000);test.use({actionTimeout:10000,navigationTimeout:60000});
const fixture=JSON.parse(execFileSync(process.execPath,['--experimental-strip-types','--disable-warning=MODULE_TYPELESS_PACKAGE_JSON','--input-type=module','-e',`
import {repositoryUiFixture} from './tests/support/repository-ui-fixture.mjs';
import {modelRuntimePreviewRegistry} from './src/domain-workspaces/model-operations/read-model/fixtures/model-runtime.fixture.ts';
import {modelOperationsPreview} from './src/domain-workspaces/model-operations/read-model/fixtures/model-review-preview.fixture.ts';
import {projectLiveModelOperationsReadModel} from './src/domain-workspaces/model-operations/live-runtime/model-operations-live-projection.ts';
const repo=await repositoryUiFixture(),registry=modelRuntimePreviewRegistry(),digest='sha256:'+'a'.repeat(64),backend=registry.backends[0].backend_id,seed=Object.values(registry.configuration.configuration.models).find(r=>r.backend_id===backend);
for(let i=0;i<60;i++)registry.configuration.configuration.models['sha256:'+(i+256).toString(16).padStart(64,'0')]={...seed,model:'batch-model-'+String(i).padStart(3,'0')};
const additionalTasks = Array.from({length:60},(_,i)=>'batch-task-'+String(i).padStart(3,'0'));
registry.tasks.push(...additionalTasks);
for (const task of additionalTasks) registry.routing.tasks[task] = { source_task:null, parent_task:null };
const profiles=Array.from({length:61},(_,i)=>({profile_id:'sample-profile-'+String(i).padStart(3,'0'),lifecycle:'active',purpose:'planning',allowed_callers:['sample-project/planning'],selected_environments:['dev-integration'],activation:{activation_allowed:true,reason:'Synthetic policy'},security_review_ref:{uri:'review://sample',digest}}));
process.stdout.write(JSON.stringify({repo,registry,operations:modelOperationsPreview(),readModel:projectLiveModelOperationsReadModel({sourceProjection:{source:{source_version:'a'.repeat(40)},digest,profiles}})}));
`],{encoding:'utf8'}));
async function open(page,destination,handler){
 const writes=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  if(!['GET','HEAD','OPTIONS'].includes(req.method())){writes.push(path);return route.fulfill({status:503,json:{error:'No writes in paging inspection'}});}
  if(path==='/api/console/capabilities')return route.fulfill({json:fixture.repo.capabilities});
  if(await handler(route,{req,url,path}))return;
  return route.fulfill({status:503,json:{mode:'live',status:'offline',error:'Unrelated synthetic owner unavailable'}});
 });
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(title=>{const b=document.querySelector('button[title="'+title+'"]');return b&&Object.keys(b).some(k=>k.startsWith('__reactProps$'));},'Open '+destination);
 await page.locator('button[title="Open '+destination+'"]').click();
 return {writes,errors};
}
async function footerGeometry(footer){
 await footer.scrollIntoViewIfNeeded();const r=await footer.evaluate(n=>({bottom:n.getBoundingClientRect().bottom,viewport:innerHeight,font:parseFloat(getComputedStyle(n.querySelector('[role="status"] p')).fontSize),overflow:n.scrollWidth-n.clientWidth}));
 expect(r.bottom).toBeLessThanOrEqual(r.viewport);expect(r.font).toBeLessThanOrEqual(11);expect(r.overflow).toBeLessThan(2);
}
function openModelRegisters(page) {
 return open(page,'MODEL',async(route,{path})=>{
  if(path==='/api/model-operations'){await route.fulfill({json:{mode:'live',status:'current',observedAt:new Date().toISOString(),requests:[],source:{authority:'platform-engineering'},readModel:fixture.readModel}});return true;}
  if(path==='/api/model-operations/runtime/registry'){await route.fulfill({json:fixture.registry});return true;}
  if(path==='/api/model-operations/runtime/requests'){await route.fulfill({json:{requests:[],next_cursor:null}});return true;}
  return false;
 });
}

test('Model register paging distinguishes an automatic selection from an explicitly selected record',async({page})=>{
 await page.setViewportSize({width:2560,height:1440});
 const {writes,errors}=await openModelRegisters(page);
 const workspace=page.getByRole('dialog',{name:'Model Operations',exact:true});
 const registrations=page.getByRole('dialog',{name:'Model registrations',exact:true});

 async function checkSelection(surface, tableName, pagerName, item, chosenIndex = 0) {
  const table=surface.getByRole('table',{name:tableName,exact:true});
  const first=table.locator('tbody tr').first();
  const selected=table.getByRole('row',{selected:true});
  const pager=surface.getByRole('navigation',{name:pagerName,exact:true});
  const next=pager.getByRole('button',{name:'Next',exact:true});
  const previous=pager.getByRole('button',{name:'Previous',exact:true});
  const notice=surface.getByRole('status').filter({hasText:'The selected '+item+' is on another page.'});
  await expect(selected.locator('td').first()).toHaveText('01');
  await next.click();
  await expect(selected.locator('td').first()).toHaveText('26');
  await expect(notice).toHaveCount(0);
  await previous.click();
  await table.locator("tbody tr").nth(chosenIndex).click();
  await next.click();
  await expect(first.locator('td').first()).toHaveText('26');
  await expect(selected).toHaveCount(0);
  await expect(notice).toBeInViewport();
  await previous.click();
  await expect(selected.locator('td').first()).toHaveText(String(chosenIndex + 1).padStart(2,'0'));
  await expect(notice).toHaveCount(0);
 }

 await checkSelection(workspace,'Purpose profiles','Purpose profiles pages','profile');
 await workspace.getByRole('radio',{name:'Models & routing',exact:true}).click();
 await workspace.getByRole('button',{name:'Review routing',exact:true}).click();
 const editor=page.getByRole('dialog',{name:'Workflow routing',exact:true});
 await expect(editor).toContainText('System default');
 await editor.getByRole('button',{name:'Back to Models & routing',exact:true}).click();
 await checkSelection(workspace,'AI workflow routing','Workflow routing pages','workflow');
 await workspace.getByRole('searchbox',{name:'Search workflows',exact:true}).fill('no_matching_workflow');
 await expect(workspace.getByText('No workflows match these filters.',{exact:true})).toBeVisible();
 await expect(workspace.getByRole('button',{name:'Review routing',exact:true})).toHaveCount(0);
 await workspace.getByRole('searchbox',{name:'Search workflows',exact:true}).clear();
 await expect(workspace.getByRole('table',{name:'AI workflow routing'}).locator('tr[aria-selected=true]')).toHaveCount(1);
 await workspace.getByRole('button',{name:'Models & connections',exact:true}).click();
 await checkSelection(registrations,'Registered models','Registered models pages','model',1);
 await registrations.getByRole('button',{name:'Next',exact:true}).click();
 const inspector=registrations.locator('[data-model-registration-selection]');
 const chosenModel=await inspector.getByRole('heading').first().innerText();
 await inspector.getByRole('button',{name:'Remove selected registration',exact:true}).click();
 const confirm=page.getByRole('alertdialog',{name:'Remove this model registration?',exact:true});
 await expect(confirm).toContainText(chosenModel);
 await confirm.getByRole('button',{name:'Cancel',exact:true}).click();
 await registrations.getByRole('searchbox',{name:'Search registered models',exact:true}).fill('batch-model-059');
 await expect(inspector.getByRole('heading',{name:'batch-model-059',exact:true})).toBeVisible();
 await expect(inspector.getByRole('status').filter({hasText:'on another page'})).toHaveCount(0);
 expect(writes).toEqual([]);
 expect(errors).toEqual([]);
});

for(const width of [1280,1700]){
 test(`Model profiles, registered models and routing preserve columns and page the complete configuration at ${width}`,async({page})=>{
  await page.setViewportSize({width,height:width===1280?800:1000});
  const h=await openModelRegisters(page);
  const w=page.getByRole('dialog',{name:'Model Operations',exact:true}),profiles=w.getByRole('navigation',{name:'Purpose profiles pages',exact:true});
  await expect(profiles.getByRole('status')).toHaveText('Showing 1–25 of 61 · Page 1');await expect(w.locator('tbody tr')).toHaveCount(25);
  await expect(w.getByRole('columnheader')).toHaveText(['No.','Profile','Lifecycle','Policy access','Integrations','Action']);
  for(const expected of ['Showing 26–50 of 61 · Page 2','Showing 51–61 of 61 · Page 3']){await profiles.getByRole('button',{name:'Next',exact:true}).click();await expect(profiles.getByRole('status')).toHaveText(expected);}
  await expect(w.locator('tbody tr').first().getByRole('cell').first()).toHaveText('51');
  await expect(w.locator('tbody tr')).toHaveCount(11);await expect(profiles.getByRole('button',{name:'Next',exact:true})).toBeDisabled();
  await w.getByRole('searchbox',{name:'Search model profiles',exact:true}).fill('sample-profile-060');await expect(profiles.getByRole('status')).toHaveText('Showing 1–1 of 1 · Page 1');await expect(w.locator('tbody tr')).toHaveCount(1);await expect(w.locator('tbody tr').first().getByRole('cell').first()).toHaveText('01');await footerGeometry(profiles);await w.getByRole('searchbox',{name:'Search model profiles',exact:true}).clear();await expect(profiles.getByRole('status')).toHaveText('Showing 1–25 of 61 · Page 1');
  await w.getByRole('radio',{name:'Models & routing',exact:true}).click();
  const routes=w.getByRole('navigation',{name:'Workflow routing pages',exact:true});await expect(routes.getByRole('status')).toContainText('Showing 1–25');await routes.getByRole('button',{name:'Next',exact:true}).click();await expect(routes.getByRole('status')).toContainText('Showing 26–50');
  await w.getByRole('searchbox',{name:'Search workflows',exact:true}).fill('batch-task-059');await expect(routes.getByRole('status')).toHaveText('Showing 1–1 of 1 · Page 1');await footerGeometry(routes);await w.getByRole('searchbox',{name:'Search workflows',exact:true}).clear();await expect(routes.getByRole('status')).toContainText('Showing 1–25');
  await w.getByRole('button',{name:'Models & connections',exact:true}).click();const models=page.getByRole('dialog',{name:'Model registrations',exact:true}),pager=models.getByRole('navigation',{name:'Registered models pages',exact:true});
  await expect(pager.getByRole('status')).toContainText('Showing 1–25');await pager.getByRole('button',{name:'Next',exact:true}).click();await expect(pager.getByRole('status')).toContainText('Showing 26–50');await footerGeometry(pager);
  await page.screenshot({path:test.info().outputPath('models-page-2.png')});
  await models.getByRole('searchbox',{name:'Search registered models',exact:true}).fill('batch-model-059');await expect(pager.getByRole('status')).toHaveText('Showing 1–1 of 1 · Page 1');
  await models.getByRole('searchbox',{name:'Search registered models',exact:true}).fill('nothing_matches');await expect(pager.getByRole('status')).toHaveText('No matches · Page 1');await expect(models.getByRole('button',{name:'Next',exact:true})).toBeDisabled();await models.getByRole('searchbox',{name:'Search registered models',exact:true}).clear();await expect(pager.getByRole('status')).toContainText('Showing 1–25');
  expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
 });
 test(`Orchestration definitions retain the admitted catalog and shared empty/search footer at ${width}`,async({page})=>{
  await page.setViewportSize({width,height:width===1280?800:1000});const wire=ownerWorkspace();wire.runs=[];
  // The live contract currently admits validation-readiness-run v1 only.
  // Paging is presentation consistency; this test does not invent new live workflows.
  const h=await open(page,'ORCHESTRATION',async(route,{path})=>{if(path==='/api/orchestration'){await route.fulfill({json:wire});return true;}return false;});
  const w=page.getByRole('dialog',{name:'Orchestration Workspace',exact:true});await w.locator('[data-orchestration-workspace-section="definitions"]').click();const pager=w.getByRole('navigation',{name:'Orchestration definitions pages',exact:true});
  await expect(pager.getByRole('status')).toHaveText('Showing 1–1 of 1 · Page 1');await expect(pager.getByRole('button',{name:'Next page',exact:true})).toBeDisabled();
  await w.getByRole('searchbox',{name:'Search orchestration definitions',exact:true}).fill('nothing_matches');await expect(pager.getByRole('status')).toHaveText('No matches · Page 1');
  await w.getByRole('searchbox',{name:'Search orchestration definitions',exact:true}).clear();await expect(pager.getByRole('status')).toHaveText('Showing 1–1 of 1 · Page 1');await expect(w.locator('tbody')).toContainText('Validation readiness run');await footerGeometry(pager);
  await page.screenshot({path:test.info().outputPath('definitions-search.png')});expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
 });
 test(`Repository requests page independently of the overview and retain search, status and retry at ${width}`,async({page})=>{
  await page.setViewportSize({width,height:width===1280?800:1000});let unavailableAt=null;let deniedAt=null;const queries=[];
  const requests=Array.from({length:61},(_,i)=>({proposalId:'idea-'+(1000+i),title:'Repository request '+i,recordRef:'openproject://work_packages/'+(1000+i),recordVersion:'version-'+i,sourceCurrent:true,gateState:i===60?'resolved':'pending',resolvedRepositoryRef:i===60?'repo:sample':null,resolution:null,recovery:null}));
  const h=await open(page,'REPOSITORY',async(route,{path,url})=>{
   if(path==='/api/proposals'){await route.fulfill({json:{mode:'live',status:'current',error:null,observedAt:new Date().toISOString(),records:[fixture.repo.gate]}});return true;}
   if(path==='/api/workspace-continuity'){await route.fulfill({json:fixture.repo.continuity});return true;}
   if(path==='/api/repositories/requests/register'){
    const selection={query:url.searchParams.get('q')??'',status:url.searchParams.get('status')??'attention'},offset=Number(url.searchParams.get('cursor')??0);queries.push({selection,offset});
    if (offset === deniedAt) {
      await route.fulfill({status:403,json:{error:'Synthetic request access denied'}});
      return true;
    }
    if (offset === unavailableAt) {
      await route.fulfill({status:503,json:{error:'Synthetic request source unavailable'}});
      return true;
    }
    const matched=requests.filter(r=>(selection.status==='all'||selection.status==='resolved'?selection.status==='all'||r.gateState==='resolved':r.gateState!=='resolved')&&(!selection.query||r.title.toLowerCase().includes(selection.query)));
    await route.fulfill({json:{mode:'live',status:'current',error:null,records:matched.slice(offset,offset+25),page:{selection,total:null,next_cursor:offset+25<matched.length?String(offset+25):null}}});return true;
   }return false;
  });
  const w=page.getByRole('dialog',{name:'Repositories',exact:true});await w.getByRole('radio',{name:/^Requests/}).click();const pager=w.getByRole('navigation',{name:'Repository requests pages',exact:true});
  await expect(pager.getByRole('status')).toHaveText('Showing 1–25 · Page 1');await pager.getByRole('button',{name:'Next',exact:true}).click();await expect(pager.getByRole('status')).toHaveText('Showing 26–50 · Page 2');await w.getByRole('searchbox',{name:'Search repository requests',exact:true}).fill('request 59');await expect(pager.getByRole('status')).toHaveText('Showing 1–1 · Page 1');await w.getByRole('searchbox',{name:'Search repository requests',exact:true}).clear();await expect(pager.getByRole('status')).toHaveText('Showing 1–25 · Page 1');await w.locator('[data-repository-requests-surface] tbody tr').first().click();await pager.getByRole('button',{name:'Next',exact:true}).click();await expect(pager.getByRole('status')).toHaveText('Showing 26–50 · Page 2');await expect(w.getByRole('heading',{name:'Repository request 0',exact:true})).toBeVisible();await pager.getByRole('button',{name:'Previous',exact:true}).click();await expect(pager.getByRole('status')).toHaveText('Showing 1–25 · Page 1');
  await w.getByRole('button',{name:'Filter request status',exact:true}).click();await page.getByRole('option',{name:'Resolved requests',exact:true}).click();await expect(pager.getByRole('status')).toHaveText('Showing 1–1 · Page 1');await expect(w.locator('[data-repository-requests-surface] tbody')).toContainText('Repository request 60');
  await w.getByRole('button',{name:'Filter request status',exact:true}).click();
  await page.getByRole('option',{name:'Needs attention',exact:true}).click();
  await expect(pager.getByRole('status')).toHaveText('Showing 1–25 · Page 1');
  const table = w.getByRole('table',{name:'Repository requests',exact:true});
  await expect(table.getByRole('columnheader')).toHaveText(['No.','Proposal ID','Request','Status','Action']);
  await expect(table.locator('tbody tr').first()).toContainText('#1000');
  unavailableAt = 25;
  await pager.getByRole('button',{name:'Next',exact:true}).click();
  await expect(pager.getByRole('alert')).toContainText('Synthetic request source unavailable');
  await expect(table.locator('tbody tr')).toHaveCount(25);
  await expect(table.locator('tbody tr').first()).toContainText('Read-only');
  unavailableAt = null;
  await pager.getByRole('button',{name:'Retry',exact:true}).click();
  await expect(pager.getByRole('status')).toHaveText('Showing 26–50 · Page 2');
  await expect(table.locator('tbody tr').first().getByRole('cell').first()).toHaveText('26');
  await footerGeometry(pager);
  deniedAt = 50;
  await pager.getByRole('button',{name:'Next',exact:true}).click();
  await expect(pager.getByRole('alert')).toContainText('Synthetic request access denied');
  await expect(table).toHaveCount(0);
  await expect(w.getByRole('heading',{name:'Repository request 25',exact:true})).toHaveCount(0);
  expect(queries.some(q=>q.offset===25)).toBe(true);expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
 });
}

// Operation history reads a summary page first. Only opening a row reads the full record.
function operationSummary(row) {
 return {request_id:row.request_id, state:row.state, action:row.request.action,
   target:row.request.input.model ?? row.request.input.backend_id ?? 'Configuration',
   updated_at:row.history.at(-1).occurred_at};
}

test('Model operation history keeps its page after inspection and retries transient failures', {tag:'@smoke'}, async({page})=>{
 const seed=structuredClone(fixture.operations.find(item => item.request_id === 'model-operation:design-sample'));
 seed.request.expected_configuration_revision=fixture.registry.configuration.revision-1;seed.applied_configuration=fixture.registry.configuration;seed.owner_receipt={command_id:seed.owner_command_id,command_digest:fixture.registry.configuration.digest,actor:'operator:synthetic',action:seed.request.action,previous_revision:seed.request.expected_configuration_revision,revision:fixture.registry.configuration.revision,configuration_digest:fixture.registry.configuration.digest,receipt_digest:fixture.registry.configuration.digest};
 const operations=Array.from({length:201},(_,i)=>JSON.parse(JSON.stringify(seed).replaceAll(seed.request_id,'model-operation:history-'+String(i).padStart(3,'0'))));
 let denied=false;const cursors=[],originals=[];
 const h=await open(page,'MODEL',async(route,{path,url})=>{
  if(path==='/api/model-operations'){await route.fulfill({json:{mode:'live',status:'current',observedAt:new Date().toISOString(),requests:[],source:{authority:'platform-engineering'},readModel:fixture.readModel}});return true;}
  if(path==='/api/model-operations/runtime/registry'){await route.fulfill({json:fixture.registry});return true;}
  if(path==='/api/model-operations/runtime/requests'){
   const offset=Number(url.searchParams.get('cursor')??0),limit=Number(url.searchParams.get('limit'));cursors.push(offset);
   if(denied&&offset===200){await route.fulfill({status:503,json:{error:'Synthetic history read unavailable'}});return true;}
   await route.fulfill({json:{requests:operations.slice(offset,offset+limit).map(operationSummary),next_cursor:offset+limit<operations.length?String(offset+limit):null}});return true;
  }
  if(path.startsWith('/api/model-operations/runtime/requests/')){const id=decodeURIComponent(path.split('/').at(-1));originals.push(id);await route.fulfill({json:operations.find(row=>row.request_id===id)});return true;}
  return false;
 });
 const w=page.getByRole('dialog',{name:'Model Operations',exact:true});await w.getByRole('radio',{name:'Models & routing',exact:true}).click();await w.getByRole('button',{name:'Operation history',exact:true}).click();
 const d=page.getByRole('dialog').last(),pager=d.getByRole('navigation',{name:'Model operation history pages',exact:true});
 await pager.getByRole('button',{name:'Model operation history rows per page',exact:true}).click();await page.getByRole('option',{name:'100',exact:true}).click();await expect(pager.getByRole('status')).toHaveText('Showing 1–100 · Page 1');await pager.getByRole('button',{name:'Next',exact:true}).click();await expect(pager.getByRole('status')).toHaveText('Showing 101–200 · Page 2');
 await pager.getByRole('button',{name:'Next',exact:true}).click();await expect(pager.getByRole('status')).toHaveText('Showing 201–201 · Page 3');
 expect(originals).toEqual([]);
 await d.getByRole('table',{name:'Recorded model operations',exact:true}).getByRole('row').filter({hasText:'Verify model'}).click();
 await expect.poll(()=>originals.at(-1)).toBe('model-operation:history-200');
 await expect(d.getByRole('region',{name:'Event details'})).toContainText('Result verified');
 await expect(d.getByLabel('Operation details',{exact:true})).toContainText('model-operation:history-200');
 await d.getByRole('button',{name:'Back to operations',exact:true}).click();
 await expect(pager.getByRole('status')).toHaveText('Showing 201–201 · Page 3');
 await pager.getByRole('button',{name:'Previous',exact:true}).click();
 await expect(pager.getByRole('status')).toHaveText('Showing 101–200 · Page 2');
 await expect(pager.getByRole('button',{name:'Next',exact:true})).toBeEnabled();
 denied=true;await pager.getByRole('button',{name:'Next',exact:true}).click();await expect(pager.getByRole('alert')).toContainText('Synthetic history read unavailable');denied=false;await pager.getByRole('button',{name:'Retry',exact:true}).click();await expect(pager.getByRole('status')).toHaveText('Showing 201–201 · Page 3');
 expect(cursors).toContain(100);expect(cursors).toContain(200);expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test('Model event inspection keeps recovery and sign-in bound to the latest state', {tag:'@smoke'}, async ({ page }) => {
  const row = structuredClone(fixture.operations.find(item => item.request_id === 'model-operation:design-sample'));
  const initialTime = new Date('2026-12-21T10:00:00Z');
  await page.clock.install({time:initialTime});
  row.state = 'awaiting-account';
  row.next_action = 'complete-account-sign-in';
  row.request.action = 'account.login.start';
  row.request.input = {backend_id:'sample-cloud'};
  row.account_login = {
    command_id:row.owner_command_id, request_digest:fixture.registry.configuration.digest, backend_id:'sample-cloud',
    actor:'operator:sample', state:'waiting-for-operator', verification_url:'https://example.invalid/verify', user_code:'SAMPLE-CODE', failure:null,
  };
  row.history[2].state = row.state;
  const requestReads = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const h = await open(page, 'MODEL', async (route, {path}) => {
    if (path === '/api/model-operations') {
      await route.fulfill({json:{mode:'live',status:'current',observedAt:new Date().toISOString(),requests:[],source:{authority:'platform-engineering'},readModel:fixture.readModel}});
    } else if (path === '/api/model-operations/runtime/registry') {
      await route.fulfill({json:fixture.registry});
    } else if (path === '/api/model-operations/runtime/requests') {
      await route.fulfill({json:{requests:[operationSummary(row)],next_cursor:null}});
    } else if (path.startsWith('/api/model-operations/runtime/requests/')) {
      requestReads.push(decodeURIComponent(path.split('/').at(-1)));
      if (requestReads.length === 2) await gate;
      await route.fulfill({json:row});
    } else return false;
    return true;
  });
  const setup = page.getByRole('dialog',{name:'Model Operations',exact:true});
  const history = page.getByRole('dialog',{name:'Model operation history',exact:true});
  const button = name => history.getByRole('button',{name,exact:true});
  await setup.getByRole('radio',{name:'Models & routing',exact:true}).click();
  await setup.getByRole('button',{name:'Operation history',exact:true}).click();
  await expect(history.getByRole('row').filter({hasText:'Connect account'})).toBeVisible();
  await page.clock.pauseAt(new Date(initialTime.getTime()+120000));
  await history.getByRole('row').filter({hasText:'Connect account'}).click();
  await expect(button('Open account sign-in')).toBeEnabled();
  await expect(history).toContainText('SAMPLE-CODE');
  await button('Back to operations').click();
  await button('View current operation').click();
  await button('Inspect event 1, Request accepted').click();
  const details = history.getByRole('region',{name:'Event details'});
  await expect(details).toContainText('Queued');
  await expect(button('Cancel sign-in')).toBeEnabled();
  await expect(button('Cancel operation')).toHaveCount(0);
  await expect(button('Open account sign-in')).toBeEnabled();
  const update = (state, next_action, type) => {
    row.state = state;
    row.next_action = next_action;
    row.revision++;
    row.history.push({sequence:row.revision,state,type,occurred_at:'2026-01-01T00:00:10Z'});
  };
  row.account_login = null;
  update('unknown','reconcile-original-operation','account-progress-unavailable');
  try {
    await button('Check original request').click();
    await expect.poll(()=>requestReads.length).toBe(2);
    await page.screenshot({path:test.info().outputPath('operation-wait.png')});
    const waiting=button('Checking…');
    await expect(waiting).toBeDisabled();
    await expect(button('Cancel sign-in')).toBeDisabled();
    await expect(button('Open account sign-in')).toBeDisabled();
    await page.clock.fastForward(4500);
    expect(requestReads).toHaveLength(2);
  } finally {release();}
  await expect(button('Reconcile original operation')).toBeEnabled();
  await expect(button('Open account sign-in')).toHaveCount(0);
  await expect(button('Cancel sign-in')).toHaveCount(0);
  await expect(button('Cancel operation')).toHaveCount(0);
  await expect(history).not.toContainText('SAMPLE-CODE');
  await expect(details).toContainText('Queued');
  update('retryable','retry-or-cancel','owner-progress-stopped');
  await button('Check original request').click();
  await expect(button('Retry original request')).toBeEnabled();
  await expect(button('Cancel operation')).toBeEnabled();
  await expect(button('Cancel sign-in')).toHaveCount(0);
  await expect(button('Reconcile original operation')).toHaveCount(0);
  await expect(details).toContainText('Queued');
  update('cancelled','complete','cancelled-before-owner-dispatch');
  await button('Check original request').click();
  await expect(button('Retry original request')).toHaveCount(0);
  await expect(button('Cancel operation')).toHaveCount(0);
  await expect(details).toContainText('Queued');
  await expect(history.getByRole('button',{name:/Inspect event/})).toHaveCount(6);
  expect(new Set(requestReads)).toEqual(new Set([row.request_id]));
  expect(h.writes).toEqual([]);
  expect(h.errors).toEqual([]);
});

test('Model restoration compares only the selected revision and blocks a stale response', { tag: "@smoke" }, async ({page}) => {
  const previous = structuredClone(fixture.registry.configuration);
  previous.revision = 0;
  previous.digest = previous.history[0].digest;
  previous.configuration.default.primary.effort = 'medium';
  const reads = [];
  let current=fixture.registry, unavailable=false;
  const h = await open(page, 'MODEL', async (route, {path}) => {
    if (path === '/api/model-operations') {
      await route.fulfill({json:{mode:'live',status:'current',observedAt:new Date().toISOString(),requests:[],source:{authority:'platform-engineering'},readModel:fixture.readModel}});
    } else if (path === '/api/model-operations/runtime/registry') {
      if (unavailable) await route.fulfill({status:503,json:{error:'Offline'}});
      else await route.fulfill({json:current});
    } else if (path === '/api/model-operations/runtime/requests') {
      await route.fulfill({json:{requests:[], next_cursor:null}});
    } else if (path.startsWith('/api/model-operations/runtime/configuration/')) {
      reads.push(path);
      await route.fulfill({json:previous});
    } else return false;
    return true;
  });
  const setup = page.getByRole('dialog',{name:'Model Operations',exact:true});
  await setup.getByRole('radio',{name:'Models & routing',exact:true}).click();
  await setup.getByRole('button',{name:'Versions',exact:true}).click();
  const picker = page.getByRole('dialog',{name:'Configuration versions',exact:true});
  await picker.getByRole('button',{name:'Previous version'}).click();
  await page.getByRole('option',{name:'Version 0',exact:true}).click();
  expect(reads).toEqual([]);
  await picker.getByRole('button',{name:'Compare versions'}).click();
  const comparison = page.getByRole('dialog',{name:'Version 1 → Version 0',exact:true});
  const confirm = comparison.getByRole('button',{name:'Restore configuration',exact:true});
  await expect(comparison).toContainText('Medium');
  await expect(confirm).toBeEnabled();
  await comparison.getByRole('button',{name:'Back to versions',exact:true}).click();
  previous.current_revision++;
  await picker.getByRole('button',{name:'Compare versions'}).click();
  await expect(confirm).toBeDisabled();
  await expect(comparison).not.toContainText('Reading the retained revision');
  await page.screenshot({path:test.info().outputPath('restore-changed.png')});
  await expect(comparison).toContainText('Settings changed');
  await expect(comparison).not.toContainText('Revision unavailable');
  await expect(confirm).toBeDisabled();
  await expect(comparison).not.toContainText('Medium');
  expect(reads).toEqual(Array(2).fill('/api/model-operations/runtime/configuration/0'));
  current=structuredClone(fixture.registry);
  current.configuration.revision++;
  current.routing.configuration_revision=++current.configuration.current_revision;
  const reload=comparison.getByRole('button',{name:'Reload current settings'});
  unavailable=true;
  await reload.click();
  await expect(comparison.getByRole('alert')).toContainText('Couldn’t reload current settings');
  await expect(confirm).toBeDisabled();
  unavailable=false;
  await reload.click();
  await expect(picker).toContainText('Current version · 2');
  await picker.getByRole('button',{name:'Compare versions'}).click();
  const updated=page.getByRole('dialog',{name:'Version 2 → Version 0',exact:true});
  await expect(updated.getByRole('button',{name:'Restore configuration'})).toBeEnabled();
  expect(reads).toHaveLength(3);
  expect(h.writes).toEqual([]);
  expect(h.errors).toEqual([]);
});
