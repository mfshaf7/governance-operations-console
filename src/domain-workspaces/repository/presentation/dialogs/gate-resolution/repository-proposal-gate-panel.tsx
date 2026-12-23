"use client";

import {repositoryTextHint} from "../../shared/repository-text-hint.tsx";
import { RepositoryRequestAttachment } from "./repository-request-attachment.tsx";
import {RepositoryPageControls, type RepositoryPageControl} from "../../shared/repository-page-controls.tsx";
import { repositoryCreationForProposal, repositoryFulfilmentForProposal, repositoryAttachmentProposalId } from "../../../../operation-integrations/proposal-repository-custody.ts";
import { useEffect, useState } from "react";
import { RepositoryReference } from "../../../../operation-integrations/repository-reference.tsx";
import { TerasActionButton, TerasActionRow, TerasContentTray, TerasDialogMetadata, TerasFieldStack, TerasLoadingState, TerasNoteField, TerasReadoutField, TerasRecordMetaText, TerasPanel, TerasPanelHeader, TerasSelectField, TerasSegmentedControl, TerasTechnicalDetails, TerasTrayStack } from "@/teras";
import type { useProposalRepositoryGateRuntime } from "../../../../operation-integrations/use-proposal-repository-gate-runtime.ts";
import { repositoryRequestState, repositoryRequestStateLabel } from "../../../../operation-integrations/proposal-repository-live-projection.ts";
import type { RepositoryCustodyWorkflowResult, RepositoryCustodyLinkIntent } from "../../../live-runtime/repository-custody-live-types.ts";

export function RepositoryProposalGatePanel({ subjectRef, custodyResults, custodyCurrent, onDirtyChange, runtime, onCreateRepository, creationAvailable = false, onAttachRepository, attachmentAvailable = false, onBusyChange, onFindByProvider, onReadAttachment, onReturnToHandoff, onOpenOnboarding, historyPage }: {
  onFindByProvider?: (providerId: string) => Promise<RepositoryCustodyWorkflowResult[]>;
  onReadAttachment?: (intent: { repositoryId: string; requestId: string }) => Promise<RepositoryCustodyWorkflowResult>;
  historyPage?: RepositoryPageControl;
  onReturnToHandoff?: (proposalId: string) => void;
  onOpenOnboarding?: (providerId: string) => void;
  onCreateRepository?: (proposalId: string) => void; creationAvailable?: boolean;
  onAttachRepository?: (intent: RepositoryCustodyLinkIntent) => Promise<RepositoryCustodyWorkflowResult>; attachmentAvailable?: boolean;
  onBusyChange?: (busy: boolean) => void;
  subjectRef?: string; custodyResults: RepositoryCustodyWorkflowResult[]; custodyCurrent: boolean;
  runtime: ReturnType<typeof useProposalRepositoryGateRuntime>;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [method,setMethod] = useState<"create" | "attach">("create");
  const [attachmentDirty,setAttachmentDirty] = useState(false);
  const [attachmentBusy,setAttachmentBusy] = useState(false);
  const [checkingReadiness, setCheckingReadiness] = useState(false);
  const [readiness, setReadiness] = useState<{ key: string; ready: boolean; error?: string; requiresOnboarding?: boolean }>();
  const [savedNote, setSavedNote] = useState<{ key: string; note?: string; unavailable?: boolean }>();
  useEffect(()=>{onBusyChange?.(attachmentBusy || checkingReadiness);},[attachmentBusy,checkingReadiness,onBusyChange]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { custodyId: string; notes: string | null }>>({});
  const dirty = attachmentDirty || Object.entries(drafts).some(([id, draft]) => {
    const request = runtime.requests.find(request => request.proposalId === id);
    return Boolean((draft.custodyId || draft.notes?.trim()) && (!request || repositoryRequestState(request) !== "resolved"));
  });
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
  const availableIds=[...new Set(custodyResults.filter(r=>!repositoryAttachmentProposalId(r)).map(r=>r.request.request_id))];
  const summary=runtime.indexed;
  const binding=method==="attach"&&summary&&availableIds.length?JSON.stringify([summary.revision,availableIds]):null;
  const [bindings,setBindings]=useState<{key:string;used:Map<string,string>;failed?:boolean}>();
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    if(!binding||!summary){setBindings(undefined);return;}
    const controller=new AbortController();
    const used=new Map<string,string>();
    async function check(){
      for(let i=0;i<availableIds.length;i+=50){
        const ids=availableIds.slice(i,i+50);
        const result=await summary!.read(new URLSearchParams({view:"attachments",ids:ids.join(",")}),controller.signal);
        if(!Array.isArray(result.rows))throw Error("Repository check failed.");
        for(const row of result.rows){
          if(!Number.isSafeInteger(row.index)||!ids[row.index]||!/^idea-[1-9]\d*$/.test(row.id))throw Error("Invalid attachment.");
          used.set(ids[row.index],row.id);
        }
      }
    }
    void check().then(()=>{if(!controller.signal.aborted)setBindings({key:binding!,used});},
      ()=>{if(!controller.signal.aborted)setBindings({key:binding!,used,failed:true});});
    return ()=>controller.abort();
  },[binding,attempt]);
  const target = subjectRef ?? selectedId;
  // An explicit route must never resolve a different request if its source disappears.
  const request = target ? runtime.requests.find(entry => entry.proposalId === target) :
    runtime.requests.find(entry => repositoryRequestState(entry) !== "resolved") ?? runtime.requests[0];
  const recovery = request?.recovery;
  const requestId=request?.proposalId;
  const inspectId=subjectRef??requestId;
  useEffect(()=>{if(inspectId)void runtime.inspect(inspectId);},[inspectId,runtime.observedAt,runtime.inspect]);
  const inspection = runtime.inspection?.id === inspectId ? runtime.inspection : null;
  const loadingOriginal = Boolean(inspectId && (!inspection || inspection.state === "loading"));
  const inspected=Boolean(requestId&&inspection?.state==="current"&&inspection.version===request?.recordVersion);
  const resolved = Boolean(request && repositoryRequestState(request) === "resolved");
  const unconfirmed = Boolean(inspectId && runtime.unconfirmed?.proposalId === inspectId && !resolved);
  const repositoryRef = request?.resolution?.resolved_repo_ref ?? request?.resolvedRepositoryRef;
  const current = Boolean(request?.sourceCurrent&&inspected);
  const draft = request ? drafts[request.proposalId] ?? { custodyId: "", notes: null } : { custodyId: "", notes: null };
  const options = [...new Map(custodyResults.filter(result => result.status === "succeeded" && result.receipt_ref && result.provider_readback &&
      request && repositoryFulfilmentForProposal(result, request.proposalId))
    .map(result => [result.request.request_id, result])).values()];
  const custodyId = recovery?.custody_request_id ?? (draft.custodyId || (options.length === 1 ? options[0].request.request_id : ""));
  const custody = options.find(result => result.request.request_id === custodyId);
  const providerId = custody?.provider_readback?.repository_identity.provider_repository_id;
  const attachedId = custody?.request.action === "link-existing" && current && !resolved && !recovery ? custodyId : null;
  const attachmentKey = attachedId && requestId && providerId ? JSON.stringify([attachedId, requestId, providerId]) : null;
  const loadedNote = savedNote?.key === attachmentKey ? savedNote : undefined;
  const notes = recovery?.notes ?? draft.notes ?? loadedNote?.note ?? "";
  useEffect(() => {
    if (!attachedId || !requestId || !providerId || !attachmentKey) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ proposal_id: requestId, provider_repository_id: providerId });
    void fetch(`/api/repositories/custody/requests/${encodeURIComponent(attachedId)}/attachment-note?${query}`, {
      cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    }).then(async response => {
      if (!response.ok) throw new Error("Note unavailable.");
      const value = await response.json();
      if (typeof value.note !== "string") throw new Error("Note unavailable.");
      if (!controller.signal.aborted) setSavedNote({ key: attachmentKey, note: value.note });
    }).catch(() => {
      if (!controller.signal.aborted) setSavedNote({ key: attachmentKey, unavailable: true });
    });
    return () => controller.abort();
  }, [attachedId, requestId, providerId, attachmentKey]);
  const needsSelection = options.length > 1 || Boolean(draft.custodyId && !custody);
  const creation = request ? custodyResults.filter(result => repositoryCreationForProposal(result, request.proposalId))
    .sort((a, b) => a.request.requested_at.localeCompare(b.request.requested_at)).at(-1) : undefined;
  const hasRepositoryResult = Boolean(recovery || options.length);
  const selectedReceipt = custody?.receipt_ref;
  const readinessKey = request && selectedReceipt ? JSON.stringify([request.proposalId, request.recordVersion, custodyId, selectedReceipt]) : null;
  const currentReadiness = readiness?.key === readinessKey ? readiness : undefined;
  const ready = Boolean(currentReadiness?.ready);
  const creationStatus = creation?.status === "applying" ? "Creation in progress" : creation ? "Creation needs attention" : "Needs repository";
  const canSubmit = Boolean(request && !resolved && current && custodyCurrent &&
    !runtime.pending && !unconfirmed && !runtime.checking && !checkingReadiness && notes.trim() && notes.length <= 1000 &&
    (recovery || (selectedReceipt && ready)));
  async function checkReadiness() {
    if (!request || !selectedReceipt || !readinessKey || !current || !custodyCurrent || checkingReadiness) return;
    setCheckingReadiness(true);
    // Keep the last blocked result and its layout while checking again.
    try {
      const response = await fetch(`/api/proposals/${encodeURIComponent(request.proposalId)}/repository-readiness`, {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(30000),
        body: JSON.stringify({ proposalId: request.proposalId, recordRef: request.recordRef, recordVersion: request.recordVersion,
          custodyRequestId: custodyId, custodyReceiptRef: selectedReceipt }),
      });
      const result = await response.json();
      if (!response.ok || result.ready !== true) {
        setReadiness({ key: readinessKey, ready: false,
          error: typeof result.error === "string" ? result.error : "Repository readiness could not be verified.",
          requiresOnboarding: response.status === 409 && result.code === "proposal_repository_onboarding_required" });
        return;
      }
      setReadiness({ key: readinessKey, ready: true });
    } catch {
      setReadiness({ key: readinessKey, ready: false, error: "The readiness check did not return a verified result. Check again to continue." });
    } finally {
      setCheckingReadiness(false);
    }
  }
  function update(patch: Partial<typeof draft>) {
    if (request) setDrafts(current => ({ ...current, [request.proposalId]: { ...draft, ...patch } }));
  }
  const requestDetails = request ? <TerasTechnicalDetails items={[
    { label: "Proposal source", value: `${request.proposalId} / ${request.recordVersion}` },
    { label: "Request", value: `repo-request://proposal/${request.proposalId}` },
    ...(request.resolution ? [{ label: "Source receipt", value: request.resolution.receipt_ref }] : []),
    ...(custody?.receipt_ref ? [{ label: "Reviewed custody receipt", value: custody.receipt_ref.uri },
      {label: "Provider repository", value: custody.provider_readback!.repository_identity.provider_repository_id}] : []),
  ]} /> : null;
  return <TerasPanel frame="padded" treatment="rail" fit="content" tone={resolved ? "ok" : "warn"}>
    <TerasPanelHeader kicker="From Proposal" title={request?.title ?? (loadingOriginal ? "Repository request" : "Request unavailable")}
      description={resolved ? request?.resolution ? "The repository requirement has been confirmed." : !inspected ? "The current Proposal records this repository requirement as resolved. Reading its original confirmation evidence." : "The current Proposal records this repository requirement as resolved. Its original confirmation receipt is not available in this view." : unconfirmed ? "Your original repository choice and notes are preserved." : recovery ?
        "Finish linking this repository using the saved request and notes." :
        hasRepositoryResult ? "Check whether this repository can be used for the Proposal, then confirm it." :
        "Create a repository, or attach one already created to fulfil this request."}
      statusLabel={runtime.pending ? "Recording" : loadingOriginal ? "Loading" : unconfirmed ? "Needs checking" : !current ? "Read-only" : request ? resolved ? repositoryRequestStateLabel(request) : ready ? "Ready to confirm" : hasRepositoryResult ? "Repository verified" : custodyCurrent ? creationStatus : "Results unavailable" : "Unavailable"}
      statusTone={resolved ? "ok" : "warn"} />
    <TerasTrayStack spacing="loose" topOffset="section">
      <RepositoryPageControls page={historyPage} label="requests" />
      {loadingOriginal && !runtime.checking ? <TerasLoadingState inline label="Loading request details…" /> : null}
      {!loadingOriginal && !current ? <TerasContentTray actionsLayout="inline"
        title={inspection?.error ? "Request details could not be loaded" : "Request unavailable"}
        description={inspection?.error ?? "The current Proposal requirement could not be confirmed."}
        actions={inspection?.error && inspectId && !unconfirmed
          ? <TerasActionButton emphasis="secondary" onClick={() => void runtime.inspect(inspectId, true)}>Retry</TerasActionButton>
          : undefined} /> : null}
      {runtime.error && !unconfirmed && !recovery ? <p role="alert">{runtime.error}</p> : null}
      {unconfirmed && inspectId ? <TerasContentTray kicker="Confirmation status" actionsLayout="inline"
        title="Check the repository link"
        description="We couldn’t verify the link. Check the original request before trying again."
        actions={<TerasActionButton emphasis="secondary" busy={runtime.checking} busyLabel="Checking…" disabled={runtime.checking}
          onClick={() => void runtime.checkConfirmation(inspectId)}>Check repository link</TerasActionButton>}>
        {runtime.checking ? <TerasLoadingState announceOnly label="Checking the original confirmation…" /> : null}
        {runtime.error ? <p role="alert">{runtime.error}</p> : null}
      </TerasContentTray> : null}
      {request ? <>
        {!subjectRef ? <TerasSelectField label="Proposal request" aria-label="Proposal repository request" value={request.proposalId}
          onValueChange={setSelectedId} disabled={runtime.pending || attachmentBusy || attachmentDirty || checkingReadiness}
          options={runtime.requests.map(entry => ({ label: entry.title, value: entry.proposalId }))} /> : null}
        {resolved && current && repositoryRef ? <TerasContentTray kicker="Recorded result" title="Repository confirmed"
          description="The confirmed repository is recorded on the original Proposal.">
          <TerasDialogMetadata ariaLabel="Confirmed repository" items={[
            { label: "Repository", value: <RepositoryReference reference={repositoryRef} /> },
          ]} />
          {request.resolution?.notes ? <TerasReadoutField label="Confirmation notes" value={request.resolution.notes} /> : null}
        </TerasContentTray> : null}
        {resolved ? requestDetails : !custodyCurrent ? <>
          <TerasContentTray kicker="Repository result" title="Results unavailable"
            description="Couldn’t verify repository creation or links. Refresh Repositories before creating, linking or confirming one." />
          {requestDetails}
        </> :
          !hasRepositoryResult ? <TerasFieldStack spacing="loose">
            <TerasActionRow><TerasSegmentedControl ariaLabel="Repository method" value={method} onValueChange={setMethod} disabled={runtime.pending || attachmentBusy}
              options={[{value:"create",label:"Create new"},{value:"attach",label:"Already created"}]} /></TerasActionRow>
            {method === "attach" ? <TerasContentTray kicker="Already created"
              description="Attach a repository already created for this request. To reuse another project’s repository, change the repository choice in the Proposal." /> : null}
            {requestDetails}
            {method === "attach" && binding && (bindings?.key!==binding||bindings.failed) ?
              <p>{bindings?.key!==binding?<TerasLoadingState compact label="Checking previous repository confirmations…" />:
                <TerasActionButton emphasis="secondary" onClick={()=>{setBindings(undefined);retry(n=>n+1);}}>Retry repository check</TerasActionButton>}</p>:null}
            {method === "create" ? <TerasContentTray kicker="Create new"
            title={creation ? creationStatus : "Create the requested repository"}
            description={creation ? "A creation attempt is already recorded for this request. Review its result and continue the same attempt where available." :
              "Review the creation details and approval next. After success, return here to confirm the result."}>
            {onCreateRepository ? <TerasActionRow><TerasActionButton disabled={runtime.pending || (!creation && (!current || !creationAvailable))}
              onClick={() => onCreateRepository(request.proposalId)}>{creation ? "Review repository creation" : "Create repository for this request"}</TerasActionButton></TerasActionRow> : null}
          </TerasContentTray> : null}
          {onAttachRepository ? <div hidden={method!=="attach"}><RepositoryRequestAttachment key={request.proposalId}
            onFindByProvider={onFindByProvider} onReadResult={onReadAttachment} proposalId={request.proposalId} results={custodyResults.filter(result=>{
              const origin=repositoryAttachmentProposalId(result);
              if (!origin && binding && (bindings?.key!==binding||bindings.failed||
                (bindings.used.has(result.request.request_id)&&bindings.used.get(result.request.request_id)!==request.proposalId)))return false;
              return (!origin || origin===request.proposalId) && !runtime.requests.some(other=>other.proposalId!==request.proposalId && other.resolution?.custody_request_id===result.request.request_id);
            })} enabled={current && custodyCurrent && !runtime.pending} attachmentAvailable={attachmentAvailable} onAttach={onAttachRepository}
            onDirtyChange={setAttachmentDirty} onBusyChange={setAttachmentBusy}
            onAttached={(notes, result) => update({ notes, custodyId: result.request.request_id })} /></div> : null}
          </TerasFieldStack> : <TerasFieldStack spacing="loose">
          {recovery ? <TerasContentTray kicker="Confirmation incomplete" title="Finish the original confirmation"
            description="The repository and confirmation notes are saved. The confirmation still needs to be recorded in Proposal history.">
            <TerasDialogMetadata ariaLabel="Saved confirmation" items={[
              { label: "Repository", value: <RepositoryReference reference={recovery.resolved_repo_ref} /> },
            ]} />
            {runtime.error && !unconfirmed ? <p role="alert">{runtime.error}</p> : null}
          </TerasContentTray> : needsSelection ? <TerasSelectField label="Repository result" aria-label="Repository result" value={custodyId}
            disabled={!current || runtime.pending || checkingReadiness} onValueChange={value => update({ custodyId: value, notes: null })}
            helper="Only verified creation or attachment results associated with this request are listed."
            options={[{label: "Select a verified result for this request", value: ""},
              ...options.map(entry => ({label: entry.provider_readback!.canonical_url, value: entry.request.request_id}))]} /> :
            <TerasContentTray kicker={custody?.request.action === "link-existing" ? "Attachment recorded" : "Creation recorded"} title="Verified repository"
              description="GitHub confirmed this repository. Review it before confirming the Proposal’s choice.">
              {custody?.provider_readback?.canonical_url ? (
                <TerasDialogMetadata ariaLabel="Verified repository" items={[
                  { label: "GitHub repository", value: <RepositoryReference reference={custody.provider_readback.canonical_url} /> },
                ]} />
              ) : null}
            </TerasContentTray>}
          {requestDetails}
          {!recovery && !unconfirmed && custody && current ? <TerasContentTray kicker="Repository readiness" actionsLayout="inline"
            title={ready ? "Repository ready for this Proposal" : currentReadiness?.requiresOnboarding ? "Onboarding required" : "Check before confirming"}
            description={ready ? "Confirm this repository to continue to Handoff."
              : currentReadiness?.error ?? "Check whether this repository is registered and meets the Proposal’s destination requirements."}
            actions={ready ? undefined : <TerasActionRow>
              {currentReadiness?.requiresOnboarding && providerId && onOpenOnboarding ? <TerasActionButton
                disabled={checkingReadiness} onClick={() => onOpenOnboarding(providerId)}>Continue onboarding in Registry</TerasActionButton> : null}
              <TerasActionButton emphasis={currentReadiness?.requiresOnboarding ? "secondary" : "primary"}
                busy={checkingReadiness} busyLabel="Checking…" disabled={runtime.pending} onClick={() => void checkReadiness()}>
                {currentReadiness ? "Check readiness again" : "Check repository readiness"}
              </TerasActionButton>
              {checkingReadiness ? <TerasLoadingState announceOnly label="Checking repository readiness…" /> : null}
            </TerasActionRow>} /> : null}
          <TerasNoteField label="Confirmation notes" minimumHeight="medium" aria-label="Repository resolution notes" value={notes} maxLength={1000}
            helper={repositoryTextHint(notes, 1000, loadedNote?.note ? "You can edit the original attachment note before confirming."
              : loadedNote?.unavailable ? "Couldn’t read the original attachment note. Enter your confirmation notes here." : undefined)}
            placeholder="Explain why this repository meets the Proposal’s requirement."
            disabled={!current || Boolean(recovery) || runtime.pending || unconfirmed} onValueChange={value => update({ notes: value })} />
          <TerasActionRow layout="split" end={<TerasActionButton disabled={!canSubmit} onClick={() => {
            if (!canSubmit || !request) return;
            void runtime.resolve({ proposalId: request.proposalId, recordRef: request.recordRef,
              recordVersion: recovery?.source_version ?? request.recordVersion,
              custodyRequestId: recovery?.custody_request_id ?? custody!.request.request_id,
              custodyReceiptRef: recovery?.custody_receipt_ref ?? custody!.receipt_ref!, notes });
          }}>{recovery ? "Finish confirmation" : "Confirm repository"}</TerasActionButton>}>
            {!recovery && !unconfirmed ? <TerasRecordMetaText>Confirmation records this repository for Proposal handoff.</TerasRecordMetaText> : null}
          </TerasActionRow>
        </TerasFieldStack>}
        {resolved && current && request.resolution && !recovery && !runtime.pending && !dirty && onReturnToHandoff ? (
          <TerasActionRow><TerasActionButton onClick={() => onReturnToHandoff(request.proposalId)}>
            Return to Handoff
          </TerasActionButton></TerasActionRow>
        ) : null}
      </> : null}
    </TerasTrayStack>
  </TerasPanel>;
}
