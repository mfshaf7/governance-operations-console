"use client";

import {
  TerasActionButton,
  TerasContentTray,
  TerasDialog,
  TerasDialogMetadata,
  TerasFieldStack,
  TerasNoteField,
  TerasStatusPill,
  TerasSubjectCard,
  TerasTrayStack,
} from "@/teras";

import type { BuildTreeScaffoldSection } from "./build-tree-model";
import {
  buildTreeScaffoldCompactValue,
  buildTreeScaffoldStateLabel,
} from "./build-tree-scaffold";
import { buildTreeEditorFieldProps } from "./build-tree-view-contract";

export type BuildTreeScaffoldDialogSubject = {
  description?: string;
  kindLabel: string;
  title: string;
};

export type BuildTreeScaffoldDialogCopy = {
  applyLabel?: string;
  cancelLabel?: string;
  closeLabel?: string;
  description?: string;
  emptyTitle?: string;
  kicker?: string;
  operatorGroupLabel?: string;
  operatorGroupMeta?: string;
  statusLabel?: string;
  systemGroupLabel?: string;
  titleForSubject?: (subject: BuildTreeScaffoldDialogSubject) => string;
};

export type BuildTreeScaffoldDialogProps = {
  copy?: BuildTreeScaffoldDialogCopy;
  onApply: () => void;
  onClose: () => void;
  onSectionValueChange: (sectionId: string, value: string) => void;
  operatorSections: BuildTreeScaffoldSection[];
  subject: BuildTreeScaffoldDialogSubject | null;
  traceSections: BuildTreeScaffoldSection[];
};

const defaultScaffoldDialogCopy: Required<
  Omit<BuildTreeScaffoldDialogCopy, "titleForSubject">
> = {
  applyLabel: "Apply to Draft Notes",
  cancelLabel: "Cancel",
  closeLabel: "Close draft description",
  description: "Start from the finalized brief. Applying replaces this item's Draft Notes with the sections below.",
  emptyTitle: "Draft description",
  kicker: "Build Tree",
  operatorGroupLabel: "Description sections",
  operatorGroupMeta: "Review the suggested text and edit the sections that need changes.",
  statusLabel: "Draft",
  systemGroupLabel: "Source references",
};

const scaffoldStateTones = {
  auto: "info",
  edited: "ok",
  inherited: "muted",
  optional: "muted",
  review: "warn",
} as const;

export function BuildTreeScaffoldDialog({
  copy,
  onApply,
  onClose,
  onSectionValueChange,
  operatorSections,
  subject,
  traceSections,
}: BuildTreeScaffoldDialogProps) {
  const resolvedCopy = {
    ...defaultScaffoldDialogCopy,
    ...copy,
  };

  return (
    <TerasDialog
      contentOverflow="auto"
      height="content"
      width="standard"
      actions={
        <>
          <TerasActionButton onClick={onClose} emphasis="secondary">
            {resolvedCopy.cancelLabel}
          </TerasActionButton>
          <TerasActionButton onClick={onApply}>
            {resolvedCopy.applyLabel}
          </TerasActionButton>
        </>
      }
      closeLabel={resolvedCopy.closeLabel}
      description={resolvedCopy.description}
      kicker={resolvedCopy.kicker}
      onClose={onClose}
      open={Boolean(subject)}
      title={(subject && resolvedCopy.titleForSubject?.(subject)) || resolvedCopy.emptyTitle}
    >
      {subject ? (
        <TerasFieldStack spacing="wide">
          <TerasSubjectCard
            kicker="Selected work item"
            title={subject.title}
            description={subject.description}
            treatment="accent"
            actions={<TerasStatusPill size="compact" tone="warn">{resolvedCopy.statusLabel}</TerasStatusPill>}
          />
          <TerasTrayStack topOffset="section">
            <TerasContentTray title={resolvedCopy.operatorGroupLabel} description={resolvedCopy.operatorGroupMeta}>
              <TerasFieldStack spacing="comfortable">
                {operatorSections.map((section) => (
                  <TerasNoteField
                    {...buildTreeEditorFieldProps}
                    key={section.id}
                    label={section.heading}
                    status={(
                      <TerasStatusPill size="compact" tone={scaffoldStateTones[section.state]}>
                        {buildTreeScaffoldStateLabel(section.state)}
                      </TerasStatusPill>
                    )}
                    helper={section.placeholder}
                    minimumHeight="medium"
                    onValueChange={(value) => onSectionValueChange(section.id, value)}
                    value={section.value}
                  />
                ))}
              </TerasFieldStack>
            </TerasContentTray>
            {traceSections.length > 0 ? (
              <TerasContentTray title={resolvedCopy.systemGroupLabel} description="Read-only references for this draft.">
                <TerasDialogMetadata ariaLabel={resolvedCopy.systemGroupLabel} items={traceSections.map((section) => ({
                  label: section.heading,
                  value: buildTreeScaffoldCompactValue(section.value),
                }))} />
              </TerasContentTray>
            ) : null}
          </TerasTrayStack>
        </TerasFieldStack>
      ) : null}
    </TerasDialog>
  );
}
