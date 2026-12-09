import type { TerasMetadataItem } from "@/teras";

import {
  repositoryRuntimeLaneStatusLabel,
  repositorySecurityBindingStatusLabel,
  type RepositoryWorkspaceRecord,
} from "../../read-model/repository-workspace-read-model.ts";

export {
  repositoryRuntimeLaneStatusLabel,
  repositorySecurityBindingStatusLabel,
};

export type RepositoryStatusFilter =
  RepositoryWorkspaceRecord["admissionState"] | "all";

export function repositoryStatusFilterOptions(
  records: RepositoryWorkspaceRecord[],
): Array<{ label: string; value: RepositoryStatusFilter }> {
  return [
    { label: "All statuses", value: "all" },
    ...Array.from(new Set(records.map((record) => record.admissionState))).map(
      (admissionState) => ({
        label: repositoryAdmissionStateFilterLabel(admissionState),
        value: admissionState,
      }),
    ),
  ];
}

function repositoryAdmissionStateFilterLabel(
  admissionState: RepositoryWorkspaceRecord["admissionState"],
) {
  switch (admissionState) {
    case "admitted":
      return "Registered";
    case "blocked":
      return "Needs attention";
    case "ready":
      return "Ready to register";
    case "retired":
      return "Retired";
  }
}

export function repositoryRecordDescription(record: RepositoryWorkspaceRecord) {
  return record.providerIdentity ? `${record.providerIdentity.host}/${record.providerIdentity.owner}` : record.githubUrl;
}

export function repositoryRecordStatusLabel(record: RepositoryWorkspaceRecord) {
  if (record.admissionState === "ready") {
    return "Ready to register";
  }

  if (record.admissionState === "admitted") {
    return "Registered";
  }

  if (record.admissionState === "blocked") {
    return "Needs attention";
  }

  if (record.admissionState === "retired") {
    return "Retired";
  }

  return record.lifecycle;
}

export function repositoryRecordTone(record: RepositoryWorkspaceRecord) {
  if (record.admissionState === "blocked") {
    return "danger" as const;
  }

  if (record.admissionState === "retired" || record.lifecycle === "retired") {
    return "muted" as const;
  }

  if (record.admissionState === "ready") {
    return "warn" as const;
  }

  return record.tone;
}

export function repositoryRecordActionLabel(record: RepositoryWorkspaceRecord) {
  if (record.proposalGate?.status === "pending") {
    return "Resolve";
  }

  if (
    record.admissionState === "ready" ||
    record.admissionState === "admitted"
  ) {
    return "Review";
  }

  return "Inspect";
}

export function repositoryContextMetadata(
  repository: RepositoryWorkspaceRecord,
): TerasMetadataItem[] {
  return [
    { label: "Workspace repository", value: repository.owner },
    { label: "Class", value: repository.repoClass },
    { label: "Lifecycle", value: repository.lifecycle },
    {
      label: "Runtime",
      value: repositoryRuntimeLaneStatusLabel(repository.runtimeLane.status),
    },
    {
      label: "Security",
      value: repositorySecurityBindingStatusLabel(
        repository.securityBinding.status,
      ),
    },
  ];
}

export function repositorySelectedPanelMetadata(
  repository: RepositoryWorkspaceRecord,
): TerasMetadataItem[] {
  return [
    ...repositoryContextMetadata(repository),
    ...(repository.custody
      ? [{ label: "Custody", value: repository.custody.state }]
      : []),
  ];
}
