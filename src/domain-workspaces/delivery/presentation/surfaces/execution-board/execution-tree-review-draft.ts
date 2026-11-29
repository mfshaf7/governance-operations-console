import { browserOperationTabStorage } from "../../../../operation-runtime/browser-draft-store.ts";
import type { ExecutionTreeDraftNode } from "./execution-board-view-model.ts";

export type ExecutionTreeReviewDraft = {
  baseline: ExecutionTreeDraftNode;
  draft: ExecutionTreeDraftNode;
  revision: string;
  note: string;
  pending: string | null;
  applied: string[];
  created: [string, string][];
};

function reviewKey(deliveryId: string) {
  return `console.delivery.work-structure-review.v1.${deliveryId}`;
}

export function readExecutionTreeReview(deliveryId: string): ExecutionTreeReviewDraft | null {
  try {
    const raw = browserOperationTabStorage()?.getItem(reviewKey(deliveryId));
    if (!raw) return null;
    const value = JSON.parse(raw) as ExecutionTreeReviewDraft;
    if (!value.baseline || !value.draft || value.baseline.id !== value.draft.id ||
        typeof value.revision !== "string" || typeof value.note !== "string" ||
        (value.pending !== null && typeof value.pending !== "string") ||
        !Array.isArray(value.applied) || !value.applied.every(id => typeof id === "string") ||
        !Array.isArray(value.created) || !value.created.every(entry =>
          Array.isArray(entry) && entry.length === 2 && typeof entry[0] === "string" && /^work-item-[1-9][0-9]*$/.test(entry[1]))) return null;
    return value;
  } catch {
    return null;
  }
}

export function writeExecutionTreeReview(deliveryId: string, value: ExecutionTreeReviewDraft | null) {
  const storage = browserOperationTabStorage();
  if (!storage && value) throw new Error("The Console couldn’t keep your reviewed changes in this tab. Allow tab storage and try again.");
  if (value) storage!.setItem(reviewKey(deliveryId), JSON.stringify(value));
  else storage?.removeItem(reviewKey(deliveryId));
}
