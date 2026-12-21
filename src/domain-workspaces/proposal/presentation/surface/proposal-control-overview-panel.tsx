"use client";

import { Plus } from "lucide-react";

import {
  TerasActionButton,
  TerasLoadingState,
  TerasRecordControlActionPanel,
  TerasRecordControlOverviewGrid,
  TerasRecordControlSummaryPanel,
} from "@/teras";
import {
  projectOperationSurfaceStatusModel,
  type OperationSurfaceStatusModel,
} from "@/domain-workspaces/operation-projections";

import type { ProposalWorkspaceSummaryMetric } from "../../read-model/proposal-workspace-read-model.ts";
import { proposalSummaryFilters, type ProposalStatusFilter } from "../shared/proposal-display-model.ts";

export function ProposalControlOverviewPanel({
  canCapture,
  onCaptureProposal,
  previewMode,
  summary,
  opening,
  summaryLoading,
  statusFilter,
  onStatusChange,
  workspaceStatus,
}: {
  canCapture: boolean;
  onCaptureProposal: () => void;
  previewMode: boolean;
  summary: ProposalWorkspaceSummaryMetric[];
  opening: boolean;
  summaryLoading: boolean;
  statusFilter: ProposalStatusFilter;
  onStatusChange: (value: ProposalStatusFilter) => void;
  workspaceStatus: OperationSurfaceStatusModel;
}) {
  const status=projectOperationSurfaceStatusModel(workspaceStatus);
  status.detailPresentation = "compact";
  status.detailWidth = "compact";
  status.items=status.items.map(item=>({...item,stateLabel:item.stateLabel==="current"?"Online":item.stateLabel==="local"?"Preview":item.stateLabel==="syncing"?"Loading":item.stateLabel}));
  return (
    <TerasRecordControlOverviewGrid>
      <TerasRecordControlSummaryPanel
        description={summaryLoading ? (opening ? "Loading totals for this search…" : <TerasLoadingState compact label="Loading totals for this search…" />) : summary.some(item => item.value === "—")
          ? "Totals are unavailable. You can still use the register filters."
          : "Select a count to filter the register. Totals exclude retired Delivery work."}
        kicker="Proposal Summary"
        metrics={summary.map(metric => {
          const target = proposalSummaryFilters[metric.id];
          return { ...metric, action: target && metric.value !== "—" ? {
            pressed: statusFilter === target,
            onClick: () => onStatusChange(statusFilter === target ? "all" : target),
          } : undefined };
        })}
        statusButtonAttribute="data-proposal-status-button"
        title="Proposal overview"
        surfaceStatus={status}
      />

      <TerasRecordControlActionPanel
        action={
          <TerasActionButton
            data-proposal-capture-action="true"
            disabled={!canCapture}
            onClick={onCaptureProposal}
          >
            <Plus aria-hidden="true" size={14} />
            Capture Proposal
          </TerasActionButton>
        }
        boundary={
          previewMode
            ? "Console capture adds a local proposal to this disconnected preview. It does not create a canonical Workspace Proposal."
            : "Save an idea to your proposal backlog, then review it and choose its next step."
        }
        boundaryKicker="Start here"
        description="Describe the idea or problem you want to work on."
        kicker="New Idea"
        title="Capture a proposal"
        tone="info"
      />
    </TerasRecordControlOverviewGrid>
  );
}
