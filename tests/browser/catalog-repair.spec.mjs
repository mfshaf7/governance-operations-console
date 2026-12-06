import {test,expect} from "../support/filled-surface-layout.mjs";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const {deliveryReadModel}=require("../../src/domain-workspaces/delivery/read-model/projections/root-projection.ts");
const {assertCatalogOosProjection,catalogReadModelFromProjection}=require("../../src/domain-workspaces/delivery/live-runtime/catalog-live-contract.ts");
const {iterationWindows}=require("../../src/domain-workspaces/delivery/work-model/catalog/planning-calendar.ts");
const base=process.env.CONSOLE_TEST_BASE_URL??"http://127.0.0.1:4317";
test.setTimeout(90000);test.use({viewport:{width:1700,height:1050},navigationTimeout:60000});
function projection(){const c=structuredClone(deliveryReadModel.catalog);return assertCatalogOosProjection({schema_version:1,source_revision:"catalog-audit-1",projection_status:"ready",projected_at:new Date().toISOString(),summary:c.summary,groups:c.groups,
 items:c.items.map(({tone,...x})=>({...x,gap_status:"console_requestable",backend_route:"/v1/delivery-catalog/"+x.catalog_item_id+"/mutations"})),values:c.values.map(({tone,...x})=>({...x,parent_catalog_item_id:x.parent_catalog_item_id??null,parent_catalog_value_key:x.parent_catalog_value_key??null,repository_binding:null}))});}
const snapshot=p=>({mode:"live",status:"current",error:null,observedAt:new Date().toISOString(),projection:p});
function result(command,p){const value=p.values.find(v=>v.catalog_value_id===command.targetValueId);Object.assign(value,{description:command.draft.description,label:command.draft.label,value_key:command.draft.valueKey,...(command.mode==="retire"?{lifecycle_state:"retired"}:{})});p.source_revision="catalog-audit-2";return{schema_version:1,request_id:"audit-request",correlation_id:"audit-correlation",mutation_id:"audit-mutation",status:"applied",replayed:false,applied_at:new Date().toISOString(),applied_by:"operator:audit",receipt:{ref:"oos://catalog-receipts/audit",digest:"sha256:"+"a".repeat(64)},related_values:[],source_revision:p.source_revision,readback_complete:true,value};}
async function harness(page,{read,write,planningCatalog,preview=false}={}){
 const model=structuredClone(deliveryReadModel),writes=[],errors=[];page.on("pageerror",e=>errors.push(String(e)));
 await page.route("**/api/**",async route=>{const r=route.request(),path=new URL(r.url()).pathname;
 if(path==="/api/console/capabilities")return route.fulfill({json:{artifactType:"console-runtime-capability-projection",schemaVersion:1,mode:planningCatalog?"live":"disconnected-preview",capabilities:[]}});
 if(path==="/api/delivery/workspace")return route.fulfill({json:{mode:"live",projection:planningCatalog
  ? {...model,generated_at:new Date().toISOString(),source_truth:"OpenProject-backed OOS",catalog:catalogReadModelFromProjection(planningCatalog)}
  : model}});
 if(preview && /^\/api\/delivery\/execution\/delivery-[0-9]+\/change-control$/.test(path))return route.fulfill({json:{mode:"disconnected-preview",status:"current",projection:null,error:null,observedAt:new Date().toISOString()}});
 if(path==="/api/delivery/catalog/projection")return read?read(route):route.fulfill({json:preview?{mode:"disconnected-preview",status:"current",projection:null,error:null,observedAt:new Date().toISOString()}:snapshot(projection())});
 if(path.startsWith("/api/saved-work/"))return route.fulfill({json:{mode:"disconnected-preview"}});
 if(!["GET","HEAD","OPTIONS"].includes(r.method())){writes.push({path,body:r.postDataJSON()});if(write&&path.includes("/catalog/"))return write(route);return route.fulfill({status:503,json:{error:"Isolated test blocks all canonical writes"}});}
 return route.fallback();});
 await page.goto(base,{waitUntil:"domcontentloaded"});await page.waitForFunction(()=>{const b=document.querySelector('button[title="Open DELIVERY"]');const k=b&&Object.keys(b).find(k=>k.startsWith("__reactProps$"));return Boolean(k&&b[k].onClick);});await page.locator('button[title="Open DELIVERY"]').click();
 const workspace=page.getByRole("dialog",{name:"Delivery Workspace",exact:true});await expect(workspace.locator('[data-delivery-home="home"]')).toBeVisible();
 const section=id=>workspace.locator(`[data-delivery-workspace-section="${id}"]`).click();
 return{workspace,section,writes,errors,rail:workspace.locator('[data-teras-selector-rail-list]'),catalog:workspace.locator('[data-delivery-catalog]')};
}
async function openTeamEdit(page,h){await h.section("catalog");await expect(h.catalog.getByText("live",{exact:true})).toBeVisible();await h.rail.getByRole("button").nth(4).click();await h.workspace.getByRole("table").locator("tbody tr").nth(1).click();await h.workspace.getByRole("button",{name:"Edit",exact:true}).last().click();const dialog=page.getByRole("dialog",{name:/Edit Operator Orchestration/});await dialog.getByLabel("Description (optional)",{exact:true}).fill("Reviewed team update");return dialog;}
test("pending and failed Catalog reads have no fixture fallback and retry without navigation",async({page})=>{
 let release;const gate=new Promise(r=>release=r);let failed=true;
 const h=await harness(page,{read:async route=>{await gate;return failed?route.fulfill({status:502,json:{mode:"live",status:"offline",code:"catalog_unavailable",error:"Synthetic owner unavailable"}}):route.fulfill({json:snapshot(projection())});}});
 await h.section("catalog");await expect(h.catalog.getByText("Loading Catalog values…",{exact:true})).toBeVisible();await expect(h.rail.getByRole("button")).toHaveCount(0);await expect(h.catalog).not.toContainText("PI-2026-03");release();await expect(h.catalog.getByRole("button",{name:"Retry loading",exact:true})).toBeVisible();failed=false;await h.catalog.getByRole("button",{name:"Retry loading",exact:true}).click();await expect(h.rail.getByRole("button")).toHaveCount(9);expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});
test("applied mutation pins reviewed revision and retains selected result and receipt",async({page},info)=>{
 const p=projection();let command;const h=await harness(page,{read:r=>r.fulfill({json:snapshot(p)}),write:r=>{command=r.request().postDataJSON();return r.fulfill({json:result(command,p)});}});const d=await openTeamEdit(page,h);await d.getByRole("button",{name:"Save Changes",exact:true}).click();await expect(d).toHaveCount(0);expect(command.expectedSourceRevision).toBe("catalog-audit-1");await expect(h.catalog).toContainText("Change applied");await expect(h.catalog).toContainText("oos://catalog-receipts/audit");await expect(h.catalog.getByRole("heading",{name:"Operator Orchestration Service",exact:true})).toBeVisible();for(const viewport of [{width:1700,height:1050},{width:1280,height:720}]){await page.setViewportSize(viewport);const footer=h.catalog.getByRole("navigation",{name:"Delivery Catalog values pages",exact:true});const rect=await footer.boundingBox();expect(rect.y+rect.height).toBeLessThanOrEqual(viewport.height-24);await page.screenshot({path:info.outputPath(`catalog-result-${viewport.width}.png`)});}expect(h.errors).toEqual([]);
});
test("applied receipt survives failed follow-up read and new mutation stays blocked",async({page})=>{
 const p=projection();let fail=false;const h=await harness(page,{read:r=>fail?r.fulfill({status:502,json:{mode:"live",status:"offline",code:"catalog_unavailable",error:"Synthetic readback unavailable"}}):r.fulfill({json:snapshot(p)}),write:r=>{const out=result(r.request().postDataJSON(),p);fail=true;return r.fulfill({json:out});}});const d=await openTeamEdit(page,h);await d.getByRole("button",{name:"Save Changes",exact:true}).click();await expect(d).toHaveCount(0);await expect(h.catalog).toContainText("Change applied.");await expect(h.catalog).toContainText("oos://catalog-receipts/audit");await expect(h.catalog.getByRole("button",{name:"Edit",exact:true}).last()).toBeDisabled();expect(h.writes).toHaveLength(1);
});
test("lost mutation response retries the identical acceptance rather than a replacement",async({page})=>{
 const p=projection();let attempt=0;const h=await harness(page,{read:r=>r.fulfill({json:snapshot(p)}),write:r=>{attempt++;return attempt===1?r.abort("failed"):r.fulfill({json:result(r.request().postDataJSON(),p)});}});const d=await openTeamEdit(page,h);await d.getByRole("button",{name:"Save Changes",exact:true}).click();await expect(d).toContainText("Outcome not confirmed");await expect(d.getByLabel("Description (optional)",{exact:true})).toBeDisabled();await d.getByRole("button",{name:"Retry same change",exact:true}).click();await expect(d).toHaveCount(0);expect(h.writes[1].body).toEqual(h.writes[0].body);await expect(h.catalog).toContainText("Change applied");expect(h.errors).toEqual([]);
});
test("Iteration remains readable and PI creation requires a valid generated calendar", async ({ page }, info) => {
  const projectionData = projection();
  const targetPi = projectionData.items.find(item => item.catalog_item_id === "catalog-target-pi");
  targetPi.supports_iteration_generation = true;
  projectionData.values.find(value => value.value_key === "PI-2026-03").lifecycle_state = "retired";
  const h = await harness(page, { read: route => route.fulfill({ json: snapshot(projectionData) }) });
  await h.section("catalog");
  await expect(h.catalog.getByText("live", { exact: true })).toBeVisible();
  await h.rail.getByRole("button").nth(1).click();
  await expect(h.catalog.getByRole("table")).toContainText("No calendar dates");
  await expect(h.catalog.getByRole("button", { name: "Add Value", exact: true })).toHaveCount(0);
  await expect(h.catalog.getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
  await expect(h.catalog.getByRole("button", { name: "Retire", exact: true })).toHaveCount(0);
  await h.rail.getByRole("button").first().click();
  await h.catalog.getByRole("button", { name: "Create PI", exact: true }).click();
  const calendar = page.getByRole("dialog", { name: "Create PI", exact: true });
  const create = calendar.getByRole("button", { name: "Create PI", exact: true });
  await expect(create).toBeDisabled();
  await calendar.getByLabel("Planning Start", { exact: true }).fill("2027-01-11");
  await expect(calendar).toContainText("PI-2027-01");
  await expect(calendar.getByLabel("Planning End", { exact: true })).toHaveValue("2027-03-21");
  await expect(calendar).toContainText("Calculated from the start date, iteration count and iteration length.");
  await expect(create).toBeEnabled();
  await calendar.getByLabel("Number of iterations", { exact: true }).fill("0");
  await expect(create).toBeDisabled();
  await expect(calendar).toContainText("Enter a valid start date, 1 to 100 iterations, and a length of at least one whole day.");
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: info.outputPath("catalog-date-form.png") });
  expect(h.writes).toEqual([]);
});
test("the shared PI chooser hands off to the calendar and protects an unsaved draft", async ({ page }) => {
  const catalog = projection();
  catalog.items.find(item => item.catalog_item_id === "catalog-target-pi").supports_iteration_generation = true;
  const existing = catalog.values.find(value => value.value_key === "PI-2026-03");
  catalog.values = catalog.values.filter(value => value.catalog_item_id !== "catalog-iteration" ||
    value.parent_catalog_value_key !== existing.value_key);
  let savedResult;
  const h = await harness(page, {
    planningCatalog: catalog,
    read: route => route.fulfill({ json: snapshot(catalog) }),
    write: route => {
      if (savedResult) return route.fulfill({ json: { ...savedResult, replayed: true } });
      const command = route.request().postDataJSON();
      const { planningWindowStartDate: start, planningWindowEndDate: end, iterationLengthDays, iterationCount } = command.draft;
      const related = {
        ...existing, parent_catalog_item_id: existing.catalog_item_id, parent_catalog_value_key: existing.value_key,
      };
      const relatedValues = [{
        ...related, catalog_item_id: "catalog-pi-planning-date", catalog_value_id: "review-pi-window",
        value_key: `${start}/${end}`, label: "PI schedule",
      }, ...iterationWindows(start, iterationLengthDays, iterationCount).map(window => ({
        ...related, catalog_item_id: "catalog-iteration", catalog_value_id: `review-iteration-${window.sequence}`,
        value_key: `${existing.value_key} / Iteration ${window.sequence}`,
        label: `Iteration ${window.sequence}`, iteration_window: window,
      }))];
      savedResult = { ...result(command, catalog), related_values: relatedValues };
      catalog.values.push(...relatedValues);
      return route.abort("failed");
    },
  });
  await expect(h.workspace).not.toContainText("Disconnected preview of the Delivery workspace.");
  await h.section("pi-planning");
  const setup = h.workspace.getByRole("button", { name: "Set up calendar", exact: true });
  await setup.click();
  const dialog = page.getByRole("dialog", { name: "Set up calendar", exact: true });
  const compact = dialog.locator('[data-width="compact"][data-height="content"][data-content-overflow="auto"]');
  const chooser = dialog.getByRole("button", { name: "Planning increment", exact: true });
  await expect(compact).toBeVisible();
  expect((await compact.boundingBox()).width).toBe(528);
  await chooser.press("ArrowDown");
  await page.getByRole("option", { name: "Create a new PI", exact: true }).press("Enter");

  const editor = dialog.locator('[data-teras-modal="delivery-catalog-mutation"][data-width="medium"]');
  const start = dialog.getByLabel("Planning Start", { exact: true });
  await expect(editor).toBeVisible();
  await expect(start).toBeFocused();
  await start.fill("2027-01-11");
  await dialog.getByRole("button", { name: "Change PI", exact: true }).click();
  const guard = page.getByRole("alertdialog", { name: "Change the selected PI?", exact: true });
  await guard.getByRole("button", { name: "Keep Editing", exact: true }).click();
  await expect(start).toHaveValue("2027-01-11");
  await dialog.getByRole("button", { name: "Change PI", exact: true }).click();
  await guard.getByRole("button", { name: "Discard and change PI", exact: true }).click();
  await expect(compact).toBeVisible();
  await expect(chooser).toHaveText("Choose a PI");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(setup).toBeFocused();

  await setup.click();
  await chooser.click();
  await page.getByRole("option", { name: existing.label, exact: true }).click();
  await expect(editor).toBeVisible();
  await expect(start).toHaveValue("");
  await start.fill("2027-01-11");
  await dialog.getByRole("button", { name: "Save calendar", exact: true }).click();
  await expect(dialog.getByText("Outcome not confirmed", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Retry same change", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(h.workspace.getByText(`Planning calendar saved for ${existing.value_key}.`, { exact: true })).toBeVisible();
  const calendarWrites = h.writes.filter(write => write.path === "/api/delivery/catalog/catalog-target-pi/mutations");
  expect(calendarWrites).toHaveLength(2);
  expect(calendarWrites[1].body).toEqual(calendarWrites[0].body);
  expect(calendarWrites[0].body.targetValueId).toBe(existing.catalog_value_id);
  expect(h.errors).toEqual([]);
});
test("Catalog values use shared pagination and clear search when switching categories",async({page})=>{
 const p=projection(),seed=p.values.find(v=>v.catalog_item_id==="catalog-delivery-team");p.values=p.values.filter(v=>v.catalog_item_id!==seed.catalog_item_id).concat(Array.from({length:75},(_,i)=>({...seed,catalog_value_id:"audit-team-"+i,value_key:"Audit Team "+i,label:"Audit Team "+i})));const h=await harness(page,{read:r=>r.fulfill({json:snapshot(p)})});await h.section("catalog");await expect(h.catalog.getByText("live",{exact:true})).toBeVisible();await h.catalog.getByRole("searchbox",{name:"Search catalog values",exact:true}).fill("PI-2026");await h.rail.getByRole("button").nth(4).click();await expect(h.catalog.getByRole("searchbox",{name:"Search catalog values",exact:true})).toHaveValue("");await expect(h.catalog.getByRole("table").locator("tbody tr")).toHaveCount(25);await h.catalog.getByRole("button",{name:"Next page",exact:true}).click();await expect(h.catalog.getByRole("navigation")).toContainText("Showing 26–50 of 75");await h.catalog.getByRole("button",{name:"Delivery Catalog values rows per page",exact:true}).click();await page.getByRole("option",{name:"50",exact:true}).click();await expect(h.catalog.getByRole("table").locator("tbody tr")).toHaveCount(50);expect(h.writes).toEqual([]);
});
test("stale source and used-value retirement stay blocked; routed catalog explains its restriction",async({page})=>{
 const p=projection();p.projection_status="stale";const h=await harness(page,{read:r=>r.fulfill({json:snapshot(p)})});await h.section("catalog");await expect(h.catalog.getByText("stale",{exact:true})).toBeVisible();await expect(h.catalog.getByRole("button",{name:"Retry loading",exact:true})).toBeVisible();p.projection_status="ready";await h.catalog.getByRole("button",{name:"Retry loading",exact:true}).click();await expect(h.catalog.getByText("live",{exact:true})).toBeVisible();await expect(h.catalog.getByRole("button",{name:"Retire",exact:true})).toHaveCount(0);await expect(h.catalog.getByRole("button",{name:"Edit",exact:true}).last()).toBeEnabled();await h.rail.getByRole("button",{name:/Assignee \/ Responsible/i}).click();await expect(h.catalog).toContainText("Use Manage Members");await expect(h.catalog.getByRole("button",{name:"Workflow route",exact:true})).toHaveCount(0);expect(h.writes).toEqual([]);
});
test("repository repair from blocked Execution keeps the package target without Start Work",async({page},info)=>{
 const h=await harness(page,{preview:true});await h.section("execution-board");await h.workspace.getByRole("button").filter({hasText:"Client Insight Delivery"}).first().click();await h.workspace.getByRole("button",{name:/Configure Implementation Repository/i}).click();await expect(h.catalog.getByText("preview",{exact:true})).toBeVisible();await expect(h.catalog.getByRole("button",{name:"Link to Work Item",exact:true})).toBeVisible();await expect(h.catalog.getByRole("heading",{name:"workspace-prototype-studio",exact:true})).toBeVisible();await h.catalog.getByRole("button",{name:"Link to Work Item",exact:true}).click();const link=page.getByRole("dialog",{name:"Link implementation repository",exact:true});await expect(link).toContainText("Work item 812");await expect(link.getByRole("button",{name:"Link Repository",exact:true})).toBeDisabled();for(const width of [1700,1280]){await page.setViewportSize({width,height:width===1280?720:1050});await page.screenshot({path:info.outputPath(`repository-link-${width}.png`)});expect(await link.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);}expect(h.writes).toEqual([]);
});

test("closing an uncertain form retains its exact recoverable request and blocks replacement edits",async({page})=>{
 const p=projection();let attempt=0;const h=await harness(page,{read:r=>r.fulfill({json:snapshot(p)}),write:r=>++attempt===1?r.abort("failed"):r.fulfill({json:result(r.request().postDataJSON(),p)})});
 const d=await openTeamEdit(page,h);await d.getByRole("button",{name:"Save Changes",exact:true}).click();await expect(d).toContainText("Outcome not confirmed");
 await d.getByRole("button",{name:"Cancel",exact:true}).click();const guard=page.getByRole("alertdialog",{name:"Discard Catalog edits?",exact:true});await expect(guard).toContainText("Closing does not undo any applied change");await guard.getByRole("button",{name:"Discard Draft",exact:true}).click();await expect(d).toHaveCount(0);
 await expect(h.catalog.getByRole("button",{name:"Edit",exact:true}).last()).toBeDisabled();await h.catalog.getByRole("button",{name:"Recover pending change",exact:true}).click();await expect(h.catalog).toContainText("Change applied");expect(h.writes[1].body).toEqual(h.writes[0].body);expect(h.errors).toEqual([]);
});

test("unused values retire with a canonical receipt and remain inspectable as history",async({page},info)=>{
 const p=projection();Object.assign(p.values.find(value=>value.catalog_item_id==="catalog-delivery-team"),{usage_count:0,usage_summary:"No Delivery records use this synthetic value."});const h=await harness(page,{read:r=>r.fulfill({json:snapshot(p)}),write:r=>r.fulfill({json:result(r.request().postDataJSON(),p)})});await h.section("catalog");await expect(h.catalog.getByText("live",{exact:true})).toBeVisible();await h.rail.getByRole("button").nth(4).click();await h.catalog.getByRole("button",{name:"Retire",exact:true}).last().click();const d=page.getByRole("dialog",{name:"Retire Workspace Prototype Studio",exact:true});await expect(d).toContainText("Retirement keeps its history");await page.setViewportSize({width:1280,height:720});await page.screenshot({path:info.outputPath("catalog-retire.png")});await d.getByRole("button",{name:"Retire Value",exact:true}).click();await expect(d).toHaveCount(0);await expect(h.catalog).toContainText("Retired Workspace Prototype Studio");await expect(h.catalog.getByRole("table").getByRole("row").filter({hasText:"Workspace Prototype Studio"}).getByRole("button")).toHaveCount(0);expect(h.writes[0].body.mode).toBe("retire");expect(h.errors).toEqual([]);
});

test("operator preview walkthrough adds edits and retires a sample without canonical writes",async({page})=>{
 const h=await harness(page,{preview:true});await h.section("catalog");await expect(h.catalog.getByText("preview",{exact:true})).toBeVisible();await h.rail.getByRole("button").nth(4).click();await h.catalog.getByRole("button",{name:"Add Value",exact:true}).click();let d=page.getByRole("dialog").last();await d.getByLabel("Team Name",{exact:true}).fill("Preview Review");await d.getByRole("button",{name:"Add Value",exact:true}).click();await expect(h.catalog).toContainText("Preview result");await expect(h.catalog.getByRole("heading",{name:"Preview Review",exact:true})).toBeVisible();await h.catalog.getByRole("button",{name:"Edit",exact:true}).last().click();d=page.getByRole("dialog").last();await d.getByLabel("Description (optional)",{exact:true}).fill("Temporary preview review");await d.getByRole("button",{name:"Save Changes",exact:true}).click();await expect(h.catalog).toContainText("Temporary preview review");await h.catalog.getByRole("button",{name:"Retire",exact:true}).last().click();d=page.getByRole("dialog").last();await d.getByRole("button",{name:"Retire Value",exact:true}).click();await expect(h.catalog).toContainText("Retired in preview");await expect(h.catalog.getByRole("table").getByRole("row").filter({hasText:"Preview Review"}).getByRole("button")).toHaveCount(0);expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test("readonly catalogs and fixed values display status without imitation action buttons",async({page},info)=>{
 const h=await harness(page,{preview:true});await h.section("catalog");await expect(h.catalog.getByText("preview",{exact:true})).toBeVisible();
 await expect(h.catalog.getByRole("table").getByRole("row").filter({hasText:"Program-wide"}).getByRole("button")).toHaveCount(0);
 for(const index of [3,6,7,8]){
  await h.rail.getByRole("button").nth(index).click();await expect(h.catalog.getByRole("columnheader",{name:"Action",exact:true})).toHaveCount(0);
  await expect(h.catalog.getByRole("button",{name:/^(Edit|Retire|Read Only|Read only|Managed elsewhere|In Use)$/})).toHaveCount(0);
  await expect(h.catalog.getByRole("columnheader",{name:"Status",exact:true})).toBeVisible();await expect(h.catalog.getByText("System managed",{exact:true}).first()).toBeVisible();await expect(h.catalog.getByRole("button",{name:"System managed",exact:true})).toHaveCount(0);
  if(index===3)for(const viewport of [{width:1700,height:1050},{width:1280,height:720}]){await page.setViewportSize(viewport);await page.screenshot({path:info.outputPath(`readonly-${viewport.width}.png`)});}
 }
 expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});
