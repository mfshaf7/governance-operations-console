import type { IntakeRegisterState } from "../../../live-runtime/use-delivery-intake-register-page.ts";
import type { TerasDialogMetadataFact, TerasSurfaceStatusModel, TerasSurfaceStatusItem } from "@/teras";
import type { DeliveryIntakeRecord } from "../../../live-runtime/delivery-history-live-contract.ts";
import type { IntakeRow } from "../../../live-runtime/intake-register-contract.ts";
import { formatIntakeTimestamp, intakeSourceCustodyClassLabel } from "./intake-view-model.ts";

export const epic = (row: IntakeRow) => "Epic #" + row.delivery_id.slice(9);
export const source = (row: Pick<IntakeRow, "source_kind">) =>
  row.source_kind === "prototype" ? "Prototype Studio" : "Proposals";
export const label = (row: IntakeRow) => row.status === "consumed" ? "Recorded" : "Unverified";
export const tone = (row: IntakeRow) => row.status === "consumed" ? "ok" : "warn";

export function handoffFacts(row: IntakeRow): TerasDialogMetadataFact[] {
  return [
    { label: "Origin", value: source(row) },
    { label: "Source repository", value: row.owner ?? "Not recorded" },
  ];
}

export function handoffReferences(row: IntakeRow): TerasDialogMetadataFact[] {
  return [
    { label: "Delivery reference", value: row.delivery_id },
    ...(row.source_ref ? [{ label: "Source record", value: row.source_ref }] : []),
    ...(row.source_id ? [{ label: "Handoff", value: row.source_id }] : []),
    ...(row.receipt_ref ? [{ label: "Receipt", value: row.receipt_ref }] : []),
  ];
}

export function receiptFacts(data: DeliveryIntakeRecord): TerasDialogMetadataFact[] {
  return [
    { label: "Recorded", value: data.recorded_at ? formatIntakeTimestamp(data.recorded_at) : "Original date unavailable" },
    { label: "Recorded by", value: data.actor ?? "Not recorded" },
  ];
}

export function sourceFacts(row: IntakeRow,data:DeliveryIntakeRecord | null):TerasDialogMetadataFact[]{
  return [{ label:"Delivery work item", value:epic(row)},...handoffFacts(row),
    ...(data ? [{label:"Repository decision at handoff",
      value:data.custody.classification==="new-repo-required"?"New repository requested at the time":intakeSourceCustodyClassLabel(data.custody.classification),
      detail:data.custody.rationale}] : [])];
}

export function originalReferences(data: DeliveryIntakeRecord): TerasDialogMetadataFact[] {
  const repository = data.custody.repo_ref ?? data.custody.source_ref;
  return [
    { label: "Original source", value: data.source_ref },
    {label:"Repository check at handoff",value:data.custody.repository_gate_state.replaceAll("-"," ")},
    { label: "Delivery record", value: data.target_ref },
    { label: "Handoff", value: data.source_id },
    ...(data.packet_ref !== data.source_id ? [{ label: "Transfer packet", value: data.packet_ref }] : []),
    ...(data.source_version !== "not-projected" ? [{ label: "Version", value: data.source_version }] : []),
    ...(data.custody.owner !== data.owner_repo ? [{ label: "Source workspace", value: data.custody.owner }] : []),
    ...(repository ? [{ label: "Repository", value: repository }] : []),
    ...(data.custody.source_ref && data.custody.source_ref !== repository
      ? [{ label: "Source reference", value: data.custody.source_ref }] : []),
  ];
}

export function receiptReferences(data: DeliveryIntakeRecord): TerasDialogMetadataFact[] {
  return [
    { label: "Receipt", value: data.receipt_ref },
    ...(data.receipt_digest ? [{ label: "Receipt digest", value: data.receipt_digest }] : []),
    ...[...new Set(data.evidence_refs)].filter(value => value !== data.receipt_ref && value !== data.packet_ref)
      .map((value, i) => ({ label: "Evidence " + (i + 1), value })),
  ];
}

export const intakeStatusDetails = {
  ariaLabel: "Delivery workspace status",
  detailPresentation: "compact",
  detailWidth: "compact",
  kicker: "Delivery status",
  statusLabel: "Workspace status",
  summary: "Checks behind the Delivery workspace.",
  title: "Delivery status",
  tone: "info",
} satisfies Omit<TerasSurfaceStatusModel, "items">;


export function intakeStatus(register: IntakeRegisterState): TerasSurfaceStatusItem {
  const stateLabel = register.stale ? "Last verified" : register.data ? "Current"
    : register.pending ? "Checking" : register.denied ? "Access denied" : "Unavailable";
  const at = register.data?.projected_at;
  return {
    id: "projection", label: "Projection", signalLabel: "Handoffs", stateLabel,
    tone: register.stale ? "stale" : register.data ? "ok" : register.pending ? "muted" : "danger",
    detailTitle: "Handoff register",
    detail: register.recovery?.message ?? "Search and workspace filters apply to both counts. Inspect checks the original receipt for one Epic.",
    facts: [
      { label: "Status", value: stateLabel },
      { label: "Scope", value: "Current and completed handoffs" },
      { label: "Summary built", value: at ? new Date(at).toLocaleString() : "Unavailable" },
    ],
    technicalFacts: [
      ...(register.reference ? [{label:"Request reference", value:register.reference}] : []),
      ...(register.data ? [{label:"Summary revision", value:register.data.revision}] : []),
    ],
  };
}

export function requestFacts(reference: string): TerasDialogMetadataFact[] {
  return [{label:"Request reference", value:reference}];
}
