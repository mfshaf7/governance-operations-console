import {test,expect} from "@playwright/test";
import {bodies} from "../console-architecture/agent-workspace-fixtures.mjs";
const base=process.env.CONSOLE_TEST_BASE_URL??"http://127.0.0.1:3320";
const paths={continuity:"/api/workspace-continuity",registry:"/api/workspace-registry",proposals:"/api/proposals",prototypes:"/api/prototypes/records?view=attention",delivery:"/api/delivery/workspace?view=operating-summary",orchestration:"/api/orchestration",lifecycle:"/api/lifecycle-transitions",platform:"/api/environment-operations?view=attention",models:"/api/model-operations/runtime/registry"};
const event=(id="synthetic:head")=>({action:{id:"wgcf.ledger.artifact-registry-persisted",label:"Artifact.Registry.Persisted"},actor:{kind:"system",ref:"synthetic-workflow-service"},causationId:null,category:"state-change",correlationId:null,durability:"source-projected",eventId:id,evidenceRefs:[],occurredAt:"2026-10-01T00:00:00Z",outcome:"informational",receiptRef:null,source:{owner:"workspace-governance-control-fabric",authority:"workspace-governance-control-fabric",label:"WGCF governance",ref:"wgcf://history/synthetic",mode:"source-projected"},subject:{kind:"ledger",label:"wgcf://artifacts/delivery-art/sha256/"+(id.includes("older")?"b":"a").repeat(64),ref:"wgcf://artifacts/delivery-art/sha256/"+(id.includes("older")?"b":"a").repeat(64)},summary:"Synthetic original owner summary"});
const snapshot=(id,cursor)=>({events:[event(id)],nextCursor:cursor,sources:[],mode:"live",status:cursor?"partial":"current",error:null,observedAt:new Date().toISOString(),truncated:Boolean(cursor)});
if (!process.env.CONSOLE_BROWSER_SMOKE) test.use({ viewport: { width: 1700, height: 1000 } });
test.setTimeout(90000);
test.beforeEach(async({page})=>{
 for(const [key,path]of Object.entries(paths))await page.route(`**${path}`,r=>r.fulfill({json:bodies[key]}));
 await page.route("**/api/agent-interaction*",r=>r.fulfill({json:r.request().method()==="DELETE"?{closed:true}:{checkedAt:new Date().toISOString(),endpoint:null,freshness:"live",model:"synthetic-profile",modelCount:1,observedAt:new Date().toISOString(),provider:"governed-ai-gateway",safetyMode:"oos-session/cgg-model-safe/governed-ai/manual-operator-request",status:"online"}}));
});
async function ready(page){
 await page.goto(base,{waitUntil:"domcontentloaded"});
 const agent=page.getByRole("region",{name:"Agent Console",exact:true});
 const mode=agent.getByRole("button",{name:"Agent context mode",exact:true});
 await expect(mode).toBeEnabled({timeout:60000});
 await page.waitForFunction(() => {
  const control=document.querySelector('button[aria-label="Agent context mode"]');
  return control && Object.keys(control).some(key=>key.startsWith("__reactProps$"));
 });
 await mode.click();
 await expect(mode).toHaveAttribute("aria-expanded","true");
 await mode.click();
 await expect(mode).toHaveAttribute("aria-expanded","false");
}
test("long technical evidence stays contained at supported sizes; monitor tabs and agent modal keep keyboard ownership",async({page})=>{
 let inspections=0;
 await page.route("**/api/governance-activity*",r=>{
   const params=new URL(r.request().url()).searchParams;
   if(params.get("view")==="detail"){
     inspections++;
     if(inspections===1)return r.fulfill({status:503,json:{}});
     return r.fulfill({json:{id:params.get("id"),owner:params.get("source"),evidenceRefs:["example:inspected"],
       receiptRef:null,correlationId:null,causationId:null}});
   }
   return r.fulfill({json:{...snapshot("synthetic:head",null),evidenceDeferred:!params.has("view")}});
 });await ready(page);
 const recent=page.getByRole("region",{name:"Recent governance activity",exact:true});
 const row = recent.locator('[data-teras-timeline] button').first();
 await row.press("Enter");
 const inline=page.getByRole("region",{name:"Event details",exact:true});
 await expect(row).toHaveAttribute("aria-controls",await inline.getAttribute("id"));
 await expect(recent.locator("[data-teras-timeline]")).toHaveAttribute("data-frame","contained");
 await expect(recent.getByRole("status")).toHaveText("1 event");
 const facts=inline.getByRole("table",{name:"Governance event"});
 await expect(facts.getByRole("rowheader",{name:"Subject"})).toBeVisible();
 await expect(inline.getByText("Recorded details",{exact:true})).toBeVisible();
 await row.press("Tab");
 await page.mouse.move(1,1);
 const selected=recent.locator('[data-teras-timeline] li[data-selected="true"]');
 const checkSource=async item=>{
  const detail=item.locator("section p");
  await expect(detail).toHaveText(/^Governance · Delivery planning evidence/);
  await expect(detail.locator("span").first()).toHaveText("Governance");
  await expect(detail.locator("span").first()).toHaveCSS("color","rgb(255, 193, 90)");
  await expect(item.getByRole("button")).toHaveAccessibleName(/^Evidence saved, Governance, Delivery planning evidence/);
 };
 await checkSource(selected);
 const stamp=selected.locator("time");
 await expect(stamp).toHaveAttribute("datetime","2026-10-01T00:00:00Z");
 await expect(stamp).toHaveCSS("font-weight","600");
 expect(await stamp.innerText()).toBe("01/10/2026\n00:00:00 UTC");
 await expect(facts).toContainText("01/10/2026 00:00:00 UTC");
 const border=await selected.evaluate(node=>getComputedStyle(node).borderColor);
 await row.hover();
 await expect(selected).toHaveCSS("border-color",border);
 await row.focus();
 await expect(selected).toHaveCSS("border-color",border);
 expect(inspections).toBe(0);
 await inline.locator("summary").click();
 await expect(inline.getByText("Evidence unavailable",{exact:true})).toBeVisible();
 await inline.getByRole("button",{name:"Retry",exact:true}).click();
 await expect(inline.getByText("example:inspected",{exact:true})).toBeVisible();
 expect(inspections).toBe(2);
 await expect(inline.getByText("Source authority",{exact:true})).toBeVisible();
 await expect(inline.getByText(event().subject.ref,{exact:true})).toBeVisible();
 await expect(inline.locator('[data-treatment="card"]')).toHaveCount(0);
 await page.getByRole("button",{name:"View all activity",exact:true}).click();
 const history=page.getByRole("dialog",{name:"Activity History",exact:true});
 await history.locator('[data-teras-timeline] button').first().click();
 await checkSource(history.locator('[data-teras-timeline] li[data-selected="true"]'));
 const eventDetail=history.getByRole("region",{name:"Event details",exact:true});
 await expect(eventDetail.getByRole("table",{name:"Governance event"})).toBeVisible();
 await eventDetail.getByText("Technical evidence and original record", {exact:true}).click();
 await expect(eventDetail.getByRole("table",{name:"Technical evidence and original record"})).toBeVisible();
 await expect(eventDetail.locator('[data-treatment="card"]')).toHaveCount(0);
 for(const width of [1200,1440,1700,1920]){await page.setViewportSize({width,height:900});const bounds=await history.getByRole("region",{name:"Event details",exact:true}).evaluate(n=>({client:n.clientWidth,scroll:n.scrollWidth}));expect(bounds.scroll).toBeLessThanOrEqual(bounds.client+2);await expect(history.getByText(event().subject.ref,{exact:true})).toBeVisible()}
 await page.keyboard.press("Escape");const resources=page.getByRole("tab",{name:"RESOURCES",exact:true});await resources.focus();await page.keyboard.press("ArrowRight");await expect(page.getByRole("tab",{name:"COMPONENTS",exact:true})).toHaveAttribute("aria-selected","true");await page.keyboard.press("End");await expect(page.getByRole("tab",{name:"ALERTS",exact:true})).toHaveAttribute("aria-selected","true");
 const embedded=page.getByRole("region",{name:"Agent Console",exact:true});await embedded.getByRole("button",{name:"Expand agent interaction console",exact:true}).focus();await page.keyboard.press("Enter");const modal=page.getByRole("dialog",{name:"Agent Console",exact:true});await expect(modal).toBeVisible();await modal.getByRole("button",{name:/^(Floating agent|Agent) context mode$/}).focus();await page.keyboard.press("Shift+Tab");expect(await modal.evaluate(n=>n.contains(document.activeElement))).toBe(true);await page.keyboard.press("Escape");await expect(embedded.getByRole("button",{name:"Expand agent interaction console",exact:true})).toBeFocused();
});
test("history alone can include routine record access without hiding failed or actionable checks",{ tag: "@smoke" }, async({page})=>{
 const access=(id,outcome)=>({...event(id),outcome,action:{id:"wgcf.ledger.artifact-registry-read",label:"Artifact.Registry.Read"}});
 const visible=[event(),access("failed","failed"),access("blocked","blocked"),access("stale","stale"),
   {...access("repair","informational"),nextActions:[{action:"repair",ownerRef:"owner",reviewAt:null}]}];
 const all=[...visible,access("ordinary","informational")];
 const queries=[];
 await page.route("**/api/governance-activity*",route=>{
   const params=new URL(route.request().url()).searchParams;
   const history=params.get("view")==="history";
   queries.push([history,params.get("routine")]);
   return route.fulfill({json:{...snapshot("synthetic:head",null),
     events:!history||params.get("routine")==="1"?all:visible}});
 });
 await ready(page);
 const recent=page.getByRole("region",{name:"Recent governance activity"});
 const rows=recent.locator("[data-teras-timeline] li");
 await expect(rows).toHaveCount(5);
 await expect(recent.getByRole("checkbox")).toHaveCount(0);
 await expect(recent.getByRole("button",{name:/Show all events|Hide routine reads/i})).toHaveCount(0);
 for(const text of ["Failed","Blocked","Stale"])await expect(recent.getByText(text,{exact:true})).toBeVisible();
 const launch=page.getByRole("button",{name:"View all activity",exact:true});
 await launch.click();
 const history=page.getByRole("dialog",{name:"Activity History"});
 const panel=history.getByRole("region",{name:"Governance activity history"});
 const option=panel.getByRole("checkbox",{name:"Include record lookups",exact:true});
 await expect(history.locator("[data-teras-filter-bar]").getByRole("checkbox")).toHaveCount(0);
 const entries=history.locator("[data-teras-timeline] li");
 await expect(option).not.toBeChecked();
 await expect(option).toHaveAccessibleDescription(/past approval/);
 const count=panel.getByRole("status");
 await expect(count).toHaveText("5 events");
 const header=await count.evaluate(el=>el.parentElement.getBoundingClientRect().toJSON());
 const filter=await option.evaluate(el=>{
   const label=el.closest("label");
   return {box:label.getBoundingClientRect().toJSON(),size:parseFloat(getComputedStyle(label).fontSize)};
 });
 expect(filter.box.top).toBeGreaterThan(header.bottom);
 expect(Math.abs(filter.box.right-header.right)).toBeLessThan(1);
 expect(filter.size).toBeLessThanOrEqual(await entries.first().locator("section p").evaluate(el=>parseFloat(getComputedStyle(el).fontSize)));
 for(const events of [rows,entries]){
   expect(await events.evaluateAll(items=>items.length>0&&items.every(row=>{
     const status=row.querySelector(":scope > span");
     const inset=parseFloat(getComputedStyle(row).paddingRight)+parseFloat(getComputedStyle(row).borderRightWidth);
     return status&&Math.abs(row.getBoundingClientRect().right-status.getBoundingClientRect().right-inset)<1;
   }))).toBe(true);
 }
 await option.hover();
 await expect(panel.getByRole("tooltip")).toBeVisible();
 await page.mouse.move(1,1);
 await expect(panel.getByRole("tooltip")).toBeHidden();
 await expect(entries).toHaveCount(5);
 await option.press("Space");
 await expect(entries).toHaveCount(6);
 await expect(option).toBeFocused();
 await expect(panel.getByRole("tooltip")).toBeVisible();
 await expect(history.getByRole("status")).toHaveText("6 events");
 await expect(entries.last()).toContainText("Saved record access");
 await option.uncheck();
 await expect(entries).toHaveCount(5);
 await option.check();
 await expect(entries).toHaveCount(6);
 await page.keyboard.press("Escape");
 await expect(rows).toHaveCount(5);
 await launch.click();
 await expect(option).not.toBeChecked();
 await expect(entries).toHaveCount(5);
 expect(queries.filter(([history])=>history).map(([,flag])=>flag)).toEqual([null,"1",null,"1",null]);
 expect(queries.filter(([history])=>!history)).toEqual([[false,null]]);
});

test("history retries the same failed cursor and appends events without changing recent selection",async({page})=>{
 const cursors=[];let first=true;
 await page.route("**/api/governance-activity*",r=>{
   const q=new URL(r.request().url()).searchParams;
   if(!q.has("cursor")){
     const head=snapshot("synthetic:head","synthetic_cursor");
     if(q.has("view"))head.events=Array.from({length:25},(_,index)=>event("synthetic:head"+index));
     return r.fulfill({json:head});
   }
   cursors.push(q.get("cursor"));
   if(first){first=false;return r.fulfill({status:503,json:{error:"Synthetic owner interruption"}})}
   return r.fulfill({json:snapshot("synthetic:older",null)});
 });
 await ready(page);
 await page.getByRole("button",{name:"View all activity",exact:true}).click();
 const history=page.getByRole("dialog",{name:"Activity History",exact:true});
 const details=history.getByRole("region",{name:"Event details",exact:true});
 await expect(details).toBeVisible();
 const initialBounds=await details.boundingBox();
 const list=history.locator('[data-teras-timeline]');
 await expect(history.getByRole("button",{name:"Load more events"})).toHaveCount(0);
 expect(cursors).toEqual([]);
 await list.hover();
 await page.mouse.wheel(0,4000);
 const notice=history.getByRole("alert");
 await expect(notice).toContainText("current results are still shown");
 const tray=await notice.boundingBox();
 const panel=await history.getByRole("region",{name:"Governance activity history"}).boundingBox();
 expect(tray.x).toBeCloseTo(panel.x);
 expect(tray.width).toBeCloseTo(panel.width);
 expect(tray.y+tray.height).toBeLessThan(panel.y);
 expect(await details.boundingBox()).toEqual(initialBounds);
 const timeline=history.locator('[aria-label="Governance activity history"] [data-teras-timeline] button');
 await expect(timeline).toHaveCount(25);
 await list.evaluate(el=>{el.scrollTop=el.scrollHeight});
 expect(cursors).toEqual(["synthetic_cursor"]);
 await history.getByRole("button",{name:"Retry",exact:true}).click();
 await expect(timeline).toHaveCount(26);
 await expect(history.getByRole("status")).toHaveText("26 events");
 await expect(notice).toHaveCount(0);
 expect(await details.boundingBox()).toEqual(initialBounds);
 expect(cursors).toEqual(["synthetic_cursor","synthetic_cursor"]);
 await expect(history.getByRole("button",{name:"Load more events",exact:true})).toHaveCount(0);
 await timeline.last().click();
 await expect(history.getByRole("region",{name:"Event details"})).toContainText("sha256:bbbbbbbbbbbb");
 await page.keyboard.press("Escape");
 await expect(page.getByRole("region",{name:"Event details",exact:true})).toContainText("sha256:aaaaaaaaaaaa");
 await page.getByRole("button",{name:"View all activity",exact:true}).click();
 await expect(timeline).toHaveCount(25);
});

test("activity scroll requests once per end, keeps selection and cancels on a new filter",async({page})=>{
 const cursors=[];
 let release;
 const gate=new Promise(resolve=>{release=resolve});
 await page.route("**/api/governance-activity*",async route=>{
   const q=new URL(route.request().url()).searchParams;
   if(!q.has("view"))return route.fulfill({json:snapshot("recent",null)});
   if(q.has("q"))return route.fulfill({json:snapshot("filtered",null)});
   const cursor=q.get("cursor");
   if(cursor)cursors.push(cursor);
   if(cursor==="next")await gate;
   const offset=cursor?25:0;
   const events=Array.from({length:25},(_,i)=>event("event-"+(offset+i)));
   return route.fulfill({json:{...snapshot("head",cursor?null:"next"),status:"current",truncated:false,events}});
 });
 await ready(page);
 await page.getByRole("button",{name:"View all activity"}).click();
 const dialog=page.getByRole("dialog",{name:"Activity History"});
 const list=dialog.locator("[data-teras-timeline]"),buttons=list.locator("li button");
 await expect(buttons).toHaveCount(25);
 await buttons.nth(3).click();
 await list.evaluate(el=>{el.scrollTop=el.scrollHeight/3});
 await expect(buttons.nth(3)).toHaveAttribute("aria-pressed","true");
 expect(cursors).toEqual([]);
 await list.evaluate(el=>{el.scrollTop=el.scrollHeight});
 await expect(dialog.getByText(/Loading older events/)).toBeVisible();
 await list.evaluate(el=>{for(let n=0;n<4;n++)el.dispatchEvent(new Event("scroll"))});
 await expect(dialog.getByRole("button",{name:"Export JSON"})).toBeDisabled();
 await expect(buttons.nth(3)).toHaveAttribute("aria-pressed","true");
 await dialog.getByRole("searchbox").fill("filtered");
 await expect(buttons).toHaveCount(1);
 release();
 await expect(dialog.getByRole("status")).toHaveText("1 event");
 await expect(buttons).toHaveCount(1);
 expect(cursors).toEqual(["next"]);
});

test("activity scroll limits empty scans and lets the operator continue a sparse search",async({page})=>{
 const cursors=[];
 await page.route("**/api/governance-activity*",route=>{
   const q=new URL(route.request().url()).searchParams;
   if(!q.has("view"))return route.fulfill({json:snapshot("recent",null)});
   const cursor=q.get("cursor");
   cursors.push(cursor);
   if(cursor==="second")return route.fulfill({json:snapshot("match",null)});
   return route.fulfill({json:{...snapshot("head",cursor?"second":"first"),events:[],status:"current",truncated:false}});
 });
 await ready(page);
 await page.getByRole("button",{name:"View all activity"}).click();
 const dialog=page.getByRole("dialog",{name:"Activity History"});
 const resume=dialog.getByRole("button",{name:"Continue search"});
 await expect(resume).toBeVisible();
 await expect(dialog.getByRole("status")).toHaveText("0 events");
 expect(cursors).toEqual([null,"first"]);
 await resume.press("Enter");
 await expect(dialog.locator("[data-teras-timeline] button")).toHaveCount(1);
 await expect(resume).toHaveCount(0);
 expect(cursors).toEqual([null,"first","second"]);
});

test("activity scroll stays stable when a sparse search exactly fills the panel",async({page})=>{
 const cursors=[];
 await page.route("**/api/governance-activity*",route=>{
   const q=new URL(route.request().url()).searchParams;
   if(!q.has("view"))return route.fulfill({json:snapshot("recent",null)});
   const cursor=q.get("cursor");
   cursors.push(cursor);
   const events=cursor?[event(cursor)]:Array.from({length:9},(_,i)=>event("event-"+i));
   return route.fulfill({json:{...snapshot("head",cursor==="first"?"second":cursor?null:"first"),
     events,status:"current",truncated:false}});
 });
 await ready(page);
 await page.getByRole("button",{name:"View all activity"}).click();
 const dialog=page.getByRole("dialog",{name:"Activity History"});
 const list=dialog.locator("[data-teras-timeline]");
 const advance=async()=>{
   const resume=dialog.getByRole("button",{name:"Continue search"});
   if(await resume.isVisible())await resume.click();
   else await list.evaluate(el=>{el.scrollTop=el.scrollHeight});
 };
 await list.evaluate(el=>{el.scrollTop=el.scrollHeight});
 await expect(list.locator("li")).toHaveCount(10);
 const changes=await list.evaluate(async el=>{
   let changes=0;
   const observer=new ResizeObserver(()=>changes++);
   observer.observe(el);
   for(let i=0;i<10;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
   observer.disconnect();
   return changes;
 });
 expect(changes).toBeLessThan(4);
 expect(cursors).toEqual([null,"first"]);
 await advance();
 await expect(list.locator("li")).toHaveCount(11);
 expect(cursors).toEqual([null,"first","second"]);
});

test("activity scroll follows keyboard focus and preserves position across the 200 event window",async({page})=>{
 const seen=[];
 await page.route("**/api/governance-activity*",route=>{
   const q=new URL(route.request().url()).searchParams;
   if(!q.has("view"))return route.fulfill({json:snapshot("recent",null)});
   const offset=Number(q.get("cursor")??0);
   seen.push(offset);
   const events=Array.from({length:25},(_,i)=>({...event("event-"+(offset+i)),subject:{kind:"item",label:"Item "+(offset+i),ref:"id:"+(offset+i)}}));
   return route.fulfill({json:{...snapshot("head",offset<200?String(offset+25):null),status:"current",truncated:false,events}});
 });
 await ready(page);
 await page.getByRole("button",{name:"View all activity"}).click();
 const dialog=page.getByRole("dialog",{name:"Activity History"});
 const list=dialog.locator("[data-teras-timeline]"),buttons=list.locator("li button");
 await expect(buttons).toHaveCount(25);
 await buttons.nth(23).focus();
 await page.keyboard.press("Tab");
 await expect(buttons).toHaveCount(50);
 await expect(buttons.nth(24)).toBeFocused();
 for(let size=75;size<=200;size+=25){
  await list.evaluate(el=>{el.scrollTop=el.scrollHeight});
  await expect(buttons).toHaveCount(size);
 }
 const anchor=list.getByText(/Item 195$/);
 await buttons.nth(195).click();
 const y=await anchor.evaluate(node=>{
   const list=node.closest("ol");
   const atEnd=node.getBoundingClientRect().y-(list.scrollHeight-list.clientHeight-list.scrollTop);
   list.scrollTop=list.scrollHeight;
   return atEnd;
 });
 await expect(dialog.getByRole("status")).toHaveText("Matches 26–225");
 await expect(buttons).toHaveCount(200);
 await expect(dialog.getByRole("region",{name:"Event details"})).toContainText("Item 195");
 expect(Math.abs((await anchor.boundingBox()).y-y)).toBeLessThan(2);
 expect(seen).toEqual([0,25,50,75,100,125,150,175,200]);
});

test("activity retry recovers a first failure and a denied older page clears both views", async ({page})=>{
 let reads = 0, denied = false;
 await page.route("**/api/governance-activity*",route=>{
   if (route.request().url().includes("cursor=")) {
     denied=true;
     return route.fulfill({status:403,body:"Forbidden"});
   }
   if (route.request().url().includes("view=history"))
     return route.fulfill({json:snapshot("synthetic:head",denied?null:"original_cursor")});
   if (!reads++) return route.fulfill({status:503,json:{}});
   return route.fulfill({json:snapshot("synthetic:head","original_cursor")});
 });
 await ready(page);
 const failure=page.getByRole("alert").filter({hasText:"Activity could not be refreshed"});
 await failure.getByRole("button",{name:"Retry",exact:true}).press("Enter");
 await expect(page.getByRole("region",{name:"Recent governance activity"})).toBeFocused();
 await page.getByRole("button",{name:"View all activity",exact:true}).click();
 const dialog=page.getByRole("dialog",{name:"Activity History"});
 await expect(dialog.getByRole("button",{name:"Load more events"})).toHaveCount(0);
 await expect(dialog.getByRole("alert")).toContainText("Activity access denied");
 await expect(page.locator('[aria-label="Event details"]')).toHaveCount(0);
 await expect(dialog.getByRole("button",{name:"Export JSON"})).toHaveCount(0);
 await dialog.getByRole("button",{name:"Check access again"}).press("Enter");
 await expect(dialog.getByRole("region",{name:"History results"})).toBeFocused();
 await expect(dialog.locator('[data-teras-timeline] button')).toHaveCount(1);
 await expect(dialog.getByRole("status")).toContainText("1 event");
 expect(reads).toBe(3);
});

test("activity keeps selection across a failed refresh and clears retained history on denied refresh", async ({page})=>{
 await page.clock.install({time:new Date()});
 let reads=0;
 await page.route("**/api/governance-activity*",route=>{
   if (route.request().url().includes("cursor=")) return route.fulfill({json:snapshot("synthetic:older",null)});
   if (route.request().url().includes("view=history")) return route.fulfill({json:snapshot("synthetic:head","original_cursor")});
   reads++;
   if (reads===2) return route.abort();
   if (reads===3) return route.fulfill({status:401,json:{}});
   return route.fulfill({json:snapshot("synthetic:head","original_cursor")});
 });
 await ready(page);
 await expect.poll(()=>reads).toBe(1);
 await expect(page.getByRole("region",{name:"Recent governance activity"})).toContainText("Evidence saved");
 await page.clock.fastForward(21000);
 await expect(page.getByRole("alert").filter({hasText:"Activity could not be refreshed"})).toBeVisible();
 await expect(page.getByRole("region",{name:"Event details"})).toContainText("sha256:aaaaaaaaaaaa");
 await page.getByRole("button",{name:"View all activity",exact:true}).click();
 const dialog=page.getByRole("dialog",{name:"Activity History"});
 await expect(dialog.getByRole("button",{name:"Load more events"})).toHaveCount(0);
 await dialog.locator('[data-teras-timeline] button').nth(1).click();
 await expect(dialog.getByRole("region",{name:"Event details"})).toContainText("sha256:bbbbbbbbbbbb");
 await page.clock.fastForward(21000);
 await expect(dialog.getByRole("alert")).toContainText("Activity access denied");
 await expect(page.locator('[aria-label="Event details"]')).toHaveCount(0);
 await dialog.getByRole("button",{name:"Check access again"}).press("Enter");
 await expect(dialog.getByRole("region",{name:"History results"})).toBeFocused();
 await expect(dialog.getByRole("region",{name:"Event details"})).toContainText("sha256:aaaaaaaaaaaa");
});

test("selected component details never cover monitor controls at supported widths",async({page})=>{
 await page.route("**/api/governance-activity*",r=>r.fulfill({json:snapshot("synthetic:head",null)}));
 const observedAt=new Date().toISOString();
 const components=[0,1].map(index=>({alertEligible:true,environment:"dev-integration",freshness:"current",href:index===0?"https://example.test/component":null,id:`synthetic-component-${index}`,label:`Synthetic Component ${index}`,observedAt,sourceAuthority:"platform-engineering",sourceMode:"source-projected",sourceRef:`synthetic://observation/${index}/`+"a".repeat(128),status:"available",surface:"Synthetic observed surface",tone:"ok"}));
 await page.route("**/api/runtime-observations",r=>r.fulfill({json:{artifactType:"console-runtime-component-projection",components,mode:"live",reasonCode:null,schemaVersion:1,source:{authority:"platform-engineering",freshness:"current",observedAt,reference:"synthetic://platform-observation"}}}));
 await ready(page);await page.getByRole("tab",{name:"COMPONENTS",exact:true}).click();const rows=page.locator(".component-status-row");await expect(rows).toHaveCount(2);
 for(const width of [1200,1440,1700,1920]){
  await page.setViewportSize({width,height:1000});
  await rows.first().click();await expect(rows.first()).toHaveClass(/component-status-row-active/);
  const detail=page.locator(".component-focus-content");const bounds=await detail.evaluate(n=>({client:n.clientWidth,scroll:n.scrollWidth}));expect(bounds.scroll).toBeLessThanOrEqual(bounds.client+2);await expect(detail.getByText(components[0].sourceRef,{exact:true})).toBeVisible();
  const route=detail.getByRole("link",{name:/Open route/i});
  await expect(route).toHaveAttribute("href",components[0].href);
  await expect(route.getByText(components[0].surface,{exact:true})).toHaveCSS("color","rgb(255, 193, 90)");
  await expect(route.getByText(components[0].surface,{exact:true})).toHaveCSS("text-decoration-line","underline");
  await rows.nth(1).click();await expect(rows.nth(1)).toHaveClass(/component-status-row-active/);await expect(rows.first()).not.toHaveClass(/component-status-row-active/);
  await rows.nth(1).click();await expect(rows.nth(1)).not.toHaveClass(/component-status-row-active/);
  await rows.first().click();await page.getByRole("tab",{name:"ALERTS",exact:true}).click();await expect(page.getByRole("tab",{name:"ALERTS",exact:true})).toHaveAttribute("aria-selected","true");
  await page.getByRole("tab",{name:"COMPONENTS",exact:true}).click();await expect(page.getByRole("tab",{name:"COMPONENTS",exact:true})).toHaveAttribute("aria-selected","true");
  // Tab transitions may close details; do not impose a new persistence contract.
  if((await rows.first().getAttribute("class"))?.includes("component-status-row-active"))await rows.first().click();
 }
});

test("the command header and all seven launcher paths fit between the fixed docks",async({page})=>{
 await page.route("**/api/governance-activity*",r=>r.fulfill({json:snapshot("synthetic:head",null)}));
 await ready(page);
 const navigation=page.getByRole("navigation",{name:"Console navigation",exact:true});
 const launcher=page.locator(".operator-approval-strip");
 const buttons=launcher.locator("button");
 await expect(buttons).toHaveCount(7);
 for(const width of [1200,1440,1700,1920]){
  await page.setViewportSize({width,height:1000});
  await page.evaluate(()=>window.scrollTo(0,0));
  const nav=await navigation.boundingBox();
  const header=page.locator(".top-command-panel");
  const bounds=await header.boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(nav.x+nav.width);
  const title=await header.locator("h1").evaluate(n=>({width:n.clientWidth,scroll:n.scrollWidth}));
  expect(title.width).toBeGreaterThan(240);
  expect(title.scroll).toBeLessThanOrEqual(title.width+1);
  for(const button of await buttons.all()){
   await button.scrollIntoViewIfNeeded();
   expect(await button.evaluate(n=>{const r=n.getBoundingClientRect();return n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})).toBe(true);
   const label=await button.locator(".operator-approval-label").evaluate(n=>({client:n.clientWidth,scroll:n.scrollWidth}));
   expect(label.scroll).toBeLessThanOrEqual(label.client+1);
  }
 }
});

test("a long live Proposal keeps its next action visible and its full body in the Hub",async({page})=>{
 const at=new Date().toISOString();
 const body="Synthetic proposal context that should remain complete in the owner workflow. ".repeat(70)+"END OF ORIGINAL CONTEXT";
 const projection={schema_version:1,proposal_id:"idea-851",title:"Synthetic long proposal",body,status:"captured",projection_state:"current",record_project:"workspace-proposals",record_ref:"openproject://work_packages/851",record_system:"openproject",record_version:"version-17",decision_notes:null,triage_summary:null,route:null,last_event_ref:null,updated_at:at,handoff:{packet_ref:null,state:"not-requested",target_receipt_ref:null,target_record_ref:null},source:{context_ref:{request_id:"synthetic-851"},native_ref:{request_id:"synthetic-851"},ingress:"console",surface:"governance-operations-console"}};
 const detail={createdAt:at,projection,summaryOnly:false,history:{schema_version:1,proposal_id:"idea-851",record_version:"version-17",events:[],next_cursor:null}};
 await page.route(url => url.pathname === "/api/proposals" && !url.searchParams.has("view"),r=>r.fulfill({json:{mode:"live",status:"current",error:null,observedAt:at,records:[{...detail,summaryOnly:true}]}}));
 await page.route("**/api/proposals/idea-851",r=>r.fulfill({json:detail}));
 await ready(page);
 await page.getByRole("navigation",{name:"Console navigation",exact:true}).locator('button[title="Open PROPOSAL"]').click();
 const selected=page.locator('[data-proposal-selected-launcher="true"]');
 await expect(selected).toContainText("Full context is available in Proposal Hub.");
 await expect(selected).not.toContainText("END OF ORIGINAL CONTEXT");
 await expect(page.getByText("Save an idea to your proposal backlog, then review it and choose its next step.",{exact:false})).toBeVisible();
 const action=selected.getByRole("button",{name:"Open Proposal Hub",exact:true});
 const bounds=await selected.boundingBox(),button=await action.boundingBox();
 expect(button.y+button.height).toBeLessThanOrEqual(bounds.y+bounds.height);
 await action.click();
 const full=page.getByText(body,{exact:true});
 await expect(full).toBeAttached();
 const context=page.locator('[data-teras-hub-slot="selected"]');
 for(const width of [1200,1440,1700,1920]){
  await page.setViewportSize({width,height:1000});
  expect(await context.evaluate(n=>getComputedStyle(n).overflowY)).toMatch(/auto|scroll/);
  await context.hover();await page.mouse.wheel(0,10000);
  await expect.poll(()=>context.evaluate(n=>n.scrollTop>0&&n.scrollTop+n.clientHeight>=n.scrollHeight-1)).toBe(true);
  const end=await full.evaluate(n=>{const r=document.createRange();r.selectNodeContents(n);r.setStart(n.firstChild,n.firstChild.textContent.length-1);const a=r.getBoundingClientRect(),b=n.closest('[data-teras-hub-slot="selected"]').getBoundingClientRect();return{top:a.top,bottom:a.bottom,panelTop:b.top,panelBottom:b.bottom};});
  expect(end.top).toBeGreaterThanOrEqual(end.panelTop);expect(end.bottom).toBeLessThanOrEqual(end.panelBottom);
 }
});

test("disconnected Proposal capture describes local preview persistence",async({page})=>{
 await page.route(url => url.pathname === "/api/proposals" && !url.searchParams.has("view"),r=>r.fulfill({json:{mode:"disconnected-preview",status:"current",error:null,observedAt:new Date().toISOString(),records:[]}}));
 await ready(page);
 await page.getByRole("navigation",{name:"Console navigation",exact:true}).locator('button[title="Open PROPOSAL"]').click();
 await expect(page.getByText("Console capture adds a local proposal to this disconnected preview.",{exact:false})).toBeVisible();
 await page.getByRole("button",{name:"Capture Proposal",exact:true}).click();
 await expect(page.getByRole("dialog",{name:"Capture Proposal",exact:true})).toContainText("Creates a local preview proposal. No backend proposal is sent.");
});

test("Registry inventory preserves readable columns and evidence cards at every supported width",async({page})=>{
 const revision="9".repeat(40),digest=c=>`sha256:${c.repeat(64)}`;
 const name="synthetic-example-repository-with-a-long-name";
 const record={id:`repo:${name}`,kind:"repo",name,version:1,posture:"active",maturity:null,record_digest:digest("2"),owner_refs:["synthetic-source-owner"],last_mutation:{action:"migrate",applied_at:"2026-09-01T00:00:00.000Z",id:`synthetic-migration:${name}`,readiness_ref:null,request_ref:null},lineage:{intake_entry_version:null,source:"legacy-migration",source_digest:digest("1"),source_ref:`git://synthetic-owner/${revision}`}};
 const registry={schema_version:1,workflow_id:"workspace-inventory-registry",authority_revision:revision,canonical_authority:{branch:"main",intake_path:"contracts/intake-register.yaml",inventory_paths:{component:"contracts/components.yaml",product:"contracts/products.yaml",repo:"contracts/repos.yaml"},repo:"workspace-governance"},canonical_mutation:false,eligible_promotions:[],projected_at:new Date().toISOString(),projection_digest:digest("5"),projection_id:"workspace-inventory-registry:synthetic-test",records:[record]};
 const continuity={schema_version:1,artifact_type:"workspace-continuity-projection",projection_state:"current",projection_id:`workspace-continuity-projection:${"c".repeat(64)}`,projection_digest:`sha256:${"c".repeat(64)}`,authority:{owner_repo:"workspace-governance",revision:registry.authority_revision,file_digests:{}},authority_boundary:{canonical_registry:"workspace-governance",readiness_projection:"workspace-governance-control-fabric",workflow_authority:"operator-orchestration-service",terminal_publication_authority:"operator-orchestration-service",mutation_authority:"none"},products:[],intake:[],inventory:registry.records.map(row=>({kind:row.kind,name:row.name,record_id:row.id,record_version:row.version,record_digest:row.record_digest,posture:row.posture,lifecycle:"active",retired_collection:false,lineage:row.lineage,last_mutation:{...row.last_mutation,idempotency_key:`fixture:${row.id}`,readiness_digest:null,request_digest:null}}))};
 await page.route("**/api/workspace-registry?**",r=>r.fulfill({json:registry}));
 await page.route("**/api/workspace-continuity",r=>r.fulfill({json:continuity}));
 await ready(page);
 await page.getByRole("navigation",{name:"Console navigation",exact:true}).locator('button[title="Workspace Registry"]').click();
 const workspace=page.getByRole("dialog",{name:"Workspace Registry",exact:true});
 await expect(workspace.getByRole("heading",{name:"Workspace inventory",exact:true})).toBeVisible();
 for(const width of [1200,1440,1700,1920]){
  await page.setViewportSize({width,height:1000});
  const cells=await workspace.locator("tbody td").evaluateAll(nodes=>nodes.map(n=>({client:n.clientWidth,scroll:n.scrollWidth})));
  expect(cells.length).toBeGreaterThan(0);
  for(const cell of cells){expect(cell.client).toBeGreaterThan(40);expect(cell.scroll).toBeLessThanOrEqual(cell.client+2)}
  const cards=await workspace.locator('[data-shape="list"][data-treatment="card"] > div').evaluateAll(nodes=>nodes.map(n=>({client:n.clientHeight,scroll:n.scrollHeight})));
  expect(cards.length).toBeGreaterThan(0);
  for(const card of cards)expect(card.scroll).toBeLessThanOrEqual(card.client+1);
  const table=workspace.locator('table').first();
  await table.getByRole("columnheader",{name:"Status",exact:true}).scrollIntoViewIfNeeded();
  await expect(table.getByRole("columnheader",{name:"Status",exact:true})).toBeInViewport();
 }
});

test("Pulse and Command Center share independent Delivery actions and ignore count-only responses", async ({page}) => {
  const reads = [];
  const item = { delivery_package_id: "delivery-42", legacy_epic_id:42, display_name: "Delivery review example",
    backend_status:"new", workflow_phase:"execution", package_posture:"In Progress", source_ref:"openproject://work_packages/42",
    execution_navigation:{blocking_scope:"some-work", actionable_blocker_ids:[45]} };
  await page.route("**/api/delivery/workspace*", async route => {
    const view = new URL(route.request().url()).searchParams.get("view");
    reads.push(view);
    const now = new Date().toISOString();
    if (view === "operating-summary") return route.fulfill({json:bodies.delivery});
    return route.fulfill({json:{mode:"live", error:null, projection:{schema_version:1,source_truth:"OpenProject-backed OOS",
      generated_at:now,projection_state:{status:"fresh",checked_at:now,source_revision:"test"}, packages:[item],intake_sources:[]}}});
  });
  await ready(page);
  const priority = page.getByRole("region",{name:"Operator priority",exact:true});
  await expect(priority).toContainText(item.display_name);
  await page.locator('[data-pulse-signal="active-operations"]').first().click();
  await expect(page.getByText(item.display_name, {exact:true}).first()).toBeVisible();
  await page.getByRole("button",{name:/Back to Command Center/i}).first().click();
  await page.locator("[data-pulse-mood]").first().click();
  await expect(page.getByText(/System Mood summarizes workspace activity/)).toBeVisible();
  expect(reads.sort()).toEqual(["attention","operating-summary"]);
  await page.route("**/api/delivery/workspace?view=attention",route=>route.fulfill({status:503,json:{error:"Unavailable"}}));
  await page.reload();
  await expect(page.locator('[data-pulse-loading="false"]').first()).toBeVisible();
  await expect(priority).not.toContainText(item.display_name);
  await page.locator('[data-pulse-signal="source-coverage"]').first().click();
  await expect(page.getByText("console://attention/delivery",{exact:true}).first()).toBeVisible();
});

test("unchanged activity reuses only matching events while updating coverage", async ({page}) => {
  const digest = "d".repeat(64);
  let count = 0;
  await page.clock.install();
  await page.route("**/api/governance-activity*",route=>{
    expect(new URL(route.request().url()).searchParams.has("routine")).toBe(false);
    const head = snapshot("synthetic:head",null);
    const same = route.request().headers()["x-activity-events"] === digest;
    count++;
    return route.fulfill({headers:{"X-Activity-Events":count===3?"e".repeat(64):digest},
      json:same?{...head,status:"partial",truncated:true,events:null}:head});
  });
  await ready(page);
  const recent = page.getByRole("region",{name:"Recent governance activity",exact:true});
  await expect.poll(()=>count).toBe(1);
  await expect(recent).toContainText("Evidence saved");
  await page.clock.fastForward(21000);
  await expect(page.getByText(/Showing a limited history/)).toBeVisible();
  await expect(recent).toContainText("Evidence saved");
  await page.clock.fastForward(21000);
  await expect(page.getByText(/Activity could not be refreshed/)).toBeVisible();
  await expect(recent).not.toContainText("Evidence saved");
  await expect(recent.getByRole("alert")).toContainText("Activity could not be refreshed");
  await expect(page.locator('[aria-label="Event details"]')).toHaveCount(0);
});

test("activity history flags stale and missing sources without a separate coverage row", async ({page})=>{
  const head=snapshot("synthetic:head",null);
  const sources=["stale","unavailable"].map((state,index)=>({
    sourceId:index?"oos:workflow":"wgcf:ledger",owner:index?"operator-orchestration-service":"workspace-governance-control-fabric",
    authority:index?"operator-orchestration-service":"workspace-governance-control-fabric",
    label:index?"OOS workflow activity":"WGCF ledger",observedAt:head.observedAt,state,
    eventCount:index?0:92,errorCode:null,truncated:false
  }));
  await page.route("**/api/governance-activity*",r=>r.fulfill({json:{...head,events:new URL(r.request().url()).searchParams.has("q")?[]:head.events,sources,status:"partial"}}));
  await ready(page);
  await page.getByRole("button",{name:"View all activity",exact:true}).click();
  const history=page.getByRole("dialog",{name:"Activity History"});
  const status=history.getByRole("status");
  const coverage=history.getByRole("region",{name:"Governance activity history"}).locator('[aria-live="polite"]');
  await expect(status).toHaveText("1 event");
  await expect(coverage).toContainText("Governance ledger out of date");
  await expect(coverage).toContainText("Workflow activity unavailable");
  await expect(status).not.toContainText("92 events");
  await expect(history.getByText("Source coverage and limits")).toHaveCount(0);
  await expect(history.locator('[aria-label="Event details"] summary')).toHaveCount(1);
  await history.getByRole("searchbox").fill("unmatched");
  await expect(status).toContainText("0 events");
  await expect(coverage).toContainText("Workflow activity unavailable");
  await expect(history.getByRole("button",{name:"Export JSON"})).toBeDisabled();
});
