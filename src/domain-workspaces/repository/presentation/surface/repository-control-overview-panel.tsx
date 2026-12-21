"use client";

import { useId } from "react";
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

import type { RepositoryWorkspaceSummaryMetric } from "../../read-model/repository-workspace-read-model.ts";

export function RepositoryControlOverviewPanel({
  canOpenRepositoryRequest,
  canLinkRepository,
  creationUnavailableReason,
  preview,
  dataDiagnostic,
  creationDiagnostic,
  retryData,
  linkUnavailableReason,
  onOpenExistingRepositoryLink,
  onOpenCreationHistory,
  onOpenRepositoryRequestDraft,
  requestSubmittedAt,
  summary,
  opening,
  summaryLoading,
  summaryConflict,
  statusFilter,
  onStatusChange,
  workspaceStatus,
}: {
  canOpenRepositoryRequest: boolean;
  canLinkRepository: boolean;
  creationUnavailableReason: string | null;
  preview: boolean;
  dataDiagnostic: string | null | undefined;
  creationDiagnostic: string | null | undefined;
  retryData: () => Promise<void>;
  linkUnavailableReason: string | null;
  onOpenExistingRepositoryLink: () => void;
  onOpenCreationHistory: () => void;
  onOpenRepositoryRequestDraft: () => void;
  requestSubmittedAt: string | null;
  summary: RepositoryWorkspaceSummaryMetric[];
  opening: boolean;
  summaryLoading: boolean;
  summaryConflict: boolean;
  statusFilter: string;
  onStatusChange: (value: string) => void;
  workspaceStatus: OperationSurfaceStatusModel;
}) {
  const creationHint = useId();
  const linkHint = useId();
  const status = projectOperationSurfaceStatusModel(workspaceStatus);
  const items = status.items.filter(item => item.id !== "boundary").map(item => {
    if (item.id === "source") {
      return { ...item, label: "Repository data", signalLabel: "Data", detailTitle: "Repository data",
        detail: preview ? "Preview shows sample repository and workspace registration records." : item.detail,
        stateLabel: preview ? "Preview" : item.stateLabel === "syncing" ? "Loading" : item.stateLabel === "offline" ? "Unavailable" : "Current",
        facts: preview ? [{ label: "Repository records", value: "Preview data" }] : item.facts,
        detailActions: !preview && dataDiagnostic
          ? <TerasActionButton emphasis="secondary" onClick={() => void retryData()}>Retry repository data</TerasActionButton> : null,
        technicalFacts: preview ? [] : [
          { label: "Repository records service", value: "Operator Orchestration Service" },
          { label: "Workspace records service", value: "Workspace Registry" },
          ...(dataDiagnostic ? [{ label: "Read failure", value: dataDiagnostic }] : []),
        ],
      };
    }
    if (item.id === "write-path") {
      return { ...item, label: "Creation", detailTitle: "Repository creation",
        detail: preview ? "Preview can show the creation form using sample data." : item.detail,
        stateLabel: preview ? "Preview" : canOpenRepositoryRequest ? "Available" : "Unavailable",
        facts: preview ? [{ label: "Creation form", value: "Preview data" }] : item.facts,
        technicalFacts: creationDiagnostic ? [{ label: "Capability reason", value: creationDiagnostic }] : [],
      };
    }
    return item;
  });
  return (
    <TerasRecordControlOverviewGrid>
      <TerasRecordControlSummaryPanel
        description={summaryLoading ? (opening ? "Loading totals for this search…" : <TerasLoadingState compact label="Loading totals for this search…" />) : summary.some(item => item.value === "—")
          ? summaryConflict && dataDiagnostic ? dataDiagnostic : "Totals are unavailable. You can still use the register filters."
          : "Select a count to filter. Onboarding includes repositories awaiting registration, review or activation."}
        kicker="Summary"
        metrics={summary.map(item => {
          const target = item.id === "total" ? "all" : item.id;
          return {
            ...item, label: item.id === "ready" ? "Onboarding" : item.id === "admitted" ? "Registered" : item.id === "blocked" ? "Needs attention" : item.label,
            action: item.value !== "—" ? {
              pressed: statusFilter === target,
              onClick: () => onStatusChange(statusFilter === target ? "all" : target),
            } : undefined,
          };
        })}
        statusButtonAttribute="data-repository-status-button"
        title="Repository overview"
        surfaceStatus={{ ...status, items, detailPresentation: "compact", detailWidth: "compact" }}
      />

      <TerasRecordControlActionPanel
        action={
          <>
            <TerasActionButton
              data-repository-request-action="true"
              disabled={!canOpenRepositoryRequest}
              aria-describedby={creationUnavailableReason ? creationHint : undefined}
              onClick={onOpenRepositoryRequestDraft}
            >
              <Plus aria-hidden="true" size={14} />
              Create repository
            </TerasActionButton>
            <TerasActionButton
              emphasis="secondary"
              disabled={!canLinkRepository}
              aria-describedby={linkUnavailableReason ? linkHint : undefined}
              onClick={onOpenExistingRepositoryLink}
            >
              Link existing repository
            </TerasActionButton>
          </>
        }
        boundary={
          <>
            Creating or linking makes the repository available here. Workspace registration is a
            separate review when it needs to join managed workspace workflows.
          </>
        }
        boundaryKicker="Workspace registration"
        description={creationUnavailableReason || linkUnavailableReason ? <>
          {creationUnavailableReason ? <span id={creationHint}>{creationUnavailableReason}</span> : null}
          {creationUnavailableReason && linkUnavailableReason ? " " : null}
          {linkUnavailableReason ? <span id={linkHint}>{linkUnavailableReason}</span> : null}
        </> : "Create a GitHub repository, or connect one you already have."}
        kicker="Repository actions"
        headerActions={<TerasActionButton emphasis="secondary" size="table-compact" onClick={onOpenCreationHistory}>
          Creation history
        </TerasActionButton>}
        receipt={
          requestSubmittedAt
            ? {
                content: (
                  <>
                    Repository created at {requestSubmittedAt}. Open its record to continue onboarding.
                  </>
                ),
                props: {
                  "data-repository-request-receipt": "true",
                },
              }
            : null
        }
        title="Add a repository"
        tone="info"
      />
    </TerasRecordControlOverviewGrid>
  );
}
