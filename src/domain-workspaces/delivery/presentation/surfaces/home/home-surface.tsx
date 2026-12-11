"use client";

import type { DeliveryReadModel } from "../../../read-model/index.ts";

import { TerasPrimarySideLayout, TerasEmptyState } from "@/teras";
import type { TerasSurfaceStatusItem } from "@/teras";

import type { DeliveryWorkspaceSurfaceId } from "../../workspace/workspace-types.ts";
import {
  getDeliveryHomeViewModel,
  type DeliveryHomeTarget,
} from "./home-view-model.ts";
import { DeliveryHomeAgentConsole } from "./home-agent-console.tsx";
import { DeliveryHomeAttentionQueuePanel } from "./home-attention-queue-panel.tsx";
import { DeliveryHomeRecentActivityPanel } from "./home-recent-activity-panel.tsx";
import { DeliveryHomeWorkspaceStatusPanel } from "./home-workspace-status-panel.tsx";
import type { useDeliveryIntakeActivity } from "../../../live-runtime/use-delivery-intake-activity.ts";

export function DeliveryHomeSurface({
  activity,
  statusItems,
  model,
  onActiveSurfaceChange,
  onOpenPackageAction,
}: {
  activity: ReturnType<typeof useDeliveryIntakeActivity>;
  statusItems: TerasSurfaceStatusItem[];
  model: DeliveryReadModel;
  onActiveSurfaceChange: (surfaceId: DeliveryWorkspaceSurfaceId) => void;
  onOpenPackageAction: (target: DeliveryHomeTarget) => void;
}) {
  const viewModel = getDeliveryHomeViewModel({ ...model, audit_events: activity.events });

  function routeToTarget(
    target: DeliveryHomeTarget | { surfaceId: "catalog" } | null,
  ) {
    if (!target) {
      return;
    }

    if (
      ("packageId" in target && target.packageId) ||
      ("sourceId" in target && target.sourceId)
    ) {
      onOpenPackageAction(target);
      return;
    }

    onActiveSurfaceChange(target.surfaceId);
  }

  return (
    <TerasPrimarySideLayout
      data-delivery-home="home"
      primaryTop={
        <DeliveryHomeWorkspaceStatusPanel
          statusItems={statusItems}
          workspaceStatus={viewModel.workspaceStatus}
        />
      }
      primaryMain={
        <DeliveryHomeAttentionQueuePanel
          attentionQueue={viewModel.attentionQueue}
          onRouteToTarget={routeToTarget}
        />
      }
      sideTop={
        <DeliveryHomeRecentActivityPanel
          recentActivity={viewModel.recentActivity}
          live={model.source_truth === "OpenProject-backed OOS"}
          loading={activity.loading}
          error={activity.error}
          partial={activity.partial}
          onRetry={() => void activity.refresh()}
          onOpenIntake={() => onActiveSurfaceChange("intake")}
        />
      }
      sideFill={model.history_scope === "history" ? <TerasEmptyState>History is read-only. Inspect retained packages in Work Design, Refinement or Execution. Switch to Current to ask the Delivery advisor.</TerasEmptyState> : <DeliveryHomeAgentConsole model={model} />}
      sideFillProps={{ "data-delivery-home-agent-console": "true" }}
    />
  );
}
