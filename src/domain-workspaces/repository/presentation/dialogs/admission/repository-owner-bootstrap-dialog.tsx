"use client";
import {readRegisterWindow} from '../../../../../console-integration/registers/read-register-window.ts';
import {registerPageSizes,useRegisterPageSize} from '../../../../../console-integration/registers/use-register-page-size.ts';
import { useEffect, useRef, useState } from "react";
import { TerasRegisterPagination, TerasActionButton, TerasActionRow, TerasContentTray, TerasDialog, TerasDialogMetadata, TerasDraftCloseGuardDialog, TerasFieldStack, TerasList, TerasModalShell, TerasNoteField, TerasSelectField, TerasSignalItem, TerasTechnicalDetails, TerasLoadingState } from "@/teras";
import { SourceAuthorizationPanel } from "../../../../../environment-lifecycle/presentation/source-authorization-panel.tsx";
import { openExternalConsoleRoute } from "../../../../../console-integration/external-route.ts";
import { ownerBootstrapRevocationPending, type OwnerBootstrapSummary } from "../../../live-runtime/repository-bootstrap-contract.ts";
import { RepositorySetupFileReview, type RepositorySetupFile } from "./repository-setup-file-review.tsx";

import { RepositoryVerificationPlanForm, emptyManualCheck, emptyVerificationCommand,
  type ManualCheck, type VerificationCommand, type VerificationMode } from "./repository-verification-plan-form.tsx";

type SavedVerificationPlan = {
  mode?: VerificationMode | "unconfigured";
  manual_checks?: { id: string; action: string; expected_result: string }[];
};

const requestType = (record: OwnerBootstrapSummary) => record.operation === "configure-verification" ? "Application verification" : "Repository setup";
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
const base = "/api/repository-owner-bootstrap";
// Keep the exact unconfirmed save reference during this Console session.
// The owner remains authoritative for its outcome and reviewed source.
const unconfirmedSaves = new Map<string, string>();
class RepositorySetupError extends Error {
  constructor(message: string, readonly retryable: boolean, readonly outcomeUnknown = false,
    readonly status?: number, readonly code?: string) { super(message); }
}
class RepositoryHistoryReadError extends Error {}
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
  type HistoryPosition={cursor:string|null;offset:number};
  const {pageSize}=useRegisterPageSize("Repository setup requests");
  const lastPageSize=useRef(pageSize);
  const [history,setHistory]=useState<{position:HistoryPosition;previous:HistoryPosition[];nextCursor:string|null;pagingAvailable:boolean}>({position:{cursor:null,offset:0},previous:[],nextCursor:null,pagingAvailable:false});
  const [historyError,setHistoryError]=useState<string|null>(null);
  const attemptedHistory = useRef<{target: HistoryPosition; previous: HistoryPosition[]}>({target:{cursor:null,offset:0},previous:[]});
  const [records, setRecords] = useState<OwnerBootstrapSummary[] | null>(null), [current, setCurrent] = useState<OwnerBootstrapSummary | null>(null);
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
    catch (error) { if (mounted.current && !(error instanceof RepositoryHistoryReadError)) { setError(error instanceof Error ? error.message : "Repository setup is unavailable."); setRetryable(error instanceof RepositorySetupError && error.retryable); if (error instanceof RepositorySetupError && error.outcomeUnknown) setNeedsRefresh(true); } }
    finally { lock.current = false; if (mounted.current) setPending(false); }
  }
  async function refresh(target:HistoryPosition={cursor:null,offset:0},previous:HistoryPosition[] = []) {
    attemptedHistory.current = { target, previous };
    setHistoryError(null);
    let page:{records:OwnerBootstrapSummary[];pendingRequest:OwnerBootstrapSummary|null;nextCursor?:string|null;historyPagingAvailable?:boolean};
    try {
      let metadata:typeof page|null=null;const signal=AbortSignal.timeout(15000);
      const window=await readRegisterWindow({cursor:target.cursor,pageSize,scope:ownerRepo,signal,identity:(row:OwnerBootstrapSummary)=>row.requestId,readPage:async cursor=>{
        const next=await api(`${base}/requests?${new URLSearchParams({owner_repo:ownerRepo,...(cursor?{cursor}:{})})}`,undefined,signal) as typeof page;
        metadata=next;return {rows:next.records,nextCursor:next.nextCursor??null};
      }});
      page={...metadata!,records:window.rows,nextCursor:window.nextCursor};
    }
    catch (error) {
      const message = error instanceof Error ? error.message : "Request history unavailable.";
      if (mounted.current) setHistoryError(message);
      throw new RepositoryHistoryReadError(message);
    }
    if (!mounted.current) return;
    setRecords(page.records);
    setHistory({position:target,previous,nextCursor:page.nextCursor ?? null,pagingAvailable:page.historyPagingAvailable===true});
    setPendingRequest(page.pendingRequest);
    return page;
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
    setInspectingRequest(expected);
    setDetailError(null);
    try { setHistoryDetail(await readRequest(expected)); }
    catch (error) { setDetailError({ request: expected, message: error instanceof Error ? error.message : "Could not read this request." }); }
    finally { setInspectingRequest(null); }
  }
  function openPendingRequest(expected: OwnerBootstrapSummary) {
    const open = () => {
      setHistoryOpen(false);
      setHistoryDetail(null);
      setDraft(null);
      setSourceIntent(null);
      setReason("");
      invalidate();
      void run("load", async () => setCurrent(await readRequest(expected)));
    };
    if (edited && !current) setDiscardAction(() => open);
    else open();
  }
  useEffect(() => { mounted.current = true; if (!unconfirmedSaves.has(saveScope)) void run("load", reload); return () => { mounted.current = false; }; }, [saveScope]);
  useEffect(()=>{if(!pending&&!needsRefresh&&lastPageSize.current!==pageSize){lastPageSize.current=pageSize;void run("load",()=>refresh());}},[pageSize,pending,needsRefresh]);
  function invalidate() { setPrepared(null); setWorkflowApproved(false); setOriginalAbsent(false); acceptedCreate.current = null; }
  function inspection() {
    return { ownerRepo, custodyRequestId, nonce: `review:${crypto.randomUUID()}`, operation,
      applicationMarkers: [], withCi: active ? false : ci === "yes", evidenceProfile: null };
  }
  async function inspectCurrent() {
    setEligibilityChecking(true);
    setEligibilityError(null);
    try {
      const result = await api(`${base}/preparations`, inspection()) as Record<string, unknown>;
      const controls = result.existing_owner_controls as { evidence_profile?: Record<string, unknown> } | undefined;
      if (!controls?.evidence_profile) throw new Error("Couldn’t load the current verification plan.");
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
          args: (command.args as string[]).join("\n"), fidelity: String(command.fidelity),
        })) : [emptyVerificationCommand(
          commands.some(command => command.id === "application-1") ? `application-${crypto.randomUUID()}` : "application-1",
        )];
        savedDraft.current = JSON.stringify({ mode, manual, checks });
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
  function selection() {
    const intent = inspection();
    if (!active) return intent;
    if (!existingProfile) throw new Error("Load the current verification plan first.");
    const inherited = (existingProfile.commands as Record<string, unknown>[]).filter(command => command.kind !== "tests" || command.scope === "source-controls")
      .map(command => ({ ...command, ...(!existingProfile.application_verification && command.kind === "validations" ? { scope: "source-controls" } : {}) }));
    // Keep the owner's independent source controls exactly. Application steps
    // are explicitly selected here; saving the plan does not record a pass.
    return { ...intent, evidenceProfile: { ...existingProfile,
      application_verification: { mode: verificationMode, manual_checks: verificationMode === "automated" ? [] : manual.map(check => ({ id: check.id, action: check.action.trim(), expected_result: check.expected.trim() })) },
      commands: [...inherited, ...(verificationMode === "manual" ? [] : checks.map(check => ({ ...check.original, id: check.id, kind: "tests", name: check.name,
        executable: check.executable, args: check.args.split("\n").filter(Boolean), fidelity: check.fidelity || "pure-unit", conformance_binding: check.original?.conformance_binding ?? "none", timeout_seconds: Number(check.timeout), scope: "application" })))] } };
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
    await refresh(history.position, history.previous);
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
    await refresh(history.position, history.previous);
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
    await refresh(history.position, history.previous);
  }
  const terminal = current && ["succeeded", "cancelled"].includes(current.state);
  const plan = prepared?.result.plan as Record<string, unknown> | null | undefined;
  const reviewedControls = prepared?.result.existing_owner_controls as { ci_present?: boolean | null } | undefined;
  const reviewFailed = pendingAction === "prepare" && !needsRefresh;
  const canPrepare = !active || (existingProfile && (verificationMode === "automated" || manual.length > 0 && manual.every(check => check.action.trim() && check.expected.trim())) && (verificationMode === "manual" || checks.length > 0 && checks.every(check => check.name.trim() && check.executable && check.args.trim())));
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
  const mayWithdraw = Boolean(current && !terminal && !current.cancellation && !current.existingCheckout &&
    (!current.sessionId || current.draft?.state === "draft-ready"));
  function retryHistory() {
    const {target, previous} = attemptedHistory.current;
    void run("load", records === null ? reload : () => refresh(target, previous));
  }
  function closeHistory() {
    setHistoryOpen(false);
    setHistoryDetail(null);
    setDetailError(null);
  }
  const currentTitle = current ? requestType(current) : active ? "Application verification" : "Repository setup";
  const waiting = pendingAction === "publish" && current?.sourceDelivery.publish
    ? "Checking the original pull request…"
    : active && pendingAction === "create"
      ? "Saving the verification request…"
      : active && pendingAction === "session"
        ? "Starting the verification change…"
        : actionFeedback[pendingAction]?.[0] ?? "Loading request…";
  const requestActions = current && !terminal && !current.cancellation && (pullRequest || current.draft || acceptsDraft || next) ? <>
    {pullRequest ? <TerasActionButton emphasis="secondary" onClick={() => openExternalConsoleRoute(pullRequest.url)}>Open pull request</TerasActionButton> : null}
    {current.draft ? <TerasActionButton disabled={blocked} emphasis="secondary" busy={pending && pendingAction === "draft"} onClick={() => void run("draft", async () => setDraft(await api(`${base}/requests/${encodeURIComponent(current.requestId)}/draft`) as Record<string, unknown>))}>Review proposed files</TerasActionButton> : null}
    {acceptsDraft ? <TerasActionButton disabled={blocked || !sourceIntent || draft?.digest !== current.draft?.digest} busy={pending && pendingAction === "accept"} onClick={() => void run("accept", () => command("accept"))}>Accept reviewed files</TerasActionButton> : null}
    {next ? <TerasActionButton disabled={blocked || (["session", "publish", "recover"].includes(next[0]) && !sourceIntent)} busy={pending && pendingAction === next[0]} onClick={() => void run(next[0], () => command(next[0]))}>{next[1]}</TerasActionButton> : null}
  </> : null;
  return <><TerasModalShell busy={pending} busyLabel={waiting} width="standard" height="content" bodyLayout="scroll" kicker="Repository" title={currentTitle} surfaceId="repository-owner-bootstrap"
    description={<><strong>{ownerRepo}</strong><br />{currentTitle === "Application verification" ? "Configure how application behavior will be verified. Review and merge the plan changes. Saving a plan does not run its checks." : "Prepare source-review controls so development can begin. You do not need application tests or a test plan yet."}</>}
    onClose={requestClose} footer={<TerasActionRow layout={requestActions ? "split" : "end"} end={requestActions} fill>
      <TerasActionButton emphasis="secondary" disabled={blocked} onClick={() => setHistoryOpen(true)}>Previous requests</TerasActionButton>
      <TerasActionButton emphasis="secondary" disabled={pending} onClick={requestClose}>{returnLabel}</TerasActionButton>
    </TerasActionRow>}>
    <TerasFieldStack spacing="loose">
      {error || needsRefresh && !pending ? <TerasContentTray role="alert" actionsLayout="inline"
        kicker={needsRefresh ? "Outcome not confirmed" : reviewFailed ? "Source review unavailable" : "Unable to complete this action"}
        description={error ?? "Check the original request before continuing."}
        actions={retryable || needsRefresh ? <TerasActionButton busy={pending} disabled={pending} emphasis="secondary"
          onClick={() => needsRefresh ? void run("check-original", checkOriginal) : reviewFailed ? void run("prepare", prepare) : void run("load", reload)}>
          {needsRefresh ? "Check original request" : reviewFailed ? "Retry setup review" : "Retry loading"}
        </TerasActionButton> : undefined} /> : null}
      {originalAbsent && !pending ? <TerasContentTray role="status" kicker="Original request checked" description={prepared ? "The original request wasn’t saved. You can submit the same reviewed request again." : "The original request wasn’t saved. Review the verification plan before submitting it again."} />
        : notice && !pending ? <TerasContentTray role="status" kicker="Result" description={notice} /> : null}
      {current ? <TerasContentTray kicker="Selected request" title={requestType(current)}
        description={current.temporaryAccessClosing ? accessClosingGuidance : guidance[current.nextAction]}>
        <TerasDialogMetadata ariaLabel="Selected request status" items={[
          { label: "Status", value: requestState(current) },
          ...(next ? [{ label: "Next action", value: next[1] }] : []),
          { label: "Last updated", value: new Date(current.revision).toLocaleString() },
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
            : eligibilityError ? <TerasContentTray role="alert" kicker="Application verification unavailable" actionsLayout="inline"
              description={eligibilityError.message}
              actions={eligibilityError.retryable ? <TerasActionButton disabled={pending} emphasis="secondary"
                onClick={() => void run("eligibility", inspectCurrent)}>Retry eligibility check</TerasActionButton> : undefined} /> : null}
        </> : active && existingProfile ? <RepositoryVerificationPlanForm
          disabled={blocked} mode={verificationMode} manual={manual} commands={checks} saved={{
            mode: (existingProfile.application_verification as SavedVerificationPlan | undefined)?.mode,
            manualCount: (existingProfile.application_verification as SavedVerificationPlan | undefined)?.manual_checks?.length ?? 0,
            commandCount: (existingProfile.commands as Record<string, unknown>[]).filter(command => command.kind === "tests" && command.scope !== "source-controls").length,
          }}
          onModeChange={value => { invalidate(); setVerificationMode(value); }}
          onManualChange={value => { invalidate(); setManual(value); }}
          onCommandsChange={value => { invalidate(); setChecks(value); }}
        /> : <TerasContentTray kicker="Start development" description="The system prepares genuine source validation and review controls. Application verification starts as unconfigured and can be added later from this repository. Active registration still needs a PR validation workflow; keep an existing workflow or create source-validation CI below. No application acceptance is granted.">
          <TerasSelectField disabled={blocked} label="Create a source-validation CI workflow?" value={ci} onValueChange={value => { invalidate(); setCi(value); }} options={[{ value: "no", label: "No new workflow" }, { value: "yes", label: "Create the reviewed source-validation workflow" }]} />
        </TerasContentTray>}
        {!active || existingProfile ? <TerasActionButton disabled={blocked || Boolean(historyError) || !canPrepare} busy={pending && pendingAction === "prepare"} onClick={() => void run("prepare", prepare)}>{active ? "Review verification change" : "Review source controls"}</TerasActionButton> : null}
        {prepared ? <>
          <TerasContentTray kicker="Source review" title={plan?.source_change_required ? "Review proposed source controls" : active ? "No verification change" : "Use existing source controls"}
            description={plan?.source_change_required ? "Review the exact files before confirming. If a new GitHub workflow is included, approve it with its file."
              : active ? "The current verification plan already matches these settings."
              : reviewedControls?.ci_present === true ? "A validation workflow is already present. Confirm to verify the checkout with the existing controls."
              : "Confirm to verify the checkout with the existing controls. This path creates no source change or pull request."}>
            <TerasTechnicalDetails items={[{ label: "Preparation digest", value: String(prepared.result.preparation_digest) }]} />
          </TerasContentTray>
          <RepositorySetupFileReview files={planFiles} workflowApproval={plan?.requires_workflow_permission === true ? (
            <TerasSelectField disabled={blocked} label="Allow the reviewed CI workflow" value={workflowApproved ? "approved" : ""}
              onValueChange={value => { setOriginalAbsent(false); acceptedCreate.current = null; setWorkflowApproved(value === "approved"); }}
              options={[{ value: "", label: "Not approved" }, { value: "approved", label: "Approve this workflow" }]} />
          ) : undefined} />
          {!active || plan?.source_change_required === true ? <TerasActionButton disabled={blocked || Boolean(historyError) || Boolean(plan?.requires_workflow_permission && !workflowApproved)} busy={pending && pendingAction === "create"} onClick={() => void run("create", create)}>{originalAbsent ? "Retry same request" : active ? "Confirm verification change" : "Confirm setup request"}</TerasActionButton> : null}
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
  <TerasDialog open={historyOpen} busy={pending || Boolean(inspectingRequest)}
    busyLabel={inspectingRequest ? "Reading the selected request…" : "Loading previous requests…"}
    closeDisabled={pending || Boolean(inspectingRequest)} closeLabel="Close previous requests" onClose={closeHistory}
    contentOverflow="auto" height="content" width="standard" kicker="Repository history"
    title={historyDetail ? requestType(historyDetail) : "Previous requests"}
    description={historyDetail ? ownerRepo : "Review earlier setup and verification requests for this repository."}
    actions={<TerasActionRow>
      {historyDetail ? <TerasActionButton emphasis="secondary" onClick={() => setHistoryDetail(null)}>Back to requests</TerasActionButton> : null}
      <TerasActionButton emphasis="secondary" disabled={pending || Boolean(inspectingRequest)} onClick={closeHistory}>Back to draft</TerasActionButton>
      {historyDetail && historyDetail.requestId === pendingRequest?.requestId && !["succeeded", "cancelled"].includes(historyDetail.state)
        ? <TerasActionButton disabled={blocked} onClick={() => openPendingRequest(historyDetail)}>Resume request</TerasActionButton> : null}
    </TerasActionRow>}>
    {historyDetail ? <TerasFieldStack spacing="normal">
      <TerasDialogMetadata ariaLabel="Request details" items={[
        { label: "Status", value: requestState(historyDetail) },
        { label: "Last updated", value: new Date(historyDetail.revision).toLocaleString() },
      ]} />
      {guidance[historyDetail.nextAction] ? <TerasContentTray kicker="Next action" description={historyDetail.temporaryAccessClosing ? accessClosingGuidance : guidance[historyDetail.nextAction]} /> : null}
      <CompletionEvidence request={historyDetail} />
      <TerasTechnicalDetails items={[{ label: "Request ID", value: historyDetail.requestId }, ...completionDetails(historyDetail)]} />
    </TerasFieldStack> : <TerasFieldStack spacing="normal">
      {historyError ? <TerasContentTray actionsLayout="inline" role="alert" kicker="Request history unavailable" description={historyError}
        actions={<TerasActionButton emphasis="secondary" disabled={blocked} onClick={retryHistory}>Retry history</TerasActionButton>} /> : null}
      {detailError ? <TerasContentTray actionsLayout="inline" role="alert" kicker="Request could not be read" description={detailError.message}
        actions={<TerasActionButton emphasis="secondary" onClick={() => void inspectRequest(detailError.request)}>Retry selected request</TerasActionButton>} /> : null}
      {records === null && !historyError ? <TerasLoadingState label="Loading previous requests…" /> : null}
      {!historyError && records && (
        history.previous.length > 0 || history.nextCursor || history.pagingAvailable && records.length > registerPageSizes[0]
      ) ? <TerasRegisterPagination label="Repository setup requests"
        disabled={blocked || Boolean(inspectingRequest)} offset={history.position.offset} count={records.length} page={history.previous.length + 1}
        pending={pending} hasPrevious={history.previous.length > 0} hasNext={Boolean(history.nextCursor)}
        onPrevious={() => { const prior = history.previous.at(-1); if (prior) void run("load", () => refresh(prior, history.previous.slice(0, -1))); }}
        onNext={() => { if (history.nextCursor) void run("load", () => refresh({cursor: history.nextCursor, offset: history.position.offset + records.length}, [...history.previous, history.position])); }} /> : null}
      {records?.length ? <TerasList frame="contained">
        {records.map((record, index) => <TerasSignalItem key={record.requestId} label={requestType(record)} title={requestState(record)}
          detail={`Updated ${new Date(record.revision).toLocaleString()}`}
          {...(blocked || inspectingRequest ? { statusLabel: "Reading" } : { actionLabel: "Inspect request", ariaLabel: `Inspect ${requestType(record).toLowerCase()} request ${history.position.offset + index + 1}`,
            onSelect: () => void inspectRequest(record) })}
          tone={record.state === "succeeded" ? "ok" : record.state === "cancelled" ? "muted" : "info"} />)}
      </TerasList> : records ? <TerasContentTray description="No requests on this page." /> : null}
      {records && !history.pagingAvailable ? <TerasContentTray kicker="Recent requests" description="Older request history is unavailable from this source." /> : null}
    </TerasFieldStack>}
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
    <TerasNoteField label="Withdrawal reason (at least 20 characters)" value={reason} onValueChange={setReason} minimumHeight="short" maxLength={4096} />
  </TerasDialog>
  <TerasDraftCloseGuardDialog open={discardAction !== null} title={needsRefresh ? "Leave this unconfirmed request?" : active ? "Discard verification draft?" : "Discard setup draft?"}
    kicker={needsRefresh ? "Outcome not confirmed" : "Unsaved changes"}
    description={needsRefresh ? "The save may already be recorded. You can check this exact request when you reopen the dialog." : "This plan has not been submitted. Keep editing, or discard this draft and return to the repository."}
    leaveLabel={needsRefresh ? "Return to repository" : "Discard Draft"} onKeepEditing={() => setDiscardAction(null)}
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
