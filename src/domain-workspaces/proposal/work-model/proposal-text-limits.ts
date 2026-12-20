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

export function proposalTextHint(value: string, limit: number) {
  const used = Array.from(value).length;
  const count = (n: number) => n.toLocaleString("en-US");
  const left = limit - used;
  const hint = left < 0 ? "remove " + count(-left) : count(left) + " remaining";
  return count(used) + " / " + count(limit) + " characters (" + hint + ")";
}

// Native maxlength counts UTF-16 units. Keep full Unicode characters and
// preserve text after the selection when an insertion only partly fits.
export function limitProposalEdit(previous: string, next: string, limit: number) {
  if (next.length <= limit) return next;
  const old = Array.from(previous);
  // Let the author shorten a recovered draft without truncating the original.
  if (old.length > limit) {
    return Array.from(next).length < old.length ? next : previous;
  }
  let start = 0;
  while (start < previous.length && previous[start] === next[start]) start++;
  if (start && /[\uD800-\uDBFF]/.test(next[start - 1])) start--;
  let end = previous.length;
  let tail = next.length;
  while (end > start && tail > start && previous[end - 1] === next[tail - 1]) {
    end--; tail--;
  }
  if (tail < next.length && /[\uDC00-\uDFFF]/.test(next[tail])) tail++;
  const prefix = next.slice(0, start);
  const suffix = next.slice(tail);
  let room = limit - Array.from(prefix).length - Array.from(suffix).length;
  let added = "";
  for (const char of next.slice(start, tail)) {
    if (room-- <= 0) break;
    added += char;
  }
  return prefix + added + suffix;
}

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
