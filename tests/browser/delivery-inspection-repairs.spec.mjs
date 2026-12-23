import {sampleIntakeRequest} from "../support/intake-request.mjs";
import { test, expect } from "../support/filled-surface-layout.mjs";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
const privateCatalogFixtures = JSON.parse(execFileSync(process.execPath, ["--experimental-strip-types", "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "--input-type=module", "-e",
  "import {repositoryCatalogRegistrySnapshot,repositoryCatalogProjection} from './tests/support/repository-catalog-fixture.mjs'; const pages={}; for(const query of ['', 'synthetic-private','synthetic']) pages[query]=await repositoryCatalogRegistrySnapshot({query,more:query===''}); process.stdout.write(JSON.stringify({pages,projection:repositoryCatalogProjection()}));"], { encoding: "utf8" }));
const require = createRequire(import.meta.url);
const { deliveryReadModel } = require("../../src/domain-workspaces/delivery/read-model/projections/root-projection.ts");
const base = process.env.CONSOLE_TEST_BASE_URL ?? "http://127.0.0.1:3320";
test.setTimeout(120_000);
test.use({ actionTimeout: 15000, navigationTimeout: 60000 });

// Isolated presentation tests. Synthetic owner responses prove browser behaviour,
// never a successful live owner command or operating qualification.
async function deliveryHarness(page, { live = false, online = false, disconnected = false } = {}) {
  const model = structuredClone(deliveryReadModel), writes = [], requests = [], errors = [], stats = { workspaceReads: 0 };
  if (live) {
    const now = new Date().toISOString();
    model.generated_at = now; model.projection_state.checked_at = now;
    model.source_truth = "OpenProject-backed OOS";
  }
  page.on("pageerror", e => errors.push(String(e)));
  await page.route("**/api/**", async route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (path === "/api/console/capabilities") return route.fulfill({ json: {
      artifactType: "console-runtime-capability-projection", schemaVersion: 1,
      mode: live ? "live" : "disconnected-preview", capabilities: [],
    } });
    if (path === "/api/delivery/intake/requests") {
      const params=new URL(request.url()).searchParams;
      if(request.method()!=="GET")return route.abort();
      if(params.get("view")==="counts")return route.fulfill({json:{view:"counts",counts:{}}});
      return route.fulfill({json:{view:params.get("view"),q:"",offset:0,limit:25,total:0,counts:{},rows:[]}});
    }
    if (path === "/api/delivery/workspace") {
      const q=new URL(request.url()).searchParams;
      if (q.get("view") === "operating-summary" || q.get("view") === "retained-summary") {
        const counts = q.get("view") === "operating-summary"
          ? { new: 0, ready: 0, "in-progress": 0, blocked: 0, parked: 0 } : { done: 0, retired: 0 };
        for (const row of model.packages) {
          if (Object.hasOwn(counts, row.backend_status)) counts[row.backend_status]++;
        }
        return route.fulfill({ json: { mode: "live", projection: { status: "current", counts, observed_at: new Date().toISOString() } } });
      }
      stats.workspaceReads++;
      if(q.get("view")==="register"){
        const selection={surface:q.get("surface")??"work-design",scope:q.get("scope")??"current",query:q.get("q")??"",status:q.get("status")??"all"};
        const exactEpic = /^(?:epic\s+#?|#)([1-9][0-9]*)$/i.exec(selection.query)?.[1];
        const matching=model.packages.filter(row=>(!q.has("id")||row.delivery_package_id===q.get("id"))&&(selection.scope!=="current"||!["done","retired","parked"].includes(row.backend_status)&&row.workflow_phase===(selection.surface==="work-design"?"work_design":"refinement"))&&(selection.status==="all"||row.package_posture===selection.status)&&(!selection.query||String(row.legacy_epic_id)===exactEpic||`${row.display_name} ${row.delivery_package_id} ${row.source_ref}`.toLowerCase().includes(selection.query)));
        const offset=Number(q.get("cursor")??0),packages=matching.slice(offset,offset+25),ids=new Set(packages.map(row=>row.delivery_package_id));
        return route.fulfill({json:{mode:"live",status:"current",error:null,projection:{...model,packages,selected_packages:model.selected_packages.filter(row=>ids.has(row.delivery_package_id)),history_scope:selection.scope},page:{selection,total:null,next_cursor:offset+25<matching.length?String(offset+25):null}}});
      }
      return route.fulfill({ json: disconnected ? { mode: "disconnected-preview" } : { mode: "live", projection: model } });
    }
    if (path === "/api/delivery/intake") return route.fulfill({ status: 503, json: { error: "Isolated evidence owner unavailable" } });
    if (path.startsWith("/api/saved-work/")) return route.fulfill({ json: { mode: "disconnected-preview" } });
    if (disconnected && path.endsWith("/change-control")) return route.fulfill({ json: {
      mode: "disconnected-preview", status: "current", observedAt: new Date().toISOString(), projection: null, error: null,
    } });
    if (path === "/api/delivery/catalog/projection") return route.fulfill({ json: {
      mode: "disconnected-preview", status: "current", observedAt: new Date().toISOString(), error: null, projection: null,
    } });
    if (path === "/api/agent-interaction" && request.method() === "GET") return route.fulfill({ json: {
      checkedAt: new Date().toISOString(), observedAt: new Date().toISOString(), endpoint: null,
      freshness: "live", model: "inspection-model", modelCount: 1, provider: "governed-ai-gateway",
      safetyMode: "oos-session/cgg-model-safe/governed-ai/manual-operator-request", status: online ? "online" : "offline",
    } });
    if (path === "/api/agent-interaction" && request.method() === "DELETE") return route.fulfill({ json: { closed: true } });
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) {
      writes.push(path); return route.fulfill({ status: 503, json: { error: "Isolated test: owner unavailable" } });
    }
    return route.fallback();
  });
  page.on("request", r => { if (new URL(r.url()).pathname === "/api/agent-interaction" && r.method() === "POST") requests.push(r.postDataJSON()); });
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => {
    const b = document.querySelector('button[title="Open DELIVERY"]');
    const k = b && Object.keys(b).find(k => k.startsWith("__reactProps$"));
    return Boolean(k && b[k].onClick);
  });
  await page.locator('button[title="Open DELIVERY"]').click();
  const workspace = page.getByRole("dialog", { name: "Delivery Workspace", exact: true });
  await expect(workspace.locator('[data-delivery-home="home"]')).toBeVisible();
  return { model, writes, requests, errors, stats, workspace,
    section: id => workspace.locator(`[data-delivery-workspace-section="${id}"]`).click(),
    refresh: async () => { const response = page.waitForResponse(r => new URL(r.url()).pathname === "/api/delivery/workspace" &&
      new URL(r.url()).searchParams.get("view") === "operating"); await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await response; },
  };
}

async function reachable(page, target) {
  await target.scrollIntoViewIfNeeded();
  await expect.poll(async () => target.evaluate(e => {
    const r = e.getBoundingClientRect();
    for (let p = e.parentElement; p; p = p.parentElement) {
      const style = getComputedStyle(p), b = p.getBoundingClientRect();
      if (["auto", "scroll", "hidden", "clip"].includes(style.overflowY) && (r.top < b.top - 2 || r.bottom > b.bottom + 2)) return false;
    }
    return r.top >= 0 && r.bottom <= innerHeight;
  })).toBe(true);
}

const evidenceHeaders = {
  "Content-Type": "text/plain", "X-Agent-Context-Admitted": "true",
  "X-Agent-Context-Artifact": "sha256:" + "a".repeat(64), "X-Agent-CGG-Receipt": "synthetic:cgg-receipt",
  "X-Agent-Invocation": "synthetic:invocation", "X-Agent-Receipt": "synthetic:receipt",
  "X-Agent-Receipt-Digest": "sha256:" + "b".repeat(64), "X-Agent-Session": "synthetic:session",
};

test("Home advisor sends only on request through the governed Agent path and requires receipt evidence", async ({ page }) => {
  const h = await deliveryHarness(page, { live: true, online: true });
  const advisor = h.workspace.locator('[data-delivery-home-agent-console]');
  await expect(advisor).toContainText("Online");
  expect(h.requests).toHaveLength(0);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.route("**/api/agent-interaction", route => route.request().method() === "POST"
    ? route.fulfill({ body: "Synthetic governed Delivery guidance", headers: evidenceHeaders }) : route.fallback());
  const input = advisor.getByRole("textbox", { name: "Delivery advisor prompt", exact: true });
  await reachable(page, input);
  await input.fill("Explain the Delivery overview without changing work"); await advisor.getByRole("button", { name: "run", exact: true }).click();
  await expect(advisor).toContainText("Synthetic governed Delivery guidance");
  expect(h.requests).toHaveLength(1);
  const body = JSON.stringify(h.requests[0]);
  expect(body).toContain("Delivery Home"); expect(body).toContain("console:/api/delivery/workspace?view=operating");
  expect(body).not.toContain("Control Fabric ART Design"); expect(body.length).toBeLessThan(12000);
  await page.route("**/api/agent-interaction", route => route.request().method() === "POST"
    ? route.fulfill({ body: "UNATTESTED TEXT MUST NOT DISPLAY", headers: { "Content-Type": "text/plain" } }) : route.fallback());
  await input.fill("Explain this overview again"); await advisor.getByRole("button", { name: "run", exact: true }).click();
  await expect(advisor).toContainText(/evidence.*incomplete|response was discarded/);
  await expect(advisor).not.toContainText("UNATTESTED TEXT MUST NOT DISPLAY");
  expect(h.errors).toEqual([]);
});

test("Home advisor retains cancellation and rejects stale context", async ({ page }) => {
  const h = await deliveryHarness(page, { live: true, online: true });
  let release; const pending = new Promise(resolve => { release = resolve; });
  await page.route("**/api/agent-interaction", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    await pending; await route.fulfill({ body: "Late synthetic answer", headers: evidenceHeaders }).catch(() => {});
  });
  const advisor = h.workspace.locator('[data-delivery-home-agent-console]');
  await expect(advisor).toContainText("Online");
  await advisor.getByRole("textbox").fill("Explain the current Delivery overview"); await advisor.getByRole("button", { name: "run", exact: true }).click();
  await expect(advisor.getByRole("button", { name: "cancel", exact: true })).toBeEnabled();
  await expect(advisor.getByRole("textbox")).toBeDisabled();
  await expect(advisor.getByRole("button", { name: "Stop response", exact: true })).toHaveCount(0);
  await advisor.getByRole("button", { name: "cancel", exact: true }).click(); release();
  await expect(advisor.getByRole("textbox")).toBeEnabled();
  await expect(advisor.getByRole("button", { name: "run", exact: true })).toBeVisible();
  await expect(advisor).not.toContainText("Late synthetic answer");
  expect(h.requests).toHaveLength(1);
  h.model.projection_state.checked_at = "2020-01-01T00:00:00Z";
  await h.refresh();
  await advisor.getByRole("textbox").fill("Explain this stale Delivery overview"); await advisor.getByRole("button", { name: "run", exact: true }).click();
  await expect(advisor).toContainText("No model-eligible focused context candidate is available.");
  expect(h.requests).toHaveLength(1);
  expect(h.errors).toEqual([]);
});

test("Delivery registers, Home and Catalog remain readable at short desktop sizes", async ({ page }) => {
  const h = await deliveryHarness(page);
  for (const [width, height] of [[1700,1000],[1440,800],[1280,720]]) {
    await page.setViewportSize({ width, height }); await h.section("home");
    await reachable(page, h.workspace.locator('[data-delivery-home-agent-console]').getByRole("textbox"));
    for (const section of ["intake", "work-design", "refinement"]) {
      await h.section(section);
      const table = h.workspace.getByRole("table");
      const widths = await table.locator('tbody tr').first().locator('td:not([data-intent="index"])').evaluateAll(cells => cells.map(c => c.getBoundingClientRect().width));
      expect(Math.min(...widths)).toBeGreaterThan(65);
    }
    await h.section("catalog");
    const rail = h.workspace.locator('[data-teras-selector-rail-list]');
    await expect(rail.getByRole("button")).toHaveCount(9);
    await reachable(page, rail.getByRole("button").last());
    const table = h.workspace.getByRole("table");
    expect((await table.boundingBox()).width).toBeGreaterThanOrEqual(575);
    for (const pill of await table.locator('tbody [data-wrap="nowrap"]').all()) await expect(pill).toHaveCSS("white-space", "nowrap");
    await reachable(page, h.workspace.getByRole("button", { name: "Edit", exact: true }).last());
  }
  expect(h.writes).toEqual([]); expect(h.errors).toEqual([]);
});

test("Execution retains the Package status filter across independent Delivery surfaces",async({page})=>{
 const h=await deliveryHarness(page,{live:true});
 const scope=h.workspace.getByRole("radiogroup",{name:"Delivery record scope",exact:true});
 await expect(scope).toHaveCount(0);
 await h.section("execution-board");
 const filter = h.workspace.getByRole("button",{name:"Package status",exact:true});
 await expect(filter).toHaveText("Active work");
 await filter.click();
 await page.getByRole("option",{name:"Done",exact:true}).click();
 await expect(filter).toHaveText("Done");
 await expect(scope).toHaveCount(0);
 await h.section("pi-planning");
 await expect(scope).toHaveCount(0);
 await h.section("home");
 await expect(scope).toHaveCount(0);
 await expect(h.workspace.locator('[data-delivery-home-agent-console]')).toBeVisible();
 await expect(h.workspace).not.toContainText("History is read-only.");
 for (const section of ["catalog", "intake", "pi-planning"]) {
   await h.section(section);
   await expect(scope).toHaveCount(0);
 }
 for (const section of ["work-design", "refinement"]) {
   await h.section(section);
   await expect(scope).toHaveCount(0);
   await expect(h.workspace.getByRole("button", { name: "Show packages", exact: true })).toBeVisible();
 }
 await h.section("execution-board");
 await expect(filter).toHaveText("Done");
 await expect(filter).toBeEnabled();
 expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test("failed package reads show unavailable rather than an empty successful register and recover through retry",async({page})=>{
 const h=await deliveryHarness(page,{live:true});
 await page.route("**/api/delivery/workspace?**",route=>new URL(route.request().url()).searchParams.get("view")==="register"?route.fulfill({status:503,json:{error:"Synthetic package source unavailable"}}):route.fallback());
 await h.section("work-design");
 await h.workspace.getByRole("button",{name:"Show packages",exact:true}).click();
 await page.getByRole("option",{name:"All packages",exact:true}).click();
 const footer=h.workspace.getByRole("navigation",{name:"Work Design packages pages",exact:true});
 await expect(footer.getByRole("status")).toHaveText("Page unavailable");
 await expect(footer.getByRole("button",{name:"Previous",exact:true})).toBeDisabled();
 await expect(footer.getByRole("button",{name:"Next",exact:true})).toBeDisabled();
 await expect(h.workspace.getByRole("alert")).toContainText("Synthetic package source unavailable");
 await page.unroute("**/api/delivery/workspace?**");
 await h.workspace.getByRole("alert").getByRole("button",{name:"Retry loading",exact:true}).click();
 await expect(footer.getByRole("status")).not.toHaveText("Page unavailable");
 await expect(h.workspace.getByRole("alert")).toHaveCount(0);
 expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test("Work Design review action and Context Session advisor are reachable at 1280x720", async ({ page }) => {
  const h = await deliveryHarness(page); await page.setViewportSize({ width:1280,height:720 }); await h.section("work-design");
  await h.workspace.getByRole("row").filter({ hasText: "Control Fabric ART Design" }).click();
  await h.workspace.getByRole("button", { name: "Open Design Hub", exact: true }).click();
  await expect(page.getByRole("group", { name: "Work design steps" })).toBeVisible();
  await page.getByRole("button").filter({ hasText: "Review Draft" }).last().click();
  const review = page.getByRole("dialog", { name: "Review Draft", exact: true });
  await reachable(page, review.getByRole("button", { name:"Mark Reviewed",exact:true }));
  await review.getByRole("button", { name:"Back to Hub",exact:true }).click();
  await page.getByRole("button").filter({ hasText: "Context Session" }).last().click();
  const context = page.getByRole("dialog", { name: "Context Session", exact: true });
  await reachable(page, context.getByRole("button", { name: "run", exact:true }));
  expect(h.writes).toEqual([]); expect(h.errors).toEqual([]);
});

test("live Delivery searches current internal repository registration and keeps the form usable across search failures", async ({ page }) => {
  const h = await deliveryHarness(page), reads = [];
  let unavailable = false;
  await page.route("**/api/delivery/catalog/projection", route => route.fulfill({ json: {
    mode: "live", status: "current", observedAt: new Date().toISOString(), error: null, projection: privateCatalogFixtures.projection,
  } }));
  await page.route("**/api/workspace-registry?*", async route => {
    const query = new URL(route.request().url()).searchParams.get("query") ?? "";
    reads.push(query);
    if (unavailable) return route.fulfill({ status: 503, json: { error: "Synthetic unavailable Registry" } });
    return route.fulfill({ json: privateCatalogFixtures.pages[query] });
  });
  await page.route("**/api/workspace-registry/repository-status?*", route => route.fulfill({ json: { schema_version: 1, mode: "not-configured", projected_at: new Date().toISOString() } }));
  await h.section("catalog");
  await h.workspace.getByRole("button", { name: "Add Value", exact: true }).click();
  const search = page.getByRole("textbox", { name: "Search registered repositories", exact: true });
  await expect(search).toBeVisible();
  const dialog = page.getByRole("dialog").last();
  await expect(dialog.getByText("More repositories match. Refine the search to find another repository.", { exact: true })).toBeVisible();
  await search.fill("synthetic-private");
  const select = dialog.getByRole("button", { name: "Admitted Repository", exact: true });
  await select.click();
  await page.getByRole("option", { name: "synthetic-private", exact: true }).click();
  await expect(select).toHaveText("synthetic-private");
  const submit = dialog.getByRole("button", { name: "Add Value", exact: true });
  await expect(submit).toBeEnabled();
  unavailable = true;
  await search.fill("synthetic");
  await expect(dialog.getByText("Repository list unavailable", { exact: true })).toBeVisible();
  await expect(submit).toBeDisabled();
  await expect(search).toHaveValue("synthetic");
  unavailable = false;
  await dialog.getByRole("button", { name: "Retry", exact: true }).click();
  await select.click();
  await page.getByRole("option", { name: "synthetic-private", exact: true }).click();
  await expect(submit).toBeEnabled();
  await expect(search).toHaveValue("synthetic");
  await dialog.screenshot({ path: test.info().outputPath("internal-repository-catalog.png") });
  expect(reads).toContain("synthetic-private");
  expect(h.writes).toEqual([]); expect(h.errors).toEqual([]);
});

test("Catalog edits survive equivalent owner refresh and closing requires explicit discard", async ({ page }) => {
  const h = await deliveryHarness(page); await h.section("catalog");
  await h.workspace.getByRole("button", { name:"Edit", exact:true }).last().click();
  let modal = page.getByRole("dialog").last();
  await modal.getByRole("button", { name:"Cancel",exact:true }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await h.workspace.getByRole("button", { name:"Edit", exact:true }).last().click();
  modal = page.getByRole("dialog").last();
  const field = modal.getByRole("textbox", { name:"Description (optional)",exact:true });
  const original = await field.inputValue(); await field.fill("Unsaved Catalog inspection draft");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(field).toHaveValue("Unsaved Catalog inspection draft");
  await page.keyboard.press("Escape");
  const guard = page.getByRole("alertdialog", { name:"Discard Catalog edits?", exact:true });
  await expect(guard).toBeVisible(); await guard.getByRole("button", { name:"Keep Editing",exact:true }).click();
  await expect(field).toHaveValue("Unsaved Catalog inspection draft");
  await modal.getByRole("button", { name:"Cancel",exact:true }).click(); await guard.getByRole("button", { name:"Discard Draft",exact:true }).click();
  await h.workspace.getByRole("button", { name:"Edit", exact:true }).last().click();
  await expect(page.getByRole("dialog").last().getByRole("textbox", {name:"Description (optional)",exact:true})).toHaveValue(original);
  expect(h.writes).toEqual([]); expect(h.errors).toEqual([]);
});

test("Architecture authoring retains named-field edits when switching views", async ({ page }) => {
  const h = await deliveryHarness(page); await h.section("execution-board");
  await h.workspace.getByRole("button", { name:"Open Technical Plan",exact:true }).click();
  const modal = page.getByRole("dialog", { name:"Technical Plan & Approval",exact:true });
  const field = modal.getByRole("textbox", { name:"Plan summary and justification",exact:true });
  await field.fill("Coordinate the work while keeping the current service available.");
  const steps = modal.getByRole("group", { name:"Technical plan flow",exact:true });
  await steps.getByRole("button", { name:/Plan the changes/ }).click();
  await expect(modal.getByRole("tablist", { name:"Plan sections",exact:true })).toBeVisible();
  await expect(modal.getByRole("textbox", { name:"Stored draft content",exact:true })).toHaveCount(0);
  await steps.getByRole("button", { name:/Choose scope/ }).click();
  await expect(field).toHaveValue("Coordinate the work while keeping the current service available.");
  expect(h.writes).toEqual([]); expect(h.errors).toEqual([]);
});

test("Technical planning shows the retained Work Design diagrams and brief", async ({ page }, info) => {
  const h = await deliveryHarness(page, { live: true });
  const snapshot = { connections: [], customItems: [{ id: "saved-service", kind: "component", label: "Saved workflow service", detail: "Original responsibility", x: 160, y: 160 }],
    positions: {}, removedCoreIds: [], sketchStrokes: [], style: "architecture", templateTrays: [] };
  const brief = { boardSnapshotRef: "snapshot:review", briefVersionId: "brief:review", decision: "proceed", finalizedAt: "2026-01-01T00:00:00Z",
    finalizedFingerprint: "synthetic:fingerprint", metadataPacketRef: "metadata:review", name: "Saved system architecture", savedSessionId: null, snapshot, versionLabel: "1",
    coreNodes: [], finalizedBrief: { boardSnapshotRef: "snapshot:review", carriedMetadata: [], decision: "proceed", diagramNodes: [],
      diagramSummary: "Saved service responsibilities", diagramTitle: "Saved system architecture", finalizedAt: "2026-01-01T00:00:00Z", finalizedBy: "Synthetic reviewer",
      metadataPacketRef: "metadata:review", name: "Saved system architecture",
      note: "# Service architecture\n\n## Responsibilities\n\nFrozen architecture narrative\n\n```sh\n# Retain this code comment\n```",
      systemChecks: [], snapshotArtifact: null, version: "1" } };
  await page.route("**/api/saved-work/work-design/*", route => {
    const id = new URL(route.request().url()).pathname.split("/").at(-1);
    return route.fulfill({ json: { mode: "live", snapshot: { kind: "work-design", subject_id: id, record: { payload_json: JSON.stringify({ schemaVersion: 2, packageId: id,
      workDesignSessionId: "session:review", activeBriefVersionId: brief.briefVersionId, briefVersions: [brief], review: { draftReviewAccepted: false, draftValidationAccepted: false }, apply: { applyReceiptRecorded: false } }) } } } });
  });
  await h.section("execution-board");
  await h.workspace.getByRole("button", { name: "Open Technical Plan", exact: true }).click();
  const modal = page.getByRole("dialog", { name: "Technical Plan & Approval", exact: true });
  await modal.getByRole("group", { name:"Technical plan flow", exact:true }).getByRole("button", { name:/Plan the changes/ }).click();
  await modal.getByRole("button", { name:"Saved architecture",exact:true }).click();
  await expect(modal.getByRole("button", { name:"Open saved diagram viewer",exact:true }).locator("img")).toBeVisible();
  const finalized=modal.getByRole("region", { name:"Finalized brief",exact:true });
  const note = finalized.getByRole("region", { name:"Handoff note",exact:true });
  await expect(note.getByRole("heading", { name:"Service architecture", level:4 })).toBeVisible();
  await expect(note.getByRole("heading", { name:"Responsibilities", level:5 })).toBeVisible();
  await expect(note).toContainText("Frozen architecture narrative");
  await expect(note).toContainText("# Retain this code comment");
  await expect(note.getByRole("heading", { name:"Retain this code comment" })).toHaveCount(0);
  await expect(note.getByRole("textbox")).toHaveCount(0);
  for (const [width, height] of [[1700, 1050], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await modal.screenshot({ path: info.outputPath(`architecture-guided-${width}.png`) });
    expect(await modal.evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  }
  expect(h.writes).toEqual([]); expect(h.errors).toEqual([]);
});

function completionContext(n) {
  return { work_item_id:n,record_ref:`openproject://work_packages/${n}`,subject:"Synthetic non-source completion inspection",status:"in-progress",owner_repo:"sample-owner",revision:"sha256:"+"a".repeat(64),open_descendant_count:0,open_child_count:0,completed_related_count:2,source_session_active:false,completion_evidence_valid:false,can_complete:true,blocking_reasons:[] };
}
async function openWorkItem(page, h, action) {
  // The execution board loads the planning calendar, then its PI cards, then the selected package.
  await page.route("**/api/delivery/catalog/projection", route => route.fulfill({ json: {
    mode:"live",status:"current",observedAt:new Date().toISOString(),error:null,
    projection:{...privateCatalogFixtures.projection,values:[]}
  } }));
  const row = h.model.packages.find(pkg=>pkg.legacy_epic_id===698);
  const source_ref = "openproject://work_packages/698";
  const id = "delivery-698";
  const selected = JSON.parse(JSON.stringify(h.model).replaceAll(JSON.stringify(row.delivery_package_id),JSON.stringify(id)));
  selected.packages = [{...row, delivery_package_id:id, source_ref, target_pi:null}];
  selected.selected_packages = selected.selected_packages.filter(entry=>entry.delivery_package_id===id);
  await page.route(url=>url.pathname==="/api/delivery/workspace", route=>{
    const q = new URL(route.request().url()).searchParams;
    if(q.get("view")==="execution-pi" && q.get("pi")==="unscheduled") return route.fulfill({json:{
      mode:"live",status:"current",projection:{
        workflow_id:"delivery-execution-pi",pi:"unscheduled",epic_id:q.has("epic_id")?698:null,after:0,total:1,next_after:null,
        previous_review:null,related_pis:[],packages:[{id:698,source_ref,title:row.display_name,status:row.backend_status,
          family:null,posture:row.package_posture,items:[],progress:{completed:0,retired:0,open:1,moved:0,total:1}}]
      }}});
    if(q.get("view")==="register" && q.get("surface")==="execution" && q.get("id")===id)
      return route.fulfill({json:{mode:"live",status:"current",projection:selected}});
    return route.fallback();
  });
  await page.route("**/api/delivery/execution/**/change-control", route => {
    const path = new URL(route.request().url()).pathname;
    const id = /execution\/(?:delivery-)?([0-9]+)\/change-control/.exec(path)?.[1];
    return id ? route.fulfill({ json: retainedTreeSnapshot(`delivery-${id}`) }) : route.fallback();
  });
  await h.section("execution-board");
  await h.workspace.getByRole("button", { name: /^Epic #698 Governed AI Control Plane/ }).click();
  await h.workspace.getByRole("button", { name: "Open Work Board", exact: true }).click();
  await h.workspace.locator('[data-execution-work-item="node-698-feature-1"]').click();
  await h.workspace.locator('[data-execution-work-item="node-698-story-1"]').click();
  await h.workspace.getByRole("button", { name: action, exact: true }).click();
}

test("non-source completion protects evidence on both Escape and board navigation", async ({ page }) => {
  const h = await deliveryHarness(page, { live: true });
  await page.route("**/api/delivery/execution/714/completion",route=>route.fulfill({json:{mode:"live",context:completionContext(714)}}));
  await openWorkItem(page, h, "Review Completion");
  const modal = page.getByRole("dialog", { name:"Complete Work",exact:true });
  await expect(modal).toContainText("Synthetic non-source completion inspection");
  await expect(modal).toContainText("Completion evidence needs attention");
  const field=modal.getByRole("textbox",{name:"Completion summary",exact:true});await field.fill("Unsubmitted completion evidence");
  await page.keyboard.press("Escape");const guard=page.getByRole("alertdialog",{name:"Leave completion draft?",exact:true});
  await guard.getByRole("button",{name:"Keep Editing",exact:true}).click();await expect(field).toHaveValue("Unsubmitted completion evidence");
  await modal.getByRole("button",{name:"Back to Board",exact:true}).click();await guard.getByRole("button",{name:"Discard Draft",exact:true}).click();
  await expect(modal).toHaveCount(0);expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test("Feature completion distinguishes rejected evidence from an unconfirmed submission", async ({ page }, info) => {
  const h = await deliveryHarness(page, { live: true }); let submitted, recovered = false, attempts = 0;
  const feature = h.model.art_tree.roots.find(node => node.legacy_work_package_id === 698).children
    .find(node => node.legacy_work_package_id === 710);
  feature.backend_status = "in-progress";
  for (const child of feature.children) child.backend_status = "done";
  await page.route("**/api/delivery/execution/**/change-control", route => route.fulfill({ json: retainedTreeSnapshot("delivery-698") }));
  const reviewedUrl = "https://github.com/example/project/pull/433";
  let evidenceLookups = 0;
  await page.route(url => url.pathname === "/api/delivery/execution/710/completion", route => {
    if (route.request().method() === "GET") {
      const lookup = new URL(route.request().url()).searchParams.get("include_completed_child_evidence") === "true";
      if (lookup) evidenceLookups += 1;
      return route.fulfill({ json: { mode: "live", context: {
        ...completionContext(710), completed_child_count: 2,
        ...(lookup ? { completed_child_evidence: {
          completed_child_count: 2, matched_child_count: 1, unavailable_child_count: evidenceLookups === 1 ? 1 : 0,
          links: [{ url: reviewedUrl, work_items: [{ id: 714, subject: "Validate the accepted outcome" }] }],
        } } : {}),
        ...(recovered ? { status: "done", completion_evidence_valid: true, can_complete: false,
          recorded_completion: { "Completion Summary": "The Feature outcome was confirmed and saved." },
        } : {}),
      } } });
    }
    submitted = route.request().postDataJSON();
    if (++attempts === 1) return route.fulfill({ status: 422, json: {
      code: "completion_evidence_invalid", error: "Describe how this result was validated."
    } });
    return route.fulfill({ status: 503, json: { error: "Synthetic owner rejection; completion is not confirmed." } });
  });
  await h.refresh();
  await h.section("execution-board");
  await h.workspace.getByRole("button", { name: /^Epic 698 Governed AI Control Plane/ }).click();
  await h.workspace.getByRole("button", { name: "Open Work Board", exact: true }).click();
  await h.workspace.locator('[data-execution-work-item="node-698-feature-1"]').click();
  await h.workspace.getByRole("button", { name: "Review Feature Completion", exact: true }).click();
  const modal = page.getByRole("dialog", { name: "Review Feature Completion", exact: true });
  for (const [label, value] of [["Completion summary", "The reviewed outcome is complete."], ["What changed?", "Recorded the accepted outcome in PR #433."],
    ["Test evidence", "Verified the retained operation."], ["Validation evidence", "Inspected the original receipt."]]) {
    await modal.getByRole("textbox", { name: label, exact: true }).fill(value);
  }
  await expect(modal.getByRole("button", { name: "Record completion", exact: true })).toBeDisabled();
  for (const name of ["Test result", "Validation result"]) {
    await modal.getByRole("button", { name, exact: true }).click(); await page.getByRole("option", { name: "Passed", exact: true }).click();
  }
  await modal.getByRole("radio", { name: "I confirm this work is complete and the evidence is accurate", exact: true }).click();
  const changes = modal.getByRole("textbox", { name: "What changed?", exact: true });
  await expect(modal).toContainText("paste the full pull request URL in place of a reference like PR #123");
  await expect(modal.getByRole("button", { name: "Record completion", exact: true })).toBeDisabled();
  expect(attempts).toBe(0);
  expect(evidenceLookups).toBe(0);
  await changes.fill("Recorded the accepted outcome.");
  await modal.getByRole("button", { name: "Find approved evidence", exact: true }).click();
  await expect(modal.getByRole("link", { name: "example/project #433 ↗", exact: true })).toHaveAttribute("href", reviewedUrl);
  await expect(modal).toContainText("Evidence could not be read for 1 completed item");
  await expect(changes).toHaveValue("Recorded the accepted outcome.");
  const addEvidence = modal.getByRole("button", { name: "Add evidence from example/project #433", exact: true });
  await addEvidence.click();
  await expect(addEvidence).toBeDisabled();
  await expect(changes).toHaveValue(`Recorded the accepted outcome.\nRecorded approved changes for #714 in [example/project #433](${reviewedUrl})`);
  await modal.getByRole("button", { name: "Retry loading evidence", exact: true }).click();
  await expect(modal).toContainText("Some completed children have no finalized pull request link");
  await expect(changes).toHaveValue(`Recorded the accepted outcome.\nRecorded approved changes for #714 in [example/project #433](${reviewedUrl})`);
  expect(evidenceLookups).toBe(2);
  expect(attempts).toBe(0);
  await modal.getByRole("radio", { name: "I confirm this work is complete and the evidence is accurate", exact: true }).click();
  await expect(modal.getByRole("button", { name: "Record completion", exact: true })).toBeEnabled();
  for (const [width, height] of [[1700, 1050], [1280, 720]]) {
    await page.setViewportSize({ width, height }); await modal.screenshot({ path: info.outputPath(`completion-${width}.png`) });
    expect(await modal.evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  }
  await modal.getByRole("button", { name: "Record completion", exact: true }).click();
  await expect(modal).toContainText("Describe how this result was validated.");
  expect(submitted.evidence.changed_surfaces).toContain(reviewedUrl);
  await expect(modal.getByRole("button", { name: "Read current target", exact: true })).toHaveCount(0);
  await expect(changes).toBeEnabled();
  await changes.fill("Recorded and validated the accepted outcome in https://github.com/example/project/pull/433");
  await modal.getByRole("radio", { name: "I confirm this work is complete and the evidence is accurate", exact: true }).click();
  await modal.getByRole("button", { name: "Record completion", exact: true }).click();
  await expect(modal).toContainText("Synthetic owner rejection");
  expect(submitted.evidence.test_result_evidence).toBe("- PASS: Verified the retained operation.");
  await expect(modal.getByRole("button", { name: "Record completion", exact: true })).toBeDisabled();
  await expect(modal.getByRole("textbox", { name: "Completion summary", exact: true })).toHaveValue("The reviewed outcome is complete.");
  const beforeRecovery = h.stats.workspaceReads; recovered = true;
  await modal.getByRole("button", { name: "Read current target", exact: true }).click();
  const result = page.getByRole("dialog", { name: "Feature Outcome", exact: true });
  await expect(result).toContainText("Canonical completion recovered by read");
  await expect(result).toContainText("The Feature outcome was confirmed and saved.");
  await expect(result.getByRole("button", { name: "Record completion", exact: true })).toHaveCount(0);
  await expect.poll(() => h.stats.workspaceReads).toBeGreaterThan(beforeRecovery);
  expect(h.errors).toEqual([]);
});

function sessionSnapshot() {
  return { mode:"live",status:"current",observedAt:new Date().toISOString(),error:null,projection:{
    workflow_id:"delivery-art-work-session",work_item_id:"work-item-714",delivery_id:"delivery-698",covered_work_item_ids:["work-item-714"],
    landing_unit_id:null,session_id:null,session_revision:null,state:"decision-required",next_action:{authority:"operator",code:"work-session-start-required",reason:"Synthetic decision inspection only"},
    decision_draft:{artifact_type:"delivery_art_work_session_decision",schema_version:1,caller_id:"governance-operations-console",work_item_id:"work-item-714",covered_work_item_ids:["work-item-714"],
      architecture:{required:false,artifact_location:null},human_gate_work_item_ids:{security_acceptance:[]},operator:{id:"inspection",decision_source:"operator"},
      landing_unit:{base_ref:"origin/main",branch:"inspection/work",decision:"feature_single_landing_unit",id:"inspection-unit",rollback_boundary:"Same reviewed unit",split_reason:"Same owner and rollback boundary"}},
  }};
}

test("approved work scope shows titles and preserves the branch choice", async ({ page }) => {
  const h = await deliveryHarness(page, { live:true }), snapshot = sessionSnapshot();
  snapshot.projection.decision_draft.architecture = { required:true, artifact_location:{ recorded_artifact_digest:"sha256:"+"a".repeat(64) } };
  await page.route("**/api/delivery/execution/714/work-session", route => route.fulfill({ json:snapshot }));
  await openWorkItem(page, h, "Check Work Requirements");
  const modal = page.getByRole("dialog", { name:"Work Session", exact:true });
  await expect(modal.getByRole("heading", { name:"Approved work scope", exact:true })).toBeVisible();
  await expect(modal).toContainText("#714 · Validate mutation draft before apply");
  await expect(modal.getByRole("textbox", { name:"Work item numbers", exact:true })).toHaveCount(0);
  await expect(modal.getByRole("textbox", { name:"Branch", exact:true })).toBeEnabled();
  expect(h.writes).toEqual([]);
});

test("source decision preserves edits on refresh and guards changed source and close", async ({ page }, info) => {
  const h=await deliveryHarness(page,{live:true}),snapshot=sessionSnapshot();
  await page.route("**/api/delivery/execution/714/work-session",r=>r.fulfill({json:snapshot}));
  await openWorkItem(page, h, "Check Work Requirements");
  const modal=page.getByRole("dialog",{name:"Work Session",exact:true});
  await expect(modal.getByRole("heading",{name:"Work to review together",exact:true})).toBeVisible();
  await expect(modal.getByRole("button",{name:"How will the changes merge?",exact:true})).toHaveText(/Merge the feature’s work together/);
  await expect(modal.getByText("Next action",{exact:true})).toBeVisible();
  await expect(modal.getByRole("heading",{name:"Approve access to start",exact:true})).toBeVisible();
  const branch = modal.getByRole("textbox",{name:"Branch",exact:true});
  await branch.fill("");
  await expect(modal).toContainText("Enter the branch this session will use.");
  await branch.fill(snapshot.projection.decision_draft.landing_unit.branch);
  const permission = modal.getByRole("region",{name:"Repository access",exact:true});
  await expect(permission.getByRole("heading",{name:"Repository access",exact:true})).toBeVisible();
  await expect(permission).toContainText("which repository and branch the Console can use");
  const nextAction = modal.getByRole("heading",{name:"Approve access to start",exact:true});
  for (const [width,height] of [[1700,1000],[1280,720]]) {
    await page.setViewportSize({width,height});
    const shell = modal.locator('[data-teras-modal="delivery-execution-work-session"]');
    await expect(shell).toHaveAttribute("data-width","large");
    const frame = await shell.boundingBox();
    expect(frame.width).toBeGreaterThan(1180);
    expect(frame.width).toBeLessThanOrEqual(1480);
    expect(frame.x + frame.width / 2).toBeCloseTo(width / 2, 0);
    expect(frame.y).toBeGreaterThanOrEqual(7);
    expect(frame.y + frame.height).toBeLessThan(height);
    expect(await permission.evaluate((el, title) => {
      const rail = el.closest("[data-teras-zone]");
      return [...rail.querySelectorAll("h2,h3,h4,h5")].some(heading => heading.textContent === title) &&
        el.getBoundingClientRect().top < rail.getBoundingClientRect().bottom;
    }, await nextAction.textContent())).toBe(true);
  }
  await page.screenshot({path:info.outputPath("work-session-setup.png")});
  const field=modal.getByRole("textbox",{name:"Branch",exact:true});
  await expect(field).toHaveValue("inspection/work");await field.fill("inspection/unsaved");
  const refresh=modal.getByRole("button",{name:"Refresh session",exact:true});
  await refresh.click();await expect(refresh).toBeEnabled();await expect(field).toHaveValue("inspection/unsaved");
  snapshot.projection.decision_draft.landing_unit.branch="inspection/new-owner";
  await refresh.click();await expect(modal.getByRole("button",{name:"Reload current decision",exact:true})).toBeVisible();
  await expect(field).toHaveValue("inspection/unsaved");
  await modal.getByRole("button",{name:"Reload current decision",exact:true}).click();
  const guard=page.getByRole("alertdialog",{name:"Reload work-session decision?",exact:true});
  await guard.getByRole("button",{name:"Keep Editing",exact:true}).click();await expect(field).toHaveValue("inspection/unsaved");
  await modal.getByRole("button",{name:"Reload current decision",exact:true}).click();await guard.getByRole("button",{name:"Discard and Reload",exact:true}).click();
  await expect(field).toHaveValue("inspection/new-owner");
  await field.fill("inspection/local-again");await page.keyboard.press("Escape");
  await page.getByRole("alertdialog",{name:"Discard work-session edits?",exact:true}).getByRole("button",{name:"Discard Draft",exact:true}).click();
  await expect(modal).toHaveCount(0);expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

function closeoutSnapshot() {
  return {mode:"live",status:"current",observedAt:new Date().toISOString(),error:null,projection:{
    schema_version:1,delivery_id:"delivery-681",record_ref:"openproject://work_packages/681",source_revision:"delivery-package:sha256:"+"a".repeat(64),projection_state:"ready",projected_at:new Date().toISOString(),last_event_ref:null,
    next_action:{authority:"operator-orchestration-service",code:"prepare_delivery_closeout",label:"Prepare Delivery Closeout"},outcome_history:[],package:{status:"in-progress",subject:"Synthetic closeout inspection"},
    readiness:{counts:{blocked:0,open_descendants:0,weak_done_narrative:0,weak_evidence:0,without_evidence:0,without_owner:0},evidence_refs:["review-packet://inspection/final"],readiness_ref:"openproject://work_packages/681#closeout-readiness@a",ready_for_closing:true,ready_for_closeout:true,reasons:[]},
  }};
}

test("closeout Result remains pending and all impact branches retain nonoverlapping list and field layout", async ({ page }, info) => {
  const h=await deliveryHarness(page);
  const { workspaceRegistryFixture } = require("../../src/workspace-registry/fixtures/workspace-registry.fixture.ts");
  let productsUnavailable = true;
  await page.route("**/api/workspace-registry?**", route => productsUnavailable
    ? route.fulfill({ status: 503, json: { error: "Synthetic registry unavailable" } })
    : route.fulfill({ json: workspaceRegistryFixture }));
  await page.route("**/api/delivery/execution/delivery-681/closeout",r=>r.fulfill({json:closeoutSnapshot()}));
  await h.section("execution-board");await h.workspace.getByRole("button").filter({hasText:"Broker Apply Controls"}).first().click();
  await h.workspace.getByRole("button",{name:"Review Closeout",exact:true}).click();
  const modal=page.getByRole("dialog",{name:"Delivery Closeout",exact:true});
  await expect(modal.locator('[data-teras-progress-step-list] button').last()).toContainText("Pending");
  await expect(modal).toContainText("Demo summary · Demo outcome · Demo evidence · Inspection summary · Inspection actions");
  for(const name of ["Completion summary","Changed surfaces","Test result evidence","Validation evidence"]) await modal.getByRole("textbox",{name,exact:true}).fill("Synthetic layout inspection only");
  for (const name of ["Test result", "Validation result"]) {
    await modal.getByRole("button", { name, exact: true }).click(); await page.getByRole("option", { name: "Passed", exact: true }).click();
  }
  await modal.getByRole("button",{name:"Supporting Evidence",exact:true}).click();
  const support=page.getByRole("dialog",{name:"Supporting Evidence",exact:true});
  for(const name of ["Demo summary","Demo outcome","Demo evidence","Inspection summary","Inspection actions"])await support.getByRole("textbox",{name,exact:true}).fill("Synthetic layout inspection only");
  await support.getByRole("button",{name:"Done",exact:true}).click();
  await modal.getByRole("button",{name:"Review Closeout",exact:true}).click();
  await modal.getByRole("radio",{name:"New workspace registration",exact:true}).click();
  await expect(modal).toContainText("Needed in Configure · Display name · Registration name");
  await modal.getByRole("button",{name:"Open impact details",exact:true}).click();
  const impact=page.getByRole("dialog",{name:"New workspace registration",exact:true});
  for(const [width,height] of [[1700,1000],[1280,720]]) {
    await page.setViewportSize({width,height});
    for(const kind of ["Product","Shared repository (specialist)","Shared component"]) {
      await impact.getByRole("button",{name:"What will be registered?",exact:true}).click();await page.getByRole("option",{name:kind,exact:true}).click();
      await reachable(page,impact.getByRole("textbox",{name:"Checks and limitations",exact:true}));
      await impact.screenshot({ path: info.outputPath(`closeout-${kind.replaceAll(/[^a-z]/gi,"-")}-${width}.png`) });
      if(kind==="Product") {
        const owners=impact.getByRole("button",{name:"Source repository 1",exact:true});
        const next=impact.getByRole("button",{name:"How will this item be checked?",exact:true});
        const a=await owners.boundingBox(),b=await next.boundingBox();expect(b.y).toBeGreaterThanOrEqual(a.y+a.height);
      }
    }
    await reachable(page,impact.getByRole("button",{name:"Done",exact:true}));
  }
  await impact.getByRole("button", { name: "Done", exact: true }).click();
  await modal.getByRole("radio", { name: "Existing product change", exact: true }).click();
  await modal.getByRole("button", { name: "Configure", exact: true }).click();
  const product = page.getByRole("dialog", { name: "Existing Product Impact", exact: true });
  await expect(product.getByRole("button", { name: "Registered product", exact: true })).toBeDisabled();
  await expect(product.getByRole("button", { name: "Retry product register", exact: true })).toBeVisible();
  productsUnavailable = false;
  await product.getByRole("button", { name: "Retry product register", exact: true }).click();
  await product.getByRole("button", { name: "Registered product", exact: true }).click();
  await page.getByRole("option", { name: "governance-operations-console", exact: true }).click();
  await product.getByRole("button", { name: "Responsible repository", exact: true }).click();
  await page.getByRole("option", { name: "governance-operations-console", exact: true }).click();
  await product.getByText("Technical details", { exact: true }).click();
  await expect(product).toContainText("workspace-governance://products/governance-operations-console");
  for (const [width, height] of [[1700,1050],[1280,720]]) {
    await page.setViewportSize({width,height}); await product.screenshot({ path: info.outputPath(`closeout-product-${width}.png`) });
    expect(await product.evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  }
  expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test("Catalog changed owner values retain the draft and require an explicit reload", async ({ page }) => {
  const h=await deliveryHarness(page,{live:true});await h.section("catalog");
  await h.workspace.getByRole("button",{name:"Edit",exact:true}).last().click();
  const modal=page.getByRole("dialog").last(),field=modal.getByRole("textbox",{name:"Description (optional)",exact:true});
  await field.fill("Keep this unsaved Catalog text");
  const current=h.model.catalog.values.find(v=>v.catalog_value_id==="catalog-value-target-pi-2026-03");
  current.description="Updated synthetic owner description";h.model.catalog.source_revision="synthetic-owner-refresh";
  await h.refresh();await expect(modal.getByRole("button",{name:"Reload current values",exact:true})).toBeVisible();
  await expect(field).toHaveValue("Keep this unsaved Catalog text");
  await expect(modal.locator('footer').getByRole("button").last()).toBeDisabled();
  await modal.getByRole("button",{name:"Reload current values",exact:true}).click();
  const guard=page.getByRole("alertdialog",{name:"Reload Catalog draft?",exact:true});
  await guard.getByRole("button",{name:"Keep Editing",exact:true}).click();await expect(field).toHaveValue("Keep this unsaved Catalog text");
  await modal.getByRole("button",{name:"Reload current values",exact:true}).click();await guard.getByRole("button",{name:"Discard and Reload",exact:true}).click();
  await expect(field).toHaveValue(current.description);expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test("Execution retains all views with readable horizontally navigable lanes",async({page})=>{
  const h=await deliveryHarness(page);await h.section("execution-board");
  for(const [width,height] of [[1700,1000],[1280,720]]){
    await page.setViewportSize({width,height});
    for(const view of ["Control Board","Family Map"]){
      await h.workspace.getByRole("radio",{name:view,exact:true}).click();
      if(view==="Control Board"){
        const lanes=h.workspace.locator('[class*="controlBoardLanePanel"]');await expect(lanes).toHaveCount(7);
        await expect(h.workspace.getByRole("searchbox", { name: "Search New items", exact: true })).toHaveCount(0);
        for(const lane of await lanes.all())expect((await lane.boundingBox()).width).toBeGreaterThanOrEqual(239);
        await reachable(page,lanes.last());
        const details=h.workspace.locator('[class*="controlBoardCardDetail"]');
        for(const detail of await details.all()){
          const lines=await detail.locator('p').evaluateAll(ns=>ns.map(n=>{const r=n.getBoundingClientRect();return{y:r.y,bottom:r.bottom};}));
          for(let i=1;i<lines.length;i++)expect(lines[i].y).toBeGreaterThanOrEqual(lines[i-1].bottom-1);
        }
      }
      const scroll = h.workspace.locator('[class*="controlBoardLaneRow"]');
      const geometry = await scroll.evaluate(e => {
        const pane = e.parentElement, a = e.getBoundingClientRect(), b = pane.getBoundingClientRect(), style = getComputedStyle(pane);
        return { bottom: a.bottom, expectedBottom: b.bottom - parseFloat(style.paddingBottom) - parseFloat(style.borderBottomWidth),
          width: pane.clientWidth, scrollWidth: pane.scrollWidth, paneOverflow: pane.scrollHeight - pane.clientHeight };
      });
      expect(Math.abs(geometry.bottom - geometry.expectedBottom)).toBeLessThanOrEqual(2);
      expect(geometry.paneOverflow).toBeLessThanOrEqual(1);
      expect(geometry.scrollWidth).toBeGreaterThan(geometry.width);
      await scroll.hover(); await page.mouse.wheel(4000, 0);
      await expect.poll(() => scroll.evaluate(e => e.parentElement.scrollLeft)).toBeGreaterThan(0);
      await expect(h.workspace.getByRole("radio",{name:view,exact:true})).toBeChecked();
    }
  }
  await h.workspace.getByRole("radio",{name:"Control Board",exact:true}).click();
  await h.workspace.getByRole("button",{name:/^Epic 698 Governed AI Control Plane/}).click();
  await h.workspace.getByRole("button",{name:"Open Work Board",exact:true}).click();
  await h.workspace.getByRole("radio",{name:"Work Tree",exact:true}).click();
  await expect(h.workspace.getByRole("radio",{name:"Work Tree",exact:true})).toBeChecked();
  await expect(h.workspace.getByRole("heading",{name:"Governed AI Control Plane",exact:true}).first()).toBeVisible();
  const hierarchy = h.workspace.getByRole("region", { name: "Work hierarchy", exact: true });
  const story = hierarchy.getByRole("button", { name: /^\d+ User Story #714 - Validate mutation draft before apply/i });
  const otherStory = hierarchy.getByRole("button", { name: /^\d+ User Story #715 - Render apply receipt in console/i });
  const description = hierarchy.getByRole("region", { name: "Description", exact: true });
  await expect(story).toContainText(/ready/i);
  await expect(description).toHaveCount(0);
  await story.press("Enter");
  await expect(story).toHaveAttribute("aria-expanded", "true");
  await expect(description.getByRole("paragraph")).toHaveText("Selected execution target for the ready package.");
  await expect(hierarchy.getByRole("textbox")).toHaveCount(0);
  await otherStory.click();
  await expect(story).toHaveAttribute("aria-expanded", "false");
  await expect(otherStory).toHaveAttribute("aria-expanded", "true");
  await expect(description).toHaveCount(1);
  await expect(description.getByRole("paragraph")).toHaveText("Open execution target waiting behind the selected story.");
  await otherStory.click();
  await expect(description).toHaveCount(0);
  await hierarchy.getByRole("button", { name: "Collapse All", exact: true }).click();
  await expect(story).toHaveCount(0);
  await hierarchy.getByRole("button", { name: "Expand All", exact: true }).click();
  await story.click();
  await hierarchy.getByRole("button", { name: /^View on Work Board:/ }).click();
  await expect(h.workspace.locator('[data-execution-work-item-details="node-698-story-1"]')).toBeVisible();
  expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

function retainedTreeSnapshot(id) {
  const n=Number(id.replace("delivery-",""));
  return{mode:"live",status:"current",observedAt:new Date().toISOString(),error:null,projection:{schema_version:1,delivery_id:id,record_ref:`openproject://work_packages/${n}`,source_revision:"delivery-package:sha256:"+"a".repeat(64),projection_state:"current",projected_at:new Date().toISOString(),last_event_ref:null,
    package:{dependency_relations:[],execution_tree:{id:n,record_ref:`openproject://work_packages/${n}`,type:"Epic",subject:"Synthetic retained inspection tree",description:"Synthetic original tree for locked presentation checks only",status:"done",children:[{id:n*100+1,record_ref:`openproject://work_packages/${n*100+1}`,type:"Feature",subject:"Retained inspection feature",description:"Synthetic retained source",status:"done",children:[]}]}}}};
}

test("Current Work Tree reads descriptions from the selected owner tree", async ({ page }) => {
  const h = await deliveryHarness(page, { live: true });
  const original = h.model.packages.find(item => item.legacy_epic_id === 698).delivery_package_id;
  Object.assign(h.model, JSON.parse(JSON.stringify(h.model).replaceAll(JSON.stringify(original), '"delivery-698"')));
  const packageRow = h.model.packages.find(item => item.delivery_package_id === "delivery-698");
  const inventory = h.model.art_tree.roots.find(item => item.id === packageRow.tree_root_id);
  const snapshot = retainedTreeSnapshot("delivery-698");
  function ownerNode(node) {
    return {
      id: node.legacy_work_package_id,
      record_ref: `openproject://work_packages/${node.legacy_work_package_id}`,
      type: node.component_type,
      subject: node.title,
      status: node.backend_status,
      description: node.description,
      children: node.children.map(ownerNode),
    };
  }
  const owner = ownerNode(inventory);
  const feature = owner.children.find(item => item.id === 710);
  feature.description = "## Owner acceptance\n\nKeep **the recorded proof** visible.";
  feature.children.find(item => item.id === 714).description = "";
  feature.children.find(item => item.id === 715).description = "Read the completed receipt.";
  for (const item of [inventory, ...inventory.children, ...inventory.children.flatMap(node => node.children)]) {
    item.description = "";
  }
  snapshot.projection.package.execution_tree = owner;
  let ownerAvailable = false;
  await page.route("**/api/delivery/execution/**/change-control", route => route.fulfill({ json: ownerAvailable
    ? snapshot
    : { ...snapshot, projection: null, status: "offline", error: "Owner read temporarily unavailable." }
  }));
  await h.refresh();
  await h.section("execution-board");
  await h.workspace.getByRole("button", { name: /^Epic 698 Governed AI Control Plane/ }).click();
  await h.workspace.getByRole("button", { name: "Open Work Board", exact: true }).click();
  await h.workspace.getByRole("radio", { name: "Work Tree", exact: true }).click();
  await expect(h.workspace.getByText("This package’s work tree could not be loaded.")).toBeVisible();
  await expect(h.workspace.getByRole("region", { name: "Work hierarchy", exact: true })).toHaveCount(0);
  ownerAvailable = true;
  await h.workspace.getByRole("button", { name: "Retry loading", exact: true }).click();
  const hierarchy = h.workspace.getByRole("region", { name: "Work hierarchy", exact: true });
  const description = hierarchy.getByRole("region", { name: "Description", exact: true });
  await hierarchy.getByRole("button", { name: /^\d+ Feature #710 - Broker-owned orchestration path/ }).click();
  await expect(description.getByRole("heading", { name: "Owner acceptance" })).toBeVisible({ timeout: 5000 });
  await expect(description.locator("strong")).toHaveText("the recorded proof");
  await hierarchy.getByRole("button", { name: /^\d+ User Story #714 - Validate mutation draft before apply/ }).click();
  await expect(description).toHaveText(/No description recorded/);
  await hierarchy.getByRole("button", { name: /^\d+ User Story #715 - Render apply receipt in console/ }).click();
  await expect(description.getByRole("paragraph")).toHaveText("Read the completed receipt.");
  await hierarchy.getByRole("button", { name: /^\d+ Feature #710 - Broker-owned orchestration path/ }).click();
  await hierarchy.getByRole("button", { name: "View on Work Board: Broker-owned orchestration path", exact: true }).click();
  await expect(h.workspace.getByRole("radio", { name: "Work Board", exact: true })).toBeChecked();
  await expect(h.workspace.getByRole("heading", { name: "Broker-owned orchestration path", exact: true }).first()).toBeVisible();
  expect(h.writes).toEqual([]);
});

test("a Feature row links from Work Tree to its Work Board", async ({ page }) => {
  const h = await deliveryHarness(page);
  await h.section("execution-board");
  await h.workspace.getByRole("button", { name: /^Epic 698 Governed AI Control Plane/ }).click();
  await h.workspace.getByRole("button", { name: "Open Work Board", exact: true }).click();
  await h.workspace.getByRole("button", { name: /^Feature #710 Broker-owned orchestration path/i }).click();
  await h.workspace.getByRole("radio", { name: "Work Tree", exact: true }).click();
  const hierarchy = h.workspace.getByRole("region", { name: "Work hierarchy", exact: true });
  await hierarchy.getByRole("button", { name: /^\d+ Feature #710 - Broker-owned orchestration path/ }).click();
  await hierarchy.getByRole("button", { name: "View on Work Board: Broker-owned orchestration path", exact: true }).click();
  await expect(h.workspace.getByRole("radio", { name: "Work Board", exact: true })).toBeChecked({ timeout: 5000 });
  await expect(h.workspace.getByRole("heading", { name: "Broker-owned orchestration path", exact: true }).first()).toBeVisible();
});

test("The Done filter opens the original Work Tree description in the locked inline field", async ({ page }) => {
  const h = await deliveryHarness(page, { live: true });
  const original = h.model.packages.find(item => item.legacy_epic_id === 698).delivery_package_id;
  Object.assign(h.model, JSON.parse(JSON.stringify(h.model).replaceAll(JSON.stringify(original), '"delivery-698"')));
  const archived = h.model.packages.find(item => item.legacy_epic_id === 698);
  Object.assign(archived, { backend_status: "done", package_posture: "Done", workflow_phase: "audit_only" });
  const snapshot = retainedTreeSnapshot("delivery-698");
  const originalFeature = snapshot.projection.package.execution_tree.children[0];
  originalFeature.description = "## Acceptance checks\n\nAll **planned checks** passed.\n\n- Verify [archived inputs](https://example.test/archive)";
  await page.route("**/api/delivery/execution/**/change-control", route => route.fulfill({ json: snapshot }));
  await h.refresh();
  await h.section("execution-board");
  await h.workspace.getByRole("button", { name: "Package status", exact: true }).click();
  await page.getByRole("option", { name: "Done", exact: true }).click();
  await h.workspace.getByRole("button", { name: /^Epic 698 Governed AI Control Plane/ }).click();
  await h.workspace.getByRole("button", { name: "Open Work Board", exact: true }).click();
  await h.workspace.getByRole("radio", { name: "Work Tree", exact: true }).click();
  const hierarchy = h.workspace.getByRole("region", { name: "Work hierarchy", exact: true });
  const feature = hierarchy.getByRole("button", { name: /^\d+ Feature #69801 - Retained inspection feature/i });
  await expect(feature).toContainText(/done/i);
  await feature.click();
  const description = hierarchy.getByRole("region", { name: "Description", exact: true });
  const heading = description.getByRole("heading", { name: "Acceptance checks", exact: true });
  await expect(heading).toBeVisible();
  await expect(heading).toHaveCSS("font-weight", "760");
  await expect(description.getByRole("paragraph")).toHaveText("All planned checks passed.");
  await expect(description.locator("strong")).toHaveText("planned checks");
  await expect(description.getByRole("listitem")).toHaveText("Verify archived inputs");
  const archivedLink = description.getByRole("link", { name: "archived inputs", exact: true });
  await expect(archivedLink).toHaveCSS("color", "rgb(128, 80, 15)");
  await expect(archivedLink).toHaveCSS("text-decoration-line", "underline");
  await expect(hierarchy.getByRole("textbox")).toHaveCount(0);
  await expect(hierarchy.getByRole("button", { name: /^Add child under/ })).toHaveCount(0);
  await expect(h.workspace.getByRole("button", { name: "Edit Work Structure", exact: true })).toHaveCount(0);
  expect(h.writes).toEqual([]);
});

test("History uses the native Work Design flow with navigation enabled and mutations locked",async({page})=>{
  const h=await deliveryHarness(page,{live:true});
  // Stable owner identities are required by the original-tree adapter.
  const encoded=JSON.stringify(h.model);
  const mapped=JSON.parse(encoded.replaceAll('"pkg-design-724"','"delivery-724"'));
  Object.assign(h.model,mapped);
  const p=h.model.packages.find(p=>p.delivery_package_id==="delivery-724");p.backend_status="done";
  await page.route("**/api/delivery/execution/delivery-724/change-control",r=>r.fulfill({json:retainedTreeSnapshot("delivery-724")}));
  await page.route("**/api/delivery/execution/724/change-control",r=>r.fulfill({json:retainedTreeSnapshot("delivery-724")}));
  await h.refresh();await h.section("work-design");await h.workspace.getByRole("radio",{name:"History",exact:true}).click();
  await h.workspace.getByRole("row").filter({hasText:"Control Fabric ART Design"}).click();
  await h.workspace.getByRole("button",{name:"Open Design Hub",exact:true}).click();
  const hub=page.getByRole("dialog",{name:"Design Hub",exact:true});await expect(hub.getByRole("group",{name:"Work design steps"})).toBeVisible();
  for(const label of ["Context Session","Build Tree","Review Draft","Apply Draft"]){
    await hub.getByRole("button").filter({hasText:label}).last().click();
    const step=page.getByRole("dialog").last();
    await expect(step.locator('[data-delivery-workflow-readonly="true"]')).toHaveCount(1);
    const mutation=step.locator('[data-work-design-action="accept-context-brief"], [data-work-design-action="run-apply-draft"]').or(step.getByRole("button",{name:"Mark Reviewed",exact:true}));
    for(const button of await mutation.all())await expect(button).toBeDisabled();
    const back=step.getByRole("button",{name:"Back to Hub",exact:true});await reachable(page,back);await back.click();
  }
  expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test("Refinement single/shared editors and every step retain short-window inspection",async({page})=>{
  const h=await deliveryHarness(page);await page.setViewportSize({width:1280,height:720});await h.section("refinement");
  await page.route("**/api/delivery/refinement/**/projection", route => route.fulfill({ json: {
    mode: "disconnected-preview", status: "current", observedAt: new Date().toISOString(), projection: null, error: null,
  } }));
  await h.workspace.getByRole("row").filter({hasText:"Adapter Contract Metadata Repair"}).click();await h.workspace.getByRole("button",{name:"Open Refinement Hub",exact:true}).click();
  await expect(page.getByRole("group",{name:"Refinement steps"})).toBeVisible();
  await page.getByRole("button",{name:"Open Metadata Workbench",exact:true}).click();
  const modal=()=>page.getByRole("dialog").last();
  const advisor = modal().getByRole("textbox",{name:"Refinement metadata advisor prompt",exact:true});
  await reachable(page,advisor);
  await reachable(page,modal().getByRole("button",{name:"Read work item",exact:true}));
  await modal().getByRole("radio",{name:"Multiple items",exact:true}).click();
  await modal().getByRole("button",{name:"Expand Feature 1 - Metadata Materialization",exact:true}).click();
  await modal().getByRole("button").filter({hasText:"Draft 1 - Primary Execution Target"}).click();
  await modal().getByRole("button").filter({hasText:"Draft 2 - Readiness Metadata"}).click();
  await expect(modal()).not.toContainText("No Shared Fields");
  await reachable(page,modal().getByRole("button",{name:"run",exact:true}));
  await modal().getByRole("button",{name:"Back to Hub",exact:true}).click();
  for(const [label,heading] of [["Readiness Review","Readiness Review"],["Apply Refinement","Apply Refinement"]]){
    const steps=modal().getByRole("group",{name:"Refinement steps",exact:true});
    const step=steps.getByRole("button",{name:new RegExp(label)});
    await reachable(page,step);await step.click();
    await expect(modal().getByRole("heading",{name:heading,exact:true})).toBeVisible();
    const back=modal().getByRole("button",{name:"Back to Hub",exact:true});
    await reachable(page,back);await back.click();
  }
  expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test("long selected-package prose remains bounded with the complete original available",async({page})=>{
  const h=await deliveryHarness(page,{live:true});
  const full="Synthetic original package context. ".repeat(120)+"End of complete original context.";
  const p=h.model.packages.find(p=>p.display_name==="Adapter Contract Metadata Repair");p.summary=full;
  await h.refresh();await h.section("refinement");
  const row=h.workspace.getByRole("row").filter({hasText:p.display_name});
  for(const width of [1280,1700]){
    await page.setViewportSize({width,height:width===1280?800:1000});
    expect(await row.evaluate(el=>el.getBoundingClientRect().height)).toBeLessThan(160);
    await expect(row).not.toContainText("End of complete original context.");
  }
  await row.click();
  const selected=h.workspace.locator('[data-teras-selected-panel="rich"]');
  await expect(selected).not.toContainText("End of complete original context.");
  await selected.getByRole("button",{name:"Full context",exact:true}).click();
  const context=page.getByRole("dialog",{name:"Package Context",exact:true});await expect(context.getByText(full,{exact:true})).toBeVisible();
  await context.getByRole("button",{name:"Back to Register",exact:true}).click();
  await selected.getByText("Technical details",{exact:true}).click();await expect(selected.locator('details[open]')).toContainText(p.source_ref);
  expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test("Home activity uses the shared timeline and keeps original event evidence behind disclosure", { tag: "@smoke" }, async ({ page }) => {
  const event = {
    id: "event-17", area: "Intake", time: "2026-12-01T03:00:00Z",
    title: "Delivery received the handoff", subject: "Epic 39", outcome: "Recorded",
    actor: "Reviewer", mine: false, evidence: "receipt:handoff-39",
    target: { surfaceId: "intake" },
  };
  const reads = [];
  await page.route("**/api/delivery/activity?*", route => {
    const request = route.request();
    expect(request.method()).toBe("GET");
    const query = new URL(request.url()).searchParams;
    const view = query.get("view");
    reads.push(view);
    const events = query.get("q") ? [] : [event];
    return route.fulfill({ json: { revision: "a".repeat(64), events, more: false, partial: false } });
  });
  const h = await deliveryHarness(page, { live: true });
  const timeline = h.workspace.getByRole("list", { name: "Delivery activity", exact: true });
  await expect(timeline).toHaveAttribute("data-teras-timeline", "true");
  await expect(timeline).toHaveAttribute("data-frame", "contained");
  const row = timeline.getByRole("listitem").filter({ hasText: event.title });
  await expect(row.locator("time")).toHaveAttribute("datetime", event.time);
  expect(await row.innerText()).not.toContain(event.id);
  expect(await row.innerText()).not.toContain(event.evidence);
  expect(await timeline.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  await row.getByRole("button").click();
  const history = page.getByRole("dialog", { name: "Delivery activity history", exact: true });
  const details = history.getByRole("region", { name: "Event details" });
  await expect(details).toContainText(event.title);
  await expect(details).toContainText(event.subject);
  await details.getByText("Original evidence", { exact: true }).click();
  await expect(details.locator("details[open]")).toContainText(event.id);
  await expect(details.locator("details[open]")).toContainText(event.evidence);
  await reachable(page, details.getByText(event.id, { exact: true }));
  await history.getByRole("searchbox", { name: "Search activity" }).fill("no matches");
  await expect(history.getByText("No recorded activity matches this view.", { exact: true })).toBeVisible();
  await expect(details).not.toContainText(event.id);
  expect(reads).toContain("recent");
  expect(reads).toContain("history");
  expect(h.writes).toEqual([]); expect(h.errors).toEqual([]);
});

for (const [packageName, actionName, reviewName, recordName] of [
  ["Broker Draft Validation", "Review Remaining Work Decision", "Review Continue", "Record Continue Receipt"],
  ["Governed AI Control Plane", "Defer", "Review Parking", "Record Parking Receipt"],
  ["Security Baseline Review", "Resume Work", "Review Resume", "Record Resume Receipt"],
]) {
  test(`${actionName}: rounded panel content stays inset and reachable in draft, review and local receipt`, async ({ page }) => {
    const h = await deliveryHarness(page, { disconnected: true }); await h.section("execution-board");
    await h.workspace.getByRole("button").filter({ hasText: packageName }).first().click();
    await h.workspace.getByRole("button", { name: new RegExp(`^${actionName}(?: for .*)?$`) }).click();
    const modal = page.getByRole("dialog", { name: "Execution Action", exact: true });
    async function verifyContent(step) {
      for (const [width, height] of [[1700, 1000], [1280, 720]]) {
        await page.setViewportSize({ width, height });
        const panel = modal.locator('section[data-spacing="compact"]').first();
        const inset = await panel.evaluate(e => {
          const a = e.getBoundingClientRect(), p = e.querySelector("p").getBoundingClientRect();
          return { left: p.left - a.left, top: p.top - a.top };
        });
        expect(inset.left).toBeGreaterThanOrEqual(12); expect(inset.top).toBeGreaterThanOrEqual(12);
        const last = step === "draft" ? panel.locator("input,textarea,button").last() : step === "review" ? panel.locator('[data-teras-list] > *').last() : panel.locator('[class*="terasMetadataValue"]').last();
        await reachable(page, last);
        expect(await modal.evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
        if (actionName === "Review Remaining Work Decision") await page.screenshot({ path: test.info().outputPath(`${step}-${width}.png`) });
      }
    }
    await verifyContent("draft");
    await expect(modal.getByText("Required for this action.", { exact: true }).first()).toBeVisible();
    for (const field of await modal.locator("textarea").all()) await field.fill("Synthetic browser layout evidence only; no owner command is authorized.");
    for (const field of await modal.locator('input[type="date"]').all()) await field.fill("2027-01-08");
    if (actionName === "Resume Work") {
      await modal.getByRole("button", { name: "Resume posture", exact: true }).click();
      await page.getByRole("option", { name: "Ready", exact: true }).click();
    }
    await modal.getByRole("button", { name: reviewName, exact: true }).click(); await verifyContent("review");
    // Disconnected-only browser-local runtime. The API guard rejects every
    // external mutation; this receipt does not qualify a live owner command.
    await expect(modal.getByRole("button", { name: recordName, exact: true })).toBeEnabled();
    await modal.getByRole("button", { name: recordName, exact: true }).click(); await expect(modal).toContainText("prototype-local");
    await verifyContent("receipt"); expect(h.writes).toEqual([]); expect(h.errors).toEqual([]);
  });
}

test("Execution tree-change uses saved dates and keeps review controls reachable", async ({ page }) => {
  const pi = "PI-2026-03";
  const h = await deliveryHarness(page, { live: true });
  Object.assign(h.model, JSON.parse(JSON.stringify(h.model).replaceAll('"pkg-714"', '"delivery-714"')));
  await h.refresh();
  const values = structuredClone(h.model.catalog.values);
  const bounds = values.find(value => value.catalog_value_id === "catalog-value-pi-2026-03-window");
  Object.assign(bounds, { value_key: "2026-06-01/2026-06-14", lifecycle_state: "read_only" });
  values.push({ ...bounds, catalog_item_id: "catalog-iteration", catalog_value_id: "catalog-value-dated-iteration-1",
    value_key: `${pi} / Iteration 1`, lifecycle_state: "active", label: "Iteration 1",
    iteration_window: { sequence: 1, start_date: "2026-06-01", end_date: "2026-06-14" } });
  await page.route("**/api/delivery/catalog/projection", route => route.fulfill({ json: {
    mode: "live", status: "current", observedAt: new Date().toISOString(), error: null,
    projection: { ...privateCatalogFixtures.projection, values },
  } }));
  await page.route("**/api/delivery/execution/**/change-control", route => {
    const id = /execution\/(?:delivery-)?([0-9]+)\/change-control/.exec(new URL(route.request().url()).pathname)?.[1] ?? "714";
    const snapshot = retainedTreeSnapshot(`delivery-${id}`);
    Object.assign(snapshot.projection.package.execution_tree, { status: "in-progress", target_pi: pi });
    return route.fulfill({ json: snapshot });
  });
  await h.section("execution-board");
  await h.workspace.getByRole("button").filter({ hasText: "Broker Draft Validation" }).first().click();
  await h.workspace.getByRole("button", { name: "Open Work Board", exact: true }).click();
  await h.workspace.getByRole("radio", { name: "Work Tree", exact: true }).click();
  await h.workspace.getByRole("button", { name: "Edit Work Structure", exact: true }).click();
  await expect(h.workspace.getByRole("heading", { name: "Editing tools", exact: true })).toBeVisible();
  await expect(h.workspace.getByText("Selected Node", { exact: true })).toHaveCount(0);
  await expect(h.workspace.getByText("Source WP", { exact: true })).toHaveCount(0);
  await expect(h.workspace.getByText("Depends on", { exact: true })).toBeVisible();
  await h.workspace.getByRole("button", { name: /^Add child under Epic #\d+ - Synthetic retained inspection tree$/ }).click();
  await expect(h.workspace.getByRole("menuitem", { name: "Add Feature", exact: true })).toHaveCount(0);
  await h.workspace.getByRole("menuitem", { name: "Add Milestone", exact: true }).click();
  await h.workspace.getByRole("textbox", { name: "Milestone draft title", exact: true }).fill("Synthetic reviewed milestone");
  const done = h.workspace.getByRole("button", { name: "Done Editing", exact: true });
  const targetPi = h.workspace.getByRole("button", { name: "New item Target PI", exact: true });
  const iteration = h.workspace.getByRole("button", { name: "New item Iteration", exact: true });
  await expect(done).toBeDisabled();
  await expect(targetPi).toContainText(`Use parent PI · ${pi}`);
  await expect(h.workspace.getByRole("textbox", { name: "New item Iteration" })).toHaveCount(0);
  await iteration.click();
  await page.getByRole("option", { name: /^Iteration 1 ·/ }).click();
  await expect(done).toBeEnabled();
  await targetPi.click();
  await page.getByRole("option", { name: "PI-2026-04", exact: true }).click();
  await expect(iteration).toContainText("Choose an iteration");
  await expect(done).toBeDisabled();
  await targetPi.click();
  await page.getByRole("option", { name: `Use parent PI · ${pi}`, exact: true }).click();
  await iteration.click();
  await page.getByRole("option", { name: /^Iteration 1 ·/ }).click();
  await done.click();
  const modal = page.getByRole("dialog", { name: "Review Execution Changes", exact: true });
  await expect(modal).toBeVisible();
  for (const [width, height] of [[1700, 1000], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    const panel = modal.locator('section[data-spacing="compact"]').first();
    const inset = await panel.evaluate(e => {
      const a = e.getBoundingClientRect(), p = e.querySelector("p").getBoundingClientRect();
      return { left: p.left - a.left, top: p.top - a.top };
    });
    expect(inset.left).toBeGreaterThanOrEqual(12); expect(inset.top).toBeGreaterThanOrEqual(12);
    await reachable(page, modal.getByRole("textbox", { name: "Acceptance note", exact: true }));
    await expect(modal.getByRole("button", { name: "Apply Changes", exact: true })).toBeDisabled();
  }
  expect(h.writes).toEqual([]); expect(h.errors).toEqual([]);
});

function intakeRegisterPage(records, query) {
  const selection={query:(query.get("q")??"").trim().toLowerCase(),owner:query.get("owner")??"all",status:query.get("status")??"all"};
  const limit=Number(query.get("limit")??25), offset=Number(query.get("cursor")?.split(".")[0]??0);
  const matches=records.filter(r=>(selection.owner==="all"||r.owner===selection.owner)&&
    (!selection.query||r.title.toLowerCase().includes(selection.query)||r.delivery_package_id===selection.query));
  const rows=matches.filter(r=>selection.status==="all"||selection.status===r.intake_status);
  const consumed=matches.filter(r=>r.intake_status==="consumed").length;
  return {mode:"live",status:"current",projection:{
    schema_version:1,workflow_id:"delivery-intake-register",scope:"history",revision:"a".repeat(64),
    counts:{consumed,unverified:matches.length-consumed},selection,limit,offset,total:rows.length,
    owners:[...new Set(records.map(r=>r.owner).filter(Boolean))],projected_at:new Date().toISOString(),
    rows:rows.slice(offset,offset+limit).map(r=>({delivery_id:r.delivery_package_id,title:r.title,
      source_kind:r.source_kind,owner:r.owner,status:r.intake_status,receipt_ref:r.evidence_refs[0]??null,
      source_ref:r.source_ref,source_id:r.accepted_source_id})),
    next_cursor:offset+limit<rows.length?(offset+limit)+"."+"b".repeat(64):null,
  }};
}

for(const width of [1280,1700])test(`Intake history replaces pages and keeps older sources searchable at ${width}`,async({page})=>{
 await page.setViewportSize({width,height:900});const h=await deliveryHarness(page,{live:true});
 h.model.evidence_coverage={intake:{state:"unavailable",issue_count:0,detail:"Not loaded"},activity:{state:"unavailable",detail:"Not loaded"}};await h.refresh();
 const seed=structuredClone(h.model.intake_sources[0]);
 const records=Array.from({length:61},(_,i)=>({...seed,accepted_source_id:`source:retained-${i}`,delivery_package_id:`delivery-${1000+i}`,source_ref:`record://proposal/retained-${i}`,title:`Retained source ${i}`,summary:"Original retained source",intake_status:"consumed",status_label:"Consumed",owner:"synthetic-owner",tone:"ok",evidence_refs:[`receipt:retained-${i}`],source_custody:{classification:"non-source-work",owner:"synthetic-owner",rationale:"Synthetic owner proof",repository_gate_state:"not-required",repo_ref:null}}));
 await page.route("**/api/delivery/intake?**",async route=>{
   const q=new URL(route.request().url()).searchParams;
   if(q.get("view")!=="register")return route.fallback();
   return route.fulfill({json:intakeRegisterPage(records,q)});
 });
 await h.section("intake");
  await h.workspace.locator("button").filter({hasText:/^Linked Epics$/i}).click();
 const footer=h.workspace.getByRole("navigation",{name:"Delivery Intake register pages",exact:true});
 await expect(h.workspace.locator('[aria-label="Delivery workspace summary"] [data-teras-summary-value]')).toHaveText(["61","0"]);
 await expect(h.workspace.getByRole("button",{name:"Filter Intake status",exact:true})).toBeVisible();
 await expect(footer.getByRole("status")).toContainText("Showing 1–25");
 expect(await footer.getByRole("status").locator("p").evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeLessThanOrEqual(12);
 expect(await footer.locator("..").evaluate(el=>getComputedStyle(el).borderTopWidth)).toBe("0px");
 await expect(h.workspace.getByRole("table",{name:"Delivery intake",exact:true})).toContainText("Receipt recorded");
 await expect(h.workspace.getByRole("table",{name:"Delivery intake",exact:true})).not.toContainText("receipt:retained-");
 await expect(h.workspace.getByRole("table",{name:"Delivery intake",exact:true})).not.toContainText("record://proposal/");
 await footer.getByRole("button",{name:"Next",exact:true}).click();
 await expect(footer.getByRole("status")).toContainText("Showing 26–50");
 await expect(h.workspace.getByRole("row").filter({hasText:"Retained source 25"})).toContainText("26");
 await footer.getByRole("button",{name:"Next",exact:true}).click();
 await expect(footer.getByRole("status")).toContainText("Showing 51–61");
 await expect(footer.getByRole("button",{name:"Next",exact:true})).toBeDisabled();
 await footer.getByRole("button",{name:"Previous",exact:true}).click();
 await expect(footer.getByRole("status")).toContainText("Showing 26–50");
 await h.workspace.getByRole("searchbox",{name:"Search intake accepted sources",exact:true}).fill("Retained source 60");
 await expect(footer.getByRole("status")).toContainText("Showing 1–1");
 await expect(footer.getByRole("button",{name:"Previous",exact:true})).toBeDisabled();
 await reachable(page,footer.getByRole("button",{name:"Next",exact:true}));
 const technical=h.workspace.locator('[data-teras-selected-panel]').locator("details");
 await expect(technical).not.toHaveAttribute("open","");
 await technical.getByText("Technical details",{exact:true}).click();
 await expect(technical).toContainText("receipt:retained-60");
 await expect(technical).toContainText("record://proposal/retained-60");
 expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

for(const width of [1280,1700])test(`Execution column search keeps crowded active cards expanded and independent at ${width}`,async({page})=>{
 await page.setViewportSize({width,height:width===1280?800:1000});const h=await deliveryHarness(page,{live:true});
 const seed=structuredClone(h.model.packages[0]);
 const rows=Array.from({length:40},(_,i)=>({...seed,delivery_package_id:`delivery-${9000+i}`,legacy_epic_id:9000+i,tree_root_id:`test-root-${i}`,source_ref:`openproject://work_packages/${9000+i}`,display_name:`In-progress item ${i}`,backend_status:"in-progress",package_posture:"In Progress",workflow_phase:"execution",open_child_count:1,local_workflow_projection:undefined}));
 h.model.packages=[...rows,{...seed,delivery_package_id:"delivery-8999",legacy_epic_id:8999,source_ref:"OpenProject #8999",display_name:"Incoming item",backend_status:"new",package_posture:"New",workflow_phase:"execution",local_workflow_projection:undefined}];
 await h.refresh();await h.section("execution-board");
 const lanes=h.workspace.locator('[class*="controlBoardLanePanel"]');await expect(lanes).toHaveCount(6);await expect(lanes.getByRole("searchbox")).toHaveCount(6);
 const inProgress=lanes.filter({has:page.locator('[class*="controlBoardLaneTitle"]').getByText("In Progress",{exact:true})});await inProgress.scrollIntoViewIfNeeded();
 const cards=inProgress.locator('button[class*="controlBoardCard"]');await expect(cards).toHaveCount(40);
 const sizes=await cards.evaluateAll(nodes=>nodes.map(el=>({height:el.clientHeight,content:el.scrollHeight})));
 for(const size of sizes)expect(size.height).toBeGreaterThanOrEqual(size.content-1);
 const stack=inProgress.locator('[class*="controlBoardCardStack"]');expect(await stack.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
 await inProgress.getByRole("searchbox").fill("Epic 9039");await expect(cards).toHaveCount(1);await expect(inProgress.getByRole("status")).toHaveText("1 of 40 shown");
 await expect(cards.first().locator('[class*="controlBoardCardKicker"]')).toHaveText("Epic 9039");
 await expect(cards.first().locator('[title="openproject://work_packages/9039"]')).toHaveCount(1);
 await inProgress.getByRole("searchbox").fill("openproject://work_packages/9039");await expect(cards).toHaveCount(1);
 await expect(inProgress.locator('[class*="controlBoardLaneCount"]')).toHaveText("40");
 const incoming=lanes.filter({has:page.locator('[class*="controlBoardLaneTitle"]').getByText("New",{exact:true})});await incoming.getByRole("searchbox").fill("missing");await expect(cards).toHaveCount(1);
 await incoming.getByRole("searchbox").clear();await expect(incoming.locator('button[class*="controlBoardCard"]')).toHaveCount(1);
 await inProgress.getByRole("searchbox").fill("missing");await expect(inProgress.getByText("No items match this search.",{exact:true})).toBeVisible();
 await inProgress.getByRole("searchbox").clear();await expect(cards).toHaveCount(40);await cards.last().scrollIntoViewIfNeeded();expect(await stack.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
 await h.workspace.getByRole("radio",{name:"Family Map",exact:true}).click();expect(await lanes.getByRole("searchbox").count()).toBe(await lanes.count());
 expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

for(const width of[1280,1700])test(`Delivery package and Intake history selectors fill source windows without changing columns at ${width}`,async({page})=>{
 await page.setViewportSize({width,height:width===1280?800:1000});const h=await deliveryHarness(page,{live:true});const seed=structuredClone(h.model.packages[0]);
 h.model.packages=Array.from({length:131},(_,i)=>({...seed,delivery_package_id:'delivery-'+(8000+i),display_name:'Sized delivery package '+i,legacy_epic_id:8000+i,source_ref:'openproject://work_packages/'+(8000+i),workflow_phase:'work_design',backend_status:'in progress'}));
 await h.refresh();await h.section('work-design');const pager=h.workspace.getByRole('navigation',{name:'Work Design packages pages',exact:true});await expect(pager.getByRole('status')).toContainText('Showing 1–25');const columns=await h.workspace.getByRole('columnheader').allTextContents();await pager.getByRole('button',{name:'Work Design packages rows per page',exact:true}).click();await page.getByRole('option',{name:'100',exact:true}).click();await expect(pager.getByRole('status')).toContainText('Showing 1–100');await expect(h.workspace.locator('[data-delivery-surface-register] tbody tr')).toHaveCount(100);await pager.getByRole('button',{name:'Next',exact:true}).click();await expect(pager.getByRole('status')).toContainText('Showing 101–131');await expect(h.workspace.getByRole('columnheader')).toHaveText(columns);
 const source=structuredClone(h.model.intake_sources[0]),sources=Array.from({length:131},(_,i)=>({...source,accepted_source_id:'sized-source:'+i,delivery_package_id:'delivery-'+(8000+i),title:'Sized Intake source '+i,intake_status:'consumed',evidence_refs:['receipt:sized-'+i]}));
 await page.route('**/api/delivery/intake?**',r=>r.fulfill({json:intakeRegisterPage(sources,new URL(r.request().url()).searchParams)}));
 await h.section('intake');await h.workspace.locator("button").filter({hasText:/^Linked Epics$/i}).click();const intake=h.workspace.getByRole('navigation',{name:'Delivery Intake register pages',exact:true});await expect(intake.getByRole('status')).toContainText('Showing 1–25');await intake.getByRole('button',{name:'Delivery Intake register rows per page',exact:true}).click();await page.getByRole('option',{name:'100',exact:true}).click();await expect(intake.getByRole('status')).toContainText('Showing 1–100');await intake.getByRole('button',{name:'Next',exact:true}).click();await expect(intake.getByRole('status')).toContainText('Showing 101–131');expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);await h.workspace.screenshot({path:test.info().outputPath('page-size-delivery.png')});
});

test("package 812 uses the Work Board to inspect child work and keeps the package blocker visible",async({page},info)=>{
 const h=await deliveryHarness(page,{disconnected:true});await h.section("execution-board");
 await h.workspace.getByRole("button",{name:/^Epic 812 Client Insight Delivery/}).click();
 const body=h.workspace.locator('[data-execution-package-body="true"]');
 await expect(body.getByRole("heading",{name:"Review what’s blocking progress",exact:true})).toBeVisible();
 await expect(body.getByText(/^Implementation repository value client-insight-delivery is not linked and synced in Delivery Catalog/)).toBeVisible();
 await expect(body.getByRole("button",{name:"Check Work Requirements",exact:true})).toHaveCount(0);
 await expect(body.getByRole("button",{name:"Choose Work Item",exact:true})).toHaveCount(0);
 await expect(body.getByRole("button",{name:"Prepare Technical Plan",exact:true})).toHaveCount(0);
 await expect(body.getByRole("button",{name:"Open Technical Plan",exact:true})).toHaveCount(1);
 const choose=h.workspace.getByRole("button",{name:"Open Work Board",exact:true});
 await expect(choose).toHaveCount(1);
 for(const [width,height]of[[1700,1050],[1280,720]]){
   await page.setViewportSize({width,height});await choose.scrollIntoViewIfNeeded();
   await h.workspace.screenshot({path:info.outputPath(`package-812-work-selection-${width}.png`)});
   expect(await h.workspace.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
 }
 await choose.click();
 await expect(h.workspace.getByRole("button",{name:"Board level",exact:true})).toHaveText("Epic Board");
 await expect(page.getByRole("dialog",{name:"Open Work Item",exact:true})).toHaveCount(0);
 expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test("Intake filters and receipt inspection share one register and clear protected evidence on denial", { tag: "@smoke" }, async({page})=>{
  const h=await deliveryHarness(page,{live:true});
  const base={source_kind:"proposal",owner:"workspace-a",intake_status:"consumed",accepted_source_id:"packet:sample",
    source_ref:"record://proposal/example",delivery_package_id:"delivery-307",title:"Budget review",evidence_refs:["receipt:sample"]};
  const linked={...base,delivery_package_id:"delivery-325",title:"Archive a project",intake_status:"unverified",
    accepted_source_id:null,source_ref:null,evidence_refs:[]};
  let denied=false, mismatch=true, exact=0, whole=0, registerReads=0;
  await page.route("**/api/delivery/history/**",route=>{whole++;return route.abort();});
  await page.route("**/api/delivery/intake?**",route=>{
    const query=new URL(route.request().url()).searchParams;
    if(denied)return route.fulfill({status:403,json:{error:"Denied"}});
    if(query.get("view")==="register"){
      registerReads++;
      return route.fulfill({json:intakeRegisterPage([base,linked],query)});
    }
    if(!query.has("delivery_id"))return route.fallback();
    exact++;
    expect(query.get("delivery_id")).toBe("delivery-307");
    const target="openproject://work_packages/307";
    const receipt={state:"consumed",source_kind:"proposal",source_id:base.accepted_source_id,source_ref:base.source_ref,
      delivery_id:base.delivery_package_id,receipt_ref:mismatch?"receipt:other":"receipt:sample",title:base.title,
      target_ref:target,packet_ref:base.accepted_source_id,source_version:"not-projected",owner_repo:base.owner,
      custody:{classification:"non-source-work",repository_gate_state:"not-required",owner:base.owner,rationale:"Project planning"},
      actor:null,recorded_at:null,receipt_digest:null,evidence_refs:[]};
    return route.fulfill({json:{mode:"live",projection:{page:{number:1,has_more:false},inspected_target_refs:[target],
      sources:[receipt],issues:[],observed_at:new Date().toISOString(),source_revision:"sha256:"+"a".repeat(64)}}});
  });
  await h.section("intake");
  await h.workspace.locator("button").filter({hasText:/^Linked Epics$/i}).click();
  const w=h.workspace, table=w.getByRole("table",{name:"Delivery intake",exact:true});
  await expect(table).toContainText("Archive a project");
  await w.getByRole("button",{name:/Unverified\s*1/i}).click();
  await expect(table).not.toContainText("Budget review");
  const dropdown=w.getByRole("button",{name:"Filter Intake status",exact:true});
  await expect(dropdown).toContainText("Receipt unverified");
  await dropdown.click();await page.getByRole("option",{name:"Recorded",exact:true}).click();
  await expect(w.getByRole("button",{name:/Recorded\s*1/i})).toHaveAttribute("aria-pressed","true");
  await expect(table).toContainText("Budget review");
  await table.getByRole("button",{name:"Inspect",exact:true}).click();
  const dialog=page.getByRole("dialog",{name:"Handoff summary",exact:true});
  await expect(dialog).toContainText("The handoff changed");
  await expect(dialog).not.toContainText("receipt:other");
  mismatch=false;
  await dialog.getByRole("button",{name:"Refresh register"}).click();
  await table.getByRole("button",{name:"Inspect",exact:true}).click();
  await expect(dialog).toContainText("Received by Delivery");
  await expect(dialog).toContainText("Original date unavailable");
  for (const name of ["Handoff details","Receipt details"]) {
    await expect(dialog.getByRole("table",{name,exact:true}).getByRole("rowheader").first()).toBeVisible();
  }
  await dialog.getByText("Original evidence",{exact:true}).click();
  await expect(dialog.getByRole("table",{name:"Original evidence"})).toContainText("receipt:sample");
  expect(exact).toBe(2);
  expect(whole).toBe(0);
  expect(registerReads).toBe(4);
  denied=true;
  await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  await expect(w.getByRole("alert")).toContainText("Access denied");
  await expect(dialog).toHaveCount(0);
  await expect(w).not.toContainText("Budget review");
  denied=false;await w.getByRole("button",{name:"Check access again",exact:true}).click();
  await expect(table).toContainText("Budget review");
  expect(h.writes).toEqual([]);
  expect(h.errors).toEqual([]);
});

test("Intake centers a blocked register, keeps recovery beside retained rows and retries the same read", { tag: "@smoke" }, async({page})=>{
  const h=await deliveryHarness(page,{live:true});
  const rows=Array.from({length:45},(_,i)=>({
    source_kind:"proposal",owner:"workspace-a",intake_status:"consumed",accepted_source_id:"packet:"+i,
    source_ref:"record://proposal/"+i,delivery_package_id:"delivery-"+(300+i),title:"Saved handoff "+i,
    evidence_refs:["receipt:"+i],
  }));
  const seen=[];
  let failure=503;
  await page.route("**/api/delivery/intake?**",route=>{
    const q=new URL(route.request().url()).searchParams;
    if(q.get("view")!=="register")return route.fallback();
    seen.push(q.toString());
    if(failure)return route.fulfill({status:failure,headers:{"x-console-correlation-id":"request:sample"},json:{error:"private upstream detail"}});
    return route.fulfill({json:intakeRegisterPage(rows,q)});
  });
  await h.section("intake");
  await h.workspace.locator("button").filter({hasText:/^Linked Epics$/i}).click();
  const w=h.workspace, table=w.getByRole("table",{name:"Delivery intake",exact:true});
  const footer=w.getByRole("navigation",{name:"Delivery Intake register pages",exact:true});
  const retry=footer.getByRole("button",{name:"Retry",exact:true});
  const alert=footer.getByRole("alert");
  const body=w.locator('[data-delivery-surface-register="intake"] [data-teras-register-body]');
  const blocked=body.getByRole("alert");
  await expect(blocked).toContainText("Couldn’t load handoffs.");
  await expect(footer).toHaveCount(0);
  await expect(blocked.locator("strong")).toHaveText("Intake unavailable");
  await expect(w.getByText(/Couldn’t load handoffs\./)).toHaveCount(1);
  const explanation=blocked.locator("[data-read-failure-detail]");
  await expect(explanation).toHaveText("Couldn’t load handoffs. Retry keeps your search and filters.");
  const errorColor=await explanation.evaluate(el=>getComputedStyle(el).color);
  await expect(w).not.toContainText("No handoffs match");
  await expect(w).not.toContainText("private upstream detail");
  await w.getByRole("button",{name:"Open Intake status details"}).click();
  const status=page.getByRole("dialog",{name:"Intake register"});
  await status.getByText("Technical details",{exact:true}).click();
  await expect(status).toContainText("request:sample");
  await page.keyboard.press("Escape");
  failure=0;
  await blocked.getByRole("button",{name:"Retry",exact:true}).press("Enter");
  await expect(table).toContainText("Saved handoff 0");
  await expect(body).toBeFocused();
  failure=503;
  await footer.getByRole("button",{name:"Next",exact:true}).click();
  await expect(alert).toContainText("Showing page 1");
  await expect(alert.locator(":scope > *").first()).toHaveCSS("color",errorColor);
  await expect(table).toContainText("Saved handoff 0");
  await expect(table.getByRole("button",{name:"Inspect"}).first()).toBeDisabled();
  const [left,red,right]=await Promise.all([retry,alert,footer.getByRole("button",{name:"Next",exact:true})].map(x=>x.boundingBox()));
  expect(left.x+left.width).toBeLessThanOrEqual(red.x);
  expect(red.x+red.width).toBeLessThan(right.x);
  failure=0;
  await retry.click();
  await expect(table).toContainText("Saved handoff 25");
  expect(seen.at(-1)).toEqual(seen.at(-2));
  failure=409;
  await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  const restart=footer.getByRole("button",{name:"Refresh first page"});
  await expect(restart).toBeVisible();
  await expect(table).toContainText("Saved handoff 25");
  failure=0;
  await restart.click();
  await expect(table).toContainText("Saved handoff 0");
  expect(new URLSearchParams(seen.at(-1)).has("cursor")).toBe(false);
  expect(h.writes).toEqual([]);expect(h.errors).toEqual([]);
});

test("saved manual checks recover after a read failure and protect unrecorded results", async ({page}) => {
  const h = await deliveryHarness(page, {live:true});
  let attempts = 0;
  await page.route(url => url.pathname === "/api/delivery/execution/714/completion", async route => {
    if (new URL(route.request().url()).searchParams.get("view") !== "manual-checks")
      return route.fulfill({json:{mode:"live",context:completionContext(714)}});
    attempts++;
    if (attempts===1) return route.fulfill({status:503,json:{error:"Plan temporarily unavailable"}});
    return route.fulfill({json:{mode:"live",plan:{
      schema_version:1, owner_repo:"sample-owner", profile_digest:"sha256:"+"a".repeat(64),
      manual_checks:[{id:"save",action:"Save an item",expected_result:"The new item appears in the list."}]
    }}});
  });
  await openWorkItem(page,h,"Review Completion");
  const modal=page.getByRole("dialog",{name:"Complete Work",exact:true});
  await modal.getByRole("button",{name:"Load manual checks",exact:true}).click();
  await modal.getByRole("button",{name:"Retry manual checks"}).click();
  await expect(modal.getByText("Save an item",{exact:true})).toBeVisible();
  const result=modal.getByRole("button",{name:"Check 1 result",exact:true});
  await expect(result).toContainText("Choose the observed result");
  await result.click();
  await page.getByRole("option",{name:"Passed",exact:true}).click();
  await modal.getByRole("textbox",{name:"What happened?",exact:true}).fill("The saved item appeared and stayed visible after refresh.");
  await expect(modal.getByRole("button",{name:"Record completion"})).toBeDisabled();
  await modal.getByRole("button",{name:"Remove from draft",exact:true}).click();
  await expect(page.getByRole("alertdialog",{name:"Discard manual results?"})).toBeVisible();
  expect(attempts).toBe(2);
  expect(h.writes).toEqual([]);
  expect(h.errors).toEqual([]);
});

test("Intake preserves the selected Epic and tells the operator when a refresh removes it", { tag: "@smoke" }, async({page})=>{
  const h=await deliveryHarness(page,{live:true});
  const records=[307,325].map(id=>({source_kind:"proposal",owner:"sample",intake_status:"unverified",
    accepted_source_id:null,source_ref:null,evidence_refs:[],title:"Plan "+id,delivery_package_id:"delivery-"+id}));
  let fail=false;
  const seen=[];
  await page.route("**/api/delivery/intake?**",route=>{
    const q=new URL(route.request().url()).searchParams;
    if(q.get("view")==="register"){
      seen.push(q.get("q"));
      if(fail)return route.fulfill({status:503,json:{error:"Unavailable"}});
      const payload=intakeRegisterPage(records,q);
      for(const row of payload.projection.rows)row.linked_proposal_ref="openproject://work_packages/"+(Number(row.delivery_id.slice(9))-1);
      return route.fulfill({json:payload});
    }
    expect(q.get("delivery_id")).toBe("delivery-325");
    const target="openproject://work_packages/325";
    return route.fulfill({json:{mode:"live",projection:{page:{number:1,has_more:false},inspected_target_refs:[target],
      sources:[],issues:[{target_ref:target,state:"unavailable",reason:"link-only",detail:"Linked",linked_proposal_ref:"openproject://work_packages/324"}],
      observed_at:new Date().toISOString(),source_revision:"sha256:"+"b".repeat(64)}}});
  });
  await h.section("intake");
  await h.workspace.locator("button").filter({hasText:/^Linked Epics$/i}).click();
  const register=h.workspace.locator('[data-delivery-surface-register="intake"]');
  const second=register.getByRole("row").filter({hasText:"Plan 325"});
  const box=register.getByRole("searchbox");
  await box.fill("x".repeat(145));
  await expect.poll(()=>seen.at(-1)).toBe("x".repeat(128));
  await box.fill("");
  await second.click();
  await h.section("work-design");
  await h.section("intake");
  await h.workspace.locator("button").filter({hasText:/^Linked Epics$/i}).click();
  await expect(second).toHaveAttribute("aria-selected","true");
  await second.getByRole("button",{name:"Inspect"}).click();
  const dialog=page.getByRole("dialog",{name:"Handoff summary",exact:true});
  await expect(dialog).toContainText("Linked without a receipt");
  const original=dialog.getByRole("button",{name:"Open Proposal #324"});
  await expect(original).toBeEnabled();
  const refresh=()=>page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  fail=true;
  await refresh();
  await expect(dialog).toContainText("The register could not be refreshed");
  await expect(original).toHaveCount(0);
  fail=false;
  await dialog.getByRole("button",{name:"Retry",exact:true}).click();
  await expect(original).toBeEnabled();
  records.pop();
  await refresh();
  await expect(dialog).toHaveCount(0);
  await expect(register.getByText(/The selected Epic is no longer/)).toBeFocused();
  await expect(register.locator('tr[aria-selected="true"]')).toHaveCount(0);
  expect(h.writes).toEqual([]);
  expect(h.errors).toEqual([]);
});

for (const reducedMotion of ["no-preference","reduce"]) {
  test(`Intake loading with ${reducedMotion} distinguishes user actions from background checks`, {tag:"@smoke"}, async ({page}) => {
    await page.emulateMedia({reducedMotion});
    const h = await deliveryHarness(page,{live:true});
    const rows = Array.from({length:30},(_,i)=>({
      source_kind:"proposal", owner:"sample", intake_status:"consumed", accepted_source_id:"packet:"+i,
      source_ref:"record://proposal/"+i, delivery_package_id:"delivery-"+(300+i), title:"Saved handoff "+i,
      evidence_refs:["receipt:"+i],
    }));
    const reads = [];
    await page.route("**/api/delivery/intake?**", route => {reads.push(route);});
    async function answer(next, status=200) {
      await expect.poll(()=>reads.length).toBe(1);
      const route = reads.shift();
      const q = new URL(route.request().url()).searchParams;
      expect(q.get("delivery_id") ?? q.get("view")).toBe(next);
      await route.fulfill({status,json:status===200 ? intakeRegisterPage(rows,q) : {error:"Read unavailable"}});
    }
    async function waiting(region, label) {
      const message = region.getByRole("status").filter({hasText:label});
      await expect(message).toBeVisible();
      const signal = message.locator("[data-teras-loading-signal]");
      await expect(signal).toBeVisible();
      await expect.poll(()=>signal.evaluate(el=>el.getAnimations({subtree:true}).some(a=>a.playState==="running")))
        .toBe(reducedMotion==="no-preference");
    }
    await h.section("intake");
  await h.workspace.locator("button").filter({hasText:/^Linked Epics$/i}).click();
    const register = h.workspace.locator('[data-delivery-surface-register="intake"]');
    const table = register.getByRole("table",{name:"Delivery intake",exact:true});
    const footer = register.getByRole("navigation",{name:"Delivery Intake register pages"});
    const next = footer.getByRole("button",{name:"Next",exact:true});
    await waiting(register,"Loading handoffs");
    await waiting(register,"Preparing handoff details");
    await answer("register");
    await expect(table).toContainText("Saved handoff 0");
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
    await expect.poll(()=>reads.length).toBe(1);
    await expect(footer).toContainText("Page 1");
    await expect(next).toBeEnabled();
    await expect(register.locator("[data-teras-loading-signal]")).toHaveCount(0);
    await answer("register");
    await next.click();
    await waiting(footer,"Loading page");
    await expect(next).toBeDisabled();
    await expect(table).toContainText("Saved handoff 0");
    await answer("register",503);
    await footer.getByRole("button",{name:"Retry",exact:true}).click();
    await waiting(footer,"Loading page");
    await answer("register");
    await expect(table).toContainText("Saved handoff 25");
    await table.getByRole("button",{name:"Inspect",exact:true}).first().click();
    const receipt = page.getByRole("dialog",{name:"Handoff summary",exact:true});
    await waiting(receipt,"Checking the original receipt");
    await answer("delivery-325",503);
    await expect(receipt.getByRole("alert")).toContainText("Receipt unavailable");
    await expect(receipt.locator("[data-teras-loading-signal]")).toHaveCount(0);
    await receipt.getByRole("button",{name:"Back to Intake"}).click();
    const search = register.getByRole("searchbox");
    await search.fill("Saved handoff 9");
    await waiting(register,"Loading handoffs");
    await expect(table).toBeHidden();
    await answer("register");
    await expect(table).toContainText("Saved handoff 9");
    await expect(search).toBeFocused();
    expect(h.errors).toEqual([]);
    expect(h.writes).toEqual([]);
  });
}

test("Intake waits for a decision, enforces a decline reason and keeps closed requests separate", {tag:"@smoke"}, async ({page})=>{
  const h=await deliveryHarness(page,{live:true});
  let current=sampleIntakeRequest({can_withdraw:false});
  const commands=[];
  await page.route("**/api/delivery/intake/requests**",async route=>{
    const req=route.request();
    if(req.method()==="POST"){
      const command=req.postDataJSON();
      commands.push(command);
      current={...current,status:"declined",reason:command.reason,reviewer:"operator:review",decided_at:new Date().toISOString()};
      return route.fulfill({json:current});
    }
    const q=new URL(req.url()).searchParams;
    const view=q.get("view");
    const counts={[current.status]:1};
    if(view==="counts")return route.fulfill({json:{view,counts}});
    const rows=(view==="pending")===(current.status==="pending")?[current]:[];
    return route.fulfill({json:{view,q:"",limit:25,offset:0,total:rows.length,counts,rows}});
  });
  await h.section("intake");
  const table=h.workspace.getByRole("table",{name:"Delivery requests",exact:true});
  const review=page.getByRole("dialog",{name:"Review handoff",exact:true});
  await table.getByText("Review",{exact:true}).click();
  await expect(review.getByText("Withdraw",{exact:true})).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(review).toBeHidden();
  await table.getByText("Review",{exact:true}).click();
  await review.getByText("Decline",{exact:true}).click();
  const confirm=review.getByRole("button",{name:"Confirm decline"});
  await expect(confirm).toBeDisabled();
  await review.locator("textarea").fill("Already covered.");
  expect(commands).toEqual([]);
  await confirm.click();
  const closed=page.getByRole("dialog",{name:"Declined",exact:true});
  await expect(closed).toContainText("Already covered.");
  await page.keyboard.press("Escape");
  await expect(h.workspace).toContainText("No handoffs are waiting");
  await h.workspace.locator("button").filter({hasText:/^Decisions$/i}).click();
  await expect(table).toContainText("Review the pilot");
  expect(commands).toEqual([{id:current.id,action:"decline",reason:"Already covered."}]);
  expect(h.writes).toEqual([]);
});

test("Intake hides unconfirmed targets and allows only resuming the original acceptance", {tag:"@smoke"}, async ({page})=>{
  const h=await deliveryHarness(page,{live:true});
  const row=sampleIntakeRequest({kind:"prototype",source_id:"pilot",can_withdraw:false});
  let current=row;
  const commands=[];
  await page.route("**/api/delivery/intake/requests**",async route=>{
    const req=route.request();
    if(req.method()==="POST"){
      commands.push(req.postDataJSON());
      current={...row,status:"applying",reviewer:"operator:review",decided_at:new Date().toISOString(),can_resume:true};
      if(commands.length===1)return route.fulfill({status:503,json:{error:"Unconfirmed"}});
      current={...current,can_resume:false,status:"accepted",receipt_ref:"test:receipt",target_ref:"openproject://work_packages/901"};
      return route.fulfill({json:current});
    }
    const q=new URL(req.url()).searchParams;
    const view=q.get("view"), counts={[current.status]:1};
    if(view==="counts")return route.fulfill({json:{view,counts}});
    const rows=current.status==="accepted"?[]:[current];
    return route.fulfill({json:{view,q:"",limit:25,offset:0,total:rows.length,counts,rows}});
  });
  await h.section("intake");
  const table=h.workspace.getByRole("table",{name:"Delivery requests",exact:true});
  await table.getByText("Review",{exact:true}).click();
  await page.getByText("Accept for Work Design",{exact:true}).click();
  await expect(page.getByText("Open Work Design",{exact:true})).toHaveCount(0);
  await page.getByRole("button",{name:"Reload Intake"}).click();
  await table.getByText("Check",{exact:true}).click();
  const dialog=page.getByRole("dialog",{name:"Finish acceptance"});
  await expect(dialog.getByText("Decline",{exact:true})).toHaveCount(0);
  await dialog.getByText("Resume acceptance",{exact:true}).click();
  const done=page.getByRole("dialog",{name:"Accepted",exact:true});
  await expect(done).toContainText("Epic #901");
  await expect(done.getByText("Open Work Design",{exact:true})).toBeEnabled();
  expect(commands).toEqual([1,2].map(()=>({id:row.id,action:"accept"})));
  expect(h.writes).toEqual([]);
});
