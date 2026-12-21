"use client";

import { formatTimelineTimestamp, TerasDialog, TerasDialogMetadata, TerasTechnicalDetails, TerasTrayStack } from "@/teras";
import type { RepositoryWorkspaceRecord } from "../../../domain/repository-types.ts";

export function RepositorySetupRecordDialog({ record, onClose }: {
  record: NonNullable<RepositoryWorkspaceRecord["setupRecord"]>;
  onClose: () => void;
}) {
  const created = record.action === "provision-new";
  const visibility = { public: "Public", private: "Private", internal: "Internal" }[record.visibility];
  return (
    <TerasDialog
      closeLabel="Close setup record"
      contentOverflow="auto"
      description={created ? "The Console created this repository on GitHub." : "The Console linked an existing GitHub repository."}
      height="content"
      kicker="Repository review"
      onClose={onClose}
      open
      title="Setup record"
      width="standard"
    >
      <TerasTrayStack spacing="normal">
        <TerasDialogMetadata ariaLabel="Repository at setup" items={[
          { label: "GitHub repository", value: record.fullName },
          { label: created ? "Created" : "Linked", value: formatTimelineTimestamp(record.completedAt) },
          { label: "Visibility at setup", value: visibility },
          { label: "Verified at setup", value: created
            ? "The README, repository features, visibility and merge settings matched the approved request."
            : "The GitHub repository ID matched the request and the repository was active." },
        ]} />
        <TerasTechnicalDetails items={[
          { label: "GitHub repository ID", value: record.repositoryId },
          { label: "Request ID", value: record.requestId },
          { label: "Receipt ID", value: record.receiptId },
        ]} />
      </TerasTrayStack>
    </TerasDialog>
  );
}
