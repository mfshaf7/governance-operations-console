import type { Dispatch, FormEvent, SetStateAction } from "react";

import styles from "@/product-apps/context-board/context-board-workbench.module.css";
import {
  TerasAdvisorPanel,
  TerasCompactSummaryPanel,
  TerasContentTray,
  TerasDecisionGroup,
  TerasPanel,
  TerasPanelHeader,
  type TerasTone,
} from "@/teras";
import type { ContextBoardDisposition } from "@/product-apps/context-board";
import type {
  WorkDesignAdvisorTranscriptLine,
  WorkDesignContextDecisionCopy,
  WorkDesignContextDecisionOption,
} from "./work-design-context-board-types.ts";

import { WORK_DESIGN_CONTEXT_NOTE_MAX_LENGTH } from "../../../../../work-model/work-design/work-design-session-model.ts";
import { WorkDesignContextNoteEditor } from "./work-design-context-note-editor.tsx";

type WorkDesignContextBoardRailProps = {
  applyCompleted: boolean;
  contextAdvisorPrompt: string;
  contextOperatorNote: string;
  updateContextOperatorNote: (value: string) => void;
  contextAdvisorControls?: import("react").ComponentProps<typeof TerasAdvisorPanel>["draftControls"];
  contextAdvisorTranscript: WorkDesignAdvisorTranscriptLine[];
  contextBriefAccepted: boolean;
  contextBriefDisplayTitle: string;
  contextBriefFacts: Array<{ label: string; value: string }>;
  contextBriefPanelTone: TerasTone;
  contextBriefReadOnly: boolean;
  contextBriefReady: boolean;
  contextBriefState: string;
  contextBriefStatusTone: TerasTone;
  contextDecision: ContextBoardDisposition;
  contextDecisionCopy: WorkDesignContextDecisionCopy;
  contextDecisionOptions: WorkDesignContextDecisionOption[];
  saveContextSession: () => void;
  setContextAdvisorPrompt: Dispatch<SetStateAction<string>>;
  setContextFinalizeDialogOpen: Dispatch<SetStateAction<boolean>>;
  setContextSavedSessionsModalOpen: Dispatch<SetStateAction<boolean>>;
  submitContextAdvisorPrompt: (event: FormEvent<HTMLFormElement>) => void;
  updateContextDecision: (decision: ContextBoardDisposition) => void;
};

export function WorkDesignContextBoardRail({
  applyCompleted,
  contextAdvisorPrompt,
  contextOperatorNote,
  updateContextOperatorNote,
  contextAdvisorControls,
  contextAdvisorTranscript,
  contextBriefAccepted,
  contextBriefDisplayTitle,
  contextBriefFacts,
  contextBriefPanelTone,
  contextBriefReadOnly,
  contextBriefReady,
  contextBriefState,
  contextBriefStatusTone,
  contextDecision,
  contextDecisionCopy,
  contextDecisionOptions,
  saveContextSession,
  setContextAdvisorPrompt,
  setContextFinalizeDialogOpen,
  setContextSavedSessionsModalOpen,
  submitContextAdvisorPrompt,
  updateContextDecision,
}: WorkDesignContextBoardRailProps) {
  const sessionKicker = contextBriefState === "stale" ? "Brief Stale"
    : contextBriefState === "loaded" ? "Loaded Session"
    : contextBriefState === "finalized" ? "Brief Finalized"
    : "Session State";

  return (
    <aside
      className={styles.contextBoardRail}
      aria-label="Work design agent and decision rail"
    >
      <TerasCompactSummaryPanel
        header={<TerasPanelHeader
          actionsLayout="overlay"
          kicker="Context Brief"
          title="Session Handoff"
          description="Explain the system being designed. Finalize the reviewed note and diagram for Build Tree."
          statusLabel={contextBriefState}
          statusTone={contextBriefStatusTone}
        />}
        kicker={sessionKicker}
        title={contextBriefDisplayTitle}
        facts={contextBriefFacts}
        summaryAction={{
          label: "View Saved Sessions",
          onClick: () => setContextSavedSessionsModalOpen(true),
        }}
        secondaryAction={{
          label: "Save Session",
          disabled: contextBriefReadOnly,
          onClick: saveContextSession,
        }}
        primaryAction={{
          label: contextBriefReadOnly || contextBriefReady ? "View Finalized Brief" : "Finalize Brief",
          disabled: !contextBriefReadOnly && contextOperatorNote.length > WORK_DESIGN_CONTEXT_NOTE_MAX_LENGTH,
          onClick: () => setContextFinalizeDialogOpen(true),
        }}
        tone={contextBriefPanelTone}
      >
        <WorkDesignContextNoteEditor
          onChange={updateContextOperatorNote}
          readOnly={contextBriefReadOnly}
          value={contextOperatorNote}
        />
        {contextOperatorNote.length > WORK_DESIGN_CONTEXT_NOTE_MAX_LENGTH ? (
          <TerasContentTray kicker="Shorten context note">
            Keep the note within {WORK_DESIGN_CONTEXT_NOTE_MAX_LENGTH} characters before finalizing. Your current text is retained for editing.
          </TerasContentTray>
        ) : null}
      </TerasCompactSummaryPanel>

      <TerasPanel
        frame="padded"
        overflow="auto"
        treatment="rail"
        tone={contextBriefAccepted ? contextDecisionCopy.tone : "warn"}
      >
        <TerasPanelHeader
          kicker="Context Decision"
          title={contextDecisionCopy.title}
          description={contextDecisionCopy.description}
        />
        <TerasDecisionGroup
          ariaLabel="Context Decision"
          options={contextDecisionOptions}
          selectedId={contextDecision}
          readOnly={contextBriefReadOnly}
          onSelect={updateContextDecision}
        />
      </TerasPanel>

      <TerasAdvisorPanel
        draftControls={contextAdvisorControls}
        density="compact"
        fill
        profileLabel="Work Design Context Advisor"
        prompt={{
          ariaLabel: "Work Design context advisor prompt",
          onChange: setContextAdvisorPrompt,
          onSubmit: submitContextAdvisorPrompt,
          placeholder: contextBriefReadOnly
            ? applyCompleted
              ? "Console locked after Apply Draft."
              : "Console locked until Reopen Brief."
            : "Ask about the system or request an architecture draft...",
          readOnly: contextBriefReadOnly,
          rows: 1,
          value: contextAdvisorPrompt,
        }}
        statusLabel="draft assistance"
        statusTitle="An explicit chat request can edit this local note or diagram. Finalize and Apply remain operator actions."
        statusTone="info"
        transcript={contextAdvisorTranscript}
      />
    </aside>
  );
}
