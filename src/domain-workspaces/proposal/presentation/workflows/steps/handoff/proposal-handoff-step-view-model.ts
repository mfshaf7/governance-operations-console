import type { TargetCheck } from "../../../../live-runtime/use-proposal-target-read.ts";
import { repositoryCoordinatesFromUrl } from "../../../../../operation-contracts/repository-provider-reference.ts";
import { proposalWorkflowTextValid } from "../../../../work-model/proposal-text-limits.ts";
import type { ConfirmedProposalHandoff, ProposalTargetApplicationResult } from "../../../../live-runtime/proposal-live-types.ts";

import type { ProposalRepositoryGateResolution } from "../../../../../operation-integrations/proposal-repository-request-projection.ts";
import type { ProposalRepositoryFulfilment } from "../../../../../operation-integrations/use-proposal-repository-fulfilment.ts";
import {
  proposalUsesPrototypeStudio,
  type ProposalDecisionDraft,
  type ProposalRouteSelectionDraft,
} from "../../../../work-model/proposal-disposition-model.ts";
import {
  proposalHandoffRepositoryGateLocked,
  type ProposalHandoffDraft,
} from "../../../../work-model/proposal-handoff-model.ts";
import type { ProposalWorkflowConfirmation } from "../../session/proposal-workflow-confirmation-panel.tsx";

export type ProposalHandoffStepProjection = {
  canApply: boolean;
  confirmation: ProposalWorkflowConfirmation;
  handoffRecorded: boolean;
  primaryActionLabel: string;
  repositoryGateBlocked: boolean;
  targetApplicationCanCancel: boolean;
  workflowBlocked: boolean;
};

function handoffRepositoryName(ref?: string | null) {
  const repository = ref?.trim();
  return repository && !repository.startsWith("repo-request:")
    ? repository.replace(/^repo:(?:\/\/)?/, "")
    : null;
}

export function proposalHandoffReceivedRecord(handoff: ConfirmedProposalHandoff | null) {
  if (!handoff) return null;

  if (handoff.target === "delivery") {
    const id = /^openproject:\/\/work_packages\/([1-9][0-9]*)$/.exec(handoff.recordRef)?.[1];
    return id ? { label: `Epic #${id}`, actionLabel: "Open Work Design" } : null;
  }

  const id = /^record:\/\/prototype-captures\/([a-z0-9-]+)$/.exec(handoff.recordRef)?.[1];
  return id ? { label: `Prototype entry · ${id}`, actionLabel: "Open Prototype" } : null;
}

export function proposalHandoffSummaryFacts({
  decisionDraft,
  receivedRecord,
  repositoryFulfilment,
  repositoryGateResolution,
  routeSelectionDraft,
}: {
  decisionDraft: ProposalDecisionDraft;
  receivedRecord: ReturnType<typeof proposalHandoffReceivedRecord>;
  repositoryFulfilment: ProposalRepositoryFulfilment | null;
  repositoryGateResolution?: ProposalRepositoryGateResolution | null;
  routeSelectionDraft: ProposalRouteSelectionDraft;
}) {
  const routeRecorded = Boolean(routeSelectionDraft.appliedAt);
  const awaitingRepository = routeRecorded && routeSelectionDraft.repoMode === "new" && !repositoryGateResolution;
  const readyToConfirm = awaitingRepository && repositoryFulfilment?.status === "confirmation-pending";
  const repositoryName = handoffRepositoryName(repositoryGateResolution?.resolvedRepoRef ?? routeSelectionDraft.repoRef) ??
    (readyToConfirm ? repositoryFulfilment.repositoryName : null);
  const source = !routeRecorded ? "Not recorded" : proposalUsesPrototypeStudio(routeSelectionDraft)
    ? "Prototype Studio"
    : repositoryName ?? (awaitingRepository
      ? readyToConfirm ? "Repository ready to confirm" : "New repository required"
      : routeSelectionDraft.routeTarget === "Delivery" && routeSelectionDraft.repoMode === "not-required"
        ? "No repository needed"
        : "Source location needs review");
  const outcomes = { accepted: "Accepted", parked: "Parked", rejected: "Rejected" };
  const facts = [
    {
      label: "Decision",
      value: decisionDraft.appliedAt ? outcomes[decisionDraft.outcome] : "Not recorded",
    },
    {
      label: "Destination",
      value: !routeRecorded ? "Not recorded" : routeSelectionDraft.routeTarget === "Prototype" ? "Prototype Studio" : routeSelectionDraft.routeTarget,
    },
    {
      label: "Source",
      value: source,
      detail: awaitingRepository && repositoryName ? "Confirmation pending" : undefined,
    },
  ];
  if (receivedRecord) facts.push({ label: "Received as", value: receivedRecord.label });
  return facts;
}

function repositoryHandoffBlockDescription(route: ProposalRouteSelectionDraft, fulfilment: ProposalRepositoryFulfilment | null) {
  if (route.routeTarget === "Prototype" && route.repoMode === "not-required") {
    return "The recorded decision needs a Prototype source location before handoff.";
  }
  if (route.repoMode !== "new") return "Confirm the selected repository before handing off.";

  const name = handoffRepositoryName(route.repoRef) ??
    (fulfilment?.status === "confirmation-pending" ? fulfilment.repositoryName : null);
  if (name?.startsWith("https://")) {
    try {
      const { owner, name: repo } = repositoryCoordinatesFromUrl(name);
      return `Confirm ${owner}/${repo} in Repositories to continue.`;
    } catch {
      return "Open the existing request in Repositories to check the source before confirmation.";
    }
  }
  if (name) return `Confirm ${name} in Repositories to continue.`;

  switch (fulfilment?.status) {
    case "checking": return "Checking the repository request for this proposal.";
    case "confirmation-pending": return "A repository is ready to confirm. Open the request to review it.";
    case "in-progress": return "The repository request is in progress. Open it to check the result.";
    case "needs-review": return "The repository request needs attention. Open it to review the existing attempt.";
    case "needs-repository": return "A repository is required. Open the request to create or attach one, then confirm it.";
    default: return "A repository must be confirmed before handoff. Open the request to check its progress.";
  }
}

export function proposalHandoffStepProjection({
  draft,
  readOnly,
  repositoryGateResolution,
  repositoryFulfilment = null,
  routeSelectionDraft,
  targetApplication,
  targetCheck,
  targetApplicationError,
  targetApplicationPending = false,
  workflowReady,
}: {
  draft: ProposalHandoffDraft;
  readOnly: boolean;
  repositoryGateResolution?: ProposalRepositoryGateResolution | null;
  repositoryFulfilment?: ProposalRepositoryFulfilment | null;
  routeSelectionDraft: ProposalRouteSelectionDraft;
  targetApplication?: ProposalTargetApplicationResult | null;
  targetCheck?: TargetCheck | null;
  targetApplicationError?: string | null;
  targetApplicationPending?: boolean;
  workflowReady: boolean;
}): ProposalHandoffStepProjection {
  const handoffRecorded = Boolean(draft.appliedAt);
  const sourceReviewBlocked = readOnly && !handoffRecorded;
  const repositoryGateBlocked = proposalHandoffRepositoryGateLocked(
    routeSelectionDraft,
    repositoryGateResolution,
  );
  const workflowBlocked = !workflowReady || sourceReviewBlocked;
  const handoffNotesReady =
    !workflowBlocked && !repositoryGateBlocked && proposalWorkflowTextValid(draft.notes);
  const prototypeTarget = routeSelectionDraft.routeTarget === "Prototype";
  const targetTerminalFailure = new Set([
    "cancelled",
    "rejected",
    "requires-action",
  ]).has(targetApplication?.status ?? "");
  const canApply =
    !handoffRecorded &&
    !workflowBlocked &&
    !repositoryGateBlocked &&
    proposalWorkflowTextValid(draft.notes) &&
    !targetCheck && targetApplication?.status !== "succeeded" &&
    !targetApplicationPending &&
    !(prototypeTarget && targetTerminalFailure);
  let confirmation: ProposalWorkflowConfirmation = {
    title: "Add handoff notes", description: "Add notes for the receiving workspace before sending the handoff.",
    statusLabel: "Notes needed", tone: "warn",
  };
  if (handoffRecorded) {
    confirmation = draft.result === "blocked"
      ? { title: "Handoff block recorded", description: "Review the recorded blocker in History.", statusLabel: "Blocked", tone: "warn" }
      : { title: "Handoff recorded", description: "The receiving workspace has confirmed the handoff.", statusLabel: "Recorded", tone: "ok" };
  } else if (sourceReviewBlocked) {
    confirmation = { title: "Source review required", description: "Review the current proposal before handing it off.", statusLabel: "Locked", tone: "warn" };
  } else if (workflowBlocked) {
    confirmation = { title: "Previous step incomplete", description: "Complete Triage and Disposition before handing off.", statusLabel: "Locked", tone: "warn" };
  } else if (repositoryGateBlocked) {
    confirmation = {
      title: repositoryFulfilment?.status === "checking" ? "Repository request" : "Handoff blocked",
      checking: repositoryFulfilment?.status === "checking",
      statusLabel: repositoryFulfilment?.status === "checking" ? "Checking" : "Blocked",
      tone: repositoryFulfilment?.status === "checking" ? "info" : "warn",
      description: repositoryHandoffBlockDescription(routeSelectionDraft, repositoryFulfilment),
    };
  } else if (targetCheck) {
    confirmation = targetCheck.state === "checking"
      ? { title: "Prototype handoff", checking: true, description: "Looking for an existing Prototype handoff…", statusLabel: "Checking", tone: "info" }
      : { title: "Handoff status unavailable", statusLabel: "Check needed", tone: "warn",
          description: targetCheck.state === "denied" ? "Check your access to this handoff, then retry."
            : "We couldn’t confirm whether this proposal was already sent. Retry to check again." };
  } else if (targetApplicationError || targetTerminalFailure) {
    confirmation = { title: "Handoff needs attention", description: "Check the existing Prototype handoff and its current result.", statusLabel: "Action needed", tone: "warn" };
  } else if (targetApplication?.status === "review-required") {
    confirmation = { title: "Waiting for Prototype review", description: "Check handoff status after the pull request is reviewed and merged.", statusLabel: "In review", tone: "warn" };
  } else if (targetApplicationPending || targetApplication) {
    confirmation = { title: "Handoff in progress", description: "Confirmation appears when the receiving workspace records the handoff.", statusLabel: "Pending", tone: "info" };
  } else if (handoffNotesReady) {
    confirmation = { title: "Ready to hand off", description: "Send the handoff to the selected workspace.", statusLabel: "Ready", tone: "info" };
  }
  const primaryActionLabel = !prototypeTarget
    ? "Send to Delivery Intake"
    : targetCheck
      ? targetCheck.state === "checking" ? "Checking handoff…" : "Handoff unavailable"
    : targetApplicationPending
      ? "Working…"
      : targetApplication?.status === "review-required"
        ? "Check review status"
        : targetApplication?.status === "succeeded"
          ? "Handed off to Prototype Studio"
          : targetApplication
            ? "Check handoff status"
            : "Start handoff to Prototype Studio";

  return {
    canApply,
    confirmation,
    handoffRecorded,
    primaryActionLabel,
    repositoryGateBlocked,
    targetApplicationCanCancel:
      prototypeTarget && !targetCheck &&
      !targetApplicationPending &&
      new Set(["accepted", "preparing", "review-required"]).has(
        targetApplication?.status ?? "",
      ),
    workflowBlocked,
  };
}
