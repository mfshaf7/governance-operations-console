"use client";

import { TerasStatusItem, TerasList, TerasDialog, TerasDialogMetadata, TerasActionButton, TerasTechnicalDetails, TerasTrayStack, TerasContentTray } from "@/teras";

import type { RepositoryWorkspaceRecord } from "../../../read-model/repository-workspace-read-model.ts";
import {
  repositoryAdmissionPostureDialogProjection,
  repositoryEvidenceRecordTitle,
  repositoryPostureGroupStateLabel,
} from "./repository-admission-view-model.ts";

export function RepositoryAdmissionPostureList({
  activeGroupId,
  groups,
  onOpenGroup,
}: {
  activeGroupId: string | null;
  groups: RepositoryWorkspaceRecord["admissionPosture"];
  onOpenGroup: (groupId: string) => void;
}) {
  return (
    <TerasList>
      {groups.map((group, index) => (
        <TerasStatusItem
          ariaLabel={`Inspect ${repositoryEvidenceRecordTitle(group)}`}
          tone={group.tone}
          detail={group.description}
          index={String(index + 1).padStart(2, "0")}
          key={group.id}
          label={repositoryEvidenceRecordTitle(group)}
          onSelect={() => onOpenGroup(group.id)}
          selected={activeGroupId === group.id}
          status={repositoryPostureGroupStateLabel(group)}
          treatment="rail"
        />
      ))}
    </TerasList>
  );
}

export function RepositoryAdmissionPostureDialog({
  group,
  onClose,
  onCheckGitHub,
  repositoryName,
}: {
  group: RepositoryWorkspaceRecord["admissionPosture"][number] | null;
  onClose: () => void;
  onCheckGitHub?: () => void;
  repositoryName?: string;
}) {
  const dialogProjection = repositoryAdmissionPostureDialogProjection(group);
  const checkNeeded = group?.id === "provider-state" &&
    !group.items.some(item => item.label === "GitHub status" && ["Active", "Archived"].includes(item.statusLabel ?? item.value));

  return (
    <TerasDialog
      contentOverflow="auto"
      height="content"
      width="compact"
      closeLabel={dialogProjection.closeLabel}
      description={repositoryName ? `${repositoryName} · ${dialogProjection.description}` : dialogProjection.description}
      kicker={dialogProjection.kicker}
      onClose={onClose}
      open={Boolean(group)}
      title={dialogProjection.title}
    >
      {group ? (
        <TerasTrayStack spacing="loose">
          <TerasDialogMetadata ariaLabel={dialogProjection.title} items={dialogProjection.facts} />
          {dialogProjection.scope ? <TerasContentTray kicker="What this means" description={dialogProjection.scope} /> : null}
          {checkNeeded && onCheckGitHub ? <TerasContentTray kicker="Current GitHub status"
            description="Open this repository’s history to check what GitHub reports now."
            actions={<TerasActionButton emphasis="secondary" onClick={() => { onClose(); onCheckGitHub(); }}>Check GitHub status</TerasActionButton>} /> : null}
          <TerasTechnicalDetails summary="Technical details" items={dialogProjection.technicalFacts} />
        </TerasTrayStack>
      ) : null}
    </TerasDialog>
  );
}
