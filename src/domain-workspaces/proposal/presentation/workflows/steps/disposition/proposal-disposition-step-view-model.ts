import { proposalWorkflowTextValid } from "../../../../work-model/proposal-text-limits.ts";
import type { TerasTone } from "@/teras";
import { proposalWorkflowClosed } from "../../../../domain/proposal-types.ts";
import { repositoryOwnerRepoCatalogOptions } from "@/domain-workspaces/operation-integrations/repository-owner-repo-catalog-projection";

import {
  proposalDecisionOutcomeCopy,
  proposalRouteSelectionComplete,
  proposalRouteSelectionHasRepositoryGate,
  proposalRouteSelectionRepoModeLabel,
  proposalRouteSelectionSupportsRepository,
  proposalRouteSelectionTone,
  proposalUsesPrototypeStudio,
  type ProposalRepositoryChoice,
  type ProposalDecisionDraft,
  type ProposalDecisionOutcome,
  type ProposalRouteSelectionDraft,
  type ProposalRouteSelectionRepoMode,
  type ProposalRouteSelectionTarget,
} from "../../../../work-model/proposal-disposition-model.ts";
import type { ProposalWorkspaceScenario } from "../../../../read-model/proposal-workspace-read-model.ts";
import type { ProposalWorkflowConfirmation } from "../../session/proposal-workflow-confirmation-panel.tsx";

export type ProposalDispositionChoiceOption<TId extends string> = {
  id: TId;
  label: string;
  tone: TerasTone;
};

export type ProposalRegisteredRepoOption = {
  label: string;
  owner: string;
  value: string;
};

export type ProposalDispositionStepProjection = ReturnType<
  typeof proposalDispositionStepProjection
>;

export const proposalDispositionOutcomeOptions: Array<
  ProposalDispositionChoiceOption<ProposalDecisionOutcome>
> = [
  { id: "accepted", label: "Accept", tone: "ok" },
  { id: "parked", label: "Park", tone: "muted" },
  { id: "rejected", label: "Reject", tone: "danger" },
];

export const proposalDispositionRouteOptions: Array<
  ProposalDispositionChoiceOption<ProposalRouteSelectionTarget>
> = [
  { id: "Delivery", label: "Delivery", tone: "ok" },
  { id: "Prototype", label: "Prototype", tone: "info" },
];

export const proposalDispositionRepoModeOptions: Array<
  ProposalDispositionChoiceOption<ProposalRouteSelectionRepoMode>
> = [
  { id: "existing", label: "Existing Repo", tone: "ok" },
  { id: "new", label: "New Repo", tone: "warn" },
  { id: "not-required", label: "Not Required", tone: "muted" },
];

export const proposalRegisteredRepoOptions: ProposalRegisteredRepoOption[] =
  repositoryOwnerRepoCatalogOptions().map((repo) => ({
    label: repo.label,
    owner: repo.owner,
    value: `repo://${repo.valueKey}`,
  }));

export function proposalRegisteredRepoSelectOptions(repositories = proposalRegisteredRepoOptions): Array<{
  label: string;
  value: string;
}> {
  return [
    { label: "Select repository", value: "" },
    ...repositories.map((repo) => ({
      label: repo.label,
      value: repo.value,
    })),
  ];
}

export function proposalDispositionRouteChoiceOptions({
  dispositionCompleted,
  routeSelectionDraft,
}: {
  dispositionCompleted: boolean;
  routeSelectionDraft: ProposalRouteSelectionDraft;
}) {
  return proposalDispositionRouteOptions.map((option) => ({
    ...option,
    confirmed:
      dispositionCompleted && routeSelectionDraft.routeTarget === option.id,
  }));
}

export function proposalDispositionRepoModeChoiceOptions({
  dispositionCompleted,
  routeSelectionDraft,
}: {
  dispositionCompleted: boolean;
  routeSelectionDraft: ProposalRouteSelectionDraft;
}) {
  const options: ProposalDispositionChoiceOption<ProposalRepositoryChoice>[] =
    routeSelectionDraft.routeTarget === "Prototype"
      ? [{ id: "studio", label: "Prototype Studio", tone: "info" },
          ...proposalDispositionRepoModeOptions.filter(option => option.id !== "not-required" ||
            (dispositionCompleted && routeSelectionDraft.repoMode === "not-required"))]
      : proposalDispositionRepoModeOptions;
  const selected = proposalUsesPrototypeStudio(routeSelectionDraft) ? "studio" : routeSelectionDraft.repoMode;
  return options.map((option) => ({
    ...option,
    confirmed:
      dispositionCompleted && selected === option.id,
  }));
}

export function proposalDispositionOutcomeChoiceOptions({
  decisionDraft,
  dispositionCompleted,
}: {
  decisionDraft: ProposalDecisionDraft;
  dispositionCompleted: boolean;
}) {
  return proposalDispositionOutcomeOptions.map((option) => ({
    ...option,
    confirmed: dispositionCompleted && decisionDraft.outcome === option.id,
  }));
}

export function proposalDispositionDecisionDescription({
  collapsed,
  description,
}: {
  collapsed: boolean;
  description: string;
}) {
  return collapsed ? undefined : description;
}

export function proposalDispositionRoutePanelProjection(accepting: boolean) {
  return {
    description: accepting
      ? "Choose the route target and repository handling that handoff will review."
      : "This outcome closes routing. Handoff stays locked unless the proposal is accepted.",
    title: accepting ? "Route and repository" : "Route closed",
  };
}

export function proposalDispositionStepProjection({
  existingRepositoryReady,
  registeredRepositories = proposalRegisteredRepoOptions,
  decisionDraft,
  proposal,
  readOnly,
  routeSelectionDraft,
}: {
  existingRepositoryReady: boolean;
  registeredRepositories?: ProposalRegisteredRepoOption[];
  decisionDraft: ProposalDecisionDraft;
  proposal: ProposalWorkspaceScenario;
  readOnly: boolean;
  routeSelectionDraft: ProposalRouteSelectionDraft;
}) {
  const dispositionRecorded = Boolean(
    decisionDraft.appliedAt &&
    (decisionDraft.outcome !== "accepted" || routeSelectionDraft.appliedAt),
  );
  const dispositionReadModelReadOnly = readOnly && !dispositionRecorded;
  const dispositionCompleted =
    dispositionRecorded || dispositionReadModelReadOnly;
  const accepting = decisionDraft.outcome === "accepted";
  const outcomeChosen = Boolean(decisionDraft.outcomeChosen || decisionDraft.appliedAt || routeSelectionDraft.appliedAt);
  const routeSupportsRepository =
    accepting &&
    proposalRouteSelectionSupportsRepository(routeSelectionDraft.routeTarget);
  const routeHasRepositoryGate =
    accepting && proposalRouteSelectionHasRepositoryGate(routeSelectionDraft);
  const selectedRepo =
    registeredRepositories.find(
      (repo) => repo.value === routeSelectionDraft.repoRef,
    ) ?? null;
  const routeComplete =
    !accepting || proposalRouteSelectionComplete(routeSelectionDraft);
  const notesComplete = proposalWorkflowTextValid(decisionDraft.notes);
  const sourceParkedRevisit =
    proposal.status === "parked" && !dispositionRecorded;
  const repositoryReady = !accepting || routeSelectionDraft.repoMode !== "existing" || existingRepositoryReady;
  const canApply = !dispositionCompleted && outcomeChosen && routeComplete && notesComplete && repositoryReady;
  const decisionCopy = proposalDecisionOutcomeCopy(decisionDraft.outcome);
  const confirmation: ProposalWorkflowConfirmation = dispositionRecorded
    ? {
        title: "Decision recorded",
        statusLabel: "Recorded",
        tone: "ok",
        description: accepting
          ? `The decision and route to ${routeSelectionDraft.routeTarget === "Prototype" ? "Prototype Studio" : "Delivery"} are recorded.`
          : `The proposal was ${decisionCopy.label}.`,
      }
    : dispositionReadModelReadOnly
      ? {
          title: "Review decision",
          statusLabel: "Read-only",
          tone: "muted",
          description: proposalWorkflowClosed(proposal)
            ? "Review the decision details available for this closed workflow."
            : "Review the current proposal before recording a decision.",
        }
      : {
          title: canApply ? "Ready to record" : "Decision needed",
          statusLabel: canApply ? "Ready" : "Pending",
          tone: canApply ? "info" : "warn",
          description: !outcomeChosen
            ? "Choose an outcome and add decision notes."
            : !routeComplete
              ? "Complete the destination and source choices for this decision."
              : !notesComplete
                ? "Complete the required decision notes."
                : !repositoryReady
                  ? "Verify the selected repository before recording the decision."
                  : "Use Record decision to save the outcome.",
        };
  const dispositionTone: TerasTone = proposalWorkflowClosed(proposal)
    ? proposal.tone
    : dispositionCompleted
    ? accepting
      ? proposalRouteSelectionTone(routeSelectionDraft)
      : decisionCopy.tone
    : canApply
      ? accepting
        ? proposalRouteSelectionTone(routeSelectionDraft)
        : decisionCopy.tone
      : "warn";
  const statusLabel = dispositionRecorded
    ? "recorded"
    : dispositionReadModelReadOnly
      ? "read-only"
      : !outcomeChosen
        ? "outcome needed"
        : !routeComplete
          ? "route needed"
          : !notesComplete
            ? "notes needed"
            : !repositoryReady
              ? "repository check needed"
              : "ready";
  const actionLabel = dispositionRecorded
    ? "Disposition Recorded"
    : dispositionReadModelReadOnly
      ? "Disposition Complete"
      : canApply
        ? sourceParkedRevisit
          ? "Record Revisit"
          : "Record Disposition"
        : "Complete Required Fields";
  const advisorDraft = decisionDraft.advisorDraft ?? "";
  const advisorPrompt = decisionDraft.advisorPrompt ?? "";
  const decisionDescription = proposalWorkflowClosed(proposal)
    ? "Read the recorded decision. This Proposal workflow is closed."
    : sourceParkedRevisit
      ? "Choose whether to accept, reject, or keep this proposal parked. Decision notes are required."
      : "Choose the proposal outcome and record the required decision notes.";
  const decisionTitle = dispositionRecorded
    ? "Receipt Recorded"
    : dispositionReadModelReadOnly
      ? "Disposition Complete"
      : sourceParkedRevisit
        ? "Revisit Decision"
        : decisionCopy.title;
  const advisorStatusLabel = dispositionCompleted ? "read-only" : "draft-only";
  const advisorStatusTitle = dispositionCompleted
    ? "Disposition is recorded or projected; advisor drafting is locked for review."
    : "Advisor output is draft-only and cannot record Disposition.";
  const advisorStatusTone: TerasTone = dispositionCompleted ? "ok" : "warn";
  const progressTitle = dispositionRecorded
    ? "Disposition Recorded"
    : dispositionReadModelReadOnly
      ? proposalWorkflowClosed(proposal)
        ? "Completed Disposition"
        : "Disposition Ready"
      : sourceParkedRevisit
        ? "Revisit Decision"
        : canApply
          ? "Record Disposition"
          : "Complete Disposition";

  return {
    accepting,
    actionLabel,
    advisorDraft,
    advisorPrompt,
    advisorTranscript: proposalDispositionAdvisorTranscript({
      advisorDraft,
      proposal,
    }),
    canApply,
    confirmation,
    decisionCopy,
    decisionDescription,
    decisionTitle,
    dispositionCompleted,
    dispositionReadModelReadOnly,
    dispositionRecorded,
    dispositionTone,
    notesComplete,
    outcomeChosen,
    routeComplete,
    routeHasRepositoryGate,
    routeSupportsRepository,
    selectedRepo,
    sourceParkedRevisit,
    advisorStatusLabel,
    advisorStatusTitle,
    advisorStatusTone,
    progressTitle,
    statusLabel,
  };
}

export function proposalDispositionAdvisorTranscript({
  advisorDraft,
  proposal,
}: {
  advisorDraft: string;
  proposal: ProposalWorkspaceScenario;
}): Array<{ id: string; role: "advisor" | "operator"; text: string }> {
  return [
    {
      id: `${proposal.id}-disposition-advisor-opening`,
      role: "advisor",
      text: `Locked to ${proposal.id}. I can challenge outcome, route fit, repository requirement, and handoff readiness before you record Disposition.`,
    },
    {
      id: `${proposal.id}-disposition-advisor-boundary`,
      role: "advisor",
      text: "Advisor output is draft-only. The operator still records Disposition manually; I cannot create a repo, route a proposal, or request handoff.",
    },
    ...(advisorDraft.trim()
      ? [
          {
            id: `${proposal.id}-disposition-advisor-draft`,
            role: "advisor" as const,
            text: advisorDraft,
          },
        ]
      : []),
  ];
}

export function proposalDispositionAdvisorDraft({
  accepting,
  decisionDraft,
  proposal,
  prompt,
  routeHasRepositoryGate,
  routeSelectionDraft,
}: {
  accepting: boolean;
  decisionDraft: ProposalDecisionDraft;
  proposal: ProposalWorkspaceScenario;
  prompt: string;
  routeHasRepositoryGate: boolean;
  routeSelectionDraft: ProposalRouteSelectionDraft;
}) {
  return [
    `Advisor review for ${proposal.id}:`,
    `- Current outcome: ${proposalDecisionOutcomeCopy(decisionDraft.outcome).label}.`,
    `- Route target: ${accepting ? routeSelectionDraft.routeTarget : "handoff path closed"}.`,
    `- Repository gate: ${
      accepting && routeHasRepositoryGate
        ? `${proposalRouteSelectionRepoModeLabel(routeSelectionDraft.repoMode)} / ${
            routeSelectionDraft.repoRef || "repo reference missing"
          }`
        : "not required"
    }.`,
    accepting
      ? `- Route rationale posture: ${
          routeSelectionDraft.rationale.trim()
            ? "rationale present"
            : "rationale still required"
        }.`
      : "- Handoff should remain locked for parked or rejected outcomes.",
    `- Operator ask: ${prompt}`,
  ].join("\n");
}

export function proposalAcceptedRouteTarget(
  proposal: ProposalWorkspaceScenario,
): ProposalRouteSelectionTarget {
  switch (proposal.routeTarget) {
    case "Delivery":
    case "Prototype":
      return proposal.routeTarget;
    case "Workspace Proposals":
      return "Delivery";
  }
}

export function proposalRouteCanUseRepository(
  routeTarget: ProposalRouteSelectionTarget,
) {
  return proposalRouteSelectionSupportsRepository(routeTarget);
}
