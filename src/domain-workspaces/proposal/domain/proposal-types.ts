import type { OperationEvidenceSignal } from "../../operation-contracts/operation-evidence.ts";
import type { OperationTone } from "../../operation-contracts/operation-state.ts";
import type { OperationSurfaceStatusModel } from "../../operation-contracts/surface-status.ts";

export type ProposalIngressKind = "agent" | "api" | "console" | "system";

export const proposalRegisterStatuses = [
  "captured", "done", "parked", "retired", "triaged", "ready-to-route",
  "waiting-on-repository", "waiting-on-source",
] as const;

export type ProposalWorkspaceScenarioStatus = typeof proposalRegisterStatuses[number];

export type ProposalWorkspaceScenarioKind =
  | "handoff-review-current"
  | "operator-capture-current"
  | "parked-decision-revisitable"
  | "repository-gate-blocked"
  | "source-context-stale";

export type ProposalWorkspaceScenario = {
  creationKnown?:boolean;
  deliveryLink?: ProposalDeliveryLink;
  sourceStatus?: string;
  backendRecordId: string;
  bodyPreview: string;
  recordedTriage?: { summary: string; sourceRef: string; sourceRevision: string };
  evidence: ProposalWorkspaceScenarioEvidence[];
  handoffRule: string;
  id: string;
  ingress: ProposalIngressKind;
  lastEvent: string;
  lastProjectionUpdate: string;
  owner: string;
  projectionState: "current" | "error" | "offline" | "stale" | "syncing";
  recordVersion: string;
  repoGate: {
    confirmationPending?: boolean;
    detail: string;
    mode: "existing" | "new" | "not-required";
    owner: string | null;
    ref: string | null;
    state: "blocked" | "clear" | "not-required";
  };
  recordedAt: string;
  routeTarget: "Delivery" | "Prototype" | "Workspace Proposals";
  scenarioKind: ProposalWorkspaceScenarioKind;
  status: ProposalWorkspaceScenarioStatus;
  title: string;
  tone: OperationTone;
};

export type ProposalDeliveryLink = {
  recordRef: string;
  status: "new" | "ready" | "in-progress" | "blocked" | "done" | "parked" | "retired" | null;
  observedAt: string;
  sourceState: "current" | "unavailable";
};

export function proposalWorkflowClosed(proposal: Pick<ProposalWorkspaceScenario, "status" | "deliveryLink" | "projectionState">) {
  return proposal.status === "done" || proposal.status === "retired" ||
    (proposal.status === "waiting-on-source" && proposal.projectionState === "current" && Boolean(proposal.deliveryLink));
}

export type ProposalWorkspaceScenarioEvidence = OperationEvidenceSignal;

export type ProposalWorkspaceSummaryMetric = {
  id: string;
  label: string;
  tone: OperationTone;
  value: string;
};

export type ProposalWorkspaceActivityItem = {
  detail: string;
  label: string;
  tone: OperationTone;
  when: string;
};

export type ProposalWorkspaceScenarioCoverage = {
  kind: ProposalWorkspaceScenarioKind;
  operatorState: "blocked" | "current" | "read-only" | "ready" | "stale";
  proves: string;
  status: ProposalWorkspaceScenarioStatus;
};

export type ProposalWorkspaceReadModel = {
  activities: ProposalWorkspaceActivityItem[];
  proposals: ProposalWorkspaceScenario[];
  scenarioCoverage: ProposalWorkspaceScenarioCoverage[];
  summary: ProposalWorkspaceSummaryMetric[];
  workspaceStatus: OperationSurfaceStatusModel;
};
