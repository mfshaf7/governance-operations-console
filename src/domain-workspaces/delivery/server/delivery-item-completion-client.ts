import { savedManualChecks, manualEvidence } from "../live-runtime/manual-checks.ts";
import { createHash } from "node:crypto";
import { assertCompletedChildEvidence, assertPiPreparation, completionObject, completionEvidence, completionTargetId, itemPiReview, piPreparationDraft, type ItemCompletionContext } from "../live-runtime/delivery-item-completion-contract.ts";
import { deliveryOosRequest, resolveDeliveryOosConfig, DeliveryOosError } from "./delivery-oos-client.ts";
import { readDeliveryChangeProjection } from "./delivery-change-oos-client.ts";
import { prepareCatalogRepositoryReadiness } from "./refinement-catalog-oos-client.ts";

type Options = { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch; includeCompletedChildEvidence?: boolean; includeRecordedCompletion?: boolean };
// Reuse the governed work-session ART budget for readiness, native forms and
// canonical readback; these operations can exceed the generic 12s window.
const completionOosTimeoutMs = 75_000;

export async function readItemCompletionContext(target: number, options: Options = {}): Promise<ItemCompletionContext> {
  const id = completionTargetId(target);
  const config = resolveDeliveryOosConfig(options.env);
  const params = new URLSearchParams();
  if (options.includeCompletedChildEvidence) params.set("include_completed_child_evidence", "true");
  if (options.includeRecordedCompletion) params.set("include_completion_record", "true");
  const query = params.size ? `?${params}` : "";
  const headers = params.size ? { "x-oos-operator-id": config.operatorId } : undefined;
  const raw = await deliveryOosRequest(
    config, `/v1/delivery-work-items/${id}/continuation-context${query}`, { method: "GET", headers }, options.fetchImpl, completionOosTimeoutMs,
  );
  const envelope = completionObject(raw);
  const context = completionObject(envelope.continuation_context);
  const item = completionObject(context.target_item);
  const summary = completionObject(context.summary);
  const ref = `openproject://work_packages/${id}`;
  if (envelope.workflow_id !== "delivery-work-item-continuation-context" ||
    envelope.work_item_id !== `work-item-${id}` || envelope.work_item_record_ref !== ref ||
    item.id !== id || item.record_ref !== ref || typeof item.subject !== "string" ||
    typeof item.status !== "string" || typeof item.updated_at !== "string" ||
    [summary.open_descendant_count, summary.open_child_count, summary.completed_related_count].some(v => !Number.isSafeInteger(v) || Number(v) < 0)) {
    throw new DeliveryOosError("The native completion read belongs to an invalid or different work item.", "delivery_completion_context_invalid", 502);
  }
  if (typeof envelope.source_session_present !== "boolean") {
    throw new DeliveryOosError("Source-session records could not be checked. Retry before recording completion or PI review.", "delivery_completion_session_state_unavailable", 503);
  }
  const sourceSessionPresent = envelope.source_session_present;
  const related = context.previously_completed_related_items;
  const completedChildIds = new Set<number>();
  if (item.type === "Feature" && Array.isArray(related)) {
    for (const entry of related) {
      const relation = completionObject(entry);
      if (relation.relation !== "completed_child") continue;
      const child = completionObject(relation.item);
      if (typeof child.id === "number" && Number.isSafeInteger(child.id) && child.id > 0 &&
        child.parent_id === id && child.status === "done" && child.record_ref === `openproject://work_packages/${child.id}`) {
        completedChildIds.add(child.id);
      }
    }
  }
  const reviewedEvidence = options.includeCompletedChildEvidence && envelope.completed_child_evidence !== undefined
    ? assertCompletedChildEvidence(envelope.completed_child_evidence) : undefined;
  if (reviewedEvidence && (reviewedEvidence.completed_child_count !== completedChildIds.size ||
    reviewedEvidence.links.some(link => link.work_items.some(child => !completedChildIds.has(child.id))))) {
    throw new DeliveryOosError("Reviewed evidence does not match this Feature’s completed children.", "delivery_completion_child_evidence_invalid", 502);
  }
  const reasons: string[] = [];
  if (sourceSessionPresent) reasons.push("An active source session must finish through its existing merge and close path.");
  if (item.type === "Epic") reasons.push("Use initiative closeout for an Epic.");
  if (summary.open_descendant_count !== 0) reasons.push("Open descendants must complete first.");
  if (item.blocked !== false || item.dependency_blocked !== false) reasons.push("Resolve the native blocker or dependency first.");
  if (item.ready_contract_satisfied !== true) reasons.push("Required execution fields are incomplete.");
  if (item.completion_narrative_contract_satisfied !== true) reasons.push("The native done narrative requires correction.");
  if (item.completion_status_transition_available !== true) reasons.push("The native completion transition is unavailable.");
  const piReview = item.type === "PI Objective" ? await readPiReviewMetadata(id, envelope.delivery_id, item, options) : undefined;
  const pi = piReview ? { ...piReview, can_review: piReview.review_outcomes.length > 0 && !sourceSessionPresent && !["done", "retired"].includes(item.status) } : undefined;
  const preparation = pi && !sourceSessionPresent && !["done", "retired"].includes(item.status) &&
    context.pi_objective_preparation !== undefined ? assertPiPreparation(context.pi_objective_preparation) : undefined;
  if (preparation && preparation.updated_at !== item.updated_at) throw new Error("The preparation details are for a different objective revision.");
  const revision = `sha256:${createHash("sha256").update(JSON.stringify({
    item, open_descendant_count: summary.open_descendant_count, source_session_present: sourceSessionPresent, pi_review: pi,
    ...(item.type === "Feature" ? { completed_children: [...completedChildIds].sort((a, b) => a - b) } : {}),
  })).digest("hex")}`;
  return {
    work_item_id: id, record_ref: ref, subject: item.subject, status: item.status,
    owner_repo: typeof item.owner_repo === "string" ? item.owner_repo : null,
    revision, open_descendant_count: Number(summary.open_descendant_count),
    open_child_count: Number(summary.open_child_count), completed_related_count: Number(summary.completed_related_count),
    ...(item.type === "Feature" ? { completed_child_count: completedChildIds.size } : {}),
    ...(reviewedEvidence ? { completed_child_evidence: reviewedEvidence } : {}),
    ...(options.includeRecordedCompletion && item.type === "Feature" && item.status === "done" && context.recorded_completion
      ? { recorded_completion: completionObject(context.recorded_completion) as Record<string, string> } : {}),
    source_session_active: sourceSessionPresent,
    completion_evidence_valid: item.completion_evidence_present === true && item.completion_evidence_formatting_valid === true,
    can_complete: item.status !== "done" && reasons.length === 0,
    blocking_reasons: reasons,
    ...(pi ? { pi_review: pi } : {}),
    ...(preparation ? { pi_preparation: preparation } : {}),
  };
}

export async function submitPiPreparation(target: number, value: unknown, options: Options = {}) {
  const body = completionObject(value);
  if (Object.keys(body).length !== 3 || body.confirmed !== true || typeof body.expectedRevision !== "string") {
    throw new DeliveryOosError("Review and confirm this objective preparation.", "delivery_pi_preparation_invalid", 400);
  }
  const draft = piPreparationDraft(body.draft, true);
  const current = await readItemCompletionContext(target, { ...options, includeRecordedCompletion: true });
  const preparation = current.pi_preparation;
  if (!preparation || current.revision !== body.expectedRevision) {
    throw new DeliveryOosError("The objective has changed. Read its current preparation details.", "delivery_pi_preparation_stale", 409);
  }
  if (JSON.stringify(piPreparationDraft(preparation)) === JSON.stringify(draft)) return current;
  for (const field of ["assignee_login", "responsible_login"] as const) {
    if (draft[field] !== preparation[field] && !preparation.people.some(person => person.login === draft[field])) {
      throw new DeliveryOosError("Select an available person for this objective.", "delivery_pi_preparation_choice_invalid", 422);
    }
  }
  if (draft.owner_repo !== preparation.owner_repo) await prepareCatalogRepositoryReadiness(draft.owner_repo, options);
  const { outcome, why_this_pi, success_signal, ...metadata } = draft;
  const config = resolveDeliveryOosConfig(options.env);
  try {
    await deliveryOosRequest(config, `/v1/delivery-work-items/${target}/update`, {
      method: "POST", headers: { "x-oos-operator-id": config.operatorId },
      body: JSON.stringify({ input: { ...metadata, pi_preparation: {
        expected_updated_at: preparation.updated_at, outcome, why_this_pi, success_signal,
      } } }),
    }, options.fetchImpl, completionOosTimeoutMs);
  } catch (error) {
    if (error instanceof DeliveryOosError && error.status < 500 && ![408, 409, 429].includes(error.status)) throw error;
    const observed = await readItemCompletionContext(target, { ...options, includeRecordedCompletion: true }).catch(() => null);
    if (observed?.pi_preparation && JSON.stringify(piPreparationDraft(observed.pi_preparation)) === JSON.stringify(draft)) return observed;
    throw error;
  }
  const observed = await readItemCompletionContext(target, { ...options, includeRecordedCompletion: true });
  if (!observed.pi_preparation || JSON.stringify(piPreparationDraft(observed.pi_preparation)) !== JSON.stringify(draft)) {
    throw new DeliveryOosError("Saving was acknowledged but the objective details could not be confirmed. Read the original objective.", "delivery_pi_preparation_unconfirmed", 502);
  }
  return observed;
}

async function readPiReviewMetadata(id: number, deliveryId: unknown, item: Record<string, unknown>, options: Options) {
  if (typeof deliveryId !== "string" || !/^delivery-[1-9][0-9]*$/.test(deliveryId)) throw new Error("PI review requires its canonical initiative.");
  const projection = await readDeliveryChangeProjection(deliveryId, options);
  const stack = [projection.package.execution_tree];
  const matches: Record<string, unknown>[] = [];
  while (stack.length) {
    const node = stack.pop()!;
    if (node.id === id) matches.push(completionObject(node));
    stack.push(...node.children);
  }
  const node = matches[0];
  if (matches.length !== 1 || node.type !== "PI Objective" || node.record_ref !== item.record_ref ||
    node.status !== item.status || node.updated_at !== item.updated_at || typeof node.target_pi !== "string" || !node.target_pi.trim()) {
    throw new Error("PI review metadata belongs to a changed or different objective; read the original target.");
  }
  function value(input: unknown): number | null {
    if (input === null) return null;
    if ((typeof input === "number" || (typeof input === "string" && /^[0-9]+$/.test(input))) && Number.isSafeInteger(Number(input)) && Number(input) >= 0) return Number(input);
    throw new Error("Native PI review value is invalid.");
  }
  if (!(node.pi_objective_review_outcome === null || typeof node.pi_objective_review_outcome === "string")) throw new Error("Native PI review outcome is invalid.");
  const choices = item.pi_objective_review_outcome_options;
  if (!Array.isArray(choices) || choices.length > 100 || choices.some(value => typeof value !== "string" || !value.trim()) || new Set(choices).size !== choices.length) throw new Error("Native PI review choices are unavailable. No outcome has been guessed.");
  return { delivery_id: deliveryId, target_pi: node.target_pi, planned_business_value: value(node.planned_business_value),
    actual_business_value: value(node.actual_business_value), review_outcome: node.pi_objective_review_outcome as string | null, review_outcomes: choices as string[] };
}

export async function submitItemPiReview(target: number, value: unknown, options: Options = {}) {
  const body = completionObject(value);
  if (Object.keys(body).some(key => !["expectedRevision", "reviewConfirmed", "review"].includes(key)) ||
    body.reviewConfirmed !== true || typeof body.expectedRevision !== "string" || !/^sha256:[a-f0-9]{64}$/.test(body.expectedRevision)) {
    throw new DeliveryOosError("Approve this exact earned PI review.", "delivery_pi_review_required", 400);
  }
  const review = itemPiReview(body.review);
  const current = await readItemCompletionContext(target, options);
  const pi = current.pi_review;
  if (!pi?.can_review || current.revision !== body.expectedRevision) {
    throw new DeliveryOosError("The exact objective changed or cannot be reviewed; read its current state.", "delivery_pi_review_context_changed", 409);
  }
  if (!pi.review_outcomes?.includes(review.reviewOutcome)) throw new DeliveryOosError("Choose an outcome from the current native review choices.", "delivery_pi_review_outcome_invalid", 422);
  if (pi.actual_business_value === review.actualBusinessValue && pi.review_outcome === review.reviewOutcome) return { outcome: "already-recorded", context: current };
  const result = completionObject(await deliveryOosRequest(resolveDeliveryOosConfig(options.env),
    `/v1/delivery-initiatives/${pi.delivery_id}/pi-review`, { method: "POST", body: JSON.stringify({ input: {
      target_pi: pi.target_pi, reviews: [{ target_work_package_id: target, actual_business_value: review.actualBusinessValue,
        review_outcome: review.reviewOutcome, ...(review.reviewNote ? { review_note: review.reviewNote } : {}) }],
    } }) }, options.fetchImpl, completionOosTimeoutMs));
  const updated = Array.isArray(result.updated) && result.updated.length === 1 ? completionObject(completionObject(result.updated[0]).work_package) : null;
  if (result.workflow_id !== "delivery-pi-review" || result.delivery_id !== pi.delivery_id ||
    result.delivery_record_ref !== `openproject://work_packages/${pi.delivery_id.replace("delivery-", "")}` ||
    !updated || updated.id !== target || updated.record_ref !== current.record_ref || updated.target_pi !== pi.target_pi ||
    Number(updated.actual_business_value) !== review.actualBusinessValue || updated.review_outcome !== review.reviewOutcome) {
    throw new DeliveryOosError("PI review outcome is unconfirmed; read the original objective without repeating the write.", "delivery_pi_review_unconfirmed", 502);
  }
  const observed = await readItemCompletionContext(target, options);
  if (observed.pi_review?.actual_business_value !== review.actualBusinessValue || observed.pi_review.review_outcome !== review.reviewOutcome || observed.status !== current.status) {
    throw new DeliveryOosError("PI review readback is unconfirmed; read the original objective.", "delivery_pi_review_readback_unconfirmed", 502);
  }
  return { outcome: "recorded", context: observed };
}

async function currentManualChecks(context:ItemCompletionContext, options:Options) {
  const owner=context.owner_repo;
  if (!context.can_complete || context.source_session_active || context.pi_review || !owner || !/^[a-z0-9][a-z0-9._-]*$/.test(owner)) {
    throw new DeliveryOosError("This work item has no eligible repository plan.", "manual_plan_unavailable",409);
  }
  try {
    const raw=await deliveryOosRequest(resolveDeliveryOosConfig(options.env),"/v1/repository-owner-bootstrap/manual-checks",
      {method:"POST",body:JSON.stringify({owner_repo:owner})},options.fetchImpl,120_000);
    return savedManualChecks(raw,owner);
  } catch (error) {
    if(error instanceof DeliveryOosError && error.code==="repository_owner_bootstrap_owner_controls_required") {
      throw new DeliveryOosError("No completed setup was found for this repository. Check Repository Control.", "manual_plan_unavailable",404);
    }
    throw new DeliveryOosError("Couldn’t read the current checks. Check the repository connection and try again.", "manual_plan_unavailable",503);
  }
}

export async function readCompletionManualChecks(target:number, value:unknown, options:Options={}) {
  const body=completionObject(value);
  if(Object.keys(body).join()!=="expectedRevision" || typeof body.expectedRevision!=="string") {
    throw new DeliveryOosError("Open the current work item first.","manual_plan_unavailable",400);
  }
  const current=await readItemCompletionContext(target,options);
  if (current.revision!==body.expectedRevision) throw new DeliveryOosError("Read the current work item before loading checks.","delivery_completion_context_changed",409);
  return currentManualChecks(current,options);
}

export async function submitItemCompletion(target: number, value: unknown, options: Options = {}) {
  const body = completionObject(value);
  if (Object.keys(body).some(key => !["expectedRevision", "nonSourceConfirmed", "evidence", "route", "staleOpenJustification", "manualReview"].includes(key)) ||
    body.nonSourceConfirmed !== true || typeof body.expectedRevision !== "string" || !/^sha256:[a-f0-9]{64}$/.test(body.expectedRevision)) {
    throw new DeliveryOosError("Confirm this exact non-source completion review.", "delivery_completion_review_required", 400);
  }
  const evidence = completionEvidence(body.evidence);
  const route = body.route ?? "complete";
  if (typeof route !== "string" || !["complete", "stale-open-close"].includes(route)) throw new Error("Use the existing native completion or parent closeout route.");
  const current = await readItemCompletionContext(target, options);
  if (current.status === "done") return { outcome: "already-complete" as const, context: current };
  if (current.revision !== body.expectedRevision || !current.can_complete) {
    throw new DeliveryOosError(current.blocking_reasons.join(" ") || "The target changed; read and review its current state.", "delivery_completion_context_changed", 409);
  }
  if (route === "stale-open-close" && (current.open_child_count !== 0 || current.completed_related_count === 0 ||
    typeof body.staleOpenJustification !== "string" || !body.staleOpenJustification.trim())) {
    throw new DeliveryOosError("Parent closeout requires terminal children, completed related scope and an explicit operator justification.", "delivery_completion_parent_review_required", 400);
  }
  if (body.manualReview !== undefined) {
    const plan = await currentManualChecks(current,options);
    if (completionObject(body.manualReview).profileDigest !== plan.profile_digest) {
      throw new DeliveryOosError("The plan changed before submission. Reload the checks and review your observations.", "manual_plan_changed",409);
    }
    try {
      const expected = manualEvidence(plan,body.manualReview);
      if (!("\n"+evidence.test_result_evidence).endsWith("\n"+expected)) throw new Error();
    } catch {
      throw new DeliveryOosError("Check each observation against the saved plan.", "completion_evidence_invalid",422);
    }
  }
  const input = { ...evidence, ...(route === "stale-open-close" ? { stale_open_justification: String(body.staleOpenJustification).trim() } : {}) };
  if (!input.completion_note) delete (input as Partial<typeof input>).completion_note;
  const raw = completionObject(await deliveryOosRequest(resolveDeliveryOosConfig(options.env),
    `/v1/delivery-work-items/${target}/${route}`, { method: "POST", body: JSON.stringify({ input }) }, options.fetchImpl, completionOosTimeoutMs)
    .catch(error => {
      if (error instanceof DeliveryOosError && error.status === 422 &&
        error.code === "validation_failure" && error.details === "completion_evidence_invalid") {
        throw new DeliveryOosError(error.message, "completion_evidence_invalid", error.status);
      }
      throw error;
    }));
  const item = completionObject(raw.work_item);
  if (raw.workflow_id !== (route === "complete" ? "delivery-work-item-complete" : "delivery-work-item-stale-open-close") || raw.work_item_id !== `work-item-${target}` ||
    raw.work_item_record_ref !== current.record_ref || item.id !== target || item.status !== "done") {
    throw new DeliveryOosError("The completion response is unconfirmed; read the original target before another write.", "delivery_completion_result_unconfirmed", 502);
  }
  const observed = await readItemCompletionContext(target, options);
  if (observed.status !== "done" || !observed.completion_evidence_valid) {
    throw new DeliveryOosError("Canonical completion evidence is not confirmed; read the original target.", "delivery_completion_readback_unconfirmed", 502);
  }
  return { outcome: "recorded" as const, context: observed };
}
