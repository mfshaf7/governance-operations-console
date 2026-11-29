import { test, expect } from "../support/filled-surface-layout.mjs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { projectCanonicalDeliveryOverview } = require("../../src/domain-workspaces/delivery/live-runtime/delivery-overview-live-projection.ts");
const base = process.env.CONSOLE_TEST_BASE_URL ?? "http://127.0.0.1:3320";
const pi = "PI-2026-04";
const iteration = `${pi} / Iteration 1`;

test.setTimeout(120000);
test.use({ viewport: { width: 1580, height: 960 }, actionTimeout: 15000 });

for (const epicCount of [1, 2]) test(`Apply PI Plan with ${epicCount} Epic(s) follows the original result across reload`, async ({ page }) => {
  const state = { done: new Set(), confirm: false, writes: [], reads: [], results: new Map() };
  const epicIds = epicCount === 2 ? [1, 11] : [1];
  const sourceRevision = epicId => `delivery-package:sha256:${(state.done.has(epicId) ? "b" : "a").repeat(64)}`;
  const item = (id, type, subject, extra = {}) => ({
    id, type, subject, status: "new", record_ref: `openproject://work_packages/${id}`,
    owner_repo: "governance-operations-console", target_pi: pi, iteration: null,
    description: "Review the existing planning decision.", children: [],
    architecture_anchor_ref: null, required_upstream_ref: null, ...extra,
  });
  const taskName = epicId => epicId === 1 ? "Verify schedule" : "Verify the other schedule";
  const additionalObjective = "Qualify the saved-project runtime with the recorded source revision and preserve the existing workspace";
  const tree = epicId => item(epicId, "Epic", `PI outcome browser check ${epicId}`, { children: [
    item(epicId + 1, "Milestone", taskName(epicId), { iteration: state.done.has(epicId) ? iteration : null }),
    item(epicId + 2, "PI Objective", "Keep a verified plan", { pi_objective_type: "Committed", planned_business_value: 2 }),
    ...(epicCount === 2 && epicId === 1 ? [
      item(epicId + 3, "PI Objective", additionalObjective, { pi_objective_type: "Stretch", planned_business_value: 1 }),
    ] : []),
  ] });
  const catalog = { projection_status: "fresh", items: [], values: [
    { catalog_item_id: "catalog-target-pi", value_key: pi, label: pi, lifecycle_state: "active" },
    { catalog_item_id: "catalog-pi-planning-date", value_key: "2026-11-23/2026-12-20",
      parent_catalog_item_id: "catalog-target-pi", parent_catalog_value_key: pi, lifecycle_state: "read_only" },
    { catalog_item_id: "catalog-iteration", value_key: iteration, label: "Iteration 1", lifecycle_state: "active",
      parent_catalog_value_key: pi, iteration_window: { sequence: 1, start_date: "2026-11-23", end_date: "2026-12-06" } },
    { catalog_item_id: "catalog-iteration", value_key: `${pi} / Iteration 2`, label: "Iteration 2", lifecycle_state: "active",
      parent_catalog_value_key: pi, iteration_window: { sequence: 2, start_date: "2026-12-07", end_date: "2026-12-20" } },
  ] };
  function model() {
    const roots = epicIds.map(tree);
    return { ...projectCanonicalDeliveryOverview({
      schema_version: 1, workflow_id: "delivery-console-overview", project: { identifier: "workspace-delivery-art" },
      roots, deferred_history_refs: [], mutation_authority: "none",
      operational_initiatives: roots.map(epic => ({ epic, execution_tree: epic, summary: { open_descendant_count: 2 },
        execution_navigation: { authority: "operator-orchestration-service", eligibility: "check-selected-work-item",
          native_status: "new", workflow_phase: "execution", package_posture: "New", closeout_pending: false,
          active_work_item_ids: [], prepared_work_item_ids: [epic.id + 1], blocked_work_item_ids: [], refinement_work_item_ids: [] },
      })),
    }, "pi-outcome-browser-check", new Date().toISOString()), catalog };
  }
  const snapshot = projection => ({ mode: "live", status: "current", error: null, observedAt: new Date().toISOString(), projection });

  // Browser proof controls reply loss and clock timing. Native owner readback
  // is qualified separately against the disposable Dev Integration instance.
  await page.route("**/api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/console/capabilities") return route.fulfill({ json: {
      artifactType:"console-runtime-capability-projection", schemaVersion:1, mode:"live", capabilities:[],
    } });
    if (path === "/api/delivery/workspace") return route.fulfill({ json: { mode:"live", projection:model() } });
    const epicId = Number(path.match(/\/delivery-(\d+)\/change-control/)?.[1]);
    const deliveryId = `delivery-${epicId}`;
    const recordRef = `openproject://work_packages/${epicId}`;
    if (path.endsWith("/change-control")) return route.fulfill({ json:snapshot({
      schema_version:1, delivery_id:deliveryId, record_ref:recordRef, source_revision:sourceRevision(epicId),
      projection_state:"current", projected_at:new Date().toISOString(), last_event_ref:null,
      package:{ execution_tree:tree(epicId), dependency_relations:[] },
    }) });
    if (path.endsWith("/change-control/commands")) {
      const body = request.postDataJSON();
      expect(body.operation.type).toBe("apply_pi_plan");
      expect(body.operation.payload.assignments.map(entry => entry.work_item_id)).toEqual([`work-item-${epicId + 1}`]);
      state.writes.push({ epicId, commandId: body.commandId });
      const before = sourceRevision(epicId);
      state.done.add(epicId);
      const after = sourceRevision(epicId);
      const receipt = { ref:`oos://delivery-change-receipts/${body.commandId}`, digest:`sha256:${"a".repeat(64)}` };
      const next_action = { authority:"operator-orchestration-service", code:"refresh_delivery_package", label:"Review current work" };
      const result = {
        schema_version:1, command_id:body.commandId, status:"applied", replayed:false,
        before:{ record_ref:recordRef, source_revision:before }, after:{ record_ref:recordRef, source_revision:after },
        receipt, next_action, event:{
          schema_version:1, event_id:`delivery-change-event:${body.commandId}:result`, command_id:body.commandId,
          command_digest:`sha256:${"b".repeat(64)}`, delivery_id:deliveryId, operator_id:"operator:test",
          operation_type:"apply_pi_plan", status:"applied", occurred_at:new Date().toISOString(),
          source_revision_before:before, source_revision_after:after, receipt, next_action, effect:{},
          rollback:{ mode:"compensating_command_required", reason:"Review a separate operation." },
        },
      };
      state.results.set(body.commandId, result);
      return epicId === 1
        ? route.fulfill({ status:502, json:{ error:"The original reply was lost." } })
        : route.fulfill({ json:{ mode:"live", status:"current", observedAt:new Date().toISOString(), error:null, result } });
    }
    if (path.includes("/change-control/commands/")) {
      const id = decodeURIComponent(path.split("/").at(-1));
      state.reads.push(id);
      return route.fulfill({ json:state.confirm && state.results.has(id)
        ? { state:"completed", result:state.results.get(id) }
        : { state:"pending" } });
    }
    return route.fulfill({status:503,json:{mode:"live",status:"offline",projection:null,error:"Isolated unavailable owner"}});
  });

  async function openPlanning() {
    await page.goto(base,{waitUntil:"domcontentloaded"});
    await page.waitForFunction(() => {
      const button = document.querySelector('button[title="Open DELIVERY"]');
      return button && Object.keys(button).some(key => key.startsWith("__reactProps$"));
    });
    await page.locator('button[title="Open DELIVERY"]').click();
    const workspace = page.getByRole("dialog",{name:"Delivery Workspace",exact:true});
    await workspace.locator('[data-delivery-workspace-section="pi-planning"]').click();
    return workspace;
  }

  const workspace = await openPlanning();
  const register = workspace.getByRole("table", { name: "Epics in this PI", exact: true });
  const firstEpic = register.getByRole("row").filter({ hasText: "PI outcome browser check 1", hasNotText: "check 11" });
  await expect(register.getByRole("columnheader", { name: "No.", exact: true })).toBeVisible();
  await expect(firstEpic.getByRole("cell").first()).toHaveText("01");
  if (epicCount === 2) {
    const secondEpic = register.getByRole("row").filter({ hasText: "PI outcome browser check 11" });
    await expect(secondEpic.getByRole("cell").first()).toHaveText("02");
    await expect(secondEpic.getByRole("button", { name: "View 1 objective", exact: true })).toBeVisible();
    const search = workspace.getByRole("searchbox", { name: "Find Epic" });
    await search.fill("check 11");
    await expect(firstEpic).toHaveCount(0);
    await expect(secondEpic.getByRole("cell").first()).toHaveText("01");
    await search.clear();
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect(firstEpic).toHaveCount(1);
    await expect(firstEpic).not.toContainText(additionalObjective);
    const objectiveButton = firstEpic.getByRole("button", { name: "View 2 objectives", exact: true });
    await expect(objectiveButton).toHaveText("2 objectives");
    await expect.poll(() => objectiveButton.evaluate(button => {
      const range = document.createRange();
      range.selectNodeContents(button);
      return range.getClientRects().length;
    })).toBe(1);
    await objectiveButton.press("Enter");
    const details = page.getByRole("dialog", { name: "PI objectives", exact: true });
    await expect(details).toBeVisible();
    await expect(details.getByRole("listitem")).toHaveCount(2);
    await expect(details.getByRole("listitem").filter({ hasText: "PI Objective #3" })).toContainText("Committed");
    const stretch = details.getByRole("listitem").filter({ hasText: "PI Objective #4" });
    await expect(stretch).toContainText("Stretch");
    await expect(stretch.getByText(additionalObjective, { exact: true })).toBeInViewport();
    await page.screenshot({ path: test.info().outputPath("pi-register-objectives.png") });
    await details.getByRole("button", { name: "Done", exact: true }).click();
    await expect(firstEpic).toBeVisible();
    await page.setViewportSize({ width: 1580, height: 960 });
  }
  if (epicCount === 1) {
    await workspace.getByRole("row").filter({hasText:"PI outcome browser check 1"})
      .getByRole("button",{name:"View Features",exact:true}).click();
    await workspace.getByRole("button",{name:"Add Feature",exact:true}).click();
    const addition = page.getByRole("dialog",{name:"Add Feature",exact:true});
    await expect(addition).toContainText("Needed before adding the Feature");
    for (const [name, value] of [["Feature title", "Show the calendar"], ["Feature outcome", "Readers see the schedule"],
      ["Work item title", "Display the calendar"], ["What needs to be done?", "Show the selected cycle"]]) {
      await addition.getByRole("textbox",{name,exact:true}).fill(value);
    }
    await addition.getByRole("button",{name:"Delivery target",exact:true}).click();
    await page.getByRole("option",{name:/^Iteration 2/}).click();
    await addition.getByRole("button",{name:"Work item iteration",exact:true}).click();
    await page.getByRole("option",{name:/^Iteration 1/}).click();
    await page.setViewportSize({width:1280,height:720});
    await expect(addition.getByRole("status").filter({hasText:"Reason for the later delivery target"})).toBeInViewport();
    await page.screenshot({path:test.info().outputPath("pi-feature-missing-reason.png")});
    await expect(addition.getByRole("button",{name:"Add Feature and work item",exact:true})).toBeDisabled();
    await addition.getByRole("textbox",{name:"Why is delivery scheduled later?",exact:true}).fill("Allow time for the release review.");
    await expect(addition.getByRole("button",{name:"Add Feature and work item",exact:true})).toBeEnabled();
    await addition.getByRole("button",{name:"Cancel",exact:true}).click();
    await page.setViewportSize({width:1580,height:960});
  }
  await workspace.getByRole("radio",{name:"Work items",exact:true}).click();
  for (const epicId of epicIds) {
    await workspace.getByText(taskName(epicId),{exact:true}).click();
    await workspace.getByRole("button",{name:"Move to",exact:true}).click();
    await page.getByRole("option",{name:"Iteration 1",exact:true}).click();
  }
  await workspace.getByRole("button",{name:"Review plan",exact:true}).click();
  const review = page.getByRole("dialog",{name:"Review PI Plan",exact:true});
  if (epicCount === 1) {
    await review.getByRole("button",{name:"Objective",exact:true}).click();
    await page.getByRole("option",{name:"New objective",exact:true}).click();
    await expect(review.getByText("Needed before applying",{exact:true})).toBeVisible();
    await expect(review).toContainText("Objective title · Objective type · Planned business value");
    await page.screenshot({path:test.info().outputPath("pi-review-required-inputs.png")});
    await expect(review.getByRole("textbox",{name:"Expected outcome",exact:true})).toHaveAttribute("required","");
    await expect(review.getByRole("button",{name:"Apply plan",exact:true})).toBeDisabled();
    await review.getByRole("button",{name:"Objective",exact:true}).click();
    await page.getByRole("option",{name:"Keep a verified plan",exact:true}).click();
    await expect(review.getByRole("textbox",{name:"Expected outcome",exact:true})).toHaveCount(0);
  }
  await review.getByRole("button",{name:"Apply plan",exact:true}).click();
  await expect(review.getByRole("button",{name:"Checking Result",exact:true})).toBeDisabled();

  const recovered = await openPlanning();
  await expect(recovered.getByText("Checking the original result",{exact:true})).toBeVisible();
  state.confirm = true;
  await expect(recovered).toContainText("Your submitted plan change was recorded.", { timeout:15000 });
  expect(state.writes.map(write => write.epicId)).toEqual([1]);
  expect(new Set(state.reads)).toEqual(new Set([state.writes[0].commandId]));
  if (epicCount === 2) {
    await recovered.getByRole("button",{name:"Review plan",exact:true}).click();
    await expect(review.getByText("PI outcome browser check 11",{exact:true})).toBeVisible();
    await expect(review.getByText("PI outcome browser check 1",{exact:true})).toHaveCount(0);
    await review.getByRole("button",{name:"Apply plan",exact:true}).click();
    await expect(recovered).toContainText("Saved 1 assignment");
    expect(state.writes.map(write => write.epicId)).toEqual([1, 11]);
  }
});
