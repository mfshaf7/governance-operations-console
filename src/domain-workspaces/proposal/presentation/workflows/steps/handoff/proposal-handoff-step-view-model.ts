import { proposalWorkflowTextValid } from "../../../../work-model/proposal-text-limits.ts";
import type { TerasTone } from "@/teras";
import type { ProposalTargetApplicationResult } from "../../../../live-runtime/proposal-live-types.ts";

import type { ProposalRepositoryGateResolution } from "../../../../../operation-integrations/proposal-repository-request-projection.ts";
import {
  proposalRouteSelectionHasRepositoryGate,
  proposalUsesPrototypeStudio,
  type ProposalRouteSelectionDraft,
} from "../../../../work-model/proposal-disposition-model.ts";
import {
  proposalHandoffRepositoryGateLocked,
  proposalHandoffResultCopy,
  type ProposalHandoffDraft,
} from "../../../../work-model/proposal-handoff-model.ts";

export type ProposalHandoffStepProjection = {
  canApply: boolean;
  handoffActionDescription: string;
  handoffPanelTitle: string;
  handoffRecorded: boolean;
  handoffStatusLabel: string;
  handoffTone: TerasTone;
  primaryActionLabel: string;
  repositoryGateBlocked: boolean;
  repositoryGateRef: string;
  repositoryGateResolved: boolean;
  targetApplicationCanCancel: boolean;
  workflowBlocked: boolean;
};

export function proposalHandoffRouteStateMetadata({
  repositoryGateRef,
  repositoryGateResolved,
  routeSelectionDraft,
}: {
  repositoryGateRef?:string;
  repositoryGateResolved: boolean;
  routeSelectionDraft: ProposalRouteSelectionDraft;
}) {
  const repository = repositoryGateResolved ? repositoryGateRef : routeSelectionDraft.repoRef;
  const repositoryName = repository && !repository.startsWith("repo-request:")
    ? repository.replace(/^repo:(?:\/\/)?/, "")
    : null;
  const awaitingRepository = routeSelectionDraft.repoMode === "new" && !repositoryGateResolved;
  const source = proposalUsesPrototypeStudio(routeSelectionDraft)
    ? "Prototype Studio"
    : repositoryName ?? (awaitingRepository
      ? "New repository required"
      : routeSelectionDraft.routeTarget === "Delivery" && routeSelectionDraft.repoMode === "not-required"
        ? "No repository needed"
        : "Source location needs review");
  return [
    {
      label: "Destination",
      value: routeSelectionDraft.routeTarget === "Prototype" ? "Prototype Studio" : routeSelectionDraft.routeTarget,
    },
    {
      label: "Source",
      value: source,
      detail: awaitingRepository
        ? repositoryName ? "This repository is recorded. Confirmation is still pending." : "No repository has been confirmed for this proposal yet."
        : undefined,
    },
  ];
}

export function proposalHandoffStepProjection({
  draft,
  readOnly,
  repositoryGateResolution,
  routeSelectionDraft,
  targetApplication,
  targetApplicationPending = false,
  workflowReady,
}: {
  draft: ProposalHandoffDraft;
  readOnly: boolean;
  repositoryGateResolution?: ProposalRepositoryGateResolution | null;
  routeSelectionDraft: ProposalRouteSelectionDraft;
  targetApplication?: ProposalTargetApplicationResult | null;
  targetApplicationPending?: boolean;
  workflowReady: boolean;
}): ProposalHandoffStepProjection {
  const handoffRecorded = Boolean(draft.appliedAt);
  const sourceReviewBlocked = readOnly && !handoffRecorded;
  const handoffCopy = proposalHandoffResultCopy(draft.result);
  const routeHasRepositoryGate =
    proposalRouteSelectionHasRepositoryGate(routeSelectionDraft);
  const repositoryGateResolved = Boolean(repositoryGateResolution);
  const repositoryGateBlocked = proposalHandoffRepositoryGateLocked(
    routeSelectionDraft,
    repositoryGateResolution,
  );
  const repositoryGateRef =
    repositoryGateResolution?.resolvedRepoRef ||
    routeSelectionDraft.repoRef ||
    (routeSelectionDraft.routeTarget === "Prototype" && routeSelectionDraft.repoMode === "not-required"
      ? "No source home recorded" : routeHasRepositoryGate ? "Not resolved" : "Not required");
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
    !targetApplicationPending &&
    !(prototypeTarget && targetTerminalFailure);
  const handoffTone: TerasTone = handoffRecorded
    ? handoffCopy.tone
    : workflowBlocked
      ? "warn"
      : repositoryGateBlocked
        ? "warn"
        : handoffNotesReady
          ? "ok"
          : "warn";
  const handoffPanelTitle = handoffRecorded
    ? draft.result === "blocked"
      ? "Handoff Block Recorded"
      : "Handoff Review Recorded"
    : sourceReviewBlocked
      ? "Source Review Required"
      : workflowBlocked
        ? "Previous Step Incomplete"
        : prototypeTarget && routeSelectionDraft.repoMode === "not-required"
          ? "Prototype source is missing"
        : repositoryGateBlocked
          ? "Waiting for repository setup"
          : handoffNotesReady ? "Ready to hand off" : "Add handoff notes";
  const handoffStatusLabel = handoffRecorded
    ? handoffCopy.statusLabel
    : sourceReviewBlocked
      ? "source review"
      : workflowBlocked
        ? "locked"
        : repositoryGateBlocked
          ? "locked"
          : handoffNotesReady
            ? "ready to apply"
            : "notes needed";
  const handoffActionDescription = handoffRecorded
    ? draft.result === "blocked"
      ? "Handoff block is recorded. Reopen History for review."
      : "Handoff review is recorded. Reopen History for review."
    : sourceReviewBlocked
      ? "Review the source proposal before applying Handoff."
      : workflowBlocked
        ? "Complete Triage and Disposition before applying handoff."
        : prototypeTarget && routeSelectionDraft.repoMode === "not-required"
          ? "The recorded decision has no source location. Handoff is unavailable until the proposal owner corrects the record."
        : repositoryGateBlocked
          ? "Confirm the repository for this proposal before handing it off."
          : handoffNotesReady
            ? "Record the handoff and continue to the selected destination."
            : "Add handoff notes before applying the handoff.";
  const primaryActionLabel = !prototypeTarget
    ? "Hand off to Delivery"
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
    handoffActionDescription,
    handoffPanelTitle,
    handoffRecorded,
    handoffStatusLabel,
    handoffTone,
    primaryActionLabel,
    repositoryGateBlocked,
    repositoryGateRef,
    repositoryGateResolved,
    targetApplicationCanCancel:
      prototypeTarget &&
      !targetApplicationPending &&
      new Set(["accepted", "preparing", "review-required"]).has(
        targetApplication?.status ?? "",
      ),
    workflowBlocked,
  };
}
