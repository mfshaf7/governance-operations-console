import { proposalPreviewDeliveryHistory } from "../read-model/fixtures/proposal-scenarios.fixture.ts";
import type { ProposalWorkflowApplyPayload } from "../work-model/proposal-workflow-command-model.ts";
import type { ProposalWorkflowLocalReceipt } from "./proposal-runtime-model.ts";

export const proposalPreviewHistoryReceipts = Object.fromEntries(
  proposalPreviewDeliveryHistory.map(proposal => {
    function receipt(payload: ProposalWorkflowApplyPayload, recordedAt: string, summary: string): ProposalWorkflowLocalReceipt {
      return {
        commandName: `proposal.${payload.step}.apply`,
        kind: "workflow",
        payload,
        proposalId: proposal.id,
        receiptId: `${proposal.backendRecordId}/${payload.step}`,
        recordedAt,
        resultState: "recorded",
        schemaVersion: 1,
        sourceBackendRecordId: proposal.backendRecordId,
        sourceProjectionState: proposal.projectionState,
        sourceRecordVersion: proposal.recordVersion,
        step: payload.step,
        summary,
      };
    }

    return [proposal.id, [
      receipt(
        { step: "triage", advisorDraft: "", advisorPrompt: "", summary: "The change is ready to plan in Delivery." },
        "2026-06-20T09:00:00Z",
        "Triage recorded",
      ),
      receipt({
        step: "disposition",
        decision: { advisorDraft: "", advisorPrompt: "", notes: "Accept the change for Delivery in the existing repository.", outcome: "accepted" },
        route: {
          rationale: proposal.handoffRule,
          repoMode: proposal.repoGate.mode,
          repoOwner: proposal.repoGate.owner ?? "",
          repoRef: proposal.repoGate.ref ?? "",
          routeTarget: "Delivery",
        },
      }, "2026-06-20T10:00:00Z", "Disposition recorded"),
      receipt(
        { step: "handoff", result: "ready", notes: "The reviewed scope and confirmed repository are ready for Delivery." },
        "2026-06-20T12:00:00Z",
        "Delivery handoff recorded",
      ),
    ]];
  }),
);
