"use client";
import { modelReadFailure } from "../../../live-runtime/model-read-failure.ts";

import { modelTextHint } from "../../shared/model-input-feedback.ts";
import { useEffect, useRef, useState } from "react";
import { TerasReadFailure, TerasRegisterPagination, registerReadRecovery, TerasContentFrame, TerasRecordTable, TerasRegisterPanel, TerasRecordCellText, TerasEmptyState, TerasActionButton, TerasActionRow, TerasContentRegion, TerasContentTray, TerasFilterBar, TerasLoadingState, TerasPanel, TerasPanelHeader, TerasDialog, TerasDraftCloseGuardDialog, TerasFieldGrid, TerasFieldStack, TerasNoteField, TerasSelectField, TerasTextField } from "@/teras";
import type { ModelProfileRequestDraft, ModelProfileRequestProjection, ModelProfileReviewAction, ModelProfileReviewCommandDraft } from "../../../live-runtime/model-operations-live-types.ts";
import { assertModelProfileReviewCommandDraft } from "../../../live-runtime/model-operations-live-contract.ts";
import { fetchModelProfileRequest, ModelProfileOperatorError, submitModelProfileReviewCommand } from "../../../live-runtime/model-profile-operator-client.ts";
import { modelProfileDraftFromRequest, modelProfileReviewActionLabel, modelProfileReviewActions } from "../../../work-model/profile-requests/model-profile-review-model.ts";
import { emptyModelProfileRequestDraft } from "../../../work-model/profile-requests/model-profile-request-model.ts";
import { ModelProfileRequestModal } from "../../workflows/profile-request/model-profile-request-modal.tsx";

import {useModelProfileRequestHistory} from "../../../live-runtime/use-model-profile-request-history.ts";
import { modelProfileReviewStatus, modelProfileImplementationStatus, modelProfileRequestStatusMetadata } from "./model-profile-request-history-view-model.ts";

import { ModelProfileRequestDetails, ModelProfileRequestEvents } from "./model-profile-request-history-panels.tsx";
import {ModelProfileImplementationPanel} from './model-profile-implementation-panel.tsx';

type Requirement = ModelProfileReviewCommandDraft["requirements"][number];
const newRequirement = (): Requirement => ({ requirement_id: `requirement:console-${crypto.randomUUID()}`, summary: "", owner_repo: "", next_action: "" });
const reviewFilters = [{ value: "all", label: "All review states" },
  ...["draft", "submitted", "under-review", "changes-required", "approved", "rejected", "withdrawn"].map(value => ({ value, label: modelProfileReviewStatus(value) }))];
const implementationFilters = [{ value: "all", label: "All setup states" },
  ...["not-started", "implementing", "applied", "failed"].map(value => ({ value, label: modelProfileImplementationStatus(value) }))];

export function ModelProfileRequestHistoryDialog({ open, onClose, initialRequestId, requests, onChanged, onOriginalRead, onOpenCurrentProfile, currentProfileIds = [], returnLabel="Back to Purpose profiles", preview=false }: {
  preview?: boolean; returnLabel?: string; open: boolean; onClose: () => void; initialRequestId: string | null;
  requests: readonly ModelProfileRequestProjection[]; onChanged: () => Promise<unknown>; onOriginalRead?: (request:ModelProfileRequestProjection)=>void;
  onOpenCurrentProfile?: (id: string) => void; currentProfileIds?: readonly string[];
}) {
  const historyPage=useModelProfileRequestHistory(open,preview);
  const [requestedSelection,setRequestedSelection]=useState<string|null>(null);
  const [eventsOpen, setEventsOpen] = useState(false);
  const [referenceOpen, setReferenceOpen] = useState(false);
  const [recordedAction, setRecordedAction] = useState(false);
  const [reference, setReference] = useState("");
  const [original, setSelected] = useState<ModelProfileRequestProjection | null>(null);
  const denied = Boolean(historyPage.issue?.denied);
  const selected = denied ? null : original;
  const interruptedReview = useRef<string | null>(null);
  const [action, setAction] = useState<ModelProfileReviewAction | "">("");
  const [reason, setReason] = useState("");
  const [requirements, setRequirements] = useState<Requirement[]>([]);
  const [readFailure, setReadFailure] = useState<{id: string; issue: ReturnType<typeof modelReadFailure>} | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const [frozen, setFrozen] = useState<ModelProfileReviewCommandDraft | null>(null);
  const frozenRef = useRef<ModelProfileReviewCommandDraft | null>(null), definitiveFailure = useRef(false), readSequence = useRef(0);
  const [implementationOpen, setImplementationOpen] = useState(false);
  const [revisionOpen, setRevisionOpen] = useState(false), [revisionDraft, setRevisionDraft] = useState<ModelProfileRequestDraft>(() => emptyModelProfileRequestDraft());
  const [revisionResult, setRevisionResult] = useState<ModelProfileRequestProjection | null>(null);
  const [leaveRequested, setLeaveRequested] = useState(false);

  function remember(value: ModelProfileReviewCommandDraft | null) { frozenRef.current = value; setFrozen(value); }
  function resetReview() { setAction(""); setReason(""); setRequirements([]); }
  async function loadOriginal(id: string) {
    if (denied) return;
    setReadFailure(null);
    const sequence = ++readSequence.current; setBusy(true); setError(null); setImplementationOpen(false); setSelected(null); setRecordedAction(false);
    try {
      const current = preview ? requests.find(request=>request.request_id===id) : await fetchModelProfileRequest(id);
      if(!current)throw new Error("Choose one of the sample requests in this preview.");
      if (sequence !== readSequence.current) return;
      interruptedReview.current = null; setReference(id); setSelected(current);onOriginalRead?.(current);
      const prior = frozenRef.current;
      if (!prior || definitiveFailure.current || current.history.some(event => event.command_id === prior.commandId) || current.revision !== prior.expectedRevision) {
        remember(null); resetReview(); definitiveFailure.current = false;
      }
    } catch (cause) {
      if (sequence === readSequence.current) setReadFailure({id, issue: modelReadFailure(cause,
        "Request unavailable", "Couldn’t load the selected request. Check the reference or try again.", "Retry request")});
    }
    finally { if (sequence === readSequence.current) setBusy(false); }
  }
  useEffect(() => {
    if (!open) { ++readSequence.current; return; }
    setReadFailure(null); interruptedReview.current = null; remember(null); resetReview(); setSelected(null); setImplementationOpen(false); setError(null); setRevisionOpen(false); setLeaveRequested(false); setReferenceOpen(false); setEventsOpen(false); setRecordedAction(false); setRequestedSelection(null);
    const id = initialRequestId ?? (preview ? requests[0]?.request_id : "") ?? ""; setReference(id); if (id) void loadOriginal(id);
    return () => { ++readSequence.current; };
    // The selected record is explicit. Register polling must not replace it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialRequestId]);

  // A list denial revokes the selected evidence too. Keep the identity of an
  // uncertain submission for a read-only check after access is restored.
  useEffect(() => {
    if (!open || !denied) return;
    ++readSequence.current;
    if (frozenRef.current && original) interruptedReview.current = original.request_id;
    setReadFailure(null); setBusy(false);
    setSelected(null); setImplementationOpen(false); setReference(""); setRequestedSelection(null);
    setEventsOpen(false); setReferenceOpen(false); setRevisionOpen(false); setRevisionResult(null);
    setRecordedAction(false); setError(null);
  }, [open, denied, original]);

  function reviewedCommand(revisedIntentDraft: ModelProfileRequestDraft | null = null): ModelProfileReviewCommandDraft {
    if (!selected || !action) throw new Error("Read and select the original request before reviewing an action.");
    return {
      action, commandId: `model-profile-command:console-${crypto.randomUUID()}`, expectedRevision: selected.revision,
      issuedAt: new Date().toISOString(), reason: revisedIntentDraft?.justification.trim() || reason.trim() || null,
      decisionRef: null,
      requirements: action === "request-changes" ? requirements : [], revisedIntentDraft,
    };
  }
  async function execute(command: ModelProfileReviewCommandDraft) {
    if(preview)throw new Error("Design preview does not submit review decisions.");
    if (!selected) throw new Error("Original request is unavailable.");
    try { assertModelProfileReviewCommandDraft(command, selected.request_id); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Review input is invalid."); throw cause; }
    setBusy(true); setError(null); setImplementationOpen(false); setRecordedAction(false); remember(command); definitiveFailure.current = false;
    try {
      const result = await submitModelProfileReviewCommand(selected.request_id, command);
      setSelected(result); remember(null); resetReview(); setRecordedAction(true);
      // Canonical action success survives a separate register refresh failure.
      await onChanged().catch(() => undefined);
      await historyPage.refresh();
      return result;
    } catch (cause) {
      definitiveFailure.current = cause instanceof ModelProfileOperatorError && cause.status !== null && cause.status >= 400 && cause.status < 500;
      setError(cause instanceof Error ? cause.message : "Original action outcome is unavailable."); throw cause;
    } finally { setBusy(false); }
  }
  const hasWrittenRequirements = requirements.some(row => row.summary.trim() || row.owner_repo.trim() || row.next_action.trim());
  const reviewDirty=Boolean(reason.trim() || action || hasWrittenRequirements);
  function chooseReviewAction(next: string) {
    setAction(next as ModelProfileReviewAction | "");
    setError(null);
    setRecordedAction(false);
    if (next === "request-changes") setRequirements(rows => rows.length ? rows : [newRequirement()]);
  }
  function chooseOriginal(id:string){if(!id||busy)return;if(frozen&&id!==selected?.request_id)return;if(reviewDirty&&!frozen)setRequestedSelection(id);else void loadOriginal(id);}
  function close() { if (frozen || reviewDirty) setLeaveRequested(true); else onClose(); }
  const unconfirmed = Boolean(frozen && !definitiveFailure.current);
  const needsDecision = action === "approve" || action === "reject";
  const needsReason = needsDecision || action === "request-changes";
  const canApply = Boolean(selected && action && action !== "revise" && (!needsReason || reason.trim()) && (action !== "request-changes" || (requirements.length && requirements.every(r => r.summary.trim() && r.owner_repo.trim() && r.next_action.trim()))));
  const locked = busy || Boolean(frozen);
  const availableActions = selected ? modelProfileReviewActions(selected) : [];
  const pageRequests = historyPage.rows;
  const historyIssue = historyPage.issue;
  const failure = registerReadRecovery(pageRequests.length, historyPage.recovery,
    { title: "Profile requests", denied, disabled: busy });
  const hasHistoryControls = pageRequests.length || historyPage.hasNext || historyPage.hasPrevious;
  const selectedOutsidePage = selected && !pageRequests.some(row => row.request_id === selected.request_id);
  const profileId = selected?.request.profile_intent.profile_id;
  const openProfile = profileId && currentProfileIds.includes(profileId) && onOpenCurrentProfile
    ? () => onOpenCurrentProfile(profileId) : undefined;
  function refreshAfterChange() {
    if (!selected || denied) return;
    void loadOriginal(selected.request_id);
    void historyPage.refresh();
    void onChanged().catch(() => undefined);
  }
  if (!open) return null;
  return <>
    <TerasDialog busy={busy} busyLabel="Reading or updating profile request…" open title="Manage Requests" kicker="Model Operations" width="wide" height="fill" contentOverflow="hidden" closeDisabled={busy} onClose={close}
      description="Read the original request, record a review or check its implementation. Approval alone does not activate a profile."
      actions={<TerasActionButton disabled={busy} onClick={close} emphasis="secondary">{returnLabel}</TerasActionButton>}>
      <TerasContentFrame variant="single-region" fill>
      <TerasFieldGrid columns={2}>
        <TerasRegisterPanel density="compact-control" kicker="Requests" title="Profile requests"
          description="Select a request to review its outcome or continue the next step."
          filterBar={<TerasFilterBar
            search={{ ariaLabel: "Search profile requests", placeholder: "Search request names…", value: historyPage.search, onValueChange: historyPage.setSearch }}
            filters={[
              { label: "Filter request review", value: historyPage.review, onValueChange: historyPage.setReview, options: reviewFilters },
              { label: "Filter request implementation", value: historyPage.implementation, onValueChange: historyPage.setImplementation, options: implementationFilters },
            ]} />}
          actions={<TerasActionButton emphasis="secondary" disabled={locked || denied} onClick={() => setReferenceOpen(value => !value)}>{referenceOpen ? "Hide lookup" : "Find by reference"}</TerasActionButton>}
          footer={!failure.body && hasHistoryControls ? <TerasRegisterPagination density="compact" label="Profile requests" disabled={locked}
            offset={historyPage.offset} count={pageRequests.length} page={historyPage.page}
            pending={historyPage.pending} unavailable={Boolean(historyIssue)} recovery={failure.footer}
            hasPrevious={historyPage.hasPrevious} hasNext={historyPage.hasNext}
            onPrevious={historyPage.previous} onNext={historyPage.next} nextLabel="Next" /> : undefined}>
          <TerasFieldStack fill="last">
            {!denied && referenceOpen ? <TerasContentTray kicker="Original request" description="Use the reference from the submission result or its recorded details.">
              <TerasTextField label="Original request reference" placeholder="Paste the request reference" disabled={locked} value={reference} onValueChange={setReference} />
              <TerasActionButton emphasis="secondary" disabled={locked || !reference.trim()} onClick={() => chooseOriginal(reference.trim())}>Read original request</TerasActionButton>
            </TerasContentTray> : null}
            {failure.body ? failure.body : historyPage.pending ? <TerasLoadingState fill label="Loading profile requests…" />
              : pageRequests.length ? <TerasRecordTable ariaLabel="Recorded profile requests" fill density="compact"
                rows={pageRequests} rowOffset={historyPage.offset} getRowId={row => row.request_id} selectedRowId={selected?.request_id}
                onSelect={row => chooseOriginal(row.request_id)}
                columns={[
                  { key: "name", header: "Request", intent: "primary", render: row => <TerasRecordCellText title={row.display_name} /> },
                  { key: "review", header: "Review", intent: "secondary", render: row => modelProfileReviewStatus(row.review_state) },
                  { key: "setup", header: "Implementation", intent: "secondary", render: row => modelProfileImplementationStatus(row.fulfillment_state) },
                  { key: "inspect", header: "Action", intent: "action", render: row => <TerasActionButton size="table-compact" emphasis="secondary" disabled={locked} onClick={event => { event.stopPropagation(); chooseOriginal(row.request_id); }}>Inspect</TerasActionButton> },
                ]} />
              : <TerasEmptyState fill>{historyPage.search.trim() || historyPage.review !== "all" || historyPage.implementation !== "all"
                  ? "No profile requests match these filters." : "No profile requests have been recorded."}</TerasEmptyState>}
          </TerasFieldStack>
        </TerasRegisterPanel>
        <TerasContentRegion fill scroll>
          <TerasFieldStack spacing="normal">
            {preview ? <TerasContentTray kicker="Design preview" description="Review decisions and implementation checks are disabled in this preview." /> : null}
        {readFailure && !denied ? <TerasReadFailure {...readFailure.issue}
          onRetry={() => void loadOriginal(readFailure.id)} /> : null}
        {error ? <TerasContentTray kicker={frozen?"Action result needs checking":"Request needs attention"}><p role="alert">{error} {frozen ? "Keep this action unchanged. Read or retry the original before making another decision." : ""}</p></TerasContentTray> : null}
        {frozen && !selected && !denied && !readFailure && !historyPage.pending && !historyIssue && interruptedReview.current ?
          <TerasActionButton emphasis="secondary" disabled={busy} onClick={() => {
            if (interruptedReview.current) void loadOriginal(interruptedReview.current);
          }}>Check original action</TerasActionButton> : null}
        {busy&&!selected?<TerasLoadingState inline label="Reading the original request…"/>:null}
        {recordedAction?<TerasContentTray kicker="Review recorded" description="The original request and event history now show the recorded action. Profile activation is a separate step."/>:null}
        {selected ? <>
          {selectedOutsidePage && !historyPage.pending && !historyIssue ? <TerasContentTray kicker="Original request" description="The selected request is outside the current page." /> : null}
          <ModelProfileRequestDetails request={selected} nextMove={modelProfileRequestStatusMetadata(selected).at(-1)?.value}>
            {selected.review_state !== "approved" ? <ModelProfileImplementationPanel
              key={selected.request_id + ":" + selected.revision} request={selected} preview={preview}
              previewSecurity={historyPage.previewPolicy(selected)} onChanged={refreshAfterChange} /> : null}
            <TerasActionRow>
              <TerasActionButton emphasis="secondary" onClick={() => setEventsOpen(true)}>View request history</TerasActionButton>
              {selected.review_state === "approved" ? <TerasActionButton disabled={locked}
                onClick={()=>setImplementationOpen(true)}>View implementation</TerasActionButton> : null}
            </TerasActionRow>
          </ModelProfileRequestDetails>
          {availableActions.length || frozen ? <TerasPanel frame="padded" treatment="neutral" spacing="normal" fit="content">
          <TerasPanelHeader kicker="Request decision" title="Review request" description="Choose an action for this request. Approval and activation are separate." />
          {availableActions.length ? <TerasSelectField label="Review action" disabled={locked} value={action}
            options={[{value:"",label:"Choose an action"},...availableActions.map(a=>({value:a,label:modelProfileReviewActionLabel(a)}))]}
            helper={action !== "request-changes" && hasWrittenRequirements
              ? "Your requested changes are kept in this review. Select Request changes to restore them." : undefined}
            onValueChange={chooseReviewAction} /> : null}
          {action && action !== "revise" ? <>
            <TerasNoteField label={needsReason ? "Review reason" : "Review note (optional)"} value={reason} helper={<span role="status">{modelTextHint(reason,2000)}</span>} maxLength={2000} disabled={locked} minimumHeight="short" onValueChange={setReason} />
            {needsDecision ? <TerasContentTray kicker="Decision evidence" description="Your explicit decision and review reason are saved together with this exact request revision. The service records the evidence reference automatically."/> : null}
            {action === "request-changes" ? <>
              {requirements.map((requirement, index) => <TerasFieldGrid columns={3} key={requirement.requirement_id}>
                {([['summary', 'Required change'], ['owner_repo', 'Repository responsible for change'], ['next_action', 'Next move']] as const).map(([field, label]) => <TerasTextField key={field} label={`${label} ${index + 1}`} disabled={locked} value={requirement[field]} helper={<span role="status">{modelTextHint(requirement[field],field === "owner_repo" ? 128 : 1000)}</span>} maxLength={field === "owner_repo" ? 128 : 1000} onValueChange={value => setRequirements(rows => rows.map((r, i) => i === index ? { ...r, [field]: value } : r))} />)}
              </TerasFieldGrid>)}
              <TerasActionButton disabled={locked || requirements.length >= 32} emphasis="secondary" onClick={() => setRequirements(rows => [...rows, newRequirement()])}>Add requested change</TerasActionButton>
            </> : null}
            <TerasActionRow><TerasActionButton disabled={preview || busy || !canApply || Boolean(frozen)} onClick={() => { try { void execute(reviewedCommand()).catch(() => undefined); } catch (cause) { setError(cause instanceof Error ? cause.message : "Review input is invalid."); } }}>Record reviewed action</TerasActionButton></TerasActionRow>
          </> : null}
          {action === "revise" ? <TerasActionRow><TerasActionButton disabled={locked} onClick={() => { setRevisionDraft(modelProfileDraftFromRequest(selected)); setRevisionResult(null); setRevisionOpen(true); }}>Edit original intent</TerasActionButton></TerasActionRow> : null}
          {frozen ? <TerasActionRow><TerasActionButton emphasis="secondary" disabled={busy} onClick={()=>void loadOriginal(selected.request_id)}>Check original action</TerasActionButton><TerasActionButton disabled={busy} onClick={() => void execute(frozen).catch(() => undefined)}>Retry original reviewed action</TerasActionButton></TerasActionRow> : null}
          </TerasPanel> : null}
        </> : !busy && !readFailure && !error && !frozen ? <TerasEmptyState fill>{denied ? "Request details are unavailable." : "Select a request to inspect its details."}</TerasEmptyState> : null}
      </TerasFieldStack>
      </TerasContentRegion>
      </TerasFieldGrid>
      </TerasContentFrame>
    </TerasDialog>
    {implementationOpen && selected?.review_state === "approved" ? <ModelProfileImplementationPanel
      key={selected.request_id + ":" + selected.revision} request={selected} preview={preview}
      previewSecurity={historyPage.previewPolicy(selected)} onClose={()=>setImplementationOpen(false)}
      onOpenProfile={openProfile} onChanged={refreshAfterChange} /> : null}
    {selected && eventsOpen ? <TerasDialog open onClose={() => setEventsOpen(false)} title="Request history" kicker="Purpose profiles"
      description={selected.request.profile_intent.display_name}
      width="standard" height="content" contentOverflow="auto"
      actions={<TerasActionButton emphasis="secondary" onClick={() => setEventsOpen(false)}>Back to request</TerasActionButton>}>
      <ModelProfileRequestEvents request={selected} />
    </TerasDialog> : null}
    <ModelProfileRequestModal preview={preview} open={revisionOpen && !denied} mode="revise" draft={revisionDraft} result={revisionResult} pending={busy} error={error} retainedEnvironments={selected?.request.profile_intent.requested_environments}
      onClose={() => setRevisionOpen(false)} onRecover={() => { setRevisionOpen(false); if (selected) void loadOriginal(selected.request_id); }}
      onUpdateDraft={(key, value) => setRevisionDraft(current => ({ ...current, [key]: value }))}
      onSubmit={async () => { try { const result = await execute(frozen ?? reviewedCommand(revisionDraft)); setRevisionResult(result); } catch (cause) { setRevisionOpen(false); throw cause; } }} />
    <TerasDraftCloseGuardDialog
      open={leaveRequested || requestedSelection !== null}
      kicker="Profile review"
      title={unconfirmed ? "Leave this review?" : "Discard this review draft?"}
      description={unconfirmed
        ? "Your decision may already be saved. Reopen this request in Manage Requests to check the result."
        : "Your review choice, reason and requested changes will be lost. The saved request will stay unchanged."}
      destructive={!unconfirmed}
      keepEditingLabel={unconfirmed ? "Stay here" : frozen ? "Back to review" : "Keep editing"}
      leaveLabel={unconfirmed ? "Leave review" : "Discard draft"}
      onKeepEditing={() => { setLeaveRequested(false); setRequestedSelection(null); }}
      onLeave={() => {
        const next = requestedSelection;
        setLeaveRequested(false);
        setRequestedSelection(null);
        if (next) void loadOriginal(next);
        else onClose();
      }}
    />
  </>;
}
