"use client";
import {repositoryTextHint} from "../../shared/repository-text-hint.tsx";
import { formatTimelineTimestamp } from "../../../../../teras/timeline-timestamp.ts";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { TerasTimeline, TerasTimelineItem, useTimelineContinuation, TerasReadFailure, TerasEmptyState, TerasActionButton, TerasActionRow, TerasContentTray, TerasDialog, TerasDialogMetadata, TerasDraftCloseGuardDialog, TerasFieldStack, TerasModalShell, TerasNoteField, TerasSelectField, TerasTechnicalDetails, TerasLoadingState } from "@/teras";
import { SourceAuthorizationPanel } from "../../../../../environment-lifecycle/presentation/source-authorization-panel.tsx";
import { openExternalConsoleRoute } from "../../../../../console-integration/external-route.ts";
import { ownerBootstrapRevocationPending, type OwnerBootstrapSummary } from "../../../live-runtime/repository-bootstrap-contract.ts";
import { RepositorySetupFileReview, type RepositorySetupFile } from "./repository-setup-file-review.tsx";

import { RepositoryVerificationPlanForm, VerificationReview } from "./repository-verification-plan-form.tsx";
import { verificationProfile, verificationIssue, emptyManualCheck, emptyVerificationCommand,
  type ManualCheck, type VerificationCommand, type VerificationMode } from "../../../domain/verification-plan.ts";

type SavedVerificationPlan = {
  mode?: VerificationMode | "unconfigured";
  manual_checks?: { id: string; action: string; expected_result: string }[];
};

const requestType = (record: OwnerBootstrapSummary) => record.operation === "configure-verification" ? "Verification plan" : "Repository setup";
const accessClosingGuidance = "The pull request is merged. Temporary source access is closing. Check completion to continue this request.";
function requestState(record: OwnerBootstrapSummary) {
  if (record.state === "succeeded") return "Completed";
  if (record.state === "cancelled") return "Cancelled";
  if (record.cancellation) return "Withdrawal pending";
  if (record.existingCheckout?.state === "unknown") return "Checkout not confirmed";
  if (record.temporaryAccessClosing) return "Merged · closing access";
  if (record.sourceDelivery.merge?.state === "succeeded") return "Merged · verification pending";
  if (record.sourceDelivery.review?.state === "succeeded") return "Approved for merge";
  if (record.sourceDelivery.publish?.state === "succeeded") return "Pull request open";
  if (record.sourceDelivery.publish) return "Pull request not confirmed";
  return ({ prepared: "Ready to begin", "existing-controls-inspected": "Controls checked", "source-work": "In progress", "source-created": "Changes prepared" })[record.state] ?? "Status unavailable";
}
type HistoryPage = {
  records: OwnerBootstrapSummary[];
  pendingRequest: OwnerBootstrapSummary | null;
  nextCursor?: string | null;
  historyPagingAvailable?: boolean;
};

function requestSummary(record: OwnerBootstrapSummary) {
  if (record.state === "cancelled") return "The request was withdrawn.";
  if (record.completion?.method === "protected-merge") return "The merged files were verified.";
  if (record.completion?.method === "existing-checkout") return "The existing checkout was verified.";
  if (record.state === "succeeded") return "No further action is required for this request.";
  if (record.cancellation) return "Check whether withdrawal has finished.";
  if (record.temporaryAccessClosing) return "Temporary access is closing.";
  return record.operation === "configure-verification" ? "Change the application’s verification plan." : "Prepare the repository for development.";
}

const base = "/api/repository-owner-bootstrap";
// Keep the exact unconfirmed save reference during this Console session.
// The owner remains authoritative for its outcome and reviewed source.
const unconfirmedSaves = new Map<string, string>();
class RepositorySetupError extends Error {
  constructor(message: string, readonly retryable: boolean, readonly outcomeUnknown = false,
    readonly status?: number, readonly code?: string) { super(message); }
}
class RepositoryHistoryReadError extends Error {}
function accessDenied(error: unknown) {
  return error instanceof RepositorySetupError && (error.status === 401 || error.status === 403);
}
async function api(path: string, input?: unknown,signal?:AbortSignal): Promise<unknown> {
  const write = input !== undefined;
  const submitsRequest = write && path !== `${base}/preparations`;
  try {
    // Allow the owner's 12s read / 120s command budget plus transport time.
    // Ending the browser wait does not cancel an accepted owner operation.
    const response = await fetch(path, { cache: "no-store", signal: signal ? AbortSignal.any([signal,AbortSignal.timeout(write ? 135_000 : 15_000)]) : AbortSignal.timeout(write ? 135_000 : 15_000), ...(write ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) } : {}) });
    const body = await response.json();
    if (!response.ok || body.mode !== "live" || body.error) {
      const throttled = response.status === 429 && body.code === "repository_owner_bootstrap_provider_throttled";
      const retryAt = throttled && typeof body.retryAt === "string" ? Date.parse(body.retryAt) : NaN;
      const retry = Number.isFinite(retryAt) && retryAt > Date.now()
        ? ` Try again after ${new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"medium"}).format(retryAt)}.` : "";
      const retryable = response.status >= 500 || [408, 429].includes(response.status);
      const outcomeUnknown = submitsRequest && (retryable || body.code === ownerBootstrapRevocationPending);
      throw new RepositorySetupError((body.error ?? "Repository setup is unavailable.") + retry,retryable,outcomeUnknown,response.status,body.code);
    }
    return body.projection;
  } catch (error) {
    if (error instanceof RepositorySetupError) throw error;
    throw new RepositorySetupError(submitsRequest ? "The response was interrupted. The service may still be working. Check the original request before continuing." : "The service did not respond. Retry loading this section.", true, submitsRequest);
  }
}
const actionFeedback: Record<string, [string, string]> = {
  load: ["Loading repository requests…", "Repository requests loaded."],
  "check-original": ["Checking the original request…", "Original request checked."],
  eligibility: ["Loading the current verification plan…", "Current verification plan loaded."],
  prepare: ["Preparing changes for review…", "Changes are ready for review. Nothing has been applied."],
  create: ["Saving the setup request…", "Request saved. Continue with the action shown below."],
  draft: ["Loading the proposed files…", "Files loaded. Review their contents before accepting."],
  accept: ["Recording your approval…", "File approval status updated."],
  session: ["Starting repository setup…", "Setup session status updated."],
  "existing-checkout": ["Verifying the repository checkout…", "Repository checkout checked."],
  recover: ["Checking the original source operation…", "Original source operation checked."],
  publish: ["Checking files and opening the pull request…", "Pull request status updated."],
  review: ["Recording the pull request review…", "Review status updated."],
  merge: ["Merging the reviewed pull request…", "Merge status updated."],
  close: ["Verifying completion and closing source access…", "Completion status updated."],
  "cancel-unapplied": ["Withdrawing the unapplied request…", "Withdrawal status updated."],
};
export function RepositoryOwnerBootstrapDialog({ ownerRepo, custodyRequestId, operation = "bootstrap", returnLabel = "Back to Repository", onClose }: { ownerRepo: string; custodyRequestId: string; operation?: "bootstrap" | "configure-verification"; returnLabel?: string; onClose: () => void }) {
  const saveScope = JSON.stringify([ownerRepo, custodyRequestId, operation]);
  const [history, setHistory] = useState<HistoryPage | null>(null);
  const records = history?.records ?? null;
  const [current, setCurrent] = useState<OwnerBootstrapSummary | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [moreError, setMoreError] = useState<{message: string; restart: boolean} | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const continuation = useRef<AbortController | null>(null);
  const cursors = useRef(new Set<string>());
  const returnPosition = useRef<{id: string; top: number} | null>(null);
  const [retryable, setRetryable] = useState(false);
  const [pendingAction, setPendingAction] = useState("load"), [notice, setNotice] = useState<string | null>(null), [needsRefresh, setNeedsRefresh] = useState(() => unconfirmedSaves.has(saveScope));
  const [pendingRequest, setPendingRequest] = useState<OwnerBootstrapSummary | null>(null);
  const [error, setError] = useState<string | null>(() => unconfirmedSaves.has(saveScope) ? "Check the original save before making another change." : null), [pending, setPending] = useState(false);
  const [originalAbsent, setOriginalAbsent] = useState(false);
  const [discardAction, setDiscardAction] = useState<(() => void) | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyDetail, setHistoryDetail] = useState<OwnerBootstrapSummary | null>(null);
  const [inspectingRequest, setInspectingRequest] = useState<OwnerBootstrapSummary | null>(null);
  const [detailError, setDetailError] = useState<{ request: OwnerBootstrapSummary; message: string } | null>(null);
  const active = operation === "configure-verification";
  const [existingProfile, setExistingProfile] = useState<Record<string, unknown> | null>(null);
  const [profileDigest, setProfileDigest] = useState("");
  const [stalePlan, setStalePlan] = useState(false);
  const [eligibilityChecking, setEligibilityChecking] = useState(false);
  const [eligibilityError, setEligibilityError] = useState<{ message: string; retryable: boolean } | null>(null);
  const [verificationMode, setVerificationMode] = useState<VerificationMode>("manual");
  const [manual, setManual] = useState<ManualCheck[]>([emptyManualCheck("manual-1")]);
  const [checks, setChecks] = useState<VerificationCommand[]>([]);
  const [ci, setCi] = useState("no");
  const savedDraft = useRef<string | null>(null);
  const [prepared, setPrepared] = useState<{ intent: Record<string, unknown>; result: Record<string, unknown> } | null>(null), [workflowApproved, setWorkflowApproved] = useState(false);
  const verificationEdited = savedDraft.current !== null &&
    savedDraft.current !== JSON.stringify({ mode: verificationMode, manual, checks });
  const edited = active ? verificationEdited : ci !== "no" || workflowApproved;
  function requestClose() {
    if (pending) return;
    if (edited && !current) setDiscardAction(() => onClose);
    else onClose();
  }
  const [draft, setDraft] = useState<Record<string, unknown> | null>(null), [sourceIntent, setSourceIntent] = useState<string | null>(null), [reason, setReason] = useState("");
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const lock = useRef(false), mounted = useRef(true);
  const acceptedCreate = useRef<(Record<string, unknown> & {requestId: string}) | null>(null);
  const acceptedCommands = useRef(new Map<string, Record<string, unknown>>());
  async function run(action: string, operation: () => Promise<unknown>) {
    if (lock.current) return; lock.current = true; setPending(true); setPendingAction(action); setNotice(null); setError(null); setRetryable(false);
    try { await operation(); if (mounted.current) { setNeedsRefresh(false); setNotice(["load", "eligibility", "close"].includes(action) ? null : actionFeedback[action]?.[1] ?? null); } }
    catch (error) { if (mounted.current && !(error instanceof RepositoryHistoryReadError)) {
      if (active && error instanceof RepositorySetupError && ["repository_owner_bootstrap_plan_stale","repository_owner_bootstrap_preparation_stale"].includes(error.code ?? "")) {
        invalidate(); setStalePlan(true);
      }
      setError(error instanceof Error ? error.message : "Repository setup is unavailable."); setRetryable(error instanceof RepositorySetupError && error.retryable); if (error instanceof RepositorySetupError && error.outcomeUnknown) setNeedsRefresh(true); } }
    finally { lock.current = false; if (mounted.current) setPending(false); }
  }
  function cancelContinuation() {
    continuation.current?.abort();
    continuation.current = null;
    setLoadingMore(false);
  }
  function forgetHistory(message: string) {
    setHistory(null);
    setPendingRequest(null);
    setHistoryError(message);
    setMoreError(null);
    setDetailError(null);
    returnPosition.current = null;
  }
  async function readPage(cursor?: string, signal?: AbortSignal) {
    const query = new URLSearchParams({ owner_repo: ownerRepo });
    if (cursor) query.set("cursor", cursor);
    const page = await api(`${base}/requests?${query}`, undefined, signal) as HistoryPage;
    if (!Array.isArray(page?.records) || page.records.length > 100 || page.records.some(record => record.ownerRepo !== ownerRepo) ||
      page.pendingRequest && page.pendingRequest.ownerRepo !== ownerRepo ||
      new Set(page.records.map(record => record.requestId)).size !== page.records.length ||
      page.nextCursor && (!page.historyPagingAvailable || cursors.current.has(page.nextCursor)) ||
      cursor && !page.historyPagingAvailable) {
      throw new RepositoryHistoryReadError("Request history changed. Reload it from the beginning.");
    }
    return page;
  }
  async function refresh() {
    cancelContinuation();
    cursors.current.clear();
    setHistoryError(null);
    setMoreError(null);
    setDetailError(null);
    returnPosition.current = null;
    try {
      const page = await readPage();
      if (!mounted.current) return;
      if (page.nextCursor) cursors.current.add(page.nextCursor);
      setHistory(page);
      setPendingRequest(page.pendingRequest);
      return page;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Request history unavailable.";
      if (mounted.current) forgetHistory(message);
      throw new RepositoryHistoryReadError(message);
    }
  }
  async function loadEarlier() {
    if (!history?.nextCursor || continuation.current || inspectingRequest || lock.current) return;
    const controller = new AbortController();
    continuation.current = controller;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await readPage(history.nextCursor, controller.signal);
      if (controller.signal.aborted) return;
      const ids = new Set(history.records.map(record => record.requestId));
      if (page.records.some(record => ids.has(record.requestId))) {
        throw new RepositoryHistoryReadError("Request history changed. Reload it from the beginning.");
      }
      if (page.nextCursor) cursors.current.add(page.nextCursor);
      // An older page cannot replace the original pending request on the form.
      setHistory({...history, records: [...history.records, ...page.records], nextCursor: page.nextCursor});
    } catch (error) {
      if (controller.signal.aborted) return;
      if (accessDenied(error)) forgetHistory("Check your access to this repository and try again.");
      else {
        const restart = error instanceof RepositoryHistoryReadError || error instanceof RepositorySetupError && !error.retryable;
        setMoreError({restart, message: restart ? "Request history changed. Reload it from the beginning." : "Earlier requests could not be loaded."});
      }
    } finally {
      if (continuation.current === controller) {
        continuation.current = null;
        setLoadingMore(false);
      }
    }
  }
  async function reload() {
    const page = await refresh();
    if (active && page && !page.pendingRequest && !current && !existingProfile) await inspectCurrent();
  }
  async function readRequest(expected: OwnerBootstrapSummary) {
    const result = await api(`${base}/requests/${encodeURIComponent(expected.requestId)}`) as OwnerBootstrapSummary;
    if (result.requestId !== expected.requestId || result.operation !== expected.operation || result.ownerRepo !== ownerRepo) {
      throw new RepositorySetupError("The result belongs to a different request. Check the selected request again.", true);
    }
    return result;
  }
  async function inspectRequest(expected: OwnerBootstrapSummary) {
    if (inspectingRequest || lock.current) return;
    cancelContinuation();
    returnPosition.current = { id: expected.requestId, top: timeline.ref.current?.scrollTop ?? 0 };
    setInspectingRequest(expected);
    setDetailError(null);
    try { setHistoryDetail(await readRequest(expected)); }
    catch (error) {
      if (accessDenied(error)) forgetHistory("Check your access to this repository and try again.");
      else setDetailError({ request: expected, message: error instanceof Error ? error.message : "Could not read this request." });
    }
    finally { setInspectingRequest(null); }
  }
  function openPendingRequest(expected: OwnerBootstrapSummary) {
    const open = () => {
      closeHistory();
      setDraft(null);
      setSourceIntent(null);
      setReason("");
      invalidate();
      void run("load", async () => setCurrent(await readRequest(expected)));
    };
    if (edited && !current) setDiscardAction(() => open);
    else open();
  }
  useEffect(() => {
    mounted.current = true;
    if (!unconfirmedSaves.has(saveScope)) void run("load", reload);
    return () => { mounted.current = false; continuation.current?.abort(); };
  }, [saveScope]);
  function invalidate() { setPrepared(null); setNotice(null); setWorkflowApproved(false); setOriginalAbsent(false); acceptedCreate.current = null; }
  function inspection(nonce = "review:" + crypto.randomUUID()) {
    return { ownerRepo, custodyRequestId, nonce, operation,
      applicationMarkers: [], withCi: active ? false : ci === "yes", evidenceProfile: null };
  }
  async function inspectCurrent() {
    setEligibilityChecking(true);
    setEligibilityError(null);
    try {
      const result = await api(`${base}/preparations`, inspection()) as Record<string, unknown>;
      const controls = result.existing_owner_controls as { evidence_profile?: Record<string, unknown>; evidence_profile_digest?: string } | undefined;
      if (!controls?.evidence_profile || !controls.evidence_profile_digest || !/^sha256:[a-f0-9]{64}$/.test(controls.evidence_profile_digest)) throw new Error("Couldn’t load the current verification plan.");
      if (mounted.current) {
        const profile = controls.evidence_profile;
        const plan = profile.application_verification as SavedVerificationPlan | undefined;
        const manual = plan?.manual_checks?.length
          ? plan.manual_checks.map(check => ({ id: check.id, action: check.action, expected: check.expected_result }))
          : [emptyManualCheck("manual-1")];
        const commands = profile.commands as Record<string, unknown>[];
        const tests = commands.filter(command => command.kind === "tests" && command.scope !== "source-controls");
        const mode = plan?.mode && plan.mode !== "unconfigured" ? plan.mode : !plan && tests.length ? "automated" : "manual";
        const checks = tests.length ? tests.map(command => ({
          id: String(command.id), original: command, timeout: String(command.timeout_seconds),
          name: String(command.name), executable: String(command.executable),
          args: command.args as string[], fidelity: String(command.fidelity),
        })) : [emptyVerificationCommand(
          commands.some(command => command.id === "application-1") ? `application-${crypto.randomUUID()}` : "application-1",
        )];
        savedDraft.current = JSON.stringify({ mode, manual, checks });
        setProfileDigest(controls.evidence_profile_digest);
        setStalePlan(false);
        setExistingProfile(profile);
        setVerificationMode(mode);
        setManual(manual);
        setChecks(checks);
        invalidate();
      }
    } catch (error) {
      if (mounted.current) setEligibilityError({
        message: error instanceof Error ? error.message : "Couldn’t load the current verification plan.",
        retryable: !(error instanceof RepositorySetupError) || error.retryable,
      });
    } finally {
      if (mounted.current) setEligibilityChecking(false);
    }
  }
  const proposedProfile = active && existingProfile ? verificationProfile(existingProfile,verificationMode,manual,checks) : null;
  function selection(nonce?: string) {
    const intent = inspection(nonce);
    if (!active) return intent;
    if (!proposedProfile || !profileDigest || stalePlan) throw new Error("Load the current verification plan first.");
    return { ...intent, expectedProfileDigest: profileDigest, evidenceProfile: proposedProfile };
  }
  async function prepare() { const intent = selection(), result = await api(`${base}/preparations`, intent) as Record<string, unknown>; if (mounted.current) setPrepared({ intent, result }); }
  async function create() {
    if (!prepared) return;
    acceptedCreate.current ??= { preparationIntent: prepared.intent, expectedPreparationDigest: prepared.result.preparation_digest,
      requestId: `bootstrap-request:${crypto.randomUUID()}`, workflowApproved, requestedAt: new Date().toISOString() };
    const requestId = acceptedCreate.current.requestId;
    setOriginalAbsent(false);
    unconfirmedSaves.set(saveScope, requestId);
    let result: OwnerBootstrapSummary;
    try { result = await api(`${base}/requests`, acceptedCreate.current) as OwnerBootstrapSummary; }
    catch (error) {
      if (error instanceof RepositorySetupError && !error.outcomeUnknown) unconfirmedSaves.delete(saveScope);
      throw error;
    }
    if (result.requestId !== requestId || result.ownerRepo !== ownerRepo || result.operation !== operation) {
      throw new RepositorySetupError("The response could not be verified against the original save.", true, true);
    }
    unconfirmedSaves.delete(saveScope);
    if (mounted.current) { setCurrent(result); setDraft(null); }
    await refresh();
  }
  async function checkOriginal() {
    const pendingSaveId = unconfirmedSaves.get(saveScope);
    const requestId = pendingSaveId ?? current?.requestId;
    if (!requestId) throw new RepositorySetupError("The original request reference is unavailable. Return to the request history to find it.", false);
    let result: OwnerBootstrapSummary;
    try { result = await api(`${base}/requests/${encodeURIComponent(requestId)}`) as OwnerBootstrapSummary; }
    catch (error) {
      if (!pendingSaveId || !(error instanceof RepositorySetupError) || error.status !== 404 || error.code !== "repository_owner_bootstrap_not_found") throw error;
      unconfirmedSaves.delete(saveScope);
      setOriginalAbsent(true);
      if (!prepared && !records) await reload();
      return;
    }
    if (result.requestId !== requestId || result.ownerRepo !== ownerRepo || pendingSaveId && result.operation !== operation) {
      throw new RepositorySetupError("The response could not be verified against the original request.", true, true);
    }
    if (pendingSaveId) unconfirmedSaves.delete(saveScope);
    setCurrent(result);
    setPendingRequest(["succeeded", "cancelled"].includes(result.state) ? null : result);
    setNeedsRefresh(false);
    await refresh();
  }
  async function command(action: string) {
    if (!current) return;
    const commandKey = `${current.requestId}:${action}:${current.revision}:${current.sourceRevision}`;
    const intent = acceptedCommands.current.get(commandKey) ?? { action,
      expectedRevision: ["session", "existing-checkout", "cancel-unapplied"].includes(action) ? current.revision : current.sourceRevision,
      commandId: `owner:${crypto.randomUUID()}`, requestedAt: new Date().toISOString(), sourceIntentRef: sourceIntent,
      acceptedDigest: action === "accept" ? draft?.digest ?? null : null, reason: action === "cancel-unapplied" ? reason : null };
    acceptedCommands.current.set(commandKey, intent);
    const result = await api(`${base}/requests/${encodeURIComponent(current.requestId)}`, intent) as OwnerBootstrapSummary;
    acceptedCommands.current.delete(commandKey);
    if (mounted.current) { setCurrent(result); setDraft(null); }
    await refresh();
  }
  const terminal = current && ["succeeded", "cancelled"].includes(current.state);
  const plan = prepared?.result.plan as Record<string, unknown> | null | undefined;
  const reviewedControls = prepared?.result.existing_owner_controls as { ci_present?: boolean | null } | undefined;
  const reviewFailed = pendingAction === "prepare" && !needsRefresh;
  const issue = proposedProfile && !stalePlan
    ? verificationIssue(proposedProfile, selection("review:" + "0".repeat(36))) : null;
  const canPrepare = !active || Boolean(proposedProfile && !stalePlan && !issue);
  const actionFor: Record<string, [string, string]> = {
    "owner-bootstrap-existing-checkout-required": ["existing-checkout", "Verify repository checkout"],
    "owner-bootstrap-existing-checkout-recovery-required": ["existing-checkout", "Continue original checkout"],
    "owner-bootstrap-authorization-and-start-required": ["session", current?.operation === "configure-verification" ? "Start verification change" : "Start repository setup"],
    "owner-bootstrap-recovery-required": ["recover", "Continue original repository action"],
    "owner-bootstrap-publish-required": ["publish", current?.sourceDelivery.publish ? "Resume opening pull request" : "Validate and open pull request"],
    "owner-bootstrap-human-review-required": ["review", "Approve reviewed pull request"],
    "owner-bootstrap-merge-required": ["merge", "Merge reviewed pull request"],
    "owner-bootstrap-close-required": ["close", current?.temporaryAccessClosing ? "Check completion" : "Verify merge and close access"],
  };
  const next = current ? actionFor[current.nextAction] : null;
  const acceptsDraft = current?.nextAction === "owner-bootstrap-draft-acceptance-required";
  const authorizationAction = acceptsDraft ||
    next && ["session", "publish", "recover"].includes(next[0]);
  const guidance: Record<string, string> = {
    "owner-bootstrap-existing-checkout-required": "Verify the existing review controls and check out a copy of the repository.",
    "owner-bootstrap-existing-checkout-recovery-required": "Couldn’t confirm the checkout. Continue the original checkout.",
    "owner-bootstrap-authorization-and-start-required": "Approve temporary repository access below, then start the reviewed change.",
    "owner-bootstrap-draft-acceptance-required": "Open and review the proposed files. Accepting them authorizes only these exact contents.",
    "owner-bootstrap-recovery-required": "Continue the action already started for this repository.",
    "owner-bootstrap-publish-required": current?.sourceDelivery.publish ? "Couldn’t confirm that the pull request opened. Continue the original action." : "Check the accepted files and open a GitHub pull request for review.",
    "owner-bootstrap-human-review-required": "Review the pull request on GitHub. Approval applies to the revision you reviewed.",
    "owner-bootstrap-merge-required": "Merge the pull request. If the files have changed, review them again first.",
    "owner-bootstrap-close-required": "Verify the merged files and end temporary repository access. The checked-out copy stays available.",
  };
  const pullRequest = current?.sourceDelivery.publish?.pullRequest;
  const draftFiles = (draft?.change_set as { operations?: RepositorySetupFile[] } | undefined)?.operations ?? [];
  const planFiles = (plan?.files as RepositorySetupFile[] | undefined) ?? [];
  const blocked = pending || needsRefresh;
  const showTimeline = historyOpen && !historyDetail && !historyError && !pending;
  const {timeline, fallback, resume, canScroll} = useTimelineContinuation({
    count: records?.length ?? 0, cursor: showTimeline && !inspectingRequest ? history?.nextCursor : null,
    emptyPage: !records?.length, load: !moreError && !loadingMore && !detailError ? loadEarlier : undefined,
  });
  useLayoutEffect(() => {
    const saved = returnPosition.current;
    const list = timeline.ref.current;
    if (!showTimeline || !list || !saved || inspectingRequest) return;
    const row = Array.from(list.children).find(item => item.getAttribute("data-request-id") === saved.id);
    list.scrollTop = saved.top;
    row?.querySelector("button")?.focus({preventScroll: true});
    returnPosition.current = null;
  }, [showTimeline, inspectingRequest, timeline.ref]);
  const mayWithdraw = Boolean(current && !terminal && !current.cancellation && !current.existingCheckout &&
    (!current.sessionId || current.draft?.state === "draft-ready"));
  function retryHistory() {
    void run("load", records === null ? reload : refresh);
  }
  function closeHistory() {
    cancelContinuation();
    setHistoryOpen(false);
    setHistoryDetail(null);
    setDetailError(null);
    returnPosition.current = null;
  }
  const verification = current ? current.operation === "configure-verification" : active;
  const currentTitle = verification ? "Verification plan" : "Repository setup";
  const waiting = pendingAction === "publish" && current?.sourceDelivery.publish
    ? "Checking the original pull request…"
    : active && pendingAction === "create"
      ? "Saving the verification request…"
      : active && pendingAction === "session"
        ? "Starting the verification change…"
        : actionFeedback[pendingAction]?.[0] ?? "Loading request…";
  const reviewingPlan = Boolean(active && prepared && !current && !pendingRequest);
  const requestActions = current && !terminal && !current.cancellation && (pullRequest || current.draft || acceptsDraft || next) ? <>
    {pullRequest ? <TerasActionButton emphasis="secondary" onClick={() => openExternalConsoleRoute(pullRequest.url)}>Open pull request</TerasActionButton> : null}
    {current.draft ? <TerasActionButton disabled={blocked} emphasis="secondary" aria-busy={pending && pendingAction === "draft" || undefined} onClick={() => void run("draft", async () => setDraft(await api(`${base}/requests/${encodeURIComponent(current.requestId)}/draft`) as Record<string, unknown>))}>Review proposed files</TerasActionButton> : null}
    {acceptsDraft ? <TerasActionButton disabled={blocked || !sourceIntent || draft?.digest !== current.draft?.digest} aria-busy={pending && pendingAction === "accept" || undefined} onClick={() => void run("accept", () => command("accept"))}>Accept reviewed files</TerasActionButton> : null}
    {next ? <TerasActionButton disabled={blocked || (["session", "publish", "recover"].includes(next[0]) && !sourceIntent)} aria-busy={pending && pendingAction === next[0] || undefined} onClick={() => void run(next[0], () => command(next[0]))}>{next[1]}</TerasActionButton> : null}
  </> : null;
  return <><TerasModalShell busy={pending && !historyOpen && !eligibilityChecking} busyLabel={waiting} width={active && !current && !reviewingPlan && verificationMode === "mixed" ? "large" : "standard"} height="content" bodyLayout="scroll" kicker="Repository" title={currentTitle} surfaceId="repository-owner-bootstrap"
    description={<><strong>{ownerRepo}</strong><br />{verification ? "Choose the checks for this project. Changes take effect after review and merge. Saving the plan does not run the checks." : "Prepare source-review controls so development can begin. You do not need application tests or a test plan yet."}</>}
    onClose={requestClose} footer={<TerasActionRow layout={requestActions ? "split" : "end"} end={requestActions} fill>
      <TerasActionButton emphasis="secondary" disabled={blocked} onClick={() => setHistoryOpen(true)}>Previous requests</TerasActionButton>
      <TerasActionButton emphasis="secondary" disabled={pending} onClick={requestClose}>{returnLabel}</TerasActionButton>
    </TerasActionRow>}>
    <TerasFieldStack spacing="loose">
      {error || needsRefresh && !pending ? <TerasContentTray role="alert" actionsLayout="inline"
        kicker={needsRefresh ? "Outcome not confirmed" : reviewFailed ? "Source review unavailable" : "Unable to complete this action"}
        description={error ?? "Check the original request before continuing."}
        actions={stalePlan ? <TerasActionButton disabled={pending} emphasis="secondary" onClick={() => {
            setDiscardAction(() => () => void run("eligibility", async () => {setExistingProfile(null); await inspectCurrent();}));
          }}>Reload saved plan</TerasActionButton> : retryable || needsRefresh ? <TerasActionButton disabled={pending} emphasis="secondary"
          onClick={() => needsRefresh ? void run("check-original", checkOriginal) : reviewFailed ? void run("prepare", prepare) : void run("load", reload)}>
          {needsRefresh ? "Check original request" : reviewFailed ? active ? "Retry plan review" : "Retry setup review" : "Retry loading"}
        </TerasActionButton> : undefined} /> : null}
      {originalAbsent && !pending ? <TerasContentTray role="status" kicker="Original request checked" description={prepared ? "The original request wasn’t saved. You can submit the same reviewed request again." : "The original request wasn’t saved. Review the verification plan before submitting it again."} />
        : notice && !pending ? <TerasContentTray role="status" kicker="Result" description={notice} /> : null}
      {current ? <TerasContentTray kicker="Selected request" title={requestType(current)}
        description={current.temporaryAccessClosing ? accessClosingGuidance : guidance[current.nextAction]}>
        <TerasDialogMetadata ariaLabel="Selected request status" items={[
          { label: "Status", value: requestState(current) },
          ...(next ? [{ label: "Next action", value: next[1] }] : []),
          { label: "Last updated", value: formatTimelineTimestamp(current.revision) },
        ]} />
        <CompletionEvidence request={current} />
        <TerasTechnicalDetails items={[{ label: "Request ID", value: current.requestId }, { label: "Service state", value: current.state }, { label: "Next service action", value: current.nextAction },
          ...completionDetails(current),
          ...Object.entries(current.sourceDelivery).map(([action, control]) => ({ label: action, value: `${control.state} / ${control.command.command_id}` }))]} />
      </TerasContentTray> : null}
      {terminal && !pendingRequest ? <TerasContentTray kicker="New change" actionsLayout="inline"
        description="The selected request is finished. It remains available in Previous requests."
        actions={<TerasActionButton disabled={blocked} onClick={() => void run("eligibility", async () => { setCurrent(null); setDraft(null); setExistingProfile(null); invalidate(); if (active) await inspectCurrent(); })}>{active ? "Start new verification change" : "Start new setup review"}</TerasActionButton>}
      /> : null}
      {!current && pendingRequest ? <TerasContentTray kicker="Existing request" title={`${requestType(pendingRequest)} is in progress`}
        description={active && pendingRequest.operation === "bootstrap" ? "Finish or withdraw this repository setup before changing its verification plan."
          : "Continue the existing request to finish this change."}
        actions={<TerasActionButton disabled={blocked} onClick={() => openPendingRequest(pendingRequest)}>Open {requestType(pendingRequest).toLowerCase()} request</TerasActionButton>} /> : null}
      {!current && records !== null && !pendingRequest ? <TerasFieldStack spacing="normal">
        {active && !existingProfile ? <>
          {eligibilityChecking ? <TerasLoadingState label="Checking verification eligibility…" detail="Reading the current registration and reviewed source controls." />
            : eligibilityError ? <TerasContentTray role="alert" kicker="Verification plan unavailable" actionsLayout="inline"
              description={eligibilityError.message}
              actions={eligibilityError.retryable ? <TerasActionButton disabled={pending} emphasis="secondary"
                onClick={() => void run("eligibility", inspectCurrent)}>Retry eligibility check</TerasActionButton> : undefined} /> : null}
        </> : active && existingProfile ? reviewingPlan && !needsRefresh ? null : <RepositoryVerificationPlanForm
          disabled={blocked || stalePlan} mode={verificationMode} manual={manual} commands={checks} saved={{
            mode: (existingProfile.application_verification as SavedVerificationPlan | undefined)?.mode,
            manualCount: (existingProfile.application_verification as SavedVerificationPlan | undefined)?.manual_checks?.length ?? 0,
            commandCount: (existingProfile.commands as Record<string, unknown>[]).filter(command => command.kind === "tests" && command.scope !== "source-controls").length,
          }}
          onModeChange={value => { invalidate(); setVerificationMode(value); }}
          onManualChange={value => { invalidate(); setManual(value); }}
          onCommandsChange={value => { invalidate(); setChecks(value); }}
        /> : <TerasContentTray kicker="Start development" description="The system prepares genuine source validation and review controls. You can add a verification plan later from this repository. Active registration still needs a PR validation workflow; keep an existing workflow or create source-validation CI below. No application acceptance is granted.">
          <TerasSelectField disabled={blocked} label="Create a source-validation CI workflow?" value={ci} onValueChange={value => { invalidate(); setCi(value); }} options={[{ value: "no", label: "No new workflow" }, { value: "yes", label: "Create the reviewed source-validation workflow" }]} />
        </TerasContentTray>}
        {active && issue && verificationEdited && !reviewingPlan ? <TerasContentTray role="status" kicker="Before review" description={issue} /> : null}
        {!active || existingProfile && !reviewingPlan ? <TerasActionButton disabled={blocked || Boolean(historyError) || !canPrepare} aria-busy={pending && pendingAction === "prepare" || undefined} onClick={() => void run("prepare", prepare)}>{active ? "Review verification change" : "Review source controls"}</TerasActionButton> : null}
        {prepared ? <>
          {active && existingProfile ? <VerificationReview before={existingProfile}
            after={prepared.intent.evidenceProfile as Record<string,unknown>} changed={plan?.source_change_required === true} />
          : <TerasContentTray kicker="Source review" title={plan?.source_change_required ? "Review proposed source controls" : "Use existing source controls"}
            description={plan?.source_change_required ? "Review the exact files before confirming. If a new GitHub workflow is included, approve it with its file."
              : reviewedControls?.ci_present === true ? "A validation workflow is already present. Confirm to verify the checkout with the existing controls."
              : "Confirm to verify the checkout with the existing controls. This path creates no source change or pull request."}>
            <TerasTechnicalDetails items={[{ label: "Preparation digest", value: String(prepared.result.preparation_digest) }]} />
          </TerasContentTray>}
          <RepositorySetupFileReview verification={active} files={planFiles} workflowApproval={plan?.requires_workflow_permission === true ? (
            <TerasSelectField disabled={blocked} label="Allow the reviewed CI workflow" value={workflowApproved ? "approved" : ""}
              onValueChange={value => { setOriginalAbsent(false); acceptedCreate.current = null; setWorkflowApproved(value === "approved"); }}
              options={[{ value: "", label: "Not approved" }, { value: "approved", label: "Approve this workflow" }]} />
          ) : undefined} />
          <TerasActionRow>
          {active && !needsRefresh ? <TerasActionButton emphasis="secondary" disabled={blocked} onClick={invalidate}>Back to editing</TerasActionButton> : null}
          {!active || plan?.source_change_required === true ? <TerasActionButton disabled={blocked || Boolean(historyError) || Boolean(plan?.requires_workflow_permission && !workflowApproved)} aria-busy={pending && pendingAction === "create" || undefined} onClick={() => void run("create", create)}>{originalAbsent ? "Retry same request" : active ? "Confirm verification change" : "Confirm setup request"}</TerasActionButton> : null}
          </TerasActionRow>
        </> : null}
      </TerasFieldStack> : null}
      {current && !terminal ? <>
        {current.sessionId && !current.cancellation && authorizationAction ? <SourceAuthorizationPanel key={current.requestId}
          subject={{ kind: "repository-bootstrap", owner_repo: ownerRepo, source_request_id: current.requestId }}
          sourceStartDigest={current.sourceStartDigest} boundIntentRef={current.sourceIntentRef}
          onIntentChange={setSourceIntent} metadataPresentation="compact" /> : null}
        {current.cancellation ? <TerasContentTray kicker="Withdrawal" title="Withdrawal pending"
          description="Check the original withdrawal status, or continue that withdrawal to end its temporary access.">
          <TerasActionRow>
            <TerasActionButton disabled={blocked} emphasis="secondary" onClick={() => void run("check-original", checkOriginal)}>Check withdrawal status</TerasActionButton>
            <TerasActionButton disabled={blocked} onClick={() => void run("cancel-unapplied", () => command("cancel-unapplied"))}>Continue withdrawal</TerasActionButton>
          </TerasActionRow>
        </TerasContentTray> : null}
        {mayWithdraw ? <TerasActionRow><TerasActionButton disabled={blocked} emphasis="secondary" onClick={() => setWithdrawOpen(true)}>Withdraw request</TerasActionButton></TerasActionRow> : null}
      </> : null}
      {current && !terminal ? <RepositorySetupFileReview files={draftFiles} /> : null}
      {historyError ? <TerasContentTray actionsLayout="inline" kicker="Request history unavailable" description={historyError}
        actions={<TerasActionButton emphasis="secondary" disabled={blocked} onClick={retryHistory}>Retry history</TerasActionButton>} /> : null}
    </TerasFieldStack>
  </TerasModalShell>
  <TerasDialog open={historyOpen} busy={Boolean(inspectingRequest)} busyLabel="Reading the selected request…"
    closeDisabled={pending || Boolean(inspectingRequest)} closeLabel="Close previous requests" onClose={closeHistory}
    contentOverflow={historyDetail ? "auto" : "hidden"} height="content" width="standard" kicker="Repository history"
    title={historyDetail ? requestType(historyDetail) : "Previous requests"}
    description={historyDetail || !history || pending ? ownerRepo : <span aria-live="polite">
      <strong>{ownerRepo}</strong> · {detailError ? detailError.message : moreError ? moreError.message
        : !history.historyPagingAvailable ? "Only recent requests are available."
        : canScroll ? "Scroll to the end for earlier requests." : "Setup and verification requests."}
    </span>}
    actions={<TerasActionRow>
      {historyDetail ? <TerasActionButton autoFocus emphasis="secondary" onClick={() => setHistoryDetail(null)}>Back to requests</TerasActionButton>
        : detailError ? <TerasActionButton emphasis="secondary" onClick={() => void inspectRequest(detailError.request)}>Retry selected request</TerasActionButton>
        : moreError ? <TerasActionButton emphasis="secondary" onClick={moreError.restart ? retryHistory : loadEarlier}>
            {moreError.restart ? "Reload history" : "Retry earlier requests"}</TerasActionButton>
        : fallback ? <TerasActionButton emphasis="secondary" onClick={resume}>Continue history</TerasActionButton> : null}
      <TerasActionButton emphasis="secondary" disabled={pending || Boolean(inspectingRequest)} onClick={closeHistory}>Back to draft</TerasActionButton>
      {historyDetail && historyDetail.requestId === pendingRequest?.requestId && !["succeeded", "cancelled"].includes(historyDetail.state)
        ? <TerasActionButton disabled={blocked} onClick={() => openPendingRequest(historyDetail)}>Resume request</TerasActionButton> : null}
    </TerasActionRow>}>
    {historyDetail ? <TerasFieldStack spacing="normal">
      <TerasDialogMetadata ariaLabel="Request details" items={[
        { label: "Status", value: requestState(historyDetail) },
        { label: "Last updated", value: formatTimelineTimestamp(historyDetail.revision) },
        ...(!historyDetail.completion ? [{ label: "Request ID", value: historyDetail.requestId }] : []),
      ]} />
      {guidance[historyDetail.nextAction] ? <TerasContentTray kicker="Next action" description={historyDetail.temporaryAccessClosing ? accessClosingGuidance : guidance[historyDetail.nextAction]} /> : null}
      {historyDetail.completion ? <TerasTechnicalDetails items={[{ label: "Request ID", value: historyDetail.requestId }, ...completionDetails(historyDetail)]} /> : null}
      <CompletionEvidence request={historyDetail} />
    </TerasFieldStack> : pending ? <TerasLoadingState label="Loading previous requests…" />
      : historyError ? <TerasReadFailure label="Request history unavailable" detail={historyError} retryLabel="Retry history" onRetry={retryHistory} />
      : !records ? <TerasLoadingState label="Loading previous requests…" />
      : records.length ? <TerasTimeline ariaLabel="Requests by last update" frame="contained" {...timeline}>
        {records.map((record, index) => <TerasTimelineItem key={record.requestId} data-request-id={record.requestId}
          timestamp={record.revision} label={requestType(record)} detail={requestSummary(record)} status={requestState(record)}
          selection={{label: `Inspect ${requestType(record).toLowerCase()} request ${index + 1}`,
            selected: inspectingRequest?.requestId === record.requestId, onSelect: () => void inspectRequest(record)}}
          tone={record.state === "succeeded" ? "ok" : record.state === "cancelled" ? "muted" : "info"} />)}
        {loadingMore ? <li><TerasLoadingState compact label="Loading earlier requests…" /></li> : null}
      </TerasTimeline> : loadingMore ? <TerasLoadingState label="Loading earlier requests…" />
      : <TerasEmptyState>{history?.nextCursor ? "No requests in this part of the history." : history?.historyPagingAvailable
          ? "No setup or verification requests yet." : "No recent requests available."}</TerasEmptyState>}
  </TerasDialog>
  <TerasDialog open={withdrawOpen && mayWithdraw} role="alertdialog" contentOverflow="auto" height="content" width="standard"
    kicker="Repository request" title={`Withdraw ${current ? requestType(current).toLowerCase() : "request"}?`}
    closeLabel="Cancel withdrawal" onClose={() => setWithdrawOpen(false)}
    description="The service will close temporary access and remove eligible temporary work resources. The repository and its existing controls are kept."
    actions={<TerasActionRow>
      <TerasActionButton emphasis="secondary" onClick={() => setWithdrawOpen(false)}>Keep working</TerasActionButton>
      <TerasActionButton tone="danger" disabled={blocked || reason.trim().length < 20} onClick={() => {
        setWithdrawOpen(false);
        void run("cancel-unapplied", () => command("cancel-unapplied"));
      }}>Confirm withdrawal</TerasActionButton>
    </TerasActionRow>}>
    <TerasNoteField label="Withdrawal reason (at least 20 characters)" value={reason} onValueChange={setReason} minimumHeight="short" maxLength={4096} helper={repositoryTextHint(reason, 4096)} />
  </TerasDialog>
  <TerasDraftCloseGuardDialog open={discardAction !== null} title={needsRefresh && !stalePlan ? "Leave this unconfirmed request?" : active ? "Discard verification draft?" : "Discard setup draft?"}
    kicker={needsRefresh ? "Outcome not confirmed" : "Unsaved changes"}
    description={stalePlan ? "Discarding this draft loses your edits. Copy any changes you want to keep before continuing." : needsRefresh ? "The save may already be recorded. You can check this exact request when you reopen the dialog." : "This plan has not been submitted. Keep editing, or discard this draft and return to the repository."}
    destructive={!needsRefresh || stalePlan}
    keepEditingLabel={needsRefresh && !stalePlan ? "Stay here" : "Keep Editing"}
    leaveLabel={needsRefresh && !stalePlan ? "Return to repository" : "Discard Draft"} onKeepEditing={() => setDiscardAction(null)}
    onLeave={() => { const proceed = discardAction; setDiscardAction(null); proceed?.(); }} /></>;
}

function completionDetails(request: OwnerBootstrapSummary) {
  return request.completion ? [
    { label: "Verified source revision", value: request.completion.revision },
    { label: "Receipt", value: request.completion.receiptDigest },
  ] : [];
}
function CompletionEvidence({ request }: { request: OwnerBootstrapSummary }) {
  if (request.state !== "succeeded") return null;
  const completion = request.completion;
  if (!completion) return <TerasContentTray kicker="Source outcome" description="The service reports completion. Detailed completion evidence is unavailable for this request." />;
  const pullRequest = request.sourceDelivery.publish?.pullRequest;
  return <TerasContentTray kicker="Source outcome" title={completion.method === "protected-merge" ? "Merged source verified" : "Existing checkout verified"}
    description={completion.temporaryAccessClosed ? "Temporary source access is closed." : undefined}
    actions={pullRequest ? <TerasActionButton emphasis="secondary" onClick={() => openExternalConsoleRoute(pullRequest.url)}>Open merged pull request</TerasActionButton> : undefined} />;
}
