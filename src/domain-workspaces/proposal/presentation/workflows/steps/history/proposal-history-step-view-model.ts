import type { ProposalOosEvent, ProposalOosHistory } from "../../../../live-runtime/proposal-live-types.ts";
import type { TerasDialogMetadataFact, TerasTone } from "@/teras";
import { proposalWorkflowClosed } from "../../../../domain/proposal-types.ts";

import type { ProposalWorkflowLocalReceipt } from "../../../../local-runtime/proposal-runtime.ts";
import {
  proposalWorkflowReceiptsOldestFirst,
} from "../../../../local-runtime/proposal-workflow-receipt-projection.ts";
import { proposalDecisionOutcomeCopy } from "../../../../work-model/proposal-disposition-model.ts";
import { proposalHandoffResultCopy } from "../../../../work-model/proposal-handoff-model.ts";
import type { ProposalWorkspaceScenario } from "../../../../read-model/proposal-workspace-read-model.ts";
import { proposalIngressLabel } from "../../../shared/proposal-display-model.ts";

export type ProposalHistoryStepProjection = ReturnType<
  typeof proposalHistoryStepProjection
>;

export type ProposalHistoryEntry = {
  id: string;
  label: string;
  timestamp: string;
  detail: string;
  status: string;
  tone: TerasTone;
  facts: TerasDialogMetadataFact[];
  references: TerasDialogMetadataFact[];
};

export function proposalHistoryStepProjection({
  proposal,
  workflowReceipts,
  sourceHistory = null,
}: {
  proposal: ProposalWorkspaceScenario;
  workflowReceipts: ProposalWorkflowLocalReceipt[];
  sourceHistory?: ProposalOosHistory | null;
}) {
  const chronologicalReceipts =
    proposalWorkflowReceiptsOldestFirst(workflowReceipts);
  const receiptsRecorded = sourceHistory ? sourceHistory.events.length > 0 : chronologicalReceipts.length > 0;
  const latestReceipt = chronologicalReceipts.at(-1) ?? null;
  const historyTone: TerasTone = latestReceipt
    ? proposalWorkflowReceiptCopy(latestReceipt).tone
    : "info";
  return {
    historyTone,
    progressStatusLabel: proposalWorkflowClosed(proposal)
      ? "complete"
      : receiptsRecorded ? "recorded" : "archive",
    timelineRows: sourceHistory ? proposalSourceTimelineRows(proposal,sourceHistory) : proposalHistoryTimelineRows(proposal, chronologicalReceipts),
  };
}

function proposalHistoryTimelineRows(
  proposal: ProposalWorkspaceScenario,
  workflowReceipts: ProposalWorkflowLocalReceipt[],
): ProposalHistoryEntry[] {
  return [
    ...proposalCaptureEntries(proposal),
    ...workflowReceipts.map((receipt) => {
      const copy = proposalWorkflowReceiptCopy(receipt);
      const route = receipt.payload.step === "disposition" ? receipt.payload.route : null;

      return {
        detail: copy.detail,
        id: receipt.receiptId,
        label: `${copy.label} recorded`,
        status: copy.status,
        timestamp: receipt.recordedAt,
        tone: copy.tone,
        facts: route ? [
          { label: "Destination", value: route.routeTarget },
          ...(route.repoRef && !route.repoRef.startsWith("repo-request:")
            ? [{ label: "Source", value: route.repoRef.replace(/^repo:(?:\/\/)?/, "") }]
            : []),
        ] : [],
        references: [{ label: "Receipt", value: receipt.receiptId }],
      };
    }),
  ].sort((left, right) => left.timestamp.localeCompare(right.timestamp));
}

function proposalCaptureEntries(proposal: ProposalWorkspaceScenario): ProposalHistoryEntry[] {
  if (proposal.creationKnown === false) return [];
  return [{
    detail: proposal.bodyPreview,
    facts: [{ label: "Source", value: proposalIngressLabel(proposal.ingress) }],
    id: `capture:${proposal.id}`,
    label: "Proposal captured",
    references: [],
    status: "Captured",
    timestamp: proposal.recordedAt,
    tone: "info",
  }];
}

function proposalWorkflowReceiptCopy(receipt: ProposalWorkflowLocalReceipt): {
  detail: string;
  label: string;
  status: string;
  tone: TerasTone;
} {
  switch (receipt.payload.step) {
    case "triage":
      return {
        detail: receipt.payload.summary || receipt.summary,
        label: "Triage",
        status: "recorded",
        tone: "ok",
      };
    case "disposition": {
      const decisionCopy = proposalDecisionOutcomeCopy(
        receipt.payload.decision.outcome,
      );
      const route = receipt.payload.route;
      return {
        detail: route
          ? [receipt.payload.decision.notes, route.rationale]
              .filter(Boolean)
              .join("\n\n")
          : receipt.payload.decision.notes || receipt.summary,
        label: "Decision",
        status: decisionCopy.label,
        tone: decisionCopy.tone,
      };
    }
    case "handoff": {
      const handoffCopy = proposalHandoffResultCopy(receipt.payload.result);
      return {
        detail: receipt.payload.notes || receipt.summary,
        label: "Handoff",
        status: receipt.payload.result,
        tone: handoffCopy.tone,
      };
    }
  }
}

const sourceEventLabels: Record<ProposalOosEvent["event_type"], string> = {
  captured: "Proposal captured",
  triaged: "Review recorded",
  "disposition-recorded": "Decision recorded",
  "repository-gate-resolved": "Repository confirmed",
  "handoff-prepared": "Handoff prepared",
  "handoff-blocked": "Handoff blocked",
  "handoff-applied": "Handoff completed",
  "target-application-failed": "Target needs attention",
  "implementation-reconciled": "Implementation confirmed",
};

function proposalEventEntry(event: ProposalOosEvent): ProposalHistoryEntry {
  const decision = event.decision;
  const route = decision?.route;
  const facts = route ? [{
    label: "Destination",
    value: route.target === "delivery" ? "Delivery" : "Prototype Studio",
  }] : [];
  const references = [
    { label: "Event ID", value: event.event_id },
    { label: "Actor ID", value: event.actor.id },
    ...event.receipt_refs.map((value, index) => ({ label: `Receipt ${index + 1}`, value })),
  ];
  const status = decision?.outcome ?? event.status_after;
  return {
    detail: [decision?.notes || event.summary, route?.rationale].filter(Boolean).join("\n\n"),
    facts,
    id: event.event_id,
    label: sourceEventLabels[event.event_type] ?? "Workflow event",
    references,
    status: status.replaceAll("-", " ").replace(/^./, letter => letter.toUpperCase()),
    timestamp: event.occurred_at,
    tone: event.event_type === "handoff-blocked" || event.event_type === "target-application-failed"
      ? "warn"
      : "info",
  };
}

export function proposalSourceTimelineRows(
  proposal: ProposalWorkspaceScenario,
  history: ProposalOosHistory,
) {
  const captureEntries = history.events.some(event => event.event_type === "captured")
    ? []
    : proposalCaptureEntries(proposal);
  return [...captureEntries, ...history.events.map(proposalEventEntry)]
    .sort((left, right) => left.timestamp.localeCompare(right.timestamp) || left.id.localeCompare(right.id));
}
