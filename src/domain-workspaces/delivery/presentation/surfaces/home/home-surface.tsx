"use client";

import { type ReactNode } from "react";

import type { DeliveryReadModel } from "../../../read-model/index.ts";

import { TerasPrimarySideLayout, TerasEmptyState, TerasRecordControlSummaryPanel, TerasPanelStack, type TerasTone } from "@/teras";
import { useWorkspaceViewState } from "@/console-integration/registers/workspace-view-state";


import type { DeliveryWorkspaceSurfaceId } from "../../workspace/workspace-types.ts";
import {
  getDeliveryHomeViewModel,
  type DeliveryHomeTarget,
} from "./home-view-model.ts";
import { DeliveryHomeAgentConsole } from "./home-agent-console.tsx";
import { DeliveryHomeAttentionQueuePanel } from "./home-attention-queue-panel.tsx";
import { DeliveryHomeRecentActivityPanel } from "./home-recent-activity-panel.tsx";
import type { ActivityReturn, useDeliveryIntakeActivity } from "../../../live-runtime/use-delivery-intake-activity.ts";

export function DeliveryHomeSurface({
  activity,
  overviewNotice,
  model,
  onActiveSurfaceChange,
  activityReturn,
  onOpenPackageAction,
}: {
  activity: ReturnType<typeof useDeliveryIntakeActivity>;
  overviewNotice: ReactNode;
  model: DeliveryReadModel;
  onActiveSurfaceChange: (surfaceId: DeliveryWorkspaceSurfaceId) => void;
  activityReturn?: ActivityReturn;
  onOpenPackageAction: (target: DeliveryHomeTarget, key: string, origin?:ActivityReturn) => void;
}) {
  const viewModel = getDeliveryHomeViewModel(model);
  const [area, setArea] = useWorkspaceViewState<string>("delivery:home:area", "all");
  const [filter, setFilter] = useWorkspaceViewState<AttentionFilter>("delivery:home:priority", "all");
  const [search, setSearch] = useWorkspaceViewState("delivery:home:attention-search", "");
  const query = search.trim().toLowerCase().replace(/^(?:epic\s*)?#?(\d+)$/,"epic #$1");
  const matching = viewModel.attentionQueue.filter(item => (area === "all" || item.target.surfaceId === area) && [
    item.title, item.displayRef, item.detail, item.label, item.actionLabel,
  ].join(" ").toLowerCase().includes(query));
  const visible = filter === "all" ? matching : matching.filter(item => item.priority === filter);

  return (
    <>
    <TerasPrimarySideLayout
      data-delivery-home="home"
      reserveDockClearance
      primaryTop={
        <TerasPanelStack fill="last">
        {overviewNotice}
        <TerasRecordControlSummaryPanel
          kicker="Delivery priorities" data-arrangement="inline"
          title="Work needing attention"
          description="See what is blocked, what is due, and what can move forward."
          metrics={summaryFilters.map(({ id, label, tone }) => ({
            id, label, tone,
            value: id === "all" ? matching.length : matching.filter(item => item.priority === id).length,
            action: {
              pressed: filter === id,
              onClick: () => setFilter(filter === id ? "all" : id),
            },
          }))}
        />
        </TerasPanelStack>
      }
      primaryMain={
        <DeliveryHomeAttentionQueuePanel
          items={visible}
          total={viewModel.attentionQueue.length}
          area={area} onArea={setArea}
          search={search}
          onSearch={setSearch}
          onClear={() => { setSearch(""); setFilter("all");setArea("all"); }}
          onRouteToTarget={onOpenPackageAction}
        />
      }
      sideTop={
        <DeliveryHomeRecentActivityPanel origin={activityReturn} activity={activity} onOpen={onOpenPackageAction}/>
      }
      sideFill={model.history_scope === "history" ? <TerasEmptyState>History is read-only. Inspect retained packages in Work Design, Refinement or Execution. Switch to Current to ask the Delivery advisor.</TerasEmptyState> : <DeliveryHomeAgentConsole model={model} />}
      sideFillProps={{ "data-delivery-home-agent-console": "true" }}
    />
    </>
  );
}

type AttentionFilter = "all" | "blocked" | "ready" | "due";
const summaryFilters: { id: AttentionFilter; label: string; tone: TerasTone }[] = [
  { id: "all", label:"All actions", tone:"info" },
  { id: "blocked", label:"Blocking work", tone:"danger" },
  { id: "due", label:"Due for action", tone:"warn" },
  { id: "ready", label:"Ready to continue", tone:"ok" },
];
