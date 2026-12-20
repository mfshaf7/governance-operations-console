import { assertProposalTargetApplicationResult } from "./proposal-live-contract.ts";
import type { ProposalOosProjection, ProposalTargetApplicationResult } from "./proposal-live-types.ts";

export type TargetSource = Pick<ProposalOosProjection, "proposal_id" | "record_ref" | "record_version"> & {
  handoff_packet_ref: string;
};
type NotStarted = TargetSource & {
  application_id: string;
  schema_version: 1;
  workflow_id: "proposal-target-application";
  status: "not-started";
};

export function targetSource(projection: ProposalOosProjection): TargetSource {
  const { proposal_id, record_ref, record_version, handoff } = projection;
  return { proposal_id, record_ref, record_version, handoff_packet_ref: handoff.packet_ref ?? "" };
}

export function readTargetResult(value: unknown, proposalId: string, expected?: TargetSource): NotStarted | ProposalTargetApplicationResult {
  const number = /^idea-([1-9][0-9]*)$/.exec(proposalId)?.[1];
  const invalid = new Error("The handoff could not be matched to this proposal.");
  if (!number || !value || typeof value !== "object" || Array.isArray(value)) throw invalid;
  const data = value as Record<string, unknown>;
  if (data.application_id !== "proposal-prototype-application:proposal-" + number + ":" + number ||
      data.proposal_id !== proposalId || data.schema_version !== 1 || data.workflow_id !== "proposal-target-application") throw invalid;
  const empty = data.status === "not-started";
  const binding = (empty ? data : data.proposal) as TargetSource | undefined;
  if (binding?.proposal_id !== proposalId ||
      [binding.record_ref, binding.record_version, binding.handoff_packet_ref].some(field => typeof field !== "string" || !field.trim()) ||
      (expected && (binding.record_ref !== expected.record_ref || binding.record_version !== expected.record_version ||
        binding.handoff_packet_ref !== expected.handoff_packet_ref))) throw invalid;
  if (empty) {
    if (Object.keys(data).length !== 8) throw invalid;
    return data as NotStarted;
  }
  const result = assertProposalTargetApplicationResult(value);
  if (result.prototype_id !== "prototype:proposal-" + number || !Number.isSafeInteger(result.revision) ||
      result.revision < 1 || result.history.at(-1)?.status !== result.status) throw invalid;
  return result;
}
