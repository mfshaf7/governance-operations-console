"use client";

import { ArrowRight } from "lucide-react";
import {
  TerasActionButton,
  TerasEmptyState,
  TerasFilterBar,
  TerasPanel,
  TerasPanelHeader,
  TerasList,
  TerasSignalItem,
  TerasWorkReference,
  type TerasTone,
} from "@/teras";
import { deliveryAttentionKey } from "../../../read-model/selectors/delivery-attention-selector.ts";
import type { DeliveryHomeAttentionItem, DeliveryHomeTarget } from "./home-view-model.ts";

export function DeliveryHomeAttentionQueuePanel({
  items,
  total,
  search,
  area, onArea, onSearch,
  onClear,
  onRouteToTarget,
}: {
  items: DeliveryHomeAttentionItem[];
  total: number;
  area: string; onArea:(value:string)=>void;
  search: string;
  onSearch: (query: string) => void;
  onClear: () => void;
  onRouteToTarget: (target: DeliveryHomeTarget, key: string) => void;
}) {
  return (
    <TerasPanel fit="fill" frame="padded" treatment="neutral" layout="header-toolbar-body" overflow="hidden">
      <TerasPanelHeader
        kicker="Next actions"
        statusLabel={items.length === total ? `${total} actions` : `${items.length} of ${total} actions`}
        statusTone={items.length ? "info" : "muted"}
        title="Attention queue"
        description="Actions are ordered by what needs attention first. Select a row to open its Delivery area."
      />
      <TerasFilterBar
        data-delivery-home-filter="attention"
        filters={[{label:"Filter attention by area", value:area, onValueChange:onArea,options:[
          {value:"all",label:"All areas"},{value:"intake",label:"Intake"},
          {value:"work-design",label:"Work Design"},{value:"refinement",label:"Refinement"},
          {value:"pi-planning",label:"PI Planning"},{value:"execution-board",label:"Execution"},
        ]}]}
        search={{
          ariaLabel: "Search attention queue",
          onValueChange: onSearch,
          placeholder: "Search by name or Epic number",
          value: search,
        }}
      />
      {items.length ? (
        <TerasList fit="fill" frame="contained">
          {items.map((item) => {
            const key = deliveryAttentionKey(item);
            const tone: TerasTone = item.priority === "blocked" ? "danger" : item.priority === "due" ? "warn" : "info";
            return (
              <TerasSignalItem
                actionLabel={<>{item.actionLabel}<ArrowRight aria-hidden="true" size={12} /></>}
                ariaLabel={`${item.actionLabel}: ${item.displayRef ? item.displayRef + " – " : ""}${item.title}`}
                data-delivery-attention-key={key}
                detail={item.detail} meta={item.reason}
                key={key}
                label={item.label}
                onSelect={() => onRouteToTarget(item.target, key)}
                title={item.displayRef ? <><TerasWorkReference>{item.displayRef}</TerasWorkReference>{" – "}{item.title}</> : item.title}
                tone={tone}
              />
            );
          })}
        </TerasList>
      ) : (
        <TerasEmptyState fill>
          {total ? (
            <>
              No actions match these filters.
              <TerasActionButton emphasis="secondary" onClick={onClear}>Clear filters</TerasActionButton>
            </>
          ) : "No work needs attention right now."}
        </TerasEmptyState>
      )}
    </TerasPanel>
  );
}
