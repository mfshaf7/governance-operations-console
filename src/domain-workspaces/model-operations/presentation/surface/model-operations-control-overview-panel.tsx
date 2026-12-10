"use client";

import { CircleHelp, Plus } from "lucide-react";

import {
  TerasActionButton,
  TerasLoadingState,
  TerasPanel,
  TerasRecordControlActionPanel,
  TerasRecordControlOverviewGrid,
  TerasRecordControlSummaryPanel,
} from "@/teras";
import {
  projectOperationSurfaceStatusModel,
  type OperationSurfaceStatusModel,
} from "@/domain-workspaces/operation-projections";

import type { ModelOperationsSummaryMetric, ModelProfileAvailability } from "../../read-model/types/model-operations-types.ts";
import type { ModelProfileRequestProjection } from "../../live-runtime/model-operations-live-types.ts";

export function ModelOperationsControlOverviewPanel({
  preview = false,
  recoveryPending = false, sourceUnavailable = false, loading = false,
  sourceRevalidating = false,
  onOpenRequestSupport,
  onOpenRequest,
  requestAvailable,
  latestRequest,
  onOpenHistory,
  historyAvailable,
  summary,
  accessFilter,
  onAccessChange,
  workspaceStatus,
}: {
  preview?: boolean;
  loading?: boolean;
  sourceRevalidating?: boolean;
  recoveryPending?: boolean; sourceUnavailable?: boolean;
  onOpenRequestSupport: () => void;
  onOpenRequest: () => void;
  requestAvailable: boolean;
  latestRequest: ModelProfileRequestProjection | null;
  onOpenHistory: () => void;
  historyAvailable: boolean;
  summary: ModelOperationsSummaryMetric[];
  accessFilter: ModelProfileAvailability | "all";
  onAccessChange: (value: ModelProfileAvailability | "all") => void;
  workspaceStatus: OperationSurfaceStatusModel;
}) {
  if (loading) return <TerasRecordControlOverviewGrid>
    <TerasPanel frame="padded" treatment="neutral" spacing="normal">
      <TerasLoadingState label="Loading purpose profile summary…" skeleton="details" />
    </TerasPanel>
    <TerasPanel frame="padded" treatment="neutral" spacing="normal">
      <TerasLoadingState label="Checking available profile actions…" skeleton="details" />
    </TerasPanel>
  </TerasRecordControlOverviewGrid>;
  const status = projectOperationSurfaceStatusModel(workspaceStatus);
  status.detailPresentation = "compact";
  status.detailWidth = "compact";
  const sourceNames: Record<string, string> = {
    registry: "Profile data",
    "access-plane": "Permission checks",
    "request-path": "Request service",
    "live-authority": "Profile data",
  };
  status.items = status.items.map(item => ({ ...item, label: sourceNames[item.id] ?? item.label }));
  return (
    <TerasRecordControlOverviewGrid>
      <TerasRecordControlSummaryPanel
        description={sourceUnavailable ? workspaceStatus.summary : "Purpose profiles define which workflows may use AI. Select a count to filter the register."}
        kicker="Profile Summary"
        metrics={summary.map(metric => ({
          ...metric,
          value: sourceUnavailable ? "—" : metric.value,
          action: sourceUnavailable ? undefined : {
            pressed: accessFilter === metric.id,
            onClick: () => onAccessChange(accessFilter === metric.id ? "all" : metric.id),
          },
        }))}
        statusButtonAttribute="data-model-operations-status-button"
        surfaceStatus={status}
        title="Purpose profiles"
      />

      <TerasRecordControlActionPanel
        action={
          <>
            <TerasActionButton busy={sourceRevalidating} disabled={!requestAvailable} onClick={onOpenRequest}>
              <Plus aria-hidden="true" size={14} />
              {recoveryPending ? "Check request result" : "Request Profile"}
            </TerasActionButton>
            <TerasActionButton
              onClick={onOpenHistory}
              disabled={!historyAvailable}
              emphasis="secondary"
            >
              Manage Requests
            </TerasActionButton>
          </>
        }
        boundary={
          preview ? "Design preview: open forms and sample history. Submissions and review decisions are disabled." : requestAvailable
            ? "A reviewer decides on the request before the profile can be set up."
            : "Profile requests become available when the current profile and request data can be read."
        }
        boundaryKicker="What happens next"
        description={
          latestRequest
            ? "Your latest request is recorded. Open Manage Requests to see its review and setup status."
            : "Request a permission profile for an existing Console AI Capability."
        }
        headerActions={
          <TerasActionButton
            aria-haspopup="dialog"
            emphasis="secondary"
            onClick={onOpenRequestSupport}
            size="table-compact"
          >
            <CircleHelp aria-hidden="true" size={12} />
            Requirements
          </TerasActionButton>
        }
        kicker="Profile Requests"
        title={preview ? "Inspect profile forms" : sourceRevalidating ? "Checking profile source" : requestAvailable ? "Request a purpose profile" : "Request path is unavailable"}
        tone={requestAvailable || sourceRevalidating ? "info" : "warn"}
      />
    </TerasRecordControlOverviewGrid>
  );
}
