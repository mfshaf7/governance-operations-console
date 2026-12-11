"use client";

import { TerasSurfaceStatusPanel } from "@/teras";
import type { TerasSurfaceStatusItem } from "@/teras";
import { projectOperationSurfaceStatusModel } from "@/domain-workspaces/operation-projections";

import type { DeliveryHomeWorkspaceStatus } from "./home-view-model.ts";

export function DeliveryHomeWorkspaceStatusPanel({
  statusItems,
  workspaceStatus,
}: {
  statusItems: TerasSurfaceStatusItem[];
  workspaceStatus: DeliveryHomeWorkspaceStatus;
}) {
  const model = projectOperationSurfaceStatusModel(workspaceStatus);
  return (
    <TerasSurfaceStatusPanel
      model={{ ...model, items: statusItems }}
      signalAttribute="data-delivery-home-status"
    />
  );
}
