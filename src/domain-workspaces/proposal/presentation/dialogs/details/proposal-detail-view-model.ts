import type { TerasDialogMetadataFact } from "@/teras";
import {
  operationEvidenceStateLabel,
  operationEvidenceStateTone,
  type OperationEvidenceSignal,
  type OperationEvidenceState,
} from "@/domain-workspaces/operation-projections";

import type { ProposalWorkspaceScenario } from "../../../read-model/proposal-workspace-read-model.ts";
import {
  proposalIngressLabel,
  proposalRouteLabel,
} from "../../shared/proposal-display-model.ts";

export function proposalEvidenceStatusLabel(state: OperationEvidenceState) {
  return operationEvidenceStateLabel(state);
}

export function proposalEvidenceTone(state: OperationEvidenceState) {
  return operationEvidenceStateTone(state);
}

export function proposalRecordEvidence(evidence: OperationEvidenceSignal) {
  if (evidence.label === "Canonical source") {
    return {
      ...evidence,
      label: "Proposal record",
      detail: evidence.state === "clear"
        ? "The current proposal record was loaded."
        : "The latest proposal record could not be verified.",
    };
  }

  if (evidence.label === "Workflow evidence" && evidence.source.kind === "receipt") {
    return { ...evidence, label: "Workflow history", detail: "A workflow event is recorded." };
  }

  const detail = evidence.source.ref === evidence.detail ? evidence.source.label : evidence.detail;
  return { ...evidence, detail: [detail, evidence.requiredAction].filter(Boolean).join(" ") };
}

export function proposalRecordSourceMetadata(
  proposal: ProposalWorkspaceScenario,
): TerasDialogMetadataFact[] {
  const updated = new Date(proposal.lastProjectionUpdate);
  return [
    { label: "Proposal", value: proposal.id },
    { label: "Source", value: proposalIngressLabel(proposal.ingress) },
    {
      label: "Updated",
      value: Number.isFinite(updated.getTime()) ? updated.toLocaleString() : "Not recorded",
    },
  ];
}

export function proposalRouteContextMetadata(
  proposal: ProposalWorkspaceScenario,
): TerasDialogMetadataFact[] {
  return [
    { label: "Destination", value: proposalRouteLabel(proposal) },
    { label: "Recorded in", value: "Proposals" },
  ];
}

export function proposalRepositoryGateMetadata(
  proposal: ProposalWorkspaceScenario,
): TerasDialogMetadataFact[] {
  const { ref, state } = proposal.repoGate;
  if (!ref || state === "blocked" || ref.startsWith("repo-request:")) return [];
  return [{ label: "Repository", value: ref.replace(/^repo:(?:\/\/)?/, "") }];
}

export function proposalRecordReferenceMetadata(
  proposal: ProposalWorkspaceScenario,
): TerasDialogMetadataFact[] {
  return [
    { label: "Record Ref", value: proposal.backendRecordId },
    { label: "Record Version", value: proposal.recordVersion },
    { label: "Read State", value: proposal.projectionState },
    {
      label: "Repository Ref",
      value: proposal.repoGate.ref ?? "Not required",
    },
    ...proposal.evidence
      .filter(evidence => evidence.label === "Workflow evidence" && Boolean(evidence.source.ref))
      .map(evidence => ({ label: "Latest workflow event", value: evidence.source.ref })),
  ];
}
