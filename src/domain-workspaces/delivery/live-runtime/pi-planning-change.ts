import { assertDeliveryChangeCommandResult, assertDeliveryChangeResult, assertDeliveryChangeSnapshot } from "./delivery-change-live-contract.ts";
import { submitTrackedDeliveryCommand } from "./delivery-command-outcome.ts";
import type { DeliveryChangeResult } from "./delivery-change-live-types.ts";
import type { PreviewPIPlan } from "../local-runtime/projections/pi-planning-preview.ts";
import { browserOperationTabStorage } from "../../operation-runtime/browser-draft-store.ts";

type PIReviewDraft = { plan: PreviewPIPlan; descriptions: Record<number, string> };

function reviewDraftKey(pi: string) {
  return `console.delivery.pi-review.v1.${pi}`;
}

export function readPIReviewDraft(pi: string): PIReviewDraft | null {
  try {
    const raw = browserOperationTabStorage()?.getItem(reviewDraftKey(pi));
    if (!raw) return null;
    const draft = JSON.parse(raw) as PIReviewDraft;
    if (draft.plan?.pi !== pi || !draft.plan.assignments || !draft.plan.objectives || !draft.descriptions) return null;
    if (!Object.entries(draft.plan.assignments).every(([key, item]) =>
      item && Number.isSafeInteger(item.epicId) && item.epicId > 0 &&
      key === `${item.epicId}/${item.itemId}` && typeof item.iteration === "string")) return null;
    return draft;
  } catch {
    return null;
  }
}

export function writePIReviewDraft(pi: string, draft: PIReviewDraft | null) {
  const storage = browserOperationTabStorage();
  if (!storage) throw new Error("The Console couldn’t keep the remaining assignments in this tab. Allow tab storage and try again.");
  if (draft) storage.setItem(reviewDraftKey(pi), JSON.stringify(draft));
  else storage.removeItem(reviewDraftKey(pi));
}

export function remainingPIReviewDraft(draft: PIReviewDraft | null, appliedEpicId: number): PIReviewDraft | null {
  if (!draft) return null;
  const assignments = Object.fromEntries(Object.entries(draft.plan.assignments).filter(([, value]) => value.epicId !== appliedEpicId));
  if (!Object.keys(assignments).length) return null;
  const { [appliedEpicId]: _objective, ...objectives } = draft.plan.objectives;
  const { [appliedEpicId]: _description, ...descriptions } = draft.descriptions;
  const deliveryTargetNotes = Object.fromEntries(Object.entries(draft.plan.deliveryTargetNotes ?? {})
    .filter(([key]) => !key.startsWith(`${appliedEpicId}/`)));
  return { plan: { ...draft.plan, assignments, objectives, deliveryTargetNotes }, descriptions };
}

export class PIPlanningApplyError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function piPlanningChangePath(epicId: number) {
  return `/api/delivery/execution/delivery-${epicId}/change-control`;
}

export async function readPIPlanningEpic(epicId: number) {
  const response = await fetch(piPlanningChangePath(epicId), { cache: "no-store" });
  if (!response.ok) throw new Error(`Epic #${epicId} could not be read for review.`);
  const snapshot = assertDeliveryChangeSnapshot(await response.json());
  if (snapshot.status !== "current" || !snapshot.projection || snapshot.projection.delivery_id !== `delivery-${epicId}`) {
    throw new Error(`The current plan for Epic #${epicId} is unavailable.`);
  }
  return snapshot.projection;
}

export function piPlanningCommandScope(pi: string) {
  return `pi-planning:${pi}`;
}

export async function applyPIPlanningEpic(epicId: number, request: string, pi: string, onChecking: () => void,
  scope = piPlanningCommandScope(pi)): Promise<DeliveryChangeResult> {
  const { commandId } = JSON.parse(request) as { commandId: string };
  return submitTrackedDeliveryCommand({
    scope,
    reference: { kind: "change-control", target: `delivery-${epicId}`, commandId },
    send: () => fetch(`${piPlanningChangePath(epicId)}/commands`, {
      method: "POST", body: request, headers: { "Content-Type": "application/json" },
    }),
    accept: (body, recovered) => recovered ? assertDeliveryChangeResult(body) : assertDeliveryChangeCommandResult(body).result,
    reject: (body, status) => new PIPlanningApplyError(
      body && typeof body === "object" && "error" in body && typeof body.error === "string"
        ? body.error
        : `Epic #${epicId} could not confirm a result.`,
      status,
    ),
    onChecking,
  });
}
