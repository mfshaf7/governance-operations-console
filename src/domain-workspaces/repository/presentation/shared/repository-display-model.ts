import {registrationGroups, repositoryStage} from "../../read-model/repository-register-selection.ts";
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
  return registrationGroups[admissionState];
}

export function repositoryRecordDescription(record: RepositoryWorkspaceRecord) {
  return record.providerIdentity ? `${record.providerIdentity.host}/${record.providerIdentity.owner}` : record.githubUrl;
}

export function repositoryRecordStatusLabel(record: RepositoryWorkspaceRecord) {
  return repositoryStage(record);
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
    { label: "Workspace name", value: repository.owner.replace(/^repo:/, "") },
    { label: "Repository use", value: repository.custody?.kind === "dedicated-owner-repo" ? "Dedicated" : repository.custody?.kind === "shared-owner-repo" ? "Shared" : repository.repoClass.replaceAll("-", " ") },
    { label: "Workspace status", value: repositoryStage(repository) },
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
      ? [{ label: "Source", value: repository.custody.state === "provisioned" ? "Created on GitHub" : repository.custody.state === "linked" ? "Linked from GitHub" : repository.custody.state }]
      : []),
  ];
}
