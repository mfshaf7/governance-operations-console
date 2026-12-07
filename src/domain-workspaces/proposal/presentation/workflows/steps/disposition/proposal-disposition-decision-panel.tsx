import { proposalWorkflowTextLabel, proposalWorkflowTextLength, proposalWorkflowTextLimit } from "../../../../work-model/proposal-text-limits.ts";
import { TerasChoiceGroup, TerasFieldStack, TerasNoteField, TerasPanel, TerasPanelHeader, type TerasTone } from "@/teras";
import type { ProposalDecisionDraft, ProposalDecisionOutcome } from "../../../../work-model/proposal-disposition-model.ts";
import { proposalDispositionOutcomeChoiceOptions } from "./proposal-disposition-step-view-model.ts";

export function ProposalDispositionDecisionPanel({
  decisionDraft, description, decisionTitle, dispositionCompleted, dispositionTone,
  onNotesChange, onSelectOutcome, outcomeChosen, statusLabel,
}: {
  decisionDraft: ProposalDecisionDraft;
  description: string;
  decisionTitle: string;
  dispositionCompleted: boolean;
  dispositionTone: TerasTone;
  onNotesChange: (notes: string) => void;
  onSelectOutcome: (outcome: ProposalDecisionOutcome) => void;
  outcomeChosen: boolean;
  statusLabel: string;
}) {
  return (
    <TerasPanel frame="padded" treatment="state" tone="info" fit="content" spacing="normal">
      <TerasPanelHeader
        description={outcomeChosen ? description : "Decide whether to take the idea forward, keep it for later, or reject it."}
        kicker="Disposition"
        statusLabel={outcomeChosen ? statusLabel : undefined}
        statusTone={dispositionTone}
        title={outcomeChosen ? decisionTitle : "Choose an outcome"}
      />
      <TerasFieldStack spacing="loose">
        <TerasChoiceGroup<ProposalDecisionOutcome | "">
          ariaLabel="Proposal disposition outcome"
          frame="tray"
          label="Outcome"
          onSelect={(outcome) => { if (outcome) onSelectOutcome(outcome); }}
          options={proposalDispositionOutcomeChoiceOptions({ decisionDraft, dispositionCompleted })}
          readOnly={dispositionCompleted}
          selectedId={outcomeChosen ? decisionDraft.outcome : ""}
        />
        {outcomeChosen ? (
          <TerasNoteField
            aria-label="Decision notes"
            aria-invalid={proposalWorkflowTextLength(decisionDraft.notes) > proposalWorkflowTextLimit}
            label={proposalWorkflowTextLabel("Decision notes", decisionDraft.notes)}
            onValueChange={onNotesChange}
            placeholder={"Explain your decision."}
            readOnly={dispositionCompleted}
            value={decisionDraft.notes}
          />
        ) : null}
      </TerasFieldStack>
    </TerasPanel>
  );
}
