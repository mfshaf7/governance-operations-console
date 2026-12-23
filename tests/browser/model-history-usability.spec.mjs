import {test,expect} from '../support/filled-surface-layout.mjs';
import {execFileSync} from 'node:child_process';
import {requestProjection,requestSummary as profileRequestSummary} from '../support/model-profile-request-fixture.mjs';
const base=process.env.CONSOLE_TEST_BASE_URL??'http://127.0.0.1:4317';if(new URL(base).port==='3317')throw Error('Use isolated preview.');test.use({viewport:{width:1700,height:1000},actionTimeout:10000});test.setTimeout(90000);
const {capabilities,readModel}=JSON.parse(execFileSync(process.execPath,['--experimental-strip-types','--disable-warning=MODULE_TYPELESS_PACKAGE_JSON','--input-type=module','-e',`import{repositoryUiFixture}from'./tests/support/repository-ui-fixture.mjs';import{projectLiveModelOperationsReadModel}from'./src/domain-workspaces/model-operations/live-runtime/model-operations-live-projection.ts';const digest='sha256:'+'0'.repeat(64);process.stdout.write(JSON.stringify({capabilities:(await repositoryUiFixture()).capabilities,readModel:projectLiveModelOperationsReadModel({sourceProjection:{source:{source_version:'a'.repeat(40)},digest,profiles:[{profile_id:'sample-assistant-v1',lifecycle:'active',purpose:'planning',allowed_callers:['sample-project/planning'],selected_environments:['dev-integration'],activation:{activation_allowed:true,reason:'Sample accepted policy'},security_review_ref:{uri:'review://sample',digest}}]}})}));`],{encoding:'utf8'}));
async function open(page){
 const errors=[],writes=[];let record=requestProjection({revision:3,reviewState:'under-review'});record.next_action='record-review-decision';let first=true;
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/api/**',async route=>{const req=route.request(),path=new URL(req.url()).pathname;
 if(path==='/api/console/capabilities')return route.fulfill({json:capabilities});
 if(path==='/api/model-operations')return route.fulfill({json:{mode:'live',status:'current',observedAt:new Date().toISOString(),source:{authority:'platform-engineering'},requests:[record],readModel}});
 if(path==='/api/model-operations/requests')return route.fulfill({json:{schema_version:1,requests:[profileRequestSummary(record)],next_cursor:null}});
 if(path.endsWith('/lifecycle') && req.method()==='GET'){
  if(new URL(req.url()).searchParams.get('view')!=='security')throw Error('Implementation requested before approval');
  return route.fulfill({json:{request_id:record.request_id,revision:record.revision,prepared:true,required:false,authorized:false,acceptance:null}});
 }
 if(path.startsWith('/api/model-operations/requests/')){
  if(req.method()==='GET')return route.fulfill({json:record});
  const body=req.postDataJSON();writes.push(body);if(first){first=false;return route.fulfill({status:503,json:{error:'The owner has not confirmed this action.'}});}
  record={...requestProjection({revision:4,reviewState:'approved'}),decision_ref:{uri:'oos://model-profile-requests/'+encodeURIComponent(record.request_id)+'/decisions/'+('a'.repeat(64)),digest:'sha256:'+('a'.repeat(64))},history:[...record.history,{...record.history[0],sequence:2,event_type:'review-approve',command_id:body.commandId,summary:'Original recorded approval.',review_state_after:'approved'}]};return route.fulfill({json:record});
 }
 if(!['GET','HEAD','OPTIONS'].includes(req.method()))throw Error('Unexpected mutation: '+path);return route.continue();});
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>{const n=document.querySelector('button[title="Open MODEL"]');return n&&Object.keys(n).some(k=>k.startsWith('__reactProps$'));});await page.locator('button[title="Open MODEL"]').click();await page.getByRole('dialog',{name:'Model Operations',exact:true}).getByRole('button',{name:'Manage Requests',exact:true}).click();const history=page.getByRole('dialog',{name:'Manage Requests',exact:true});await history.getByRole('row').filter({hasText:'Console test'}).getByRole('button',{name:'Inspect',exact:true}).click();await expect(history.getByRole('button',{name:'Review action',exact:true})).toContainText('Choose an action');await expect(history.getByText('Checking the policy…',{exact:true})).toHaveCount(0);
 await expect(history.getByRole('alert')).toHaveCount(0);
 return {history,writes,errors};
}
for(const width of [1280,1700])test(`history uses readable sections, explicit choices and original event evidence at ${width}`,async({page})=>{
 await page.setViewportSize({width,height:width===1280?800:1000});const {history,writes,errors}=await open(page);
 await expect(history.getByRole('textbox',{name:'Review reason',exact:true})).toHaveCount(0);await expect(history.getByRole('textbox',{name:'Original request reference',exact:true})).toHaveCount(0);
 await expect(history.getByRole('table',{name:'Recorded profile requests',exact:true})).not.toContainText('model-profile-request:');
 const geometry=await history.evaluate(n=>{const frame=n.querySelector('[data-width]'),scroll=n.querySelector('[data-teras-content-region="true"][data-scroll="true"]');return{overflow:frame.scrollWidth-frame.clientWidth,scrollbar:getComputedStyle(scroll).scrollbarWidth};});expect(geometry.overflow).toBeLessThanOrEqual(1);expect(geometry.scrollbar).toBe('thin');
 const details=history.locator("details").filter({has:page.getByRole('table',{name:'Technical details',includeHidden:true})}).first();
 await details.locator('summary').first().click();
 const facts=details.getByRole('table',{name:'Technical details',exact:true});
 await expect(facts).toBeVisible();
 expect(await facts.evaluate(n=>n.parentElement.scrollHeight-n.parentElement.clientHeight)).toBeLessThanOrEqual(1);
 await details.locator('summary').first().click();
 await history.getByRole('button',{name:'View request history',exact:true}).click();const events=page.getByRole('dialog',{name:'Request history',exact:true});await expect(events.getByRole('heading',{name:'Timeline',exact:true})).toBeVisible();await expect(events.getByText('Console test',{exact:true})).toBeVisible();await events.getByText('Event details',{exact:true}).click();await expect(events.getByRole('table',{name:'Event evidence',exact:true}).getByText('oos://receipt/test',{exact:true})).toBeVisible();await expect(events.getByText('request-created',{exact:true})).toBeVisible();await expect(events.getByText('2026-10-08T17:00:00Z',{exact:true})).toBeVisible();
 await events.getByRole('button',{name:'Back to request',exact:true}).click();await history.getByRole('button',{name:'Find by reference',exact:true}).click();await expect(history.getByRole('textbox',{name:'Original request reference',exact:true})).toHaveValue('model-profile-request:console-test');
 await history.getByRole('button',{name:'Review action',exact:true}).click();await page.getByRole('option',{name:'Request changes',exact:true}).click();await expect(history.getByRole('textbox',{name:'Required change 1',exact:true})).toBeEditable();await history.getByRole('button',{name:'Add requested change',exact:true}).click();await expect(history.getByRole('textbox',{name:'Required change 2',exact:true})).toBeVisible();await expect(history.getByRole('button',{name:'Record reviewed action',exact:true})).toBeDisabled();
 const requiredChange=history.getByRole('textbox',{name:'Required change 2',exact:true});
 const reviewAction=history.getByRole('button',{name:'Review action',exact:true});
 await requiredChange.fill('Require the exact reviewed profile revision.');
 await reviewAction.click();
 await page.getByRole('option',{name:'Approve request',exact:true}).click();
 await expect(history.getByText('Your requested changes are kept in this review. Select Request changes to restore them.',{exact:true})).toBeVisible();
 await expect(requiredChange).toHaveCount(0);
 await reviewAction.click();
 await page.getByRole('option',{name:'Request changes',exact:true}).click();
 await expect(requiredChange).toHaveValue('Require the exact reviewed profile revision.');
 await history.screenshot({path:test.info().outputPath('request-history.png')});expect(writes).toEqual([]);expect(errors).toEqual([]);
});
test('explicit reason records evidence automatically; uncertain action reads and retries the same command, then shows canonical success',async({page})=>{
 const {history,writes,errors}=await open(page);await history.getByRole('button',{name:'Review action',exact:true}).click();await page.getByRole('option',{name:'Approve request',exact:true}).click();const submit=history.getByRole('button',{name:'Record reviewed action',exact:true});await history.getByRole('textbox',{name:'Review reason',exact:true}).fill('Reviewed the actual request.');await expect(history.getByRole('textbox',{name:'Decision evidence reference',exact:true})).toHaveCount(0);await expect(submit).toBeEnabled();await submit.click();await expect(history.getByText('Action result needs checking',{exact:true})).toBeVisible();await expect(history.getByRole('button',{name:'Review action',exact:true})).toBeDisabled();await history.getByRole('button',{name:'Check original action',exact:true}).click();await expect(history.getByRole('button',{name:'Retry original reviewed action',exact:true})).toBeEnabled();await history.getByRole('button',{name:'Retry original reviewed action',exact:true}).click();await expect(history.getByText('Review recorded',{exact:true})).toBeVisible();await history.getByRole('button',{name:'View request history',exact:true}).click();await expect(page.getByRole('dialog',{name:'Request history',exact:true}).getByText('Original recorded approval.',{exact:true})).toBeVisible();await page.getByRole('dialog',{name:'Request history',exact:true}).getByRole('button',{name:'Back to request',exact:true}).click();await expect(history.getByRole('button',{name:'Review action',exact:true})).toHaveCount(0);await expect(history.getByRole('button',{name:'Verify implementation',exact:true})).toHaveCount(0);expect(writes.length).toBe(2);expect(writes[0]).toEqual(writes[1]);expect(errors).toEqual([]);
});

test("review draft survives Escape and an interrupted decision is never offered for discard", async ({ page }) => {
  const { history, writes } = await open(page);
  await history.getByRole("button", { name: "Review action", exact: true }).click();
  await page.getByRole("option", { name: "Approve request", exact: true }).click();
  const reason = history.getByRole("textbox", { name: "Review reason", exact: true });
  await reason.fill("Reviewed the actual request.");
  await page.keyboard.press("Escape");
  const guard = page.getByRole("alertdialog", { name: "Discard this review draft?" });
  await expect(guard.getByRole("button", { name: "Keep editing" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(guard).toBeHidden();
  await expect(reason).toHaveValue("Reviewed the actual request.");
  expect(writes).toEqual([]);
  await history.getByRole("button", { name: "Record reviewed action", exact: true }).click();
  await expect(history.getByText("Action result needs checking", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  const leave = page.getByRole("alertdialog", { name: "Leave this review?" });
  await expect(leave.getByRole("button", { name: "Stay here" })).toBeFocused();
  await expect(leave.getByText(/discard/i)).toHaveCount(0);
  await leave.getByRole("button", { name: "Leave review", exact: true }).click();
  await expect(history).toBeHidden();
  expect(writes).toHaveLength(1);
});
