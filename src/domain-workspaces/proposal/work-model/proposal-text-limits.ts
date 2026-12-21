import { limitTextEdit as limitProposalEdit, textLimitHint as proposalTextHint } from "../../../teras/text-limits.ts";
export { limitProposalEdit, proposalTextHint };

// Matches the triage, disposition and handoff text limits in the OOS command contract.
export const proposalWorkflowTextLimit = 2_000;
export function proposalWorkflowTextLength(value: string) { return Array.from(value.trim()).length; }
export function proposalWorkflowTextValid(value: string) {
  const length = proposalWorkflowTextLength(value);
  return length > 0 && length <= proposalWorkflowTextLimit;
}
export const proposalTitleLimit = 120;
export const proposalDescriptionLimit = 4_096;

export function proposalTitleValid(value: string) {
  return Boolean(value.trim()) && Array.from(value.trim()).length <= proposalTitleLimit;
}

export function proposalDescriptionValid(value: string) {
  return Boolean(value.trim()) && Array.from(value).length <= proposalDescriptionLimit;
}

// The register API and native search input both count UTF-16 units.
export const proposalSearchLimit = 200;

// Workflow commands strip surrounding whitespace. Keep those spaces in the
// draft while applying the same code-point boundary to the submitted text.
export function limitProposalNoteEdit(previous: string, next: string) {
  const used = proposalWorkflowTextLength(next);
  if (used <= proposalWorkflowTextLimit) return next;
  const prior = proposalWorkflowTextLength(previous);
  if (prior > proposalWorkflowTextLimit) return used < prior ? next : previous;
  const leading = next.length - next.trimStart().length;
  const trailing = next.trimEnd().length;
  const edit = limitProposalEdit(previous.trim(), next.trim(), proposalWorkflowTextLimit);
  return next.slice(0, leading) + edit + next.slice(trailing);
}
