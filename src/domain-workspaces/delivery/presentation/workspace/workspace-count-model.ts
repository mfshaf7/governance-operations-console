import type {
  DeliveryPackageSummary,
  DeliveryReadModel,
  DeliveryTone,
} from "../../read-model/index.ts";
import {
  getDeliveryEffectivePackagePosture,
  getDeliveryWorkflowPhaseCount,
} from "../../read-model/index.ts";

import type { DeliveryWorkspaceSurfaceId } from "./workspace-types.ts";

export function getOpenIntakeSourceCount(model: DeliveryReadModel) {
  return model.intake_sources.filter(
    (source) => source.intake_status !== "consumed",
  ).length;
}

export function deliverySurfaceItemCount({
  executionCount,
  model,
  surfaceId,
}: {
  executionCount: number;
  model: DeliveryReadModel;
  surfaceId: DeliveryWorkspaceSurfaceId;
}) {
  switch (surfaceId) {
    case "home":
      if (model.history_scope === "history") return model.packages.length;
      return (
        getOpenIntakeSourceCount(model) +
        getDeliveryWorkflowPhaseCount("work_design", model) +
        getDeliveryWorkflowPhaseCount("refinement", model) +
        executionCount
      );
    case "execution-board":
      return executionCount;
    case "intake":
      if (model.source_truth !== "mock" && model.history_scope !== "history") {
        const total = model.handoff_total;
        return typeof total === "number" && Number.isSafeInteger(total) && total >= 0 ? total : "—";
      }
      if(model.history_scope==="history"&&model.evidence_coverage?.intake.state==="unavailable")return "—";
      if(model.history_scope==="history"&&model.evidence_coverage?.intake.complete===false)return "—";
      return model.history_scope === "history" ? model.intake_sources.length : getOpenIntakeSourceCount(model);
    case "work-design":
      return getDeliveryWorkflowPhaseCount("work_design", model);
    case "refinement":
      return getDeliveryWorkflowPhaseCount("refinement", model);
    case "catalog":
      return 0;
    case "pi-planning":
      return model.source_truth === "mock" ? Object.keys(model.preview_pi_plans ?? {}).length :
        model.packages.filter(item => !["done", "retired", "parked"].includes(item.backend_status) &&
          Boolean(item.execution_navigation?.planning_prepared_work_item_ids?.length)).length;
  }
}

export function deliveryOverviewStats(
  model: DeliveryReadModel,
  executionCount: number,
): Array<{ id: string; label: string; tone: DeliveryTone; value: string }> {
  if(model.history_scope === "history")return [
    {id:"packages",label:"Retained packages",tone:"info",value:String(model.packages.length)},
    {id:"intake",label:"Consumed sources",tone:"info",value:model.evidence_coverage?.intake.state==="unavailable"?"—":model.evidence_coverage?.intake.complete===false?"—":String(model.intake_sources.filter(s=>s.intake_status==="consumed").length)},
    {id:"done",label:"Completed packages",tone:"ok",value:String(model.packages.filter(p=>p.backend_status==="done").length)},
    {id:"inactive",label:"Inactive packages",tone:"muted",value:String(model.packages.filter(p=>["parked","retired"].includes(p.backend_status)).length)},
    {id:"issues",label:"Intake evidence issues",tone:model.evidence_coverage?.intake.state==="current"?"muted":"warn",value:model.evidence_coverage?.intake.complete===false?"—":model.evidence_coverage?.intake.state==="unavailable"?"—":String(model.evidence_coverage?.intake.issue_count??0)},
  ];
  const blockedSignalCount = getDeliveryBlockedSignalCount(model);

  return [
    {
      id: "intake",
      label: "Intake",
      tone: getOpenIntakeSourceCount(model) > 0 ? "warn" : "muted",
      value: String(getOpenIntakeSourceCount(model)),
    },
    {
      id: "design",
      label: "Design",
      tone:
        getDeliveryWorkflowPhaseCount("work_design", model) > 0
          ? "info"
          : "muted",
      value: String(getDeliveryWorkflowPhaseCount("work_design", model)),
    },
    {
      id: "refinement",
      label: "Refinement",
      tone:
        getDeliveryWorkflowPhaseCount("refinement", model) > 0
          ? "warn"
          : "muted",
      value: String(getDeliveryWorkflowPhaseCount("refinement", model)),
    },
    {
      id: "execution",
      label: "Execution",
      tone: executionCount > 0 ? "info" : "muted",
      value: String(executionCount),
    },
    {
      id: "blocked",
      label: "Blocked",
      tone: blockedSignalCount > 0 ? "danger" : "muted",
      value: String(blockedSignalCount),
    },
  ];
}

function getDeliveryBlockedSignalCount(model: DeliveryReadModel) {
  const failedIntakeSourceRefs = new Set(
    model.intake_sources
      .filter((source) => source.intake_status === "consume_failed")
      .map((source) => source.source_ref),
  );
  const blockedPackageCount = model.packages.filter((deliveryPackage) => {
    if (effectivePackagePosture(deliveryPackage) !== "Blocked") {
      return false;
    }

    if (deliveryPackage.workflow_phase !== "intake") {
      return true;
    }

    const sourceSourceRef = intakeSourceRefForPackage(deliveryPackage);

    return !sourceSourceRef || !failedIntakeSourceRefs.has(sourceSourceRef);
  }).length;

  return failedIntakeSourceRefs.size + blockedPackageCount;
}

function effectivePackagePosture(deliveryPackage: DeliveryPackageSummary) {
  return getDeliveryEffectivePackagePosture(deliveryPackage);
}

function intakeSourceRefForPackage(deliveryPackage: DeliveryPackageSummary) {
  return deliveryPackage.source_ref.replace(/^Proposal\s+/, "");
}
