import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { executionInspectionPackage } from "../../src/domain-workspaces/delivery/presentation/surfaces/execution-board/work-session/execution-work-session-target.ts";
import { getExecutionBoardPackages, getExecutionBoardSelectedPackage } from "../../src/domain-workspaces/delivery/read-model/selectors/workflow-package-selectors.ts";
import { deliveryWorkspaceStatusItems } from "../../src/domain-workspaces/delivery/presentation/workspace/workspace-status-model.ts";
import { getDeliveryAttentionItems } from "../../src/domain-workspaces/delivery/read-model/selectors/delivery-attention-selector.ts";
import { workDesignHandoffApplication } from "../../src/domain-workspaces/delivery/presentation/workflows/shared/package-actions/package-work-design-receipt-model.ts";

function inventory() {
  return {
    source_truth: "OpenProject-backed OOS", generated_at: "2026-10-23T01:00:00.000Z",
    projection_state: { status: "fresh", source_revision: "source-1", checked_at: "2026-10-23T01:00:00.000Z", detail: "Canonical ART inventory; workflow authority remains scoped." },
    packages: [
      { delivery_package_id: "delivery-package:908", legacy_epic_id: 908, tree_root_id: "work-item-908", workflow_phase: "refinement", available_actions: [] },
      { delivery_package_id: "delivery-package:910", legacy_epic_id: 910, tree_root_id: "work-item-910", workflow_phase: "execution", available_actions: [] },
    ],
    art_tree: { roots: [
      { id: "work-item-908", legacy_work_package_id: 908, children: [{ id: "work-item-909", legacy_work_package_id: 909, children: [] }] },
      { id: "work-item-910", legacy_work_package_id: 910, children: [] },
    ] },
  };
}
function application(id = "application:one") {
  return {
    application_id: id, applied_at: "2026-10-23T00:36:10.987Z",
    target: { delivery_ref: "openproject://work_packages/908", readback_complete: true, created_refs: ["openproject://work_packages/909"], updated_refs: [], reused_refs: [] },
    receipt: { ref: `openproject://work_packages/908/activities/${id.endsWith("one") ? 42 : 43}`, digest: "sha256:" + "a".repeat(64) },
  };
}

test("direct canonical inspection reaches planning root and child without inventing work eligibility", () => {
  const model = inventory(), before = JSON.stringify(model);
  assert.deepEqual(getExecutionBoardPackages(model).map((item) => item.legacy_epic_id), [910]);
  for (const id of [908, 909]) {
    const selected = executionInspectionPackage(id, model);
    assert.equal(selected.legacy_epic_id, 908);
    assert.equal(selected.workflow_phase, "refinement");
    assert.deepEqual(selected.available_actions, []);
    const rendered = getExecutionBoardSelectedPackage(selected.delivery_package_id, model);
    assert.equal(rendered, selected, "the actual board selection must retain the resolved planning root");
    assert.equal(rendered.workflow_phase, "refinement");
    assert.deepEqual(rendered.available_actions, [], "inspection cannot invent execution actions");
    assert.deepEqual(getExecutionBoardPackages(model).map(item => item.legacy_epic_id), [910], "inspection does not change current execution membership");
  }
  assert.equal(JSON.stringify(model), before);
});

test("planning inspection works with an empty execution register and clears absent selections", () => {
  const model = inventory();
  model.packages = model.packages.slice(0, 1);
  model.art_tree.roots = model.art_tree.roots.slice(0, 1);
  assert.deepEqual(getExecutionBoardPackages(model), []);
  const target = executionInspectionPackage(909, model);
  assert.equal(getExecutionBoardSelectedPackage(target.delivery_package_id, model), target);
  assert.equal(getExecutionBoardSelectedPackage("delivery-package:missing", model), null);
  assert.equal(getExecutionBoardSelectedPackage("", model), null);
  assert.equal(getExecutionBoardSelectedPackage("missing", inventory()).legacy_epic_id, 910);
});

test("unknown, ambiguous and disconnected inspection cannot select a guessed initiative", () => {
  assert.throws(() => executionInspectionPackage(999, inventory()), /could not be matched to one package/);
  const duplicate = inventory();
  duplicate.art_tree.roots[1].children = [duplicate.art_tree.roots[0].children[0]];
  assert.throws(() => executionInspectionPackage(909, duplicate), /could not be matched to one package/);
  assert.throws(() => executionInspectionPackage(908, { ...inventory(), source_truth: "mock" }), /Reload the current Delivery work/);
});

test("Delivery workspace status reports each independent read and action checks once", () => {
  const model = inventory();
  const counts = { status: "current", snapshot: { observedAt: model.generated_at, status: "current" } };
  const signals = deliveryWorkspaceStatusItems(model, counts, true, false);
  assert.deepEqual(signals.map(signal => signal.id), ["backend", "projection", "write-path"]);
  assert.equal(signals.find(signal => signal.id === "write-path").stateLabel, "Per action");
  assert.match(signals.find(signal => signal.id === "write-path").detail, /permission and the current record/);
  model.projection_state.status = "stale";
  const stale = deliveryWorkspaceStatusItems(model, counts, true, false);
  assert.equal(stale.find(signal => signal.id === "backend").stateLabel, "Current");
  assert.equal(stale.find(signal => signal.id === "projection").stateLabel, "Last verified");
  assert.equal(stale.find(signal => signal.id === "write-path").stateLabel, "Per action");
  const denied = deliveryWorkspaceStatusItems(model, counts, false, false, "denied");
  assert.equal(denied.find(signal => signal.id === "projection").stateLabel, "Access denied");
});

test("disconnected status stays explicitly local despite fresh fixture data", () => {
  const signals = deliveryWorkspaceStatusItems({ ...inventory(), source_truth: "mock" },
    { status: "loading", snapshot: null }, true, false);
  assert.ok(signals.every(signal => signal.stateLabel === "Preview"));
  assert.equal(signals.find(signal => signal.id === "write-path").tone, "info");
});

test("cold handoff resolves exact durable application without any local brief or snapshot", () => {
  const first = application();
  const projection = { latest_application: first, history: [first] };
  assert.equal(workDesignHandoffApplication(projection, first.target.delivery_ref, first.application_id), first);
  assert.equal(workDesignHandoffApplication(projection, first.target.delivery_ref, first.receipt.ref), first);
  assert.equal(workDesignHandoffApplication(projection, first.target.delivery_ref), first);
  assert.equal(first.applied_at, "2026-10-23T00:36:10.987Z");
});

test("a later application cannot replace the older handoff receipt binding", () => {
  const first = application(), latest = application("application:two");
  const projection = { latest_application: latest, history: [latest, first] };
  assert.equal(workDesignHandoffApplication(projection, first.target.delivery_ref, first.application_id).receipt.ref, first.receipt.ref);
  assert.throws(() => workDesignHandoffApplication(projection, first.target.delivery_ref, "application:missing"), /does not contain/);
});

test("missing and wrong-target canonical evidence never becomes a local handoff success", () => {
  const first = application();
  assert.throws(() => workDesignHandoffApplication({ latest_application: null, history: [] }, first.target.delivery_ref), /does not contain/);
  assert.throws(() => workDesignHandoffApplication({ latest_application: first, history: [first] }, "openproject://work_packages/999", first.application_id), /does not contain/);
});

test("actual UI entry, native editor refresh and evidence handoff are composed together", () => {
  const root = new URL("../../src/domain-workspaces/delivery/", import.meta.url);
  const read = (path) => readFileSync(new URL(path, root), "utf8");
  const board = read("presentation/surfaces/execution-board/execution-board-surface.tsx");
  assert.match(board, /const itemId = parseExecutionWorkItemReference\(artReference\)/);
  assert.match(board, /fetch\(`\/api\/delivery\/workspace\?view=execution-item&item=\$\{itemId\}`/);
  assert.match(board, /packageId = body.projection.delivery_id/);
  assert.match(board, /executionInspectionPackage\(itemId, model\).delivery_package_id/);
  assert.match(board, /navigateBoard\(\{ packageId, view: "art-tree"/);
  assert.match(board, /getExecutionBoardSelectedPackage\(selectedPackageId, model\)/);
  assert.match(board, /deliveryControlBoardTreeByPackageId\(\{ model, packages: model.packages \}\)/);
  assert.match(board, /const canonicalSnapshot = await deliveryChangeRuntime.refresh\(\)/);
  assert.match(board, /canonicalSnapshot.projection.package.execution_tree/);
  assert.match(board, /await deliveryChangeRuntime.apply\(/);
  assert.match(board, /Inspect/);
  assert.match(board, /title="Find Work Tree"/);
  assert.match(board, /label="Work item number"/);
  assert.match(board, /setFindStructureOpen\(false\)/);
  const router = read("presentation/workflows/refinement/session/refinement-step-router.tsx");
  assert.match(router, /sourceWorkDesignPackage \?\? deliveryPackage/);
  assert.match(router, /handoffReceiptId=\{packet.handoff.source_work_design_receipt_id\}/);
  const dialog = read("presentation/workflows/shared/package-actions/package-work-design-receipt-dialog.tsx");
  assert.match(dialog, /runtime.mode === "live" && runtime.projectionStatus === "current"/);
  assert.match(dialog, /workDesignHandoffApplication\(runtime.projection, deliveryPackage.source_ref, handoffReceiptId\)/);
  assert.match(dialog, /does not prove snapshot upload/);
  assert.doesNotMatch(dialog, /createLocal|runApply|\.apply\(|finalizeContextBrief/);
  const wrapper = read("presentation/workflows/shared/package-actions/package-handoff-evidence.tsx");
  assert.match(wrapper, /runtime.projection.mode === "invalid"/);
  assert.match(wrapper, /runtime.status !== "current"/);
});

test("Home shows independent Refinement and PI Planning actions for a mixed Epic", () => {
  const model = inventory();
  model.intake_sources = [];
  const epic = model.packages[1];
  Object.assign(epic, {
    backend_status: "new", display_name: "Mixed Epic", target_pi: "PI-2026-04",
    package_posture: "In Progress", summary: "Work can continue",
    execution_navigation: {
      refinement_governance_pending: false,
      refinement_work_item_ids: [911],
      planning_prepared_work_item_ids: [912, 913],
      blocking_scope: "none", actionable_blocker_ids: [],
    },
  });
  const actions = () => getDeliveryAttentionItems(model).filter(item => item.target.packageId === epic.delivery_package_id);
  assert.deepEqual(actions().map(item => [item.category, item.displayRef, item.target.surfaceId]), [
    ["ready", "Epic #910", "refinement"], ["planning", "Epic #910", "pi-planning"],
  ]);
  assert.match(actions()[1].detail, /2 work items ready/);
  epic.execution_navigation.planning_prepared_work_item_ids = [];
  assert.deepEqual(actions().map(item => item.category), ["ready"]);
  epic.backend_status = "parked";
  assert.deepEqual(actions(), []);
});
