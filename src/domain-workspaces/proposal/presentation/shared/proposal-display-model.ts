import type { TerasMetadataItem } from "@/teras";
import { proposalRegisterStatuses } from "../../domain/proposal-types.ts";
import type {
  ProposalIngressKind,
  ProposalWorkspaceScenario,
  ProposalWorkspaceScenarioStatus,
  ProposalWorkspaceSummaryMetric,
} from "../../read-model/proposal-workspace-read-model.ts";

export type ProposalIngressFilter = ProposalIngressKind | "all";
const proposalStatusGroups = {
  "non-retired": proposalRegisterStatuses.filter(status => status !== "retired"),
  review: ["captured", "triaged", "ready-to-route"],
  waiting: ["waiting-on-repository", "waiting-on-source"],
} satisfies Record<string, readonly ProposalWorkspaceScenarioStatus[]>;

export type ProposalStatusFilter = ProposalWorkspaceScenarioStatus | "all" | keyof typeof proposalStatusGroups;

export function proposalMatchCount(counts: Record<string,number>, status: ProposalStatusFilter) {
  const group = (proposalStatusGroups as Partial<Record<ProposalStatusFilter, readonly ProposalWorkspaceScenarioStatus[]>>)[status];
  return (status === "all" ? proposalRegisterStatuses : group ?? [status]).reduce((n,key)=>n+counts[key],0);
}

export const proposalSummaryFilters: Readonly<Record<string, ProposalStatusFilter>> = {
  total: "non-retired", review: "review", waiting: "waiting", parked: "parked", done: "done",
};

export function proposalOverviewContext(body: string) {
  const context = body.replace(/\s+/g, " ").trim();
  if (context.length <= 240) return context;

  const end = /[\uD800-\uDBFF]/.test(context[239]) ? 239 : 240;
  const excerpt = context.slice(0, end).replace(/\s+\S*$/, "");
  return `${excerpt}… Full context is available in Proposal Hub.`;
}

export function proposalRouteLabel(proposal: ProposalWorkspaceScenario) {
  return proposal.routeTarget === "Workspace Proposals" ? "Not decided" : proposal.routeTarget;
}

export function proposalIngressLabel(ingress: ProposalIngressKind) {
  switch (ingress) {
    case "agent":
      return "Agent-fed";
    case "api":
      return "API-fed";
    case "console":
      return "Console-created";
    case "system":
      return "System-fed";
  }
}

export function proposalStatusPillLabel(proposal: ProposalWorkspaceScenario) {
  switch (proposal.status) {
    case "captured":
      return "Captured";
    case "done":
      if (proposal.sourceStatus === "implemented") return "Done";
      return proposal.deliveryLink?.sourceState === "unavailable" ? "Handed off"
        : proposal.deliveryLink?.status && proposal.deliveryLink.status !== "done" ? "In Delivery" : "Done";
    case "retired":
      return "Delivery retired";
    case "parked":
      return "Parked";
    case "triaged":
      return "Triaged";
    case "ready-to-route":
      return "Review";
    case "waiting-on-repository":
      return proposal.repoGate.confirmationPending ? "Confirm repo" : "Repo Needed";
    case "waiting-on-source":
      return "Needs Source";
  }
}

export function proposalScenarioStatusLabel(
  status: ProposalWorkspaceScenarioStatus,
) {
  switch (status) {
    case "captured":
      return "Captured";
    case "done":
      return "Done";
    case "retired":
      return "Delivery retired";
    case "parked":
      return "Parked";
    case "triaged":
      return "Triaged";
    case "ready-to-route":
      return "Handoff review";
    case "waiting-on-repository":
      return "Waiting on repository";
    case "waiting-on-source":
      return "Waiting on source";
  }
}

export function proposalRepoGateLabel(proposal: ProposalWorkspaceScenario) {
  switch (proposal.repoGate.state) {
    case "blocked":
      return proposal.repoGate.confirmationPending ? "Confirmation pending" : "Repo Needed";
    case "clear":
      return "Repo Clear";
    case "not-required":
      return "No Repo";
  }
}

export function proposalRepoGateTone(proposal: ProposalWorkspaceScenario) {
  switch (proposal.repoGate.state) {
    case "blocked":
      return "warn";
    case "clear":
      return "ok";
    case "not-required":
      return "muted";
  }
}

export function proposalRepoGateTitle(proposal: ProposalWorkspaceScenario) {
  switch (proposal.repoGate.state) {
    case "blocked":
      return "Handoff blocked";
    case "clear":
      return "Repository clear";
    case "not-required":
      return "Repository not required";
  }
}

export function proposalRegisterDescription(
  proposal: ProposalWorkspaceScenario,
) {
  return proposalIngressLabel(proposal.ingress);
}

export function proposalRegisterEvidence(proposal: ProposalWorkspaceScenario) {
  return `${proposal.id} / ${proposal.lastEvent}`;
}

export function proposalSubjectMetadata(
  proposal: ProposalWorkspaceScenario,
): TerasMetadataItem[] {
  return [
    { label: "Proposal", value: proposal.id },
    { label: "Source", value: proposalIngressLabel(proposal.ingress) },
    { label: "Version", value: proposal.recordVersion },
  ];
}

export function proposalSelectedPanelMetadata(
  proposal: ProposalWorkspaceScenario,
): TerasMetadataItem[] {
  return [
    { label: "Proposal", value: proposal.id },
    ...(proposal.routeTarget === "Workspace Proposals"
      ? []
      : [{ label: "Destination", value: proposalRouteLabel(proposal) }]),
  ];
}

export function proposalWorkspaceSummaryMetrics(
  proposals: ProposalWorkspaceScenario[],
): ProposalWorkspaceSummaryMetric[] {
  const counts = Object.fromEntries(proposalRegisterStatuses.map(status => [status, 0]));
  for (const proposal of proposals) counts[proposal.status]++;
  return proposalSummaryMetricsFromCounts(counts);
}

export function proposalSummaryMetricsFromCounts(counts: Record<string, number> | undefined): ProposalWorkspaceSummaryMetric[] {
  const value = (statuses: readonly ProposalWorkspaceScenarioStatus[]) => counts
    ? String(statuses.reduce((total, status) => total + counts[status], 0))
    : "—";

  return [
    {
      id: "total",
      label: "Total",
      tone: "info",
      value: value(proposalStatusGroups["non-retired"]),
    },
    { id: "review", label: "Review", tone: "warn", value: value(proposalStatusGroups.review) },
    {
      id: "waiting",
      label: "Waiting",
      tone: "warn",
      value: value(proposalStatusGroups.waiting),
    },
    {
      id: "parked",
      label: "Parked",
      tone: "muted",
      value: value(["parked"]),
    },
    { id: "done", label: "Done", tone: "ok", value: value(["done"]) },
  ];
}

export function proposalFilterRegisterRows({
  ingressFilter,
  proposals,
  search,
  statusFilter,
}: {
  ingressFilter: ProposalIngressFilter;
  proposals: ProposalWorkspaceScenario[];
  search: string;
  statusFilter: ProposalStatusFilter;
}) {
  const normalizedSearch = search.trim().toLowerCase().replace(/\s+/g, " ");

  return proposals.filter((proposal) => {
    const matchesIngress =
      ingressFilter === "all" || proposal.ingress === ingressFilter;
    const group = (proposalStatusGroups as Partial<Record<ProposalStatusFilter, readonly ProposalWorkspaceScenarioStatus[]>>)[statusFilter];
    const matchesStatus = statusFilter === "all" || (group?.includes(proposal.status) ?? proposal.status === statusFilter);
    const matchesSearch = normalizedSearch
      ? [
          proposal.backendRecordId,
          proposal.bodyPreview,
          proposal.id,
          proposal.ingress,
          proposalIngressLabel(proposal.ingress),
          proposal.recordedTriage?.summary,
          proposal.routeTarget === "Workspace Proposals" ? "Not decided" : "",
          proposal.lastEvent,
          proposal.owner,
          proposal.recordVersion,
          proposal.repoGate.detail,
          proposal.repoGate.mode,
          proposal.repoGate.ref ?? "",
          proposal.repoGate.state,
          proposal.routeTarget,
          proposal.status,
          proposalScenarioStatusLabel(proposal.status),
          proposalStatusPillLabel(proposal),
          proposal.title,
        ]
          .some(field => field?.toLowerCase().replace(/\s+/g, " ").includes(normalizedSearch))
      : true;

    return matchesIngress && matchesStatus && matchesSearch;
  });
}

export const proposalIngressFilterOptions: Array<{
  label: string;
  value: ProposalIngressFilter;
}> = [
  { label: "All sources", value: "all" },
  { label: "Agent-fed", value: "agent" },
  { label: "API-fed", value: "api" },
  { label: "Console-created", value: "console" },
  { label: "System-fed", value: "system" },
];
