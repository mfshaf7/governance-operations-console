"use client";

import {
  TerasActionButton,
  TerasContentRegion,
  TerasContentTray,
  TerasDialog,
  TerasDialogMetadata,
  TerasPanel,
  TerasPanelHeader,
  TerasTechnicalDetails,
  TerasTrayStack,
} from "@/teras";

import type { RepositoryWorkspaceRecord } from "../../../read-model/repository-workspace-read-model.ts";
import {
  repositoryAdmissionPostureDialogProjection,
  repositoryPostureGroupStateLabel,
} from "../admission/repository-admission-view-model.ts";

export function RepositoryRecordsDialog({ repository, open, onClose, onCheckGitHub }: {
  repository: RepositoryWorkspaceRecord;
  open: boolean;
  onClose: () => void;
  onCheckGitHub?: () => void;
}) {
  return (
    <TerasDialog
      closeLabel="Close repository records"
      contentOverflow="hidden"
      description={repository.name}
      height="content"
      kicker="Repository review"
      onClose={onClose}
      open={open}
      title="Repository records"
      width="standard"
    >
      <TerasContentRegion scroll>
        <TerasTrayStack spacing="normal">
          {repository.admissionPosture.map(group => {
            const record = repositoryAdmissionPostureDialogProjection(group);
            const checkNeeded = group.id === "provider-state" &&
              !group.items.some(item => item.label === "GitHub status" &&
                ["Active", "Archived"].includes(item.statusLabel ?? item.value));

            return (
              <TerasPanel aria-label={record.title} density="compact" fit="content" frame="padded"
                key={group.id} spacing="compact" treatment="neutral">
                <TerasPanelHeader
                  description={record.scope ?? record.description}
                  kicker={record.kicker}
                  statusLabel={repositoryPostureGroupStateLabel(group)}
                  statusTone={group.tone}
                  title={record.title}
                />
                <TerasTrayStack spacing="compact">
                  <TerasDialogMetadata ariaLabel={record.title} items={record.facts} />
                  {checkNeeded && onCheckGitHub ? (
                    <TerasContentTray kicker="Current GitHub status" actionsLayout="inline"
                      description="Open this repository’s history to check what GitHub reports now."
                      actions={<TerasActionButton emphasis="secondary" onClick={() => {
                        onClose();
                        onCheckGitHub();
                      }}>Check GitHub status</TerasActionButton>} />
                  ) : null}
                  <TerasTechnicalDetails items={record.technicalFacts} />
                </TerasTrayStack>
              </TerasPanel>
            );
          })}
        </TerasTrayStack>
      </TerasContentRegion>
    </TerasDialog>
  );
}
