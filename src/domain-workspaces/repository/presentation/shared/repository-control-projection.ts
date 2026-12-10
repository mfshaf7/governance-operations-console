import type { RepositoryWorkspaceRecord } from "../../read-model/repository-workspace-read-model.ts";
import { repositoryRegisterStatuses } from "../../read-model/repository-register-selection.ts";

export function repositoryCanOpenRepositoryReview(
  record: RepositoryWorkspaceRecord,
) {
  return (
    record.admissionState === "admitted" ||
    (record.blockers.length === 0 && record.admissionState === "ready")
  );
}

export function repositoryCanResolveProposalGate(
  record: RepositoryWorkspaceRecord,
) {
  return record.proposalGate?.status === "pending";
}

export function repositorySelectedActionLabel(record: RepositoryWorkspaceRecord) {
  if (repositoryCanResolveProposalGate(record)) {
    return "Resolve Repository Gate";
  }

  if (repositoryIsAdmissionReady(record)) {
    return "Review Repository";
  }

  if (repositoryIsAdmitted(record)) {
    return "Review Repository";
  }

  return "Inspect Repository";
}

export function repositorySelectedActionTitle(record: RepositoryWorkspaceRecord) {
  if (repositoryCanResolveProposalGate(record)) {
    return "Blocked";
  }

  if (repositoryIsAdmissionReady(record)) {
    return "Admission Ready";
  }

  if (repositoryIsAdmitted(record)) {
    return "Admitted Repository";
  }

  return "Repository Inspection";
}

function repositoryIsAdmissionReady(record: RepositoryWorkspaceRecord) {
  return record.blockers.length === 0 && record.admissionState === "ready";
}

function repositoryIsAdmitted(record: RepositoryWorkspaceRecord) {
  return record.admissionState === "admitted";
}

export function repositorySummaryFromRecords(
  records: RepositoryWorkspaceRecord[],
) {
  const counts = Object.fromEntries(repositoryRegisterStatuses.map(status => [status, 0]));
  for (const record of records) counts[record.admissionState]++;
  return repositorySummaryFromCounts(counts);
}

export function repositorySummaryFromCounts(counts: Record<string, number> | undefined) {
  const value = (status: string) => counts ? String(counts[status]) : "—";
  return [
    {
      id: "total",
      label: "Total",
      value: counts ? String(repositoryRegisterStatuses.reduce((total, status) => total + counts[status], 0)) : "—",
      tone: "info" as const,
    },
    {
      id: "ready",
      label: "Ready",
      value: value("ready"),
      tone: "warn" as const,
    },
    {
      id: "admitted",
      label: "Admitted",
      value: value("admitted"),
      tone: "ok" as const,
    },
    {
      id: "blocked",
      label: "Blocked",
      value: value("blocked"),
      tone: "danger" as const,
    },
    {
      id: "retired",
      label: "Retired",
      value: value("retired"),
      tone: "muted" as const,
    },
  ];
}
