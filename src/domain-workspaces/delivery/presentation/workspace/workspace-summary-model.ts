import type {
  DeliveryPackagePosture,
  DeliveryPackageSummary,
  DeliveryReadModel,
  DeliveryTone,
} from "../../read-model/index.ts";
import { datedIterationIndex, recordedPlanningIteration } from "../../work-model/catalog/planning-calendar.ts";
import {
  getDeliveryIntakeSourceCount,
  getDeliveryEffectivePackagePosture,
  getDeliveryPackagesByWorkflowPhase,
  getExecutionBoardPackages,
} from "../../read-model/index.ts";

import type { DeliveryWorkspaceSurfaceId } from "./workspace-types.ts";
import { deliveryOverviewStats, deliverySurfaceItemCount } from "./workspace-count-model.ts";

export type DeliveryWorkspaceSummaryCard = {
  id: string;
  label: string;
  tone: DeliveryTone;
  value: string;
  detail?: string;
};

export type DeliveryWorkspaceSummaryDescription = {
  description: string;
  kicker: string;
};

export function deliveryWorkspaceSummaryTitle(
  surfaceId: DeliveryWorkspaceSurfaceId,
) {
  switch (surfaceId) {
    case "execution-board":
      return "Board State";
    case "pi-planning":
      return "PI Planning";
    case "intake":
      return "Intake overview";
    case "catalog":
      return "Delivery Catalog";
    case "refinement":
      return "Refinement State";
    case "work-design":
      return "Work Design State";
    case "home":
    default:
      return "Delivery overview";
  }
}

export function deliveryWorkspaceSummaryDescription(
  surfaceId: DeliveryWorkspaceSurfaceId,
): DeliveryWorkspaceSummaryDescription | null {
  if (surfaceId !== "catalog") {
    return null;
  }

  return {
    description:
      "Manage the shared planning periods, teams, classifications and repository choices used by Delivery. Review usage before changing or retiring a value.",
    kicker: "Delivery Catalog",
  };
}

export function deliveryWorkspaceSummaryStats({
  activeSurfaceId,
  executionCount,
  model,
  planningIncrement,
  currentInventoryAvailable = true,
  activeCounts,
  handoffCounts,
  currentIntakeReceipts,
  currentIntakeIssues,
}: {
  activeSurfaceId: DeliveryWorkspaceSurfaceId;
  executionCount: number;
  model: DeliveryReadModel;
  planningIncrement?: string;
  currentInventoryAvailable?: boolean;
  activeCounts?: Record<string, number>;
  handoffCounts?: { consumed: number; unverified: number };
  currentIntakeReceipts?: number | null;
  currentIntakeIssues?: number | null;
}): DeliveryWorkspaceSummaryCard[] {
  const live = model.source_truth === "OpenProject-backed OOS";
  if (model.history_scope === "history" && !["catalog", "intake"].includes(activeSurfaceId)) {
    return deliveryOverviewStats(model, executionCount);
  }
  switch (activeSurfaceId) {
    case "intake":
      if (live) return [
        { id: "receipts", label: "Recorded", tone: "ok", value: String(handoffCounts?.consumed ?? "—"),
          detail: "Handoffs with a verified receipt matching this search, origin and repository filters." },
        { id: "unverified", label: "Unverified", tone: handoffCounts?.unverified ? "warn" : "muted",
          value: String(handoffCounts?.unverified ?? "—"), detail: "Handoffs without a verified receipt matching this search, origin and repository filters." },
      ];
      return intakeWorkspaceSummaryStats(model);
    case "work-design":
      return liveStageSummary(workflowWorkspaceSummaryStats("work_design", model), live, currentInventoryAvailable);
    case "refinement":
      return liveStageSummary(refinementWorkspaceSummaryStats(model), live, currentInventoryAvailable);
    case "execution-board":
      return liveStageSummary(executionWorkspaceSummaryStats(model), live, currentInventoryAvailable);
    case "catalog":
      return catalogWorkspaceSummaryStats();
    case "pi-planning": {
      const plan = planningIncrement ? model.preview_pi_plans?.[planningIncrement] : undefined;
      const calendar = datedIterationIndex(model.catalog.values);
      const hasDates = [...calendar.values()].some(entry => entry.pi === planningIncrement);
      const label = hasDates ? "Scheduled" : "Recorded assignments";
      const isDated = (iteration: string | null | undefined) => calendar.get(iteration ?? "")?.pi === planningIncrement;
      if (model.source_truth !== "mock") {
        const nodes = [...model.art_tree.roots];
        for (const node of nodes) nodes.push(...node.children);
        const inPI = nodes.filter(node => node.planning?.targetPI === planningIncrement && !["retired", "parked"].includes(node.backend_status));
        const canCount = model.catalog.projection_status === "fresh" && Boolean(planningIncrement);
        return [
          { id: "scheduled", label, value: canCount ? String(inPI.filter(node =>
            ["Feature", "User story", "Defect", "Task"].includes(node.component_type) &&
              (hasDates ? isDated(node.planning?.iteration) : recordedPlanningIteration(node.planning?.iteration))).length) : "—", tone: hasDates ? "ok" : "muted" },
          { id: "objectives", label: "PI objectives", value: canCount ? String(inPI.filter(node => node.component_type === "PI Objective").length) : "—", tone: "muted" },
        ];
      }
      return [
        { id: "scheduled", label, value: String(Object.values(plan?.assignments ?? {})
          .filter(item => !hasDates || isDated(item.iteration)).length), tone: hasDates ? "ok" : "muted" },
        { id: "objectives", label: "PI objectives", value: String(Object.keys(plan?.objectives ?? {}).length), tone: "muted" },
      ];
    }
    case "home":
    default:
      return deliveryAreaCounts(model,executionCount,currentInventoryAvailable);
  }
}

// The navigation and top strip describe the same areas, independently of the
// selected priority, full history and completed-handoff register.
export function deliveryAreaCounts(model:DeliveryReadModel,executionCount:number,available:boolean):DeliveryWorkspaceSummaryCard[] {
  return (["intake","work-design","refinement","pi-planning","execution-board"] as const).map((surfaceId,index)=>{
    const count=deliverySurfaceItemCount({model,executionCount,surfaceId});
    return {id:surfaceId,label:["Intake","Work Design","Refinement","PI Planning","Execution"][index],
      value:available?String(count):"—",
      tone: !available||!count||surfaceId==="intake"?"muted":surfaceId==="refinement"?"warn":"info"};
  });
}

function liveStageSummary(metrics: DeliveryWorkspaceSummaryCard[], live: boolean, available: boolean) {
  if (!live) return metrics;
  return metrics.map(metric => {
    if (["done", "linked", "retired"].includes(metric.id)) return {
      ...metric, value: "—", tone: "muted" as const,
      detail: "The owner has no verified total for this workflow. Open a package to check its original record.",
    };
    return available ? metric : { ...metric, value: "—" };
  });
}

function intakeWorkspaceSummaryStats(
  model: DeliveryReadModel,
): DeliveryWorkspaceSummaryCard[] {
  const coverage=model.evidence_coverage?.intake;
  if(model.history_scope==="history"&&coverage&&(coverage.state==="unavailable"||coverage.complete===false)){
    return ["accepted","failed","sources","consumed"].map(id=>({id,label:id[0].toUpperCase()+id.slice(1),tone:"muted",value:"—"}));
  }
  const acceptedCount = getDeliveryIntakeSourceCount("needs_consume", model);
  const failedCount = getDeliveryIntakeSourceCount("consume_failed", model);
  const consumedCount = getDeliveryIntakeSourceCount("consumed", model);
  const sourceCount = model.intake_sources.length;

  return [
    {
      id: "accepted",
      label: "Accepted",
      tone: acceptedCount > 0 ? "warn" : "muted",
      value: String(acceptedCount),
    },
    {
      id: "failed",
      label: "Failed",
      tone: failedCount > 0 ? "danger" : "muted",
      value: String(failedCount),
    },
    {
      id: "sources",
      label: "Sources",
      tone: sourceCount > 0 ? "info" : "muted",
      value: String(sourceCount),
    },
    {
      id: "consumed",
      label: "Consumed",
      tone: consumedCount > 0 ? "ok" : "muted",
      value: String(consumedCount),
    },
  ];
}

function workflowWorkspaceSummaryStats(
  workflowPhase: "work_design",
  model: DeliveryReadModel,
): DeliveryWorkspaceSummaryCard[] {
  const packages = getDeliveryPackagesByWorkflowPhase(workflowPhase, model);
  const readyCount = countPackagesByEffectivePosture(packages, "Ready");
  const linkedCount = packages.filter(
    (deliveryPackage) =>
      deliveryPackage.backend_status === "done" &&
      deliveryPackage.package_posture === "Done" &&
      deliveryPackage.work_design_context_session?.decision === "attach",
  ).length;
  const doneCount = packages.filter(
    (deliveryPackage) =>
      effectivePackagePosture(deliveryPackage) === "Done" &&
      deliveryPackage.work_design_context_session?.decision !== "attach",
  ).length;
  const blockedCount = countPackagesByEffectivePosture(packages, "Blocked");
  const retiredCount = countPackagesByEffectivePosture(packages, "Retired");

  return [
    {
      id: "ready",
      label: "Ready",
      tone: readyCount > 0 ? "info" : "muted",
      value: String(readyCount),
    },
    {
      id: "done",
      label: "Done",
      tone: doneCount > 0 ? "ok" : "muted",
      value: String(doneCount),
    },
    {
      id: "linked",
      label: "Linked",
      tone: "muted",
      value: String(linkedCount),
    },
    {
      id: "blocked",
      label: "Blocked",
      tone: blockedCount > 0 ? "danger" : "muted",
      value: String(blockedCount),
    },
    {
      id: "retired",
      label: "Retired",
      tone: retiredCount > 0 ? "muted" : "muted",
      value: String(retiredCount),
    },
  ];
}

function refinementWorkspaceSummaryStats(
  model: DeliveryReadModel,
): DeliveryWorkspaceSummaryCard[] {
  const packages = getDeliveryPackagesByWorkflowPhase("refinement", model);
  const doneCount = countPackagesByEffectivePosture(packages, "Done");
  const readyCount = countPackagesByEffectivePosture(packages, "Ready");
  const blockedCount = countPackagesByEffectivePosture(packages, "Blocked");
  const deferredCount = countPackagesByEffectivePosture(packages, "Deferred");
  const retiredCount = countPackagesByEffectivePosture(packages, "Retired");

  const stats: DeliveryWorkspaceSummaryCard[] = [
    {
      id: "ready",
      label: "Ready",
      tone: readyCount > 0 ? "warn" : "muted",
      value: String(readyCount),
    },
    {
      id: "done",
      label: "Done",
      tone: doneCount > 0 ? "ok" : "muted",
      value: String(doneCount),
    },
    {
      id: "blocked",
      label: "Blocked",
      tone: blockedCount > 0 ? "danger" : "muted",
      value: String(blockedCount),
    },
  ];

  if (deferredCount > 0) {
    stats.push({
      id: "deferred",
      label: "Deferred",
      tone: "muted",
      value: String(deferredCount),
    });
  }

  if (retiredCount > 0) {
    stats.push({
      id: "retired",
      label: "Retired",
      tone: "muted",
      value: String(retiredCount),
    });
  }

  return stats;
}

function executionWorkspaceSummaryStats(
  model: DeliveryReadModel,
): DeliveryWorkspaceSummaryCard[] {
  const packages = getExecutionBoardPackages(model);
  const readyCount = countPackagesByEffectivePosture(packages, "Ready");
  const inProgressCount = countPackagesByEffectivePosture(
    packages,
    "In Progress",
  );
  const blockedCount = countPackagesByEffectivePosture(packages, "Blocked");
  const closeoutCount = countPackagesByEffectivePosture(
    packages,
    "Closeout Pending",
  );
  const doneCount = countPackagesByEffectivePosture(packages, "Done");

  return [
    {
      id: "ready",
      label: "Ready",
      tone: readyCount > 0 ? "info" : "muted",
      value: String(readyCount),
    },
    {
      id: "in-progress",
      label: "In Progress",
      tone: inProgressCount > 0 ? "ok" : "muted",
      value: String(inProgressCount),
    },
    {
      id: "blocked",
      label: "Blocked",
      tone: blockedCount > 0 ? "danger" : "muted",
      value: String(blockedCount),
    },
    {
      id: "closeout",
      label: "Closeout",
      tone: closeoutCount > 0 ? "warn" : "muted",
      value: String(closeoutCount),
    },
    {
      id: "done",
      label: "Done",
      tone: doneCount > 0 ? "ok" : "muted",
      value: String(doneCount),
    },
  ];
}

function catalogWorkspaceSummaryStats(): DeliveryWorkspaceSummaryCard[] {
  return [];
}

function countPackagesByEffectivePosture(
  packages: DeliveryPackageSummary[],
  posture: DeliveryPackagePosture,
) {
  return packages.filter(
    (deliveryPackage) => effectivePackagePosture(deliveryPackage) === posture,
  ).length;
}

function effectivePackagePosture(
  deliveryPackage: DeliveryPackageSummary,
): DeliveryPackagePosture {
  return getDeliveryEffectivePackagePosture(deliveryPackage);
}
