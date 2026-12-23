import { proposalWorkflowClosed } from "../domain/proposal-types.ts";
import type { ProposalWorkspaceScenario } from "./proposal-workspace-read-model.ts";

export const proposalReviewOwner = "Workspace Proposals";
export const proposalReviewAuthority = "workspace-proposals";

export function proposalReviewLabels(status: "captured" | "triaged" | "ready-to-route") {
  const move = proposalRequiredMove({status, projectionState:"current", repoGate:{}});
  return ["review", proposalReviewOwner, proposalReviewAuthority, move.title];
}

export type ProposalRequiredMove = Readonly<{
  buttonLabel: string;
  description: string;
  statusTitle: string;
  target: "disposition" | "handoff" | "history" | "triage";
  title: string;
  tone: "info" | "muted" | "ok" | "warn";
}>;

export function proposalRequiredMove(
  proposal: Pick<ProposalWorkspaceScenario, "status" | "projectionState" | "deliveryLink"> & {
    repoGate: Pick<ProposalWorkspaceScenario["repoGate"], "confirmationPending">;
  },
): ProposalRequiredMove {
  switch (proposal.status) {
    case "captured":
      return {
        buttonLabel: "Start Triage",
        description:
          "Open triage source review before Disposition records accepted, parked, or rejected.",
        statusTitle: "Triage Required",
        target: "triage",
        title: "Start Triage",
        tone: "warn",
      };
    case "done":
      return {
        buttonLabel: "Open History",
        description:
          "Review the Proposal decision and any recorded transfer evidence.",
        statusTitle: "Proposal Complete",
        target: "history",
        title: "Review Proposal History",
        tone: "ok",
      };
    case "retired":
      return {
        buttonLabel: "Open History",
        description: "The linked Delivery initiative was retired. Review its recorded history; no new Proposal route is required.",
        statusTitle: "Delivery Retired",
        target: "history",
        title: "Review Retired Delivery",
        tone: "muted",
      };
    case "parked":
      return {
        buttonLabel: "Revisit Decision",
        description:
          "Open Disposition to accept, reject, or keep this proposal parked with decision notes.",
        statusTitle: "Parked Proposal",
        target: "disposition",
        title: "Revisit Parked Proposal",
        tone: "warn",
      };
    case "triaged":
      return {
        buttonLabel: "Open Disposition",
        description:
          "Triage is recorded. Review the outcome, route, and repository handling.",
        statusTitle: "Disposition Required",
        target: "disposition",
        title: "Record Disposition",
        tone: "warn",
      };
    case "ready-to-route":
      return {
        buttonLabel: "Open Handoff",
        description: "Record the handoff review for this route-clear proposal.",
        statusTitle: "Handoff Review",
        target: "handoff",
        title: "Review Handoff",
        tone: "warn",
      };
    case "waiting-on-repository":
      if (proposal.repoGate.confirmationPending) {
        return {
          buttonLabel: "Open Handoff",
          description: "Open Handoff and follow the existing request to finish confirmation in Repositories.",
          statusTitle: "Repository confirmation pending",
          target: "handoff",
          title: "Confirm the repository",
          tone: "warn",
        };
      }
      return {
        buttonLabel: "Open Handoff",
        description:
          "Review the repository gate that blocks the selected route from handoff.",
        statusTitle: "Repository Gate Blocks Handoff",
        target: "handoff",
        title: "Review Repository Gate",
        tone: "warn",
      };
    case "waiting-on-source":
      if (proposalWorkflowClosed(proposal)) {
        return {
          buttonLabel: "Open History",
          description: "This Proposal links to Delivery. You can review its history while the Delivery status is unavailable.",
          statusTitle: "Delivery status unavailable",
          target: "history",
          title: "Review Proposal History",
          tone: "warn",
        };
      }
      return {
        buttonLabel: "Review Source Gap",
        description:
          "Review the missing source context before triage or route decisions continue.",
        statusTitle: "Waiting On Source",
        target: "triage",
        title: "Review Source Gap",
        tone: "warn",
      };
  }
}
