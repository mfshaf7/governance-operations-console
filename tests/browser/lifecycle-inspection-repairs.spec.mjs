import { checkIntakeEntry, watchIntakeEntry } from "../support/intake-entry.mjs";
import { test, expect } from "@playwright/test";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { lifecycleTransitionProjectionFixtures } = require("../../src/lifecycle-transitions/fixtures/lifecycle-transition-projections.fixture.ts");
const { buildLifecycleTransitionOverviewItem } = require("../../src/lifecycle-transitions/presentation/lifecycle-transition-overview-view-model.ts");
const { prototypeWorkspaceReadModel } = require("../../src/domain-workspaces/prototype/read-model/prototype-workspace-read-model.ts");
const base = process.env.CONSOLE_TEST_BASE_URL ?? "http://127.0.0.1:3320";
if (new URL(base).port === "3317") throw new Error("Use the isolated preview, never the live Console.");
test.setTimeout(90000);
test.use({ actionTimeout: 10000, navigationTimeout: 60000 });

function prototypeProjection(records = [], nativeLifecycleOutcomes = []) {
  return { mode: "live", error: null, projection: {
    sourceRevision: "synthetic-inspection-v1", landing: {}, maturity: {}, closure: {}, nativeLifecycleOutcomes,
    readModel: { ...prototypeWorkspaceReadModel, records, source: { ...prototypeWorkspaceReadModel.source, lastRead: new Date().toISOString() } },
  } };
}

async function setup(page, { transitions = lifecycleTransitionProjectionFixtures, records = [], nativeOutcomes = [], journalRows = null } = {}) {
  let journalFailure = false;
  const writes = [], errors = [];
  page.on("pageerror", error => errors.push(String(error)));
  await page.route("**/api/**", route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) {
      // Dashboard preparation is a separate computation; never reach a real owner.
      if (path !== "/api/prototypes/closures/preparations") writes.push(path);
      return route.fulfill({ status: 503, json: { error: "Inspection: owner unavailable", code: "inspection_test", retryable: false } });
    }
    if (path === "/api/console/capabilities") return route.fulfill({ json: {
      artifactType: "console-runtime-capability-projection", schemaVersion: 1, mode: "live", capabilities: [],
    } });
    if(path==="/api/lifecycle-transitions"&&new URL(request.url()).searchParams.get("view")==="journal"&&journalRows){
      const q=new URL(request.url()).searchParams,selection={routeId:q.get("routeId"),state:q.get("state"),query:(q.get("q")??"").trim().toLowerCase()};
      const all=journalRows.filter(row=>row.routeId===selection.routeId&&(selection.state==="all"||row.state===selection.state)&&(!selection.query||row.sourceRecordId.toLowerCase().includes(selection.query))),offset=Number(q.get("cursor")??0);
      return route.fulfill({json:{mode:"live",status:"current",items:all.slice(offset,offset+25),page:{selection,total:null,next_cursor:offset+25<all.length?String(offset+25):null}}});
    }
    if (path === "/api/lifecycle-transitions") return journalFailure ? route.abort("failed") : route.fulfill({ json: {
      mode: "live", status: "current", error: null, observedAt: new Date().toISOString(), truncated: false, transitions,
    } });
    if (path === "/api/proposals") return route.fulfill({ json: { mode: "live", status: "current", observedAt: new Date().toISOString(), records: [] } });
    if (path === "/api/prototypes/records") {
      const id=new URL(request.url()).searchParams.get("id");
      if(id){const original=records.filter(row=>row.id===`prototype-${id}`);return original.length?route.fulfill({json:prototypeProjection(original,nativeOutcomes)}):route.fulfill({status:404,json:{error:"The requested Prototype is not present in current owner records."}});}
      return route.fulfill({ json: prototypeProjection(records, nativeOutcomes) });
    }
    return route.continue();
  });
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => {
    const b = document.querySelector('button[title="Lifecycle Transitions"]');
    const k = b && Object.keys(b).find(key => key.startsWith("__reactProps$"));
    return Boolean(k && b[k].onClick);
  });
  await page.locator('button[title="Lifecycle Transitions"]').click();
  const workspace = page.getByRole("dialog", { name: "Lifecycle Transitions", exact: true });
  await expect(workspace.locator("[data-teras-fullscreen-surface-frame] > div").first().getByText("Current", { exact: true })).toBeVisible();
  return { workspace, writes, errors, failJournal: value => { journalFailure = value; } };
}

async function expectUnclipped(locator) {
  await expect.poll(() => locator.evaluate(element => {
    const rect = element.getBoundingClientRect();
    if (!rect.height || !rect.width) return false;
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      const style = getComputedStyle(parent), box = parent.getBoundingClientRect();
      const top = box.top + parent.clientTop, left = box.left + parent.clientLeft;
      if (["auto", "scroll", "hidden", "clip"].includes(style.overflowY) &&
        (rect.top < top - 1 || rect.bottom > top + parent.clientHeight + 1)) return false;
      if (["auto", "scroll", "hidden", "clip"].includes(style.overflowX) &&
        (rect.left < left - 1 || rect.right > left + parent.clientWidth + 1)) return false;
    }
    return true;
  })).toBe(true);
}

for (const width of [1280, 1700]) {
  test(`All routes retain readable tables, search and keyboard selection at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1280 ? 800 : 1000 });
    const h = await setup(page), nav = h.workspace.getByRole("navigation", { name: "Lifecycle transition routes" });
    for (const route of ["Proposal → Prototype", "Proposal → Delivery", "Prototype → Delivery"]) {
      const entry = nav.getByRole("button", { name: route, exact: true });
      await entry.click();
      expect(await entry.locator("strong").evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThan(2);
      const register = h.workspace.getByRole("table", { name: "Lifecycle transitions", exact: true });
      const rows = register.locator("tbody tr");
      await expect(rows.first()).toBeVisible(); await rows.last().focus(); await page.keyboard.press("Enter");
      await expect(rows.last()).toHaveAttribute("aria-selected", "true");
      const geometry = await register.evaluate(table => ({
        overflow: table.parentElement.scrollWidth - table.parentElement.clientWidth,
        header: table.querySelector("thead").getBoundingClientRect().height,
        rows: [...table.querySelectorAll("tbody tr")].map(row => row.getBoundingClientRect().height),
      }));
      expect(geometry.overflow).toBeLessThan(3); expect(geometry.header).toBeLessThan(70);
      expect(geometry.rows.every(height => height < 125)).toBe(true);
      const search = h.workspace.getByRole("searchbox", { name: "Search lifecycle transitions" });
      await search.fill("NoMatchingTransitionScenario");
      await expect(h.workspace.getByText("No transition matches the current search and filter.")).toBeVisible();
      await search.clear();
    }
    expect(h.writes).toEqual([]); expect(h.errors).toEqual([]);
  });

  test(`History and every evidence reference are reachable with native scrolling at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1280 ? 800 : 1000 });
    const transitions = structuredClone(lifecycleTransitionProjectionFixtures);
    for (const transition of transitions) for (const event of transition.history) event.evidenceRefs = ["oos://receipts/synthetic-first", "wgcf://validation/synthetic-second"];
    const h = await setup(page, { transitions });
    const side = h.workspace.locator("[data-teras-record-control-layout] aside");
    const scroll = side.locator('[data-teras-panel-stack][data-scroll="true"]');
    const box = await scroll.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.wheel(0, 5000);
    const details = side.locator("details").last(); await details.locator("summary").click();
    await expect(details).toContainText("Original description");
    const event = side.locator("[data-teras-timeline] li").last();
    await event.scrollIntoViewIfNeeded(); await event.locator("summary").click();
    await expect(event).toContainText("oos://receipts/synthetic-first");
    await expect(event).toContainText("wgcf://validation/synthetic-second");
    await event.scrollIntoViewIfNeeded(); await expectUnclipped(event);
    expect(h.writes).toEqual([]); expect(h.errors).toEqual([]);
  });
}

test("Journal transport loss becomes partial coverage and recovers without sample substitution", async ({ page }) => {
  await page.clock.install();
  const nativeOutcomes = [{
    id: "native:synthetic-retained", routeId: "prototype-to-delivery", sourceId: "prototype-synthetic", sourceVersion: "synthetic:v1",
    title: "Retained native handoff", owner: "workspace-prototype-studio", sourceRef: "record://prototypes/synthetic",
    targetRef: "openproject://work_packages/99", receiptRef: "receipt://synthetic/native", recordedAt: new Date().toISOString(),
    observationKind: "owner-confirmation", evidenceRefs: ["receipt://synthetic/native"], detail: "Synthetic retained owner confirmation.",
  }];
  const h = await setup(page, { nativeOutcomes });
  h.failJournal(true); await page.clock.fastForward(16000);
  await expect(h.workspace.locator("[data-teras-fullscreen-surface-frame] > div").first().getByText("Partial", { exact: true })).toBeVisible();
  const register = h.workspace.getByRole("table", { name: "Lifecycle transitions", exact: true });
  await expect(register.locator("tbody tr")).toHaveCount(0);
  await expect(h.workspace.getByText("Preview", { exact: true })).toHaveCount(0);
  h.failJournal(false); await page.clock.fastForward(16000);
  await expect(h.workspace.locator("[data-teras-fullscreen-surface-frame] > div").first().getByText("Current", { exact: true })).toBeVisible();
  await expect(register.locator("tbody tr").first()).toBeVisible();
  expect(h.writes).toEqual([]); expect(h.errors).toEqual([]);
});

for (const state of ["cancelled", "superseded"]) {
  test(`${state} never implies an applied target or exposes an owner action`, async ({ page }) => {
    const transition = structuredClone(lifecycleTransitionProjectionFixtures[0]);
    transition.state = state; transition.nextAction = null;
    const h = await setup(page, { transitions: [transition] });
    const selected = h.workspace.locator("[data-teras-record-control-layout] aside");
    await expect(selected.getByText("Transition outcome", { exact: true })).toBeVisible();
    await expect(selected.getByText("Applied target", { exact: true })).toHaveCount(0);
    await expect(selected.getByRole("button", { name: /^Open / })).toHaveCount(0);
    expect(h.writes).toEqual([]); expect(h.errors).toEqual([]);
  });
}

for (const missing of [false, true]) {
  test(`Prototype handoff ${missing ? "rejects unknown identity without fallback" : "resolves a retained capture to its exact current record"}`, async ({ page }) => {
    const other = { ...structuredClone(prototypeWorkspaceReadModel.records[0]), id: "prototype-unrelated", name: "Unrelated prototype", sourceRef: "record://prototypes/unrelated", linkedRecords: [] };
    const target = { ...structuredClone(other), id: "prototype-scenario-retained", name: "Retained prototype sample", sourceRef: "record://prototypes/scenario-retained" };
    const transition = structuredClone(lifecycleTransitionProjectionFixtures.find(record => record.route.routeId === "proposal-to-prototype" && record.state === "applied"));
    transition.application.targetRecordRef = `record://prototype-captures/${missing ? "missing" : "scenario-retained"}`;
    const h = await setup(page, { transitions: [transition], records: [other, target] });
    await h.workspace.getByRole("button", { name: "Open Prototype", exact: true }).click();
    const control = page.getByRole("dialog", { name: "Prototype Control", exact: true });
    if (missing) {
      await expect(control).toContainText("The requested Prototype is not present in current owner records.");
      await expect(control.getByRole("button", { name: "Open Landing", exact: true })).toHaveCount(0);
      await expect(control.getByText("Unrelated prototype", { exact: true })).toHaveCount(0);
    } else {
      const dashboard = page.getByRole("dialog", { name: "Prototype Dashboard", exact: true });
      await expect(dashboard.getByRole("heading", { name: "Retained prototype sample", exact: true })).toBeVisible();
      await expect(dashboard.getByRole("heading", { name: "Unrelated prototype", exact: true })).toHaveCount(0);
    }
    expect(h.writes).toEqual([]); expect(h.errors).toEqual([]);
  });
}

for(const width of [1280,1700])test(`Journal register continues older records and resets search without changing workspace overview at ${width}`,async({page})=>{
  await page.setViewportSize({width,height:900});
  const baseItem=buildLifecycleTransitionOverviewItem(lifecycleTransitionProjectionFixtures.find(row=>row.route.routeId==="proposal-to-prototype"));
  const journalRows=Array.from({length:61},(_,index)=>({...baseItem,transitionId:`retained-${index}`,sourceRecordId:`proposal:retained-${index}`}));
  const h=await setup(page,{journalRows});
  await h.workspace.getByLabel("Filter handoff record source",{exact:true}).click();
  await page.getByRole("option",{name:"Workflow journal",exact:true}).click();
  const footer=h.workspace.getByRole("navigation",{name:"Lifecycle transition register pages",exact:true});
  await expect(footer.getByRole("status")).toContainText("Showing 1–25");
  await expect(h.workspace.getByText("proposal:retained-0",{exact:true}).first()).toBeVisible();
  await footer.getByRole("button",{name:"Next page",exact:true}).click();
  await expect(footer.getByRole("status")).toContainText("Showing 26–50");
  await footer.getByRole("button",{name:"Next page",exact:true}).click();
  await expect(footer.getByRole("status")).toContainText("Showing 51–61");
  await expect(footer.getByRole("button",{name:"Next page",exact:true})).toBeDisabled();
  await footer.getByRole("button",{name:"Previous",exact:true}).click();
  await expect(footer.getByRole("status")).toContainText("Showing 26–50");
  await footer.getByRole("button",{name:"Lifecycle transition register rows per page",exact:true}).click();
  await page.getByRole("option",{name:"50",exact:true}).click();
  await expect(footer.getByRole("status")).toContainText("Showing 1–50");
  await expect(footer.getByRole("button",{name:"Previous",exact:true})).toBeDisabled();
  await h.workspace.getByRole("searchbox",{name:"Search lifecycle transitions",exact:true}).fill("retained-60");
  await expect(footer.getByRole("status")).toContainText("Showing 1–1");
  await expect(footer.getByRole("button",{name:"Previous",exact:true})).toBeDisabled();
  await expectUnclipped(footer.getByRole("button",{name:"Next page",exact:true}));
  expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

async function openDeliveryTransition(page, sourceId, target, prototype = false) {
  const routeId = prototype ? "prototype-to-delivery" : "proposal-to-delivery";
  const transition = structuredClone(lifecycleTransitionProjectionFixtures.find(t => t.route.routeId === routeId && t.state === "applied"));
  transition.source.recordId = sourceId;
  if (target) transition.application.targetRecordRef = target;
  const h = await setup(page,{transitions:[transition]});
  const reads = await watchIntakeEntry(page,prototype);
  await h.workspace.getByRole("navigation",{name:"Lifecycle transition routes"})
    .getByRole("button",{name:prototype ? "Prototype → Delivery" : "Proposal → Delivery",exact:true}).click();
  await h.workspace.getByRole("button",{name:"Open Delivery",exact:true}).click();
  return {...h,reads};
}

test("Intake links from Lifecycle by source when the transition has no Epic number", {tag:"@smoke"}, async ({page}) => {
  const {reads,writes,errors} = await openDeliveryTransition(page,"idea-851");
  await checkIntakeEntry(page,reads,"openproject://work_packages/851");
  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
});

test("Intake links from Lifecycle never guess an Epic from a legacy source", {tag:"@smoke"}, async ({page}) => {
  const {reads,writes} = await openDeliveryTransition(page,"proposal://PR-205");
  await expect(page.getByText(/No matching handoff was found/)).toBeVisible();
  await page.getByRole("button",{name:"Back to register",exact:true}).click();
  await expect(page.getByRole("table",{name:"Delivery intake",exact:true})).toContainText("Review the pilot results");
  expect(reads.queries).toEqual(["proposal://pr-205",""]);
  expect(reads.details).toEqual([]);
  expect(writes).toEqual([]);
});

test("Intake links do not intercept a Lifecycle transition with an Execution target", {tag:"@smoke"}, async ({page}) => {
  const {reads,writes} = await openDeliveryTransition(page,"idea-851","openproject://work_packages/901");
  await expect(page.locator('[data-delivery-workspace-section="execution-board"]')).toHaveAttribute("aria-current","page");
  await expect.poll(() => reads.deliveryReads).toContainEqual(expect.stringContaining("delivery-901"));
  expect(reads.queries).toEqual([]);
  expect(writes).toEqual([]);
});

test("Intake links a Prototype source without confusing its Proposal number with the Epic", {tag:"@smoke"}, async ({page}) => {
  const {reads,writes,errors} = await openDeliveryTransition(page,"prototype-proposal-851","delivery-intake://source/INT-205",true);
  await checkIntakeEntry(page,reads,"record://prototypes/proposal-851");
  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
});
