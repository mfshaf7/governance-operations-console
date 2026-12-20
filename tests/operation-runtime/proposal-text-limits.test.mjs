import assert from "node:assert/strict";
import test from "node:test";
import { proposalTriageDraftFromProposal } from "../../src/domain-workspaces/proposal/work-model/proposal-triage-model.ts";
import {
  limitProposalNoteEdit, proposalWorkflowTextValid, proposalWorkflowTextLength,
} from "../../src/domain-workspaces/proposal/work-model/proposal-text-limits.ts";

test("An interrupted triage draft remains intact and cannot grow or submit until corrected", () => {
  const summary = "  " + "é".repeat(1999) + "🌱abc  ";
  const draft = proposalTriageDraftFromProposal({ id: "idea-851", status: "captured" }, {
    proposalId: "idea-851", summary, advisorDraft: "", advisorPrompt: "",
  });
  assert.equal(draft.summary, summary);
  assert.equal(proposalWorkflowTextValid(draft.summary), false);
  assert.equal(limitProposalNoteEdit(draft.summary, summary + "more"), summary);
  const partial = limitProposalNoteEdit(summary, summary.replace("abc", "ab"));
  assert.equal(proposalWorkflowTextLength(partial), 2002);
  assert.equal(proposalWorkflowTextValid(partial), false);
  const fixed = limitProposalNoteEdit(partial, partial.replace("ab", ""));
  assert.equal(fixed, "  " + "é".repeat(1999) + "🌱  ");
  assert.equal(proposalWorkflowTextValid(fixed), true);
});
