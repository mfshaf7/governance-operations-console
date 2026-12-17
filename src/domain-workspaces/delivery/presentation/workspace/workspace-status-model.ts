import type { TerasSurfaceStatusItem, TerasSurfaceStatusModel } from "@/teras";
import type { DeliveryReadModel } from "../../read-model/index.ts";
import type { useDeliveryPackageSummary } from "../../live-runtime/use-delivery-package-summary.ts";

export const deliveryWorkspaceStatusDetails = {
  ariaLabel: "Delivery workspace status",
  detailPresentation: "compact",
  detailWidth: "compact",
  kicker: "Delivery status",
  statusLabel: "Workspace status",
  summary: "Checks behind the Delivery workspace.",
  title: "Delivery status",
  tone: "info",
} satisfies Omit<TerasSurfaceStatusModel, "items">;

const workspaceStates = {
  fresh: { label: "Current", tone: "ok" },
  stale: { label: "Last verified", tone: "stale" },
  projection_sync_required: { label: "Sync pending", tone: "stale" },
  permission_denied: { label: "Access denied", tone: "danger" },
  backend_unavailable: { label: "Unavailable", tone: "danger" },
  read_error: { label: "Unavailable", tone: "danger" },
} as const;

function checkedAt(value: string | undefined) {
  return value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString() : "Not yet checked";
}

export function deliveryWorkspaceStatusItems(
  model: DeliveryReadModel,
  counts: ReturnType<typeof useDeliveryPackageSummary>,
  inventoryAvailable: boolean,
  inventoryPending: boolean,
  failure?: "denied" | "unavailable",
): TerasSurfaceStatusItem[] {
  const preview = model.source_truth === "mock";
  const projection = model.projection_state;
  const workspaceState = preview ? { label: "Preview", tone: "info" } as const
    : inventoryAvailable ? workspaceStates[projection.status]
    : inventoryPending ? { label: "Checking", tone: "muted" } as const
    : failure === "denied" ? workspaceStates.permission_denied : workspaceStates.read_error;
  const countsState = counts.status === "current" ? { label: "Current", tone: "ok" } as const
    : counts.status === "denied" ? workspaceStates.permission_denied
    : counts.snapshot?.status === "stale" ? workspaceStates.stale
    : counts.status === "loading" ? { label: "Checking", tone: "muted" } as const : workspaceStates.read_error;
  return [
    ...(!preview ? [{
      id: "backend",
      label: "Package counts",
      stateLabel: countsState.label,
      tone: countsState.tone,
      detail: "Checks the recorded totals for active and parked Delivery packages.",
      facts: [
        { label: "Status", value: countsState.label },
        { label: "Last verified", value: checkedAt(counts.snapshot?.observedAt) },
        { label: "Counted work", value: "Active and parked Epics" },
      ],
      technicalFacts: counts.snapshot ? [
        { label: "Source", value: "OpenProject through Operator Orchestration" },
        { label: "Verified at (UTC)", value: counts.snapshot.observedAt },
      ] : undefined,
    }] : []),
    {
      id: "projection",
      label: "Work overview",
      stateLabel: workspaceState.label,
      tone: workspaceState.tone,
      detail: preview ? "This preview uses local sample records."
        : "Checks the overview used for current work and Home’s attention queue. Delivery areas can read their own records separately.",
      facts: [
        { label: "Status", value: workspaceState.label },
        ...(!preview ? [{ label: "Last verified", value: checkedAt(inventoryAvailable ? projection.checked_at : undefined) }] : []),
      ],
      technicalFacts: !preview && inventoryAvailable ? [
        { label: "Checked at (UTC)", value: projection.checked_at },
        { label: "Source revision", value: projection.source_revision },
      ] : undefined,
    },
    {
      id: "write-path",
      label: "Action checks",
      stateLabel: preview ? "Preview" : "Per action",
      tone: "info",
      detail: preview ? "Preview actions use local sample records."
        : "Delivery checks your permission and the current record when you make a change.",
      facts: [
        { label: "When", value: "Before each change" },
        { label: "What is checked", value: "Your permission and the selected record" },
      ],
    },
  ];
}
