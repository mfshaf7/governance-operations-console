import type { TerasDialogMetadataFact, TerasTone } from "@/teras";

import type { RepositoryRuntimeReceipt } from "../../../local-runtime/repository-runtime.ts";
import type { RepositoryLifecycleAudit } from "../../../live-runtime/repository-lifecycle-live-types.ts";
import type { RepositoryCustodyWorkflowResult } from "../../../live-runtime/repository-custody-live-types.ts";
import type { RepositoryWorkspaceRecord } from "../../../read-model/repository-workspace-read-model.ts";
import { repositoryWorkspaceName } from "../../../domain/repository-workspace-reference.ts";

export type RepositoryHistoryTimelineRow = {
  id: string;
  reference?: string;
  digest?: string;
  repositoryUrl?: string;
  detail: string;
  label: string;
  status: string;
  timestamp: string;
  tone: TerasTone;
};

export function repositoryHistoryTimelineRows(
  receipts: RepositoryRuntimeReceipt[],
  lifecycleAudit: RepositoryLifecycleAudit | null = null,
  custodyResults: RepositoryCustodyWorkflowResult[] = [],
): RepositoryHistoryTimelineRow[] {
  const rows: RepositoryHistoryTimelineRow[] = [
    ...custodyResults.filter(result => result.receipt && result.receipt_ref).map(result => ({
      id: `custody:${result.receipt_ref!.digest}`,
      reference: result.receipt_ref!.uri,
      digest: result.receipt_ref!.digest,
      repositoryUrl: result.provider_readback?.canonical_url,
      detail: result.request.action === "provision-new" ? "The request and GitHub’s creation result were saved."
        : "The link approval and verified repository were recorded.",
      label: result.request.action === "provision-new" ? "Repository creation" : "Existing repository linked",
      status: historyOutcomeLabel(result.status),
      timestamp: result.receipt!.completed_at,
      tone: result.status === "succeeded" ? "ok" as const : "danger" as const,
    })),
    ...receipts.map(repositoryReceiptTimelineRow),
    ...(lifecycleAudit?.history.map((item) => ({
      id: `lifecycle:${item.receipt_ref.digest}`,
      reference: item.receipt_ref.uri,
      digest: item.receipt_ref.digest,
      detail: "Open this record for the result of the action.",
      label: repositoryLifecycleHistoryLabel(item.action),
      status: historyOutcomeLabel(item.outcome),
      timestamp: item.completed_at,
      tone:
        item.outcome === "succeeded"
          ? ("ok" as const)
          : item.outcome === "failed" || item.outcome === "denied"
            ? ("danger" as const)
            : ("muted" as const),
    })) ?? []),
  ];
  return [...new Map(rows.map(row => [row.id, row])).values()].sort((left, right) =>
    Date.parse(left.timestamp) - Date.parse(right.timestamp) || left.id.localeCompare(right.id));
}

export function repositoryHistoryRecordFacts(
  repository: RepositoryWorkspaceRecord,
): TerasDialogMetadataFact[] {
  return [
    { label: "Workspace name", value: repositoryWorkspaceName(repository.owner) ?? repository.owner },
  ];
}

function repositoryLifecycleHistoryLabel(
  action: RepositoryLifecycleAudit["history"][number]["action"],
) {
  switch (action) {
    case "transfer-workspace-custody":
      return "Workspace repository reassigned";
    case "archive-provider":
      return "Archived on GitHub";
    case "unarchive-provider":
      return "Unarchived on GitHub";
    case "retire-workspace-record":
      return "Workspace record retired";
    case "restore-workspace-record":
      return "Workspace record restored";
  }
}

function repositoryReceiptTimelineRow(
  receipt: RepositoryRuntimeReceipt,
): RepositoryHistoryTimelineRow {
  switch (receipt.kind) {
    case "admission":
      return {
        id: `local:${receipt.receiptId}`,
        reference: receipt.receiptId,
        detail: receipt.summary,
        label: "Historical demonstration review",
        status: receipt.resultState,
        timestamp: receipt.recordedAt,
        tone: "ok",
      };
    case "proposal-gate-resolution":
      return {
        id: `local:${receipt.receiptId}`,
        reference: receipt.receiptId,
        detail: receipt.summary,
        label: "Local Proposal resolution",
        status: receipt.resultState,
        timestamp: receipt.recordedAt,
        tone: "ok",
      };
    case "retirement-request":
      return {
        id: `local:${receipt.receiptId}`,
        reference: receipt.receiptId,
        detail: receipt.summary,
        label: "Local retirement request",
        status: receipt.resultState,
        timestamp: receipt.recordedAt,
        tone: "warn",
      };
  }
}

function historyOutcomeLabel(value: string) {
  return ({ succeeded: "Completed", failed: "Failed", denied: "Denied", cancelled: "Cancelled", applying: "In progress" } as Record<string, string>)[value] ?? value;
}
