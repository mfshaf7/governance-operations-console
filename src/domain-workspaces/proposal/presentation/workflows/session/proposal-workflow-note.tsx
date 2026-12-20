import { useLayoutEffect, useRef } from "react";
import { TerasNoteField } from "@/teras";
import {
  limitProposalNoteEdit,
  proposalTextHint,
  proposalWorkflowTextLength,
  proposalWorkflowTextLimit,
} from "../../../work-model/proposal-text-limits.ts";

export function ProposalWorkflowNote({
  label, value, onValueChange, placeholder, readOnly, fill, density, checkingRepository,
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  placeholder: string;
  readOnly?: boolean;
  fill?: boolean;
  checkingRepository?: boolean;
  density?: "compact" | "normal";
}) {
  const focused = useRef<HTMLTextAreaElement | null>(null);
  // Repository checks can replace one line with a taller result above the
  // focused field. Keep the count visible without moving focus or the caret.
  useLayoutEffect(() => {
    if (checkingRepository === false) revealNote(focused.current);
  }, [checkingRepository]);
  const overLimit = proposalWorkflowTextLength(value) > proposalWorkflowTextLimit;
  return (
    <TerasNoteField
      {...(fill ? { fill: true } : {})}
      aria-label={label}
      aria-invalid={!readOnly && overLimit}
      density={density}
      label={label}
      helper={readOnly ? undefined : (
        <span role="status" aria-atomic="true">
          {proposalTextHint(value.trim(), proposalWorkflowTextLimit)}
        </span>
      )}
      onFocus={(event) => {
        if (readOnly) return;
        focused.current = event.currentTarget;
        revealNote(focused.current);
      }}
      onBlur={() => { focused.current = null; }}
      onValueChange={(next) => onValueChange(limitProposalNoteEdit(value, next))}
      placeholder={placeholder}
      readOnly={readOnly}
      value={value}
    />
  );
}

function revealNote(field: HTMLTextAreaElement | null) {
  field?.closest("label")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}
