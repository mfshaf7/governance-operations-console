import type { DeliveryPackageSummary } from "../../domain/delivery-package.ts";
import type { DeliveryTone } from "../../domain/delivery-common.ts";
import type { DeliveryReadModel } from "../delivery-read-model.ts";
import { deliveryPackageMatchesWorkflowPhase, deliveryRefinementPackageHasBlocker, getDeliveryEffectivePackageProjection } from "../../domain/delivery-package-posture.ts";

export type DeliveryAttentionCategory = "blocked" | "ready" | "planning" | "review";

export type DeliveryAttentionTarget = Readonly<{
  packageId?: string;
  planningIncrement?: string;
  sourceId?: string;
  surfaceId: "execution-board" | "intake" | "pi-planning" | "refinement" | "work-design";
}>;

export type DeliveryAttentionItem = Readonly<{
  actionLabel: string;
  category: DeliveryAttentionCategory;
  displayRef?: string;
  detail: string;
  label: string;
  rank: number;
  priority?: "blocked" | "due" | "ready";
  reason?: string;
  target: DeliveryAttentionTarget;
  title: string;
  tone: DeliveryTone;
}>;

export function getDeliveryAttentionItems(
  model: DeliveryReadModel,
): DeliveryAttentionItem[] {
  const items: DeliveryAttentionItem[] = [];
  const failedIntakeSourceRefs = new Set(
    model.intake_sources
      .filter((source) => source.intake_status === "consume_failed")
      .map((source) => source.source_ref),
  );

  for (const source of model.intake_sources) {
    if (source.intake_status === "consume_failed") {
      items.push({
        actionLabel: "Open Intake",
        category: "blocked",
        detail: source.gate_summary || source.summary,
        label: "Consume Failed",
        rank: 20,
        target: {
          sourceId: source.accepted_source_id,
          surfaceId: "intake",
        },
        title: source.title,
        tone: "danger",
      });
      continue;
    }

    if (source.intake_status === "needs_consume") {
      items.push({
        actionLabel: "Open Intake",
        category: "ready",
        detail: source.summary,
        label: "Accepted Source",
        rank: 30,
        target: {
          sourceId: source.accepted_source_id,
          surfaceId: "intake",
        },
        title: source.title,
        tone: "warn",
      });
    }
  }

  for (const deliveryPackage of model.packages) {
    if (["done", "retired", "parked"].includes(deliveryPackage.backend_status)) continue;
    const displayRef = deliveryPackage.legacy_epic_id > 0
      ? `Epic #${deliveryPackage.legacy_epic_id}` : undefined;
    const packageItem = deliveryAttentionItemForPackage(deliveryPackage, failedIntakeSourceRefs);
    if (packageItem) items.push({ ...packageItem, displayRef });
    const navigation = deliveryPackage.execution_navigation;
    if (deliveryPackage.workflow_phase === "execution" &&
        deliveryPackageMatchesWorkflowPhase(deliveryPackage, "refinement") &&
        !deliveryRefinementPackageHasBlocker(deliveryPackage)) {
      items.push({
        actionLabel: "Open Refinement",
        category: "ready",
        detail: navigation?.refinement_work_item_ids?.length
          ? workCount(navigation.refinement_work_item_ids.length, "still to refine")
          : "Finish the remaining refinement checks.",
        displayRef,
        label: "Refinement Ready",
        rank: 50,
        target: { packageId: deliveryPackage.delivery_package_id, surfaceId: "refinement" },
        title: deliveryPackage.display_name,
        tone: "info",
      });
    }
    const preparedCount = navigation?.planning_prepared_work_item_ids?.length ?? 0;
    if (preparedCount && ["refinement", "execution"].includes(deliveryPackage.workflow_phase)) {
      items.push({
        actionLabel: "Plan PI Work",
        category: "planning",
        detail: workCount(preparedCount, "ready for PI Planning"),
        displayRef,
        label: "PI Planning",
        rank: 55,
        target: {
          packageId: deliveryPackage.delivery_package_id,
          planningIncrement: deliveryPackage.target_pi ?? undefined,
          surfaceId: "pi-planning",
        },
        title: deliveryPackage.display_name,
        tone: "info",
      });
    }
  }

  const today = new Intl.DateTimeFormat("sv-SE").format(new Date());
  const packages = new Map(model.packages.map(p => [p.delivery_package_id,p]));
  const priority = (item: DeliveryAttentionItem): DeliveryAttentionItem => {
    const pkg = packages.get(item.target.packageId ?? "");
    const nav = pkg?.execution_navigation;
    const review = nav?.blocker_review_date ?? pkg?.active_blocker?.review_date;
    const partial = item.category === "review" && item.label === "Work Needs Review";
    if (partial && nav?.blocks_current_iteration) return {...item, priority:"blocked",rank:0, reason:"Blocks work in the current iteration"};
    if (item.category === "blocked") return {...item,priority:"blocked",reason:item.label.replace(" Blocked","")+" cannot continue"};
    if (partial && review && /^\d{4}-\d{2}-\d{2}$/.test(review) && !Number.isNaN(Date.parse(review)) && review<=today)
      return {...item,priority:"due",rank:review<today?30:31,reason:review<today?"Blocker review overdue":"Blocker review due today"};
    return {...item,priority:"ready",rank:Math.max(40,item.rank)};
  };
  return items.map(priority).sort((a,b)=>a.rank-b.rank || a.title.localeCompare(b.title) ||
    deliveryAttentionKey(a).localeCompare(deliveryAttentionKey(b)));
}

function workCount(count: number, suffix: string) {
  return `${count} work ${count === 1 ? "item" : "items"} ${suffix}.`;
}

export function deliveryAttentionKey(item: DeliveryAttentionItem) {
  return [item.target.surfaceId, item.target.packageId ?? item.target.sourceId ?? item.title, item.label].join(":");
}

function deliveryAttentionItemForPackage(
  deliveryPackage: DeliveryPackageSummary,
  failedIntakeSourceRefs: Set<string>,
): DeliveryAttentionItem | null {
  const packageProjection =
    getDeliveryEffectivePackageProjection(deliveryPackage);
  const packagePosture = packageProjection.posture;
  const packageSummary = packageProjection.summary;

  if (deliveryPackage.workflow_phase === "intake") {
    if (packagePosture !== "Blocked") {
      return null;
    }

    const sourceSourceRef = deliveryPackage.source_ref.replace(
      /^Proposal\s+/,
      "",
    );
    if (sourceSourceRef && failedIntakeSourceRefs.has(sourceSourceRef)) {
      return null;
    }

    return {
      actionLabel: "Open Intake",
      detail: packageSummary,
      category: "blocked",
      label: "Intake Blocked",
      rank: 20,
      target: { surfaceId: "intake" },
      title: deliveryPackage.display_name,
      tone: "danger",
    };
  }

  if (deliveryPackage.workflow_phase === "work_design") {
    if (packagePosture === "Blocked") {
      return {
        actionLabel: "Open Work Design",
        detail: deliveryPackage.work_design_blocker?.summary ?? packageSummary,
        category: "blocked",
        label: "Work Design Blocked",
        rank: 10,
        target: {
          packageId: deliveryPackage.delivery_package_id,
          surfaceId: "work-design",
        },
        title: deliveryPackage.display_name,
        tone: "danger",
      };
    }

    if (packagePosture === "Ready") {
      return {
        actionLabel: "Open Work Design",
        detail: packageSummary,
        category: "ready",
        label: "Design Ready",
        rank: 40,
        target: {
          packageId: deliveryPackage.delivery_package_id,
          surfaceId: "work-design",
        },
        title: deliveryPackage.display_name,
        tone: "info",
      };
    }
  }

  if (deliveryPackage.workflow_phase === "refinement") {
    if (packagePosture === "Blocked") {
      return {
        actionLabel: "Open Refinement",
        detail: packageSummary,
        category: "blocked",
        label: "Refinement Blocked",
        rank: 12,
        target: {
          packageId: deliveryPackage.delivery_package_id,
          surfaceId: "refinement",
        },
        title: deliveryPackage.display_name,
        tone: "danger",
      };
    }

    if (packagePosture === "Ready") {
      return {
        actionLabel: "Open Refinement",
        detail: packageSummary,
        category: "ready",
        label: "Refinement Ready",
        rank: 50,
        target: {
          packageId: deliveryPackage.delivery_package_id,
          surfaceId: "refinement",
        },
        title: deliveryPackage.display_name,
        tone: "warn",
      };
    }
  }

  if (
    packagePosture === "Closeout Pending" &&
    deliveryPackage.workflow_phase === "execution"
  ) {
    return {
      actionLabel: "Open Execution",
      detail: packageSummary,
      category: "review",
      label: "Closeout",
      rank: 60,
      target: {
        surfaceId: "execution-board",
        packageId: deliveryPackage.delivery_package_id,
        planningIncrement: deliveryPackage.target_pi ?? undefined,
      },
      title: deliveryPackage.display_name,
      tone: "warn",
    };
  }

  if (
    packagePosture === "Blocked" &&
    deliveryPackage.workflow_phase === "execution" &&
    (deliveryPackage.execution_navigation?.actionable_blocker_ids?.length !== 0 ||
      deliveryPackage.backend_status === "blocked" || deliveryPackage.active_blocker)
  ) {
    return {
      actionLabel: "Open Execution",
      detail: packageSummary,
      category: "blocked",
      label: "Execution Blocked",
      rank: 14,
      target: {
        surfaceId: "execution-board",
        packageId: deliveryPackage.delivery_package_id,
        planningIncrement: deliveryPackage.target_pi ?? undefined,
      },
      title: deliveryPackage.display_name,
      tone: "danger",
    };
  }

  const navigation = deliveryPackage.execution_navigation;
  if (deliveryPackage.workflow_phase === "execution" && navigation?.blocking_scope === "some-work" &&
      navigation.actionable_blocker_ids?.length) {
    const count = navigation.actionable_blocker_ids.length;
    return {
      actionLabel: "Review Waiting Work",
      detail: `${count} ${count === 1 ? "work item needs" : "work items need"} blocker review. Other work can continue.`,
      category: "review",
      label: "Work Needs Review",
      rank: 42,
      target: {
        surfaceId: "execution-board",
        packageId: deliveryPackage.delivery_package_id,
        planningIncrement: deliveryPackage.target_pi ?? undefined,
      },
      title: deliveryPackage.display_name,
      tone: "warn",
    };
  }

  return null;
}
