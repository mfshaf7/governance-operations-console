"use client";

import type { ReactNode } from "react";

import {
  TerasActionRow,
  TerasPanel,
  TerasPanelHeader,
  TerasPanelStack,
  TerasSegmentedControl,
  TerasUtilityButton,
} from "@/teras";

import type { BuildTreeViewMode } from "./build-tree-model";
import {
  buildTreeToggleAllAriaLabel,
  buildTreeToggleAllLabel,
  buildTreeViewModeOptions,
} from "./build-tree-view-contract";
import styles from "./build-tree-editor.module.css";

export type BuildTreeEditorSideFill = "first" | "last" | "middle";

export type BuildTreeEditorCopy = {
  treeDescription?: ReactNode;
  treeKicker?: string;
  treeTitle?: ReactNode;
  viewSwitchAriaLabel?: string;
};

export type BuildTreeEditorProps = {
  copy?: BuildTreeEditorCopy;
  mode: BuildTreeViewMode;
  onSelectMode: (mode: BuildTreeViewMode) => void;
  onToggleAll: () => void;
  sideContent: ReactNode;
  sideFill?: BuildTreeEditorSideFill;
  treeContent: ReactNode;
  treeFullyExpanded: boolean;
};

const defaultEditorCopy = {
  treeDescription: "Tree nodes are draft-only until review and apply.",
  treeKicker: "Tree Editor",
  treeTitle: "Draft Tree",
  viewSwitchAriaLabel: "Build Tree view mode",
};

export function BuildTreeEditor({
  copy,
  mode,
  onSelectMode,
  onToggleAll,
  sideContent,
  sideFill = "last",
  treeContent,
  treeFullyExpanded,
}: BuildTreeEditorProps) {
  const resolvedCopy = {
    ...defaultEditorCopy,
    ...copy,
  };

  return (
    <div className={styles.buildTreeEditorGrid}>
      <TerasPanel
        frame="padded"
        layout="header-toolbar-body"
        overflow="hidden"
        treatment="neutral"
      >
        <TerasPanelHeader
          actions={
            <TerasSegmentedControl
              ariaLabel={resolvedCopy.viewSwitchAriaLabel}
              onValueChange={onSelectMode}
              options={buildTreeViewModeOptions.map(({ label, mode: value }) => ({ label, value }))}
              value={mode}
            />
          }
          actionsLayout="inline"
          kicker={resolvedCopy.treeKicker}
          title={resolvedCopy.treeTitle}
          description={resolvedCopy.treeDescription}
        />
        <TerasActionRow className={styles.buildTreeEditorUtilityRow} spacing="none">
          <TerasUtilityButton
            aria-label={buildTreeToggleAllAriaLabel(treeFullyExpanded)}
            onClick={onToggleAll}
            variant="subtle"
          >
            {buildTreeToggleAllLabel(treeFullyExpanded)}
          </TerasUtilityButton>
        </TerasActionRow>
        {treeContent}
      </TerasPanel>

      <TerasPanelStack scroll fill={sideFill}>
        {sideContent}
      </TerasPanelStack>
    </div>
  );
}
