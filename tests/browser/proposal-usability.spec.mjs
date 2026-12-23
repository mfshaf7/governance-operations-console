import { checkProposalNote } from "../support/proposal-note-check.mjs";
import {test,expect} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {proposalCompletionRecord,proposalCompletionRoute} from '../support/proposal-completion-fixture.mjs';
const base=process.env.CONSOLE_TEST_BASE_URL??'http://127.0.0.1:4317';
const fixture=JSON.parse(execFileSync(process.execPath,['--experimental-strip-types','--disable-warning=MODULE_TYPELESS_PACKAGE_JSON','--input-type=module','-e',"import {repositoryUiFixture} from './tests/support/repository-ui-fixture.mjs';process.stdout.write(JSON.stringify(await repositoryUiFixture()));"],{encoding:'utf8'}));
test.use({ actionTimeout: 15000 });
if (!process.env.CONSOLE_BROWSER_SMOKE) test.use({ viewport: { width: 1700, height: 1000 } });
test.setTimeout(90000);
function record(id,title,status='captured') {
 return {...proposalCompletionRecord({proposal_id:`idea-${id}`,record_ref:`openproject://work_packages/${id}`,title,status,triage_summary:status==='captured'?null:'Original review.',decision_notes:null,source:{ingress:'console',surface:'governance-operations-console',native_ref:{},context_ref:{}}}),summaryOnly:false,creationKnown:true};
}
function event(type,id,overrides={}) {return {schema_version:1,event_id:`proposal-event:idea-851:${id}`,proposal_id:'idea-851',record_version:'version-17',event_type:type,status_before:'accepted',status_after:'accepted',actor:{id:'operator:original-reviewer',kind:'operator'},command_id:`command:${id}`,receipt_refs:[`receipt:${id}`],summary:`Original ${type} summary.`,occurred_at:'2026-06-21T08:00:00Z',...overrides};}
async function open(page,options={}) {
 const records=[record(851,'Plan a useful tool'),record(852,'Explore another idea'),...Array.from({length:23},(_,index)=>record(900+index,`Additional current idea ${index+1}`)),record(853,'Older backlog idea')],writes=[],reads=[],errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 let nextFailure=options.nextFailure??0,detailFailure=options.detailFailure??0,historyFailure=options.historyFailure??0,registerFailure=options.registerFailure??0;
 if(options.triaged){records[0].projection.status='triaged';records[0].projection.triage_summary='Recorded constraint: keep data local; no cloud synchronization.';}
 if(options.history){
  const r=records[0];r.projection.status='implemented';r.projection.route=proposalCompletionRoute();r.projection.decision_notes='LATEST NOTES MUST NOT REWRITE THE ORIGINAL';
  r.history.events=[event('disposition-recorded','original',{decision:{type:'disposition',outcome:'accepted',notes:'Original decision to preserve.',route:proposalCompletionRoute('prototype')}})];r.history.next_cursor='activity-page:2';
 }
 let releaseCommand;const commandGate=options.pendingCommand?new Promise(resolve=>{releaseCommand=resolve;}):Promise.resolve();
 await page.route('**/api/**',async route=>{
  const request=route.request(),url=new URL(request.url()),path=url.pathname;
  if(request.method()==='POST'){
   const body=request.postDataJSON();writes.push({path,body});
   if(path.endsWith('/commands')){await commandGate;
    if(options.commandConflict){
      const row=records.find(record=>record.projection.proposal_id===body.proposalId);
      row.projection={...row.projection,title:'Revised proposal from another session',record_version:'version-18'};
      row.history={...row.history,record_version:'version-18'};
      return route.fulfill({status:409,json:{mode:'live',status:'offline',code:'proposal_version_stale',error:'Proposal source state changed. Refresh before submitting the command.'}});
    }
    if(options.commandSuccess){
      const row=records.find(record=>record.projection.proposal_id===body.proposalId);
      row.projection={...row.projection,status:'triaged',record_version:'version-18',triage_summary:body.payload.summary};
      const recorded=event('triaged','new-review',{proposal_id:body.proposalId,record_version:'version-18',status_before:'captured',status_after:'triaged',summary:body.payload.summary,command_id:body.commandId});
      row.history={...row.history,record_version:'version-18',events:[recorded]};
      return route.fulfill({status:201,json:{schema_version:1,command_id:body.commandId,replayed:false,projection:row.projection,history:row.history,event:recorded,receipt:{owner:'operator-orchestration-service',receipt_ref:'receipt:new-review',record_ref:row.projection.record_ref,record_version:'version-18',recorded_at:recorded.occurred_at}}});
    }
    return route.fulfill({status:503,json:{mode:'live',status:'offline',code:'source_unavailable',error:'The workflow could not confirm this request. Your draft is retained.'}});}
   if(path==='/api/proposals/capture-result')return route.fulfill({json:options.captureResult==='found'?{status:'found',proposalId:'idea-853'}:{status:'not-found',proposalId:null}});
   if(path==='/api/proposals')return route.fulfill({status:502,json:{mode:'live',status:'offline',code:'proposal_capture_unknown',error:'The response was interrupted.'}});
   return route.fulfill({status:503,json:{mode:'live',status:'offline',code:'synthetic_source_unavailable',error:'Synthetic write not configured.'}});
  }
  reads.push({path,query:Object.fromEntries(url.searchParams),counts:request.headers()["x-proposal-counts"]});
  if(path==='/api/console/operator-identity')return route.fulfill({json:{mode:'live',identity:{
    principal:{reference:'operator:proposal-browser-test',displayName:'Proposal tester'},
    session:{authenticationState:'authenticated',expiresAt:'2030-01-01T00:00:00Z'},
    source:{mode:'live',freshness:'current'},access:{roles:[],authorities:[]}
  }}});
  if(path==='/api/console/capabilities')return route.fulfill({json:fixture.capabilities});
  if(path==='/api/workspace-continuity')return route.fulfill({json:fixture.continuity});
  if(path==='/api/proposals'){
   const selectedStatus=url.searchParams.get('status')??'all';
   if(options.linkedRead && options.linkedRead.unavailable &&
      (url.searchParams.get('view')==='summary' || ['done','retired'].includes(selectedStatus))) {
    return route.fulfill({status:502,json:{mode:'live',status:'offline',error:'Linked Delivery status could not be verified.'}});
   }
   if(options.linkedRead && ['done','retired'].includes(selectedStatus)) {
    const row=structuredClone(records[0]);
    row.projection.status='accepted';
    row.projection.delivery_ref='openproject://work_packages/1901';
    row.deliveryLink={sourceState:'current',recordRef:row.projection.delivery_ref,status:selectedStatus,observedAt:new Date().toISOString()};
    return route.fulfill({json:{mode:'live',status:'current',observedAt:new Date().toISOString(),records:[{...row,summaryOnly:true,history:{...row.history,events:[],next_cursor:null}}],page:{source_total:1,selector:{query:'',status:selectedStatus,ingress:'all'},next_cursor:null}}});
   }
   if (options.reviewGate && url.searchParams.get('status') === 'review' && !url.searchParams.has('view')) await options.reviewGate;
   if (options.disconnected) return route.fulfill({json:{
    mode: 'disconnected-preview', status: 'current', observedAt: new Date().toISOString(), records: [],
   }});
   if (options.summaryRead && url.searchParams.get('view') === 'summary') {
    return options.summaryRead(route, url.searchParams);
   }
   if (options.summaryCounts && url.searchParams.get('view') === 'summary') {
    return route.fulfill({json:{counts:options.summaryCounts,next_cursor:null}});
   }
   if(registerFailure)return route.fulfill({status:registerFailure,json:{mode:'live',status:'offline',code:'synthetic_source_unavailable',error:'The proposal backlog is unavailable.'}});
   const query=(url.searchParams.get('query')??'').trim().toLowerCase(),cursor=url.searchParams.get('cursor'),second=cursor==='page:2';
   if(second&&nextFailure)return route.fulfill({status:nextFailure,json:{mode:'live',status:'offline',code:'synthetic_source_unavailable',error:'The next page is unavailable.'}});
   const noMatches=query==='no-match';
   const found=noMatches?[]:query==='older'?(second?[records.at(-1)]:[]):second?[records.at(-1)]:records.slice(0,-1);
   const opening=options.openingSummary && request.headers()["x-proposal-counts"]==="include" ?
    {openingSummary:options.openingSummary()} : {};
   return route.fulfill({json:{...opening,mode:'live',status:'current',observedAt:new Date().toISOString(),records:found.map(r=>({...r,summaryOnly:true,history:{...r.history,events:[],next_cursor:null}})),page:{source_total:noMatches?0:options.sourceTotal??records.length,selector:{query,status:url.searchParams.get('status')??'all',ingress:url.searchParams.get('ingress')??'all'},next_cursor:second||noMatches?null:'page:2'}}});
  }
  if(path==='/api/proposals/idea-851/history'){
   if(historyFailure)return route.fulfill({status:historyFailure,json:{mode:'live',status:'offline',code:'synthetic_source_unavailable',error:'History is temporarily unavailable.'}});
   return route.fulfill({json:{...records[0].history,events:[event('implementation-reconciled','implementation',{status_after:'implemented',occurred_at:'2026-06-22T08:00:00Z'})],next_cursor:null}});
  }
  const match=/^\/api\/proposals\/(idea-[0-9]+)$/.exec(path);
  if(match){if(detailFailure)return route.fulfill({status:detailFailure,json:{mode:'live',status:'offline',code:'synthetic_source_unavailable',error:'The selected proposal could not be loaded.'}});const found=records.find(r=>r.projection.proposal_id===match[1]);return found?route.fulfill({json:found}):route.fulfill({status:404,json:{mode:'live',status:'offline',code:'synthetic_source_unavailable',error:'No such proposal.'}});}
  return route.abort();
 });
 await page.goto(base,{waitUntil:'domcontentloaded',timeout:90000});
 await page.waitForFunction(()=>{const n=document.querySelector('button[title="Open PROPOSAL"]'),k=n&&Object.keys(n).find(k=>k.startsWith('__reactProps$'));return Boolean(k);});
 await page.locator('button[title="Open PROPOSAL"]').click();
 await expect(page.locator('[data-proposal-control-surface="true"]')).toBeVisible();
 return {records,writes,reads,errors,releaseCommand,failRegister:()=>{registerFailure=503;},recoverPage:()=>{nextFailure=0;},recoverDetails:()=>{detailFailure=0;},recoverHistory:()=>{historyFailure=0;},recoverRegister:()=>{registerFailure=0;}};
}
async function hub(page,title='Plan a useful tool'){
 await page.getByRole('row').filter({hasText:title}).click();
 await page.locator('[data-proposal-open-hub-action="true"]').click();
 await expect(page.getByRole('dialog',{name:'Proposal Hub',exact:true})).toBeVisible();
}
async function workflow(page,title){await hub(page,title);await page.locator('[data-proposal-hub-primary-action="true"]').click();const dialog=page.getByRole('dialog',{name:'Proposal Triage',exact:true});await expect(dialog).toBeVisible();return dialog;}

async function stubAdvisorConversationOwner(page) {
 const records = new Map();
 await page.route('**/api/saved-work/advisor-conversation/**', async route => {
  const request = route.request();
  const id = decodeURIComponent(new URL(request.url()).pathname.split('/').at(-1));
  if (request.method() === 'POST') {
   const input = request.postDataJSON();
   records.set(id, {
    revision: input.expected_revision + 1,
    payload_json: input.payload_json,
    content_digest: 'sha256:' + createHash('sha256').update(input.payload_json).digest('hex'),
    acknowledgement_id: 'working:' + input.command_id,
    saved_at: new Date().toISOString(),
   });
  }
  return route.fulfill({ json: {
   mode: 'live',
   operatorId: 'operator:fixture',
   snapshot: { kind: 'advisor-conversation', subject_id: id, record: records.get(id) ?? null, recoveries: [] },
  } });
 });
}

for (const disconnected of [true, false]) {
 test(`status filters keep the Proposal summary steady in ${disconnected ? "disconnected preview" : "connected mode"}`, async ({page}) => {
  let finishReview;
  const reviewGate = new Promise(resolve => { finishReview = resolve; });
  const { reads, records } = await open(page, { disconnected, reviewGate,
   summaryCounts:{captured:26,triaged:0,parked:0,done:0,retired:0,"ready-to-route":0,"waiting-on-repository":0,"waiting-on-source":0},
  });
  const summary = page.locator('[data-teras-record-control-summary-panel]');
  const review = summary.getByRole('button', {name:/^Review \d+$/});
  const loading = page.locator('[data-proposal-register] [data-teras-loading]');
  const summaryReads = () => reads.filter(read => read.path === '/api/proposals' && read.query.view === 'summary').length;
  try {
   await expect(review).toBeVisible();
   const summaryText = await summary.innerText();
   const readsBefore = summaryReads();
   if (!disconnected) await expect(review.locator("[data-teras-summary-value]")).toHaveText(String(records.length));
   const register = page.locator('[data-proposal-register]');
   const rowsBefore = await register.getByRole('row').count();
   await review.click();
   await expect(review).toHaveAttribute('aria-pressed','true');
   if (disconnected) {
    await expect.poll(() => register.getByRole('row').count()).toBeLessThan(rowsBefore);
    expect(reads.some(read => read.path === '/api/proposals' && read.query.status === 'review')).toBe(false);
   } else {
    await expect(loading).toBeVisible();
   }
   expect(await summary.innerText()).toBe(summaryText);
   expect(summaryReads()).toBe(readsBefore);
   await expect(page.locator('[data-proposal-selected-launcher] [data-teras-loading]')).toHaveCount(0);
   finishReview();
   await expect(loading).toHaveCount(0);
   await expect(review).toHaveAttribute('aria-pressed','true');
  } finally {
   finishReview();
  }
 });
}

test('advisor request includes real proposal observations and keeps missing evidence explicit without submitting work',async({page})=>{
 const h=await open(page);let sent;
 await stubAdvisorConversationOwner(page);
 await page.route('**/api/advisor-interaction',route=>{sent=route.request().postDataJSON();return route.fulfill({json:{intent:'answer',message:'Synthetic explanation only.',edits:[],evidence:{profileId:'agent-console-assistant-v1',auditRef:'audit:synthetic',contextRef:'context:synthetic'}}});});
 const dialog=await workflow(page,'Plan a useful tool');
 await dialog.getByRole('textbox',{name:'Summary',exact:true}).fill('Retained manual summary');
 await dialog.getByRole('textbox',{name:'Proposal triage advisor prompt',exact:true}).fill('What is still unknown about this proposal?');
 await dialog.getByRole('button',{name:'run',exact:true}).click();
 await expect.poll(()=>sent?.scope?.role).toBe('proposal-triage');
 const context=JSON.parse(sent.scope.context);
 expect(context.observations.title).toBe('Plan a useful tool');
 expect(context.observations.projectionState).toBe('current');
 expect(context.observations.handoffRule).toBeTruthy();
 expect(context.coverage.referencesAreLoadedContents).toBe(false);
 expect(context.coverage.unavailable).toContain('Repository contents');
 await expect(dialog.getByRole('textbox',{name:'Summary',exact:true})).toHaveValue('Retained manual summary');
 expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test('Disposition advisor receives recorded triage knowledge without submitting a decision',async({page})=>{
 const h=await open(page,{triaged:true});let sent;
 await stubAdvisorConversationOwner(page);
 await page.route('**/api/advisor-interaction',route=>{sent=route.request().postDataJSON();return route.fulfill({json:{intent:'answer',message:'Synthetic context inspection only.',edits:[],evidence:{profileId:'agent-console-assistant-v1',auditRef:'audit:synthetic',contextRef:'context:synthetic'}}});});
 await hub(page);await page.locator('[data-proposal-hub-primary-action="true"]').click();
 const dialog=page.getByRole('dialog',{name:'Proposal Disposition',exact:true});await expect(dialog).toBeVisible();
 const expand=dialog.getByTitle('Expand advisor');if(await expand.count())await expand.click();
 await dialog.getByRole('textbox',{name:'Proposal disposition advisor prompt',exact:true}).fill('Which recorded constraints should inform this decision?');
 await dialog.getByRole('button',{name:'run',exact:true}).click();
 await expect.poll(()=>sent?.scope?.role).toBe('proposal-disposition');
 const context=JSON.parse(sent.scope.context),source=h.records[0].projection;
 expect(context.observations.recordedTriage).toEqual({summary:source.triage_summary,sourceRef:source.record_ref,sourceRevision:source.record_version});
 expect(sent.scope.fields.map(field=>field.key)).not.toContain('triageSummary');
 expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test('advisor conversation restores from private owner input and carries follow-ups without automatic inference or project crossover',async({page})=>{
 const h=await open(page),records=new Map(),sent=[],preserved=[]; let historyUnavailable=false,saveUnavailable=false;
 await page.route('**/api/saved-work/advisor-conversation/**',async route=>{
  const id=decodeURIComponent(new URL(route.request().url()).pathname.split('/').at(-1));
  if(historyUnavailable)return route.fulfill({status:503,json:{error:'Saved conversation temporarily unavailable.'}});
  if(route.request().method()==='POST'){
   if(saveUnavailable)return route.fulfill({status:503,json:{error:'Conversation save temporarily unavailable.'}});
   const input=route.request().postDataJSON(),before=records.get(id);
   if(new URL(route.request().url()).searchParams.get('action')==='preserve')preserved.push(input);
   else{
    if((before?.revision??0)!==input.expected_revision)return route.fulfill({status:409,json:{error:'Another session saved this conversation.'}});
    records.set(id,{revision:input.expected_revision+1,payload_json:input.payload_json,content_digest:'sha256:'+createHash('sha256').update(input.payload_json).digest('hex'),acknowledgement_id:'working:'+input.command_id,saved_at:new Date().toISOString()});
   }
  }
  return route.fulfill({json:{mode:'live',operatorId:'operator:fixture',snapshot:{kind:'advisor-conversation',subject_id:id,record:records.get(id)??null,recoveries:[]}}});
 });
 const answer='Synthetic working discussion: keep data local. This is not an approval.';
 await page.route('**/api/advisor-interaction',route=>{sent.push(route.request().postDataJSON());return route.fulfill({json:{intent:'answer',message:answer,edits:[],evidence:{profileId:'agent-console-assistant-v1',auditRef:'audit:synthetic',contextRef:'context:synthetic'}}});});
 let dialog=await workflow(page,'Plan a useful tool');
 await dialog.getByRole('textbox',{name:'Proposal triage advisor prompt',exact:true}).fill('Let us discuss keeping project data local.');
 await dialog.getByRole('button',{name:'run',exact:true}).click();
 await expect.poll(()=>[...records.values()].some(row=>{const value=JSON.parse(row.payload_json);return value.turns.length===2&&value.pending===null;})).toBe(true);
 const originalPrompt=dialog.getByRole('textbox',{name:'Proposal triage advisor prompt',exact:true});
 saveUnavailable=true;
 await originalPrompt.fill('Unsent follow-up retained privately.');
 await dialog.getByRole('button',{name:'Conversation recovery options',exact:true}).click();
 const saveRecovery=page.getByRole('dialog',{name:'Conversation couldn’t be saved',exact:true});
 await expect(saveRecovery.getByRole('button',{name:'Retry saving',exact:true})).toBeVisible();
 await expect(saveRecovery.getByRole('button',{name:'Continue without history',exact:true})).toHaveCount(0);
 saveUnavailable=false;
 await saveRecovery.getByRole('button',{name:'Retry saving',exact:true}).click();
 await expect(originalPrompt).toHaveValue('Unsent follow-up retained privately.');
 await expect.poll(()=>[...records.values()].some(row=>JSON.parse(row.payload_json).draftPrompt==='Unsent follow-up retained privately.')).toBe(true);
 async function reopen(name){
  await page.evaluate(()=>localStorage.clear());await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>{const node=document.querySelector('button[title="Open PROPOSAL"]');return node&&Object.keys(node).some(key=>key.startsWith('__reactProps$'));});
  await page.locator('button[title="Open PROPOSAL"]').click();return workflow(page,name);
 }
 async function recoverConversation() {
  await dialog.getByRole('button',{name:'Conversation recovery options',exact:true}).click();
  return page.getByRole('dialog',{name:/Conversation history unavailable|Choose a conversation copy/});
 }
 dialog=await reopen('Plan a useful tool');
 await expect(dialog.getByText(answer,{exact:true})).toBeVisible();expect(sent).toHaveLength(1);
 await expect(dialog.getByRole('textbox',{name:'Proposal triage advisor prompt',exact:true})).toHaveValue('Unsent follow-up retained privately.');
 historyUnavailable=true; dialog=await reopen('Plan a useful tool');
 await expect(dialog.getByRole('button',{name:'Conversation recovery options',exact:true})).toBeVisible();
 await dialog.getByRole('textbox',{name:'Proposal triage advisor prompt',exact:true}).fill('What did we discuss about data storage?');
 await expect(dialog.getByRole('button',{name:'run',exact:true})).toBeDisabled();expect(sent).toHaveLength(1);
 let recovery=await recoverConversation();
 historyUnavailable=false;await recovery.getByRole('button',{name:'Retry loading history',exact:true}).click();
 await expect(recovery).toBeHidden();
 await expect(dialog.getByText(answer,{exact:true})).toBeVisible();expect(sent).toHaveLength(1);
 await expect(dialog.getByRole('textbox',{name:'Proposal triage advisor prompt',exact:true})).toHaveValue('What did we discuss about data storage?');
 await dialog.getByRole('textbox',{name:'Proposal triage advisor prompt',exact:true}).fill('What did we discuss about data storage?');
 await dialog.getByRole('button',{name:'run',exact:true}).click();
 await expect.poll(()=>sent.length).toBe(2);
 expect(sent[1].conversation).toEqual([{role:'operator',text:'Let us discuss keeping project data local.'},{role:'advisor',text:answer}]);
 await expect.poll(()=>[...records.values()].some(row=>JSON.parse(row.payload_json).turns.length===4)).toBe(true);
 const priorRecords=JSON.stringify([...records]);historyUnavailable=true;
 dialog=await reopen('Plan a useful tool');
 recovery=await recoverConversation();
 await recovery.getByRole('button',{name:'Continue without history',exact:true}).click();
 await dialog.getByRole('textbox',{name:'Proposal triage advisor prompt',exact:true}).fill('Temporary discussion without saved history.');
 await dialog.getByRole('button',{name:'run',exact:true}).click();await expect.poll(()=>sent.length).toBe(3);
 expect(sent[2].conversation).toEqual([]);
 await expect(dialog.getByText(answer,{exact:true})).toBeVisible();expect(JSON.stringify([...records])).toBe(priorRecords);
 recovery=await recoverConversation();
 historyUnavailable=false;await recovery.getByRole('button',{name:'Load server conversation',exact:true}).click();
 await expect.poll(()=>preserved.length).toBeGreaterThan(0);
 expect(JSON.parse(preserved[0].raw_value).turns[0].text).toBe('Temporary discussion without saved history.');
 await expect(dialog.getByText('Let us discuss keeping project data local.',{exact:true})).toBeVisible();
 expect(JSON.stringify([...records])).toBe(priorRecords);expect(sent).toHaveLength(3);
 dialog=await reopen('Explore another idea');
 await dialog.getByRole('textbox',{name:'Proposal triage advisor prompt',exact:true}).fill('Summarize this separate idea.');
 await dialog.getByRole('button',{name:'run',exact:true}).click();
 await expect.poll(()=>sent.length).toBe(4);expect(sent[3].conversation).toEqual([]);
 expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test('primary agent includes a visited project only after explicit choice, with readback and separate project conversations',async({page})=>{
 const h=await open(page),sent=[];
 await page.route('**/api/saved-work/advisor-conversation/**',route=>route.fulfill({json:{mode:'disconnected-preview'}}));
 await page.route('**/api/agent-interaction*',route=>{
  if(route.request().method()==='GET')return route.fulfill({json:{checkedAt:new Date().toISOString(),endpoint:null,freshness:'live',model:'agent-console-assistant-v1',modelCount:1,observedAt:new Date().toISOString(),provider:'governed-ai-gateway',safetyMode:'oos-session/cgg-model-safe/governed-ai/manual-operator-request',status:'online'}});
  if(route.request().method()==='DELETE')return route.fulfill({json:{closed:true}});
  const input=route.request().postDataJSON();sent.push(input);
  return route.fulfill({body:'Synthetic read-only explanation.',headers:{'Content-Type':'text/plain','X-Agent-Context-Admitted':'true','X-Agent-CGG-Receipt':'cgg:synthetic','X-Agent-Context-Artifact':'sha256:'+'a'.repeat(64),'X-Agent-Invocation':'invocation:synthetic','X-Agent-Receipt':'receipt:synthetic','X-Agent-Receipt-Digest':'sha256:'+'b'.repeat(64),'X-Agent-Session':'session:synthetic',
    'X-Agent-Project-Context':encodeURIComponent(JSON.stringify({selection:input.selectedProject,title:'Current recorded item',revision:'version-17',coverage:'Current recorded facts; linked files not loaded.'}))}});
 });
 await page.getByRole('row').filter({hasText:'Plan a useful tool'}).click();
 await page.keyboard.press('Escape');
 const agent=page.locator('[data-agent-console-dock][aria-label="Agent Console"]');
 const select=agent.getByRole('combobox',{name:'Item context',exact:true});
 await expect(select).toBeVisible();await expect(select).toHaveValue('');expect(sent).toHaveLength(0);
 await select.selectOption('proposal:idea-851');
 const prompt=agent.getByRole('textbox',{name:'Agent terminal command input',exact:true});
 await expect(agent.locator('.model-dock-context-title')).toContainText('Plan a useful tool');
 await prompt.fill('Explain this selected project.');await agent.getByRole('button',{name:'Run agent command',exact:true}).click();
 await expect.poll(()=>sent.length).toBe(1);expect(sent[0].selectedProject).toEqual({kind:'proposal',id:'idea-851'});
 expect(sent[0]).not.toHaveProperty('body');expect(sent[0].conversation).toEqual([]);
 await expect(agent.locator('.terminal-transcript')).toContainText('Current recorded item · version-17');
 await expect(agent.locator('.terminal-transcript')).toContainText('Synthetic read-only explanation.');
 await page.screenshot({path:test.info().outputPath('selected-project-context.png')});
 await page.locator('button[title="Open PROPOSAL"]').click();
 await page.getByRole('row').filter({hasText:'Explore another idea'}).click();await page.keyboard.press('Escape');
 await select.selectOption('proposal:idea-852');await prompt.fill('Explain the other project.');await agent.getByRole('button',{name:'Run agent command',exact:true}).click();
 await expect.poll(()=>sent.length).toBe(2);expect(sent[1].selectedProject).toEqual({kind:'proposal',id:'idea-852'});expect(sent[1].conversation).toEqual([]);
 expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test('register replaces pages, selected records load independently, and sparse search reaches older records',{ tag: "@smoke" }, async({page})=>{
 const h=await open(page);
 await expect(page.getByRole('row').filter({hasText:'Plan a useful tool'})).toBeVisible();
 await expect(page.getByRole('row').filter({hasText:'Plan a useful tool'}).getByRole('cell').first()).toHaveText('01');
 const pagination=page.getByRole('navigation',{name:'Proposal pages',exact:true});
 await expect(pagination).toContainText('Showing 1–25 · Page 1');
 const footer=await pagination.boundingBox(),body=await page.locator('[data-proposal-register="standard"]').boundingBox();
 expect(footer.y).toBeGreaterThanOrEqual(body.y+body.height);
 const inspect = page.getByRole('row').filter({hasText:'Plan a useful tool'}).getByRole('button',{name:'Inspect',exact:true});
 const inspectHeight = (await inspect.boundingBox()).height;
 for (const name of ['Previous', 'Next']) {
   const button = pagination.getByRole('button', {name, exact:true});
   const {height} = await button.boundingBox();
   expect(height).toBeGreaterThanOrEqual(24);
   expect(height).toBeLessThan(inspectHeight);
   await expect(button).toHaveAttribute('data-emphasis', 'primary');
 }
 let releasePage;
 const holdPage=new Promise(resolve=>{releasePage=resolve;});
 await page.route(url=>url.pathname==='/api/proposals'&&url.searchParams.get('cursor')==='page:2',async route=>{
   await holdPage;
   await route.fallback();
 });
 await page.getByRole('button',{name:'Next',exact:true}).click();
 await expect(pagination.locator('[data-teras-loading-signal]')).toBeVisible();
 await expect(pagination.getByRole('button',{name:'Next',exact:true})).toBeDisabled();
 await expect(page.getByRole('row').filter({hasText:'Plan a useful tool'}).first()).toBeVisible();
 releasePage();
 await expect(page.getByRole('row').filter({hasText:'Older backlog idea'})).toBeVisible();
 await expect(page.getByRole('row').filter({hasText:'Older backlog idea'}).getByRole('cell').first()).toHaveText('26');
 await expect(pagination).toContainText('Showing 26–26 · Page 2');
 await expect(page.getByRole('row').filter({hasText:'Plan a useful tool'})).toHaveCount(0);
 await page.getByRole('button',{name:'Previous',exact:true}).click();
 await expect(page.getByRole('row').filter({hasText:'Plan a useful tool'})).toBeVisible();
 await expect(page.getByRole('row').filter({hasText:'Plan a useful tool'}).getByRole('cell').first()).toHaveText('01');
 await page.getByRole('searchbox',{name:'Search proposals',exact:true}).fill('older');
 await expect(page.getByRole('row').filter({hasText:'Older backlog idea'})).toBeVisible();
 await expect(page.getByRole('row').filter({hasText:'Older backlog idea'}).getByRole('cell').first()).toHaveText('01');
 await expect(pagination).toContainText('Showing 1–1 · Page 1');
 expect(h.reads.filter(r=>r.path.includes('/history'))).toHaveLength(0);
 expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

for(const status of [503,403])test(`page failure ${status} preserves readable recovery or clears denied data`,async({page})=>{
 const h=await open(page,{nextFailure:status});await expect(page.getByRole('row').filter({hasText:'Plan a useful tool'})).toBeVisible();
 await page.getByRole('button',{name:'Next',exact:true}).click();
 const notice=status===403?page.locator('[data-proposal-register]'):page.getByRole('navigation',{name:'Proposal pages'});
 await expect(notice.getByRole('alert')).toContainText(status===403?'Access denied':'The next page is unavailable.');
 if(status===403)await expect(page.getByRole('navigation',{name:'Proposal pages'})).toHaveCount(0);
 if(status===403)await expect(page.getByRole('row').filter({hasText:'Plan a useful tool'})).toHaveCount(0);
 else await expect(page.getByRole('row').filter({hasText:'Plan a useful tool'})).toBeVisible();
 h.recoverPage();await notice.getByRole('button',{name:status===403?'Check access again':'Retry',exact:true}).click();
 await expect(page.getByRole('row').filter({hasText:status===403?'Plan a useful tool':'Older backlog idea'})).toBeVisible();
 expect(h.errors).toEqual([]);
});

test('source error offers retry without substituting preview records',{ tag: "@smoke" }, async({page})=>{
 const h=await open(page,{registerFailure:503});
 const failedLoad=page.locator('[data-proposal-register]').getByRole('alert');
 await expect(page.getByRole('navigation',{name:'Proposal pages'})).toHaveCount(0);
 await expect(failedLoad.getByRole('button',{name:'Retry'})).toBeVisible();
 const noMatches=page.getByText('No proposal records match the current search and filters.',{exact:true});
 await expect(failedLoad).toBeVisible();
 await expect(page.getByText('The proposal backlog is unavailable.',{exact:true})).toBeVisible();
 await expect(noMatches).toHaveCount(0);
 await expect(page.getByRole('row').filter({hasText:'Plan a useful tool'})).toHaveCount(0);

 h.recoverRegister();
 await failedLoad.getByRole('button',{name:'Retry',exact:true}).click();
 await expect(page.getByRole('row').filter({hasText:'Plan a useful tool'})).toBeVisible();
 await page.getByRole('searchbox',{name:'Search proposals',exact:true}).fill('no-match');
 await expect(noMatches).toBeVisible();
 await expect(failedLoad).toHaveCount(0);
 await expect(page.locator('[data-proposal-register]').getByRole('button',{name:'Retry',exact:true})).toHaveCount(0);
 expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test('history keeps original decision, loads later events and supports retry',async({page})=>{
 const h=await open(page,{history:true,historyFailure:503});
 await page.getByRole('row').filter({hasText:'Plan a useful tool'}).click();
 await page.getByRole('button',{name:'View History',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Proposal History',exact:true});await expect(dialog).toBeVisible();
 await expect(dialog).toContainText('Original decision to preserve.');await expect(dialog).not.toContainText('LATEST NOTES MUST NOT REWRITE THE ORIGINAL');
 await expect(dialog).toContainText('History is temporarily unavailable.');
 h.recoverHistory();await dialog.getByRole('alert').getByRole('button',{name:'Retry',exact:true}).click();await expect(dialog).toContainText('Implementation confirmed');
 await expect(dialog.getByRole('button',{name:'Load more history',exact:true})).toHaveCount(0);
 const implementation = dialog.getByRole('button',{name:/^Implementation confirmed,/});
 await implementation.click();
 await expect(implementation).toHaveAttribute('aria-pressed','true');
 const entry=dialog.getByRole('region',{name:'Event details',exact:true});
 await expect(entry.getByRole('heading',{name:'Implementation confirmed',exact:true})).toBeVisible();
 await entry.getByText('Technical details',{exact:true}).click();
 await expect(entry).toContainText('operator:original-reviewer');
 await expect(entry).toContainText('receipt:implementation');
 const decision=dialog.getByRole('button',{name:/^Decision recorded,/});
 await decision.focus();
 await decision.press('Enter');
 await expect(decision).toHaveAttribute('aria-pressed','true');
 await expect(implementation).toHaveAttribute('aria-pressed','false');
 await expect(entry).toContainText('Original decision to preserve.');
 await expect(entry).not.toContainText('receipt:implementation');
 expect(h.errors).toEqual([]);
 await page.screenshot({path:test.info().outputPath('proposal-history.png')});
});

test('held command prevents duplicate submission, retains draft on failure and explains the result',async({page})=>{
 const h=await open(page,{pendingCommand:true}),dialog=await workflow(page);
 await dialog.getByRole('textbox',{name:'Summary',exact:true}).fill('Original operator review.');
 await dialog.getByRole('button',{name:'Record review',exact:true}).click();
 const pending=page.getByRole('dialog',{name:'Updating proposal',exact:true});await expect(pending).toBeVisible();
 await page.keyboard.press('Escape');await expect(pending).toBeVisible();expect(h.writes.filter(r=>r.path.endsWith('/commands'))).toHaveLength(1);
 h.releaseCommand();const failure=page.getByRole('dialog',{name:'Check the original update',exact:true});
 await failure.getByRole('button',{name:'Check original update',exact:true}).click();
 const recovery=page.getByRole('dialog',{name:'Original update awaiting confirmation',exact:true});
 await expect(recovery.getByRole('button',{name:'Retry original update',exact:true})).toBeVisible();
 expect(h.writes.filter(row=>row.path.endsWith('/commands'))).toHaveLength(1);
 await page.keyboard.press('Escape');
 await expect(dialog.getByRole('textbox',{name:'Summary',exact:true})).toHaveValue('Original operator review.');
 expect(h.errors).toEqual([]);
});

test('successful review refreshes the actual selected record and shows the next action',async({page})=>{
 const summaryCounts={captured:26,triaged:0,parked:0,done:0,retired:0,"ready-to-route":0,"waiting-on-repository":0,"waiting-on-source":0};
 const h=await open(page,{commandSuccess:true,summaryCounts});
 const countReads=()=>h.reads.filter(r=>r.path==='/api/proposals' && r.query.view==='summary').length;
 await expect.poll(countReads).toBe(1);
 const dialog=await workflow(page,'Explore another idea');
 expect(countReads()).toBe(1);
 summaryCounts.captured=25;
 summaryCounts.triaged=1;
 const confirmation=dialog.getByRole('region',{name:'Triage Gate',exact:true});
 await dialog.getByRole('textbox',{name:'Summary',exact:true}).fill('Reviewed the second idea.');
 await expect(confirmation).toHaveCSS('--panel-rgb',/^255,\s*193,\s*90$/);
 await dialog.getByRole('button',{name:'Record review',exact:true}).click();
 const result=page.getByRole('dialog',{name:'Review saved',exact:true});await expect(result.getByRole('table',{name:'Updated proposal'})).toContainText('Explore another idea');
 await result.getByRole('button',{name:'Open disposition',exact:true}).click();
 const disposition=page.getByRole('dialog',{name:'Proposal Disposition',exact:true});await expect(disposition).toBeVisible();
 await disposition.getByRole('button',{name:/Triage.*Done/}).click();
 await expect(dialog.getByRole('textbox',{name:'Summary',exact:true})).toHaveValue('Reviewed the second idea.');
 await expect(confirmation).toHaveCSS('--panel-rgb',/^130,\s*236,\s*151$/);
 await expect(dialog.getByRole('button',{name:'Record review',exact:true})).toHaveCount(0);
 expect(h.writes.filter(row=>row.path.endsWith('/commands'))).toHaveLength(1);expect(h.writes[0].body.proposalId).toBe('idea-852');expect(h.errors).toEqual([]);
 await expect.poll(countReads,{timeout:4500}).toBe(2);
 expect(h.reads.filter(r=>r.path==='/api/proposals/idea-852')).toHaveLength(2);
});

test('selected detail failure blocks workflow until an exact-source retry succeeds',async({page})=>{
 const h=await open(page,{detailFailure:503});await hub(page);
 const dialog=page.getByRole('dialog',{name:'Proposal Hub',exact:true});await expect(dialog).toContainText('The selected proposal could not be loaded.');
 await expect(dialog.locator('[data-proposal-hub-primary-action="true"]')).toHaveCount(0);
 h.recoverDetails();await dialog.getByRole('button',{name:'Retry',exact:true}).click();
 await expect(dialog.locator('[data-proposal-hub-primary-action="true"]')).toBeVisible();expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test("Triage applies the submitted character limit below Summary", { tag: "@smoke" }, async ({page}) => {
  const h = await open(page);
  const dialog = await workflow(page);
  await checkProposalNote(dialog, "Summary");
  const action = dialog.getByRole("button", {name:"Record review", exact:true});
  await expect(action).toBeEnabled();
  await dialog.getByRole("textbox", {name:"Summary", exact:true}).fill("   ");
  await expect(action).toBeDisabled();
  expect(h.writes).toEqual([]);
});

for(const outcome of ['found','not-found'])test(`capture interruption ${outcome} reuses the original capture identity`,async({page})=>{
 const h=await open(page,{captureResult:outcome});await page.getByRole('button',{name:'Capture Proposal',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Capture Proposal',exact:true});await dialog.getByRole('textbox',{name:'Proposal title',exact:true}).fill('An original idea');await dialog.getByRole('textbox',{name:'Proposal context',exact:true}).fill('The original context to preserve.');
 await dialog.getByRole('button',{name:'Create proposal',exact:true}).click();
 if(outcome==='found'){await expect(dialog).toHaveCount(0);expect(h.writes.filter(r=>r.path==='/api/proposals')).toHaveLength(1);}
 else{
  await expect(dialog.getByRole('button',{name:'Check capture result',exact:true})).toBeVisible();await expect(dialog.getByRole('textbox',{name:'Proposal title',exact:true})).toBeDisabled();
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>{const n=document.querySelector('button[title="Open PROPOSAL"]'),k=n&&Object.keys(n).find(k=>k.startsWith('__reactProps$'));return Boolean(k&&n[k].onClick);});
  await page.locator('button[title="Open PROPOSAL"]').click();
  await expect(dialog.getByRole('textbox',{name:'Proposal title',exact:true})).toHaveValue('An original idea');
  await expect(dialog.getByRole('textbox',{name:'Proposal context',exact:true})).toHaveValue('The original context to preserve.');
  expect(h.writes.filter(row=>row.path==='/api/proposals')).toHaveLength(1);
  await dialog.getByRole('button',{name:'Check capture result',exact:true}).click();await expect(dialog.getByRole('button',{name:'Retry original capture',exact:true})).toBeVisible();
  await dialog.getByRole('button',{name:'Retry original capture',exact:true}).click();await expect.poll(()=>h.writes.filter(r=>r.path==='/api/proposals').length).toBe(2);
  const originals=h.writes.filter(r=>r.path==='/api/proposals');expect(originals[0].body).toEqual(originals[1].body);
 }
 expect(h.errors).toEqual([]);
});

for(const width of [1280,1700])test(`Proposal form stays within the baseline at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});const h=await open(page),dialog=await workflow(page);
 const box=await dialog.boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(width+1);
 for(const field of await dialog.getByRole('textbox').all()){const f=await field.boundingBox();expect(f.x).toBeGreaterThanOrEqual(box.x);expect(f.x+f.width).toBeLessThanOrEqual(box.x+box.width+1);}
 await page.screenshot({path:test.info().outputPath(`proposal-triage-${width}.png`)});expect(h.errors).toEqual([]);
});

test('a linked status outage and Retry preserve the selected register filter',async({page})=>{
 const linkedRead={unavailable:true};
 const h=await open(page,{linkedRead,summaryCounts:{captured:25,triaged:0,parked:0,done:1,retired:1,"ready-to-route":0,"waiting-on-repository":0,"waiting-on-source":0}});
 const filter=page.getByRole('button',{name:'Filter proposal status'});
 const register=page.locator('[data-proposal-register]');
 await expect(register.getByRole('row').filter({hasText:'Plan a useful tool'})).toBeVisible();
 expect(h.reads.some(read=>/^\/api\/proposals\/idea-/.test(read.path))).toBe(false);
 for(const status of ['Done','Retired']){
  linkedRead.unavailable=true;
  await filter.click();
  const option=page.getByRole('option',{name:status==='Retired'?'Delivery retired':status,exact:true});
  await expect(option).toBeVisible();
  await option.click();
  await expect(register.getByRole('alert')).toContainText('Proposal source is unavailable.');
  linkedRead.unavailable=false;
  const observedBefore=h.reads.filter(x=>x.path==='/api/proposals'&&x.query.status===status.toLowerCase()).length;
  await register.getByRole('button',{name:'Retry',exact:true}).click();
  await expect(register.getByRole('row').filter({hasText:'Plan a useful tool'})).toBeVisible();
  expect(h.reads.filter(x=>x.path==='/api/proposals'&&x.query.status===status.toLowerCase()).length).toBeGreaterThan(observedBefore);
 }
 expect(h.writes).toEqual([]);
 expect(h.errors).toEqual([]);
});

test('Inspect can recover after access returns without exposing a denied record',async({page})=>{
 const h=await open(page,{detailFailure:403});
 const row=page.getByRole('row').filter({hasText:'Plan a useful tool'});
 await row.getByRole('button',{name:'Inspect',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Proposal Record',exact:true});
 await expect(dialog).toContainText('Proposal details unavailable');
 await expect(row).toHaveCount(0);
 await expect(dialog).not.toContainText('Plan a useful tool');
 h.recoverDetails();
 await dialog.getByRole('button',{name:'Check access again',exact:true}).click();
 await expect(dialog).toContainText('Plan a useful tool',{timeout:5000});
 expect(h.reads.filter(r=>r.path==='/api/proposals/idea-851')).toHaveLength(2);
 expect(h.writes).toEqual([]);
 expect(h.errors).toEqual([]);
});

const capturedCounts = captured => ({captured,triaged:0,parked:0,done:0,retired:0,
 "ready-to-route":0,"waiting-on-repository":0,"waiting-on-source":0});

for (const combined of [false,true]) test("a delayed count continuation leaves the list useful and a denial clears the open record " + (combined ? "with opening totals" : "with separate totals"), async ({page}) => {
 let release;
 const held = new Promise(resolve => {release=resolve;});
 let denied = true;
 const h = await open(page,{
   ...(combined ? {sourceTotal:101, openingSummary:()=>({counts:capturedCounts(100),total:101,next_cursor:"counts2"})} : {}),
   summaryRead:async (route, query)=>{
   if (!query.has("cursor")) return route.fulfill({json:{counts:capturedCounts(25),next_cursor:"counts2"}});
   await held;
   if (denied) return route.fulfill({status:403,json:{error:"Access denied"}});
   return route.fulfill({json:{counts:capturedCounts(1),next_cursor:null}});
 }});
 const summary=page.locator("[data-teras-record-control-summary-panel]");
 const row=page.getByRole("row").filter({hasText:"Plan a useful tool"});
 await expect.poll(()=>h.reads.some(read=>read.query.cursor==="counts2")).toBe(true);
 await expect(summary.getByRole("button",{name:combined ? "Review 100" : "Review 25"})).toHaveCount(0);
 await row.getByRole("button",{name:"Inspect",exact:true}).click();
 const dialog=page.getByRole("dialog",{name:"Proposal Record",exact:true});
 await expect(dialog).toContainText("Plan a useful tool");
 release();
 await expect(dialog).toContainText("Proposal access could not be verified");
 await expect(dialog).not.toContainText("Plan a useful tool");
 await expect(row).toHaveCount(0);
 denied=false;
 await dialog.getByRole("button",{name:'Retry',exact:true}).click();
 await expect(dialog).toContainText("Plan a useful tool");
 await expect(summary.locator("[data-teras-summary-value]").first()).toHaveText(combined ? "101" : "26");
 expect(h.writes).toEqual([]);
 expect(h.errors).toEqual([]);
});

test("the visible register refreshes without reading exact details and waits while hidden",async({page})=>{
 await page.clock.install();
 const h=await open(page,{summaryCounts:capturedCounts(26)});
 const pageReads=()=>h.reads.filter(r=>r.path==="/api/proposals" && !r.query.view).length;
 const totals=()=>h.reads.filter(r=>r.query.view==="summary" && r.path==="/api/proposals").length;
 await expect.poll(totals).toBe(1);
 await expect(page.locator("[data-teras-summary-value]").first()).toHaveText("26");
 const visibility=hidden=>page.evaluate(value=>{
   Object.defineProperty(document,"hidden",{value,configurable:true});
   Object.defineProperty(document,"visibilityState",{value:value?"hidden":"visible",configurable:true});
   document.dispatchEvent(new Event("visibilitychange"));
 },hidden);
 await visibility(true);
 await page.clock.fastForward(75_000);
 expect([pageReads(),totals()]).toEqual([1,1]);
 await visibility(false);
 await expect.poll(()=>[pageReads(),totals()]).toEqual([2,2]);
 expect(h.reads.some(r=>r.path.startsWith("/api/proposals/idea-"))).toBe(false);
 expect(h.writes).toEqual([]);
 expect(h.errors).toEqual([]);
});

test('register recovery retries the same proposal page after a failed refresh',async({page})=>{
 await page.clock.install();
 const h=await open(page);
 const pages=page.getByRole('navigation',{name:'Proposal pages'});
 const older=page.getByRole('row').filter({hasText:'Older backlog idea'});
 await pages.getByRole('button',{name:'Next',exact:true}).click();
 await expect(older).toBeVisible();
 h.failRegister();
 await page.clock.fastForward(16000);
 const retry=pages.getByRole('button',{name:'Retry',exact:true});
 await expect(retry).toBeVisible();
 await expect(older).toBeVisible();
 h.recoverRegister();
 await retry.click();
 await expect(pages.getByRole('status')).toContainText('Page 2');
 await expect(older).toBeVisible();
 await expect(retry).toHaveCount(0);
 expect(h.writes).toEqual([]);
 expect(h.errors).toEqual([]);
});

test('a version conflict retains the draft and opens the current proposal without resubmitting',{ tag: "@smoke" },async({page})=>{
 const h=await open(page,{commandConflict:true}),dialog=await workflow(page);
 const draft='Retain my review while another session updates the proposal.';
 await dialog.getByRole('textbox',{name:'Summary',exact:true}).fill(draft);
 await dialog.getByRole('button',{name:'Record review',exact:true}).click();
 const conflict=page.getByRole('dialog',{name:'Proposal changed',exact:true});
 await expect(conflict).toBeVisible();
 await expect(conflict).toContainText(draft);
 await expect(conflict.getByRole('button',{name:/Retry original update|Back to draft/})).toHaveCount(0);
 await conflict.getByRole('button',{name:'Review current proposal',exact:true}).click();
 const record=page.getByRole('dialog',{name:'Proposal Record',exact:true});
 await expect(record).toContainText('Revised proposal from another session');
 expect(h.writes.map(write=>write.path)).toEqual(['/api/proposals/idea-851/commands']);
 expect(h.errors).toEqual([]);
});

for (const outcome of ["found","not-found"])test("Interrupted capture from before the field limits keeps its full text, result " + outcome,async({page})=>{
 const original={title:"X".repeat(200),body:"🌱".repeat(4500),requestId:"proposal-capture:legacy-limit-check"};
 await page.addInitScript(request=>sessionStorage.setItem('console:proposal:capture-recovery:operator:proposal-browser-test',JSON.stringify(request)),original);
 const h=await open(page,{captureResult:outcome});
 const dialog=page.getByRole("dialog",{name:"Capture Proposal",exact:true});
 const title=dialog.getByLabel("Proposal title",{exact:true});
 const body=dialog.getByLabel("Proposal context",{exact:true});
 await expect(title).toHaveValue(original.title);
 await expect(body).toHaveValue(original.body);
 await expect(title).toBeDisabled();
 await dialog.getByRole('button',{name:'Check capture result',exact:true}).click();
 if(outcome==="found") await expect(dialog).toHaveCount(0);
 else {
  await expect(title).toBeEditable();
  await expect(title).toHaveValue(original.title);
  await expect(body).toHaveValue(original.body);
  const create=dialog.getByRole("button",{name:"Create proposal",exact:true});
  await expect(create).toBeDisabled();
  await title.fill("Updated");
  await expect(create).toBeDisabled();
  await body.fill("Shorter description");
  await expect(create).toBeEnabled();
 }
 expect(h.writes.filter(r=>r.path==='/api/proposals')).toHaveLength(0);
 expect(h.writes.find(r=>r.path==='/api/proposals/capture-result').body).toEqual(original);
});

test('Proposal search stays within the service limit on typing, replacement and long input',async({page})=>{
 const h=await open(page);
 const search=page.getByRole('searchbox',{name:'Search proposals',exact:true});
 await expect(search).toHaveAttribute("maxlength", "200");
 const label = search.locator("xpath=ancestor::label[1]");
 await expect(label).toHaveText("Search proposals");
 const full='x'.repeat(198)+'🌱';
 await search.fill(full+'extra');
 await expect(search).toHaveValue(full);
 await expect(label).toHaveText("Search proposals");
 await expect(search).not.toHaveAccessibleDescription(/remaining|characters/i);
 await search.press('End');
 await search.press('a');
 await expect(search).toHaveValue(full);
 await expect.poll(()=>h.reads.some(r=>r.query.query===full)).toBe(true);
 await search.fill('y'.repeat(199)+'🌱');
 await expect(search).toHaveValue('y'.repeat(199));
 await search.press('End');
 await search.press('a');
 await expect(search).toHaveValue('y'.repeat(199)+'a');
 await search.fill('older');
 await expect(page.getByRole('row').filter({hasText:'Older backlog idea'})).toBeVisible();
 expect(h.reads.some(r=>r.query.query?.length>200)).toBe(false);
 expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test("opening Proposal shows the first page and complete totals together, then checks just visible rows",async({page})=>{
 await page.clock.install();
 const h=await open(page,{openingSummary:()=>({counts:capturedCounts(26),total:26,next_cursor:null}),
   summaryCounts:capturedCounts(26)});
 const reads=()=>h.reads.filter(r=>r.path==='/api/proposals' && !r.query.view);
 const totals=()=>h.reads.filter(r=>r.path==='/api/proposals' && r.query.view==='summary');
 const total=page.locator('[data-teras-summary-value]').first();
 await expect(page.getByRole('row').filter({hasText:'Plan a useful tool'})).toBeVisible();
 await expect(total).toHaveText('26');
 expect(reads().map(r=>[r.query.first,r.counts])).toEqual([['25','include']]);
 expect(totals()).toHaveLength(0);
 await page.clock.fastForward(16_000);
 await expect.poll(()=>reads().length).toBe(2);
 expect(reads()[1].counts).toBeUndefined();
 await expect(total).toHaveText('26');
 expect(totals()).toHaveLength(0);
 await page.clock.fastForward(46_000);
 await expect.poll(()=>totals().length).toBe(1);
 expect(h.errors).toEqual([]);
});

test("large Proposal registers continue only the unseen counts and never display a partial total",async({page})=>{
 const held=Promise.withResolvers();
 const h=await open(page,{sourceTotal:103,openingSummary:()=>({counts:capturedCounts(100),total:103,next_cursor:'next100'}),
  summaryRead:async route=>{await held.promise;return route.fulfill({json:{counts:capturedCounts(3),next_cursor:null}});}});
 const summary=page.locator('[data-teras-record-control-summary-panel]');
 try {
   await expect(page.getByRole('row').filter({hasText:'Plan a useful tool'})).toBeVisible();
   await expect.poll(()=>h.reads.filter(r=>r.query.view==='summary').map(r=>r.query.cursor)).toEqual(['next100']);
   await expect(summary.getByRole('button',{name:'Review 100'})).toHaveCount(0);
   await expect(summary).toContainText('Loading totals');
 } finally {held.resolve();}
 await expect(summary.locator('[data-teras-summary-value]').first()).toHaveText('103');
 expect(h.errors).toEqual([]);
});

test("Escape keeps the proposal draft when the workspace asks about discarding it", async ({ page }) => {
  await open(page);
  const capture = page.getByRole("button", { name: "Capture Proposal", exact: true });
  const dialog = page.getByRole("dialog", { name: "Capture Proposal", exact: true });
  const title = dialog.getByRole("textbox", { name: "Proposal title", exact: true });
  await capture.click();
  await title.fill("Unsaved draft");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.keyboard.press("Escape");
  const guard = page.getByRole("alertdialog", { name: "Discard proposal edits?" });
  await expect(guard.getByRole("button", { name: "Keep editing" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(guard).toBeHidden();
  await capture.click();
  await expect(title).toHaveValue("Unsaved draft");
});
