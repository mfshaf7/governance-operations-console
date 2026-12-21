"use client";

import {repositoryTextHint} from "../../shared/repository-text-hint.tsx";
import { repositoryCustodyOutcomeUnconfirmed } from "../../../live-runtime/use-repository-custody-live-runtime.ts";
import { RepositoryReference } from "../../../../operation-integrations/repository-reference.tsx";
import { RepositoryDevelopmentScope } from "../../shared/repository-development-scope.tsx";
import { repositoryDefaultWorkspaceReference } from "../../../work-model/request/repository-request-model.ts";
import {repositoryWorkspaceName} from "../../../domain/repository-workspace-reference.ts";
import {isRepositoryUse, repositoryUseOptions} from "../../../domain/repository-use.ts";
import {minimumRepositoryApprovalLength} from "../../../domain/repository-provisioning-settings.ts";
import {RepositoryApprovalDialog} from "../../shared/repository-approval-dialog.tsx";
import {RepositoryAssociationFields} from "../../shared/repository-association-fields.tsx";

import { useEffect, useRef, useState } from "react";
import { TerasActionButton, TerasActionRow, TerasContentTray, TerasFieldStack, TerasDialogMetadata,
  TerasLoadingState, TerasNoteField, TerasRecordMetaText, TerasSelectableRow, TerasSelectField, TerasTextField } from "@/teras";
import { assertRepositoryProviderLookup, repositoryCoordinatesFromUrl, type RepositoryProviderLookup } from "../../../live-runtime/repository-provider-lookup.ts";
import type { RepositoryCustodyLinkIntent, RepositoryCustodyKind, RepositoryCustodyWorkflowResult } from "../../../live-runtime/repository-custody-live-types.ts";

type AttachmentOptions = {
  proposalId?: string; results: RepositoryCustodyWorkflowResult[]; enabled: boolean; attachmentAvailable: boolean;
  onAttach: (intent: RepositoryCustodyLinkIntent) => Promise<RepositoryCustodyWorkflowResult>;
  onAttached?: (notes: string, result: RepositoryCustodyWorkflowResult) => void;
  onOpenExisting?: (result: RepositoryCustodyWorkflowResult) => void;
  onFindByProvider?: (providerId: string) => Promise<RepositoryCustodyWorkflowResult[]>;
  onReadResult?: (intent: { repositoryId: string; requestId: string }) => Promise<RepositoryCustodyWorkflowResult>;
  preview?: boolean; previewLookup?: RepositoryProviderLookup;
};

export function RepositoryRequestAttachment({onDirtyChange, onBusyChange, ...options}: AttachmentOptions & {
  proposalId: string;
  onDirtyChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const {form, dirty, pending} = useRepositoryRequestAttachment(options);
  useEffect(() => {onDirtyChange(dirty);}, [dirty, onDirtyChange]);
  useEffect(() => {onBusyChange(pending);}, [pending, onBusyChange]);
  useEffect(() => () => {onDirtyChange(false); onBusyChange(false);}, [onDirtyChange, onBusyChange]);
  return form;
}

export function useRepositoryRequestAttachment({
  proposalId, results, enabled, attachmentAvailable, onAttach, onAttached, onOpenExisting,
  onFindByProvider, onReadResult, preview = false, previewLookup,
}: AttachmentOptions) {
  const [reviewOpen, setReviewOpen] = useState(false);
  const [selectedId,setSelectedId] = useState("");
  const [url,setUrl] = useState(preview ? previewLookup?.canonical_url ?? "" : "");
  const [lookup,setLookup] = useState<RepositoryProviderLookup | null>(preview ? previewLookup ?? null : null);
  const defaultPreviewReference = previewLookup ? repositoryDefaultWorkspaceReference(previewLookup.owner,previewLookup.name) : "";
  const [owner,setOwner] = useState(preview ? defaultPreviewReference : "");
  const [custodyKind,setCustodyKind] = useState<RepositoryCustodyKind>("dedicated-owner-repo");
  const [recordedUse, setRecordedUse] = useState<RepositoryCustodyKind | null>(null);
  const [approval,setApproval] = useState("");
  const [acknowledged,setAcknowledged] = useState(false);
  const [pendingOperation, setPendingOperation] = useState<"lookup" | "link" | "check" | null>(null);
  const pending = pendingOperation !== null;
  const checkingRepository = pendingOperation === "lookup";
  const [outcomeUnconfirmed, setOutcomeUnconfirmed] = useState(false);
  const [approvedLink, setApprovedLink] = useState<RepositoryCustodyLinkIntent | null>(null);
  const [error,setError] = useState<string | null>(null);
  const [result,setResult] = useState<RepositoryCustodyWorkflowResult | null>(null);
  const submitting = useRef(false);
  const identity = useRef<{signature: string; requestId: string; requestedAt: string} | null>(null);
  const dirty = Boolean(selectedId || (!preview && url) || approval || acknowledged || preview && (owner !== defaultPreviewReference || custodyKind !== "dedicated-owner-repo"));
  const known = [...new Map(results.filter(row => row.status === "succeeded" && row.receipt_ref && row.provider_readback)
    .map(row => [row.provider_readback!.repository_identity.provider_repository_id,row])).values()];
  const manual = !proposalId || selectedId === "manual" || (!selectedId && (!known.length || Boolean(url)));
  const alreadyLinked = !proposalId && lookup ? known.find(row => row.provider_readback!.repository_identity.provider_repository_id === lookup.provider_repository_id) : undefined;
  const readOnly = !enabled || pending || outcomeUnconfirmed;
  function select(value: string) {
    setSelectedId(value);setApproval("");setError(null);setResult(null);setAcknowledged(false);
    const original = known.find(row => row.request.request_id === value);
    const record = original?.provider_readback;
    const next: RepositoryProviderLookup | null = record && record.provider_lifecycle_state !== "unavailable" ? {schema_version:1 as const,provider:"github" as const,provider_host:"github.com" as const,
      provider_repository_id:record.repository_identity.provider_repository_id, owner:record.canonical_owner,name:record.canonical_name,
      canonical_url:record.canonical_url,visibility:record.visibility,provider_lifecycle_state:record.provider_lifecycle_state,
      observed_at:record.observed_at} : null;
    setLookup(next);setOwner(original?.request.requested_custody.workspace_owner_ref ?? (next ? repositoryDefaultWorkspaceReference(next.owner, next.name) : ""));
    const knownUse = original?.request.requested_custody.custody_kind;
    setRecordedUse(knownUse && isRepositoryUse(knownUse) ? knownUse : null);
    if (knownUse && isRepositoryUse(knownUse)) setCustodyKind(knownUse);
  }
  async function check() {
    if (readOnly || submitting.current) return;
    setError(null);setLookup(null);setResult(null);setAcknowledged(false);
    try {
      const coordinates = repositoryCoordinatesFromUrl(url);
      submitting.current=true;setPendingOperation("lookup");
      const response = await fetch(`/api/repositories/custody/provider-repository?${new URLSearchParams(coordinates)}`,{cache:"no-store",signal:AbortSignal.timeout(15_000)});
      const body: unknown = await response.json().catch(()=>null);
      if (!response.ok) throw new Error(body && typeof body === "object" && "error" in body ? String(body.error) : "Repository verification is unavailable.");
      const next=assertRepositoryProviderLookup(body);
      if(next.owner.toLowerCase()!==coordinates.owner.toLowerCase()||next.name.toLowerCase()!==coordinates.name.toLowerCase())throw new Error("The lookup returned another repository.");
      const matches = onFindByProvider ? await onFindByProvider(next.provider_repository_id) : known;
      const existing = matches.find(row => row.provider_readback?.repository_identity.provider_repository_id === next.provider_repository_id);
      setLookup(next);setOwner(existing?.request.requested_custody.workspace_owner_ref ?? repositoryDefaultWorkspaceReference(next.owner, next.name));
      const knownUse = existing?.request.requested_custody.custody_kind;
      setRecordedUse(knownUse && isRepositoryUse(knownUse) ? knownUse : null);
      if (knownUse && isRepositoryUse(knownUse)) setCustodyKind(knownUse);
    }catch(failure){setError(failure instanceof Error && ["TimeoutError","AbortError"].includes(failure.name)?"Repository lookup timed out. Check the connection and try again.":failure instanceof Error?failure.message:"Repository verification failed.");}
    finally{submitting.current=false;setPendingOperation(null);}
  }
  const canReview = Boolean(isRepositoryUse(custodyKind) && !readOnly && !alreadyLinked &&
    (!result || result.status === "failed" && result.retryable) && lookup?.provider_lifecycle_state === "active" &&
    repositoryWorkspaceName(owner));
  const canAttach = canReview && !preview && attachmentAvailable && (!proposalId || acknowledged) &&
    approval.trim().length >= minimumRepositoryApprovalLength && (!proposalId || approval.length <= 1000);
  async function attach() {
    if (!canAttach || !lookup || submitting.current || (!proposalId && !reviewOpen)) return;
    submitting.current=true;setPendingOperation("link");setError(null);
    const fields={approvalNote:approval.trim(),...(proposalId ? {createdForRequest:true as const,proposalId} : {}),custodyKind,
      providerHost:"github.com",providerRepositoryId:lookup.provider_repository_id,repositoryId:`repo-provider-${lookup.provider_repository_id}`,
      repositoryName:lookup.name,repositoryOwner:lookup.owner,workspaceOwnerRef:owner.trim()};
    const signature=JSON.stringify(fields);
    if(identity.current?.signature!==signature)identity.current={signature,requestId:`repository-custody-request:attach-${crypto.randomUUID()}`,requestedAt:new Date().toISOString()};
    const intent = { ...fields, requestId: identity.current.requestId, requestedAt: identity.current.requestedAt };
    setApprovedLink(intent);
    try {
      const outcome = await onAttach(intent);
      readOutcome(outcome, intent);
      if (outcome.status === "applying" || outcome.retryable) setOutcomeUnconfirmed(true);
    } catch (failure) {
      setOutcomeUnconfirmed(Boolean(onReadResult) && repositoryCustodyOutcomeUnconfirmed(failure));
      setError(failure instanceof Error ? failure.message : "Repository linking could not be confirmed.");
    } finally {
      setReviewOpen(false);
      submitting.current = false;
      setPendingOperation(null);
    }
  }
  function readOutcome(outcome: RepositoryCustodyWorkflowResult, intent: RepositoryCustodyLinkIntent) {
    if (outcome.request.action !== "link-existing" || outcome.request.request_id !== intent.requestId ||
        outcome.request.target.provider_repository_id !== intent.providerRepositoryId ||
        outcome.request.correlation.correlation_id !== (intent.proposalId ? `repo-request://proposal/${intent.proposalId}` : intent.requestId)) {
      throw new Error("The response did not match the original repository link.");
    }
    setResult(outcome);
    if (outcome.status === "succeeded") onAttached?.(intent.approvalNote, outcome);
    else if (outcome.failure) setError(outcome.failure.message);
  }
  async function checkLinkStatus() {
    if (!onReadResult || !approvedLink || submitting.current) return;
    submitting.current = true;
    setPendingOperation("check");
    setError(null);
    try {
      const outcome = await onReadResult({ repositoryId: approvedLink.repositoryId, requestId: approvedLink.requestId });
      readOutcome(outcome, approvedLink);
      setOutcomeUnconfirmed(outcome.status === "applying");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The original link could not be checked.");
    } finally {
      submitting.current = false;
      setPendingOperation(null);
    }
  }
  const form = <TerasContentTray kicker={proposalId ? "Already created" : "Existing repository"} title={proposalId ? "Attach a repository to this request" : "Repository to link"}
    description={proposalId ? "Select the repository created for this request, or enter its GitHub URL. The Console checks its identity before attaching it." : "Enter the repository URL to check its name and visibility on GitHub."}>
    <TerasFieldStack spacing="loose">
      {preview ? <TerasContentTray kicker="Preview only" description="Sample repository. GitHub lookup and linking are disabled in this preview." /> : null}
      {!preview && !proposalId && !enabled ? <p role="status">Repository data is currently unavailable. Your draft is preserved until the connection recovers.</p> : null}
      {!preview && !attachmentAvailable ? <p role="status">{proposalId ? "Repository linking is unavailable until its service connection and approval capability are ready. Your draft is preserved." : "The approval connection for linking existing repositories is not configured. You can check repository details and prepare the draft; linking stays disabled."}</p> : null}
      {proposalId && known.length ? <TerasSelectField label="Repository to attach" aria-label="Repository to attach" disabled={readOnly} value={selectedId} onValueChange={select}
        options={[{label:"Select a verified repository",value:""},...known.map(row=>({label:row.provider_readback!.canonical_url,value:row.request.request_id})),
          {label:"Enter a GitHub repository URL",value:"manual"}]} /> : null}
      {manual ? <>
        <TerasTextField label="GitHub repository URL" aria-label="GitHub repository URL" value={url} disabled={readOnly} readOnly={preview}
          placeholder="https://github.com/organization/repository" onValueChange={value=>{setUrl(value);setApproval("");setLookup(null);setRecordedUse(null);setResult(null);setAcknowledged(false);setError(null);}} />
        <TerasActionRow>
          <TerasActionButton emphasis="secondary" busy={checkingRepository} busyLabel="Checking…"
            disabled={preview || readOnly || !url.trim()} onClick={() => void check()}>Check repository</TerasActionButton>
          {checkingRepository ? <TerasLoadingState announceOnly label="Checking repository details…" /> : null}
        </TerasActionRow>
        {!lookup && error && !outcomeUnconfirmed ? <div role="alert"><TerasRecordMetaText tone="danger">{error}</TerasRecordMetaText></div> : null}
      </> : null}
      {outcomeUnconfirmed || pendingOperation === "check" ? <TerasContentTray
          kicker="Link result" title="Link outcome unconfirmed"
          description="Check the original link before trying again."
          actions={onReadResult ? <TerasActionButton emphasis="secondary"
            busy={pendingOperation === "check"} busyLabel="Checking…" onClick={() => void checkLinkStatus()}>Check link status</TerasActionButton> : undefined}>
          {pendingOperation === "check" ? <TerasLoadingState announceOnly label="Checking link status…" /> : null}
          {error ? <div role="alert"><TerasRecordMetaText tone="danger">{error}</TerasRecordMetaText></div> : null}
        </TerasContentTray> : lookup && error ? <div role="alert"><TerasRecordMetaText tone="danger">{error}</TerasRecordMetaText></div> : null}
      {lookup ? <>
        <TerasContentTray kicker="Verified repository" title={lookup.name}>
          <TerasDialogMetadata ariaLabel="Verified repository facts" items={[
            { label: "GitHub repository", value: <RepositoryReference reference={lookup.canonical_url} /> },
            { label: "Visibility", value: lookup.visibility === "private" ? "Private" : lookup.visibility === "internal" ? "Internal" : "Public" },
            { label: "GitHub status", value: preview ? "Sample only" : lookup.provider_lifecycle_state === "active" ? "Active" : "Archived" },
          ]} />
        </TerasContentTray>
        <RepositoryDevelopmentScope visibility={lookup.visibility} />
        {lookup.provider_lifecycle_state!=="active" ? <p role="status">Archived repositories cannot be linked. Unarchive it in GitHub and then choose Check repository again.</p> : null}
        {alreadyLinked ? <TerasContentTray kicker="Already in Repositories" description="Open its record to review the current workspace status.">
          {onOpenExisting ? <TerasActionButton disabled={pending} onClick={() => onOpenExisting(alreadyLinked)}>Open repository</TerasActionButton> : null}
        </TerasContentTray> : <>
        <TerasContentTray kicker="Workspace" title="Repository use" description="Check how this repository will be used in the workspace.">
        {recordedUse ? (
          <TerasDialogMetadata ariaLabel="Recorded repository use" items={[
            { label: "Repository use", value: recordedUse === "dedicated-owner-repo" ? "Dedicated" : "Shared" },
            { label: "Workspace identifier", value: owner },
          ]} />
        ) : <RepositoryAssociationFields kind={custodyKind} reference={owner} disabled={readOnly}
          useLabel={proposalId ? "Attachment repository use" : "Repository use"}
          onKindChange={value=>{setCustodyKind(value);setResult(null);}} onReferenceChange={value=>{setOwner(value);setResult(null);}} />}
        </TerasContentTray>
        {proposalId ? <>
          <TerasSelectableRow ariaLabel="Confirm repository was created for this request" label="This repository was created for this request"
            detail="To reuse another project’s repository, change the repository choice in the Proposal."
            selected={acknowledged} status={acknowledged?"Confirmed":"Review needed"} disabled={readOnly}
            onSelect={()=>setAcknowledged(value=>!value)} />
          <TerasNoteField label="Attachment approval" aria-label="Attachment approval" value={approval} disabled={readOnly}
            minLength={minimumRepositoryApprovalLength} maxLength={1000} helper={repositoryTextHint(approval, 1000)} minimumHeight="short"
            placeholder="Explain how this already-created repository fulfils this request (at least 12 characters)."
            onValueChange={value=>{setApproval(value);setResult(null);}} />
          <TerasActionRow>
            {pendingOperation === "link" ? <TerasLoadingState announceOnly label="Attaching repository…" /> : null}
            <TerasActionButton busy={pendingOperation === "link"} busyLabel="Attaching…" disabled={!canAttach} onClick={()=>void attach()}>
            {result?.retryable ? "Retry attachment" : "Verify and attach repository"}
          </TerasActionButton></TerasActionRow>
        </> : null}
        </>}
      </> : null}
    </TerasFieldStack>
  </TerasContentTray>;

  const reviewAction = !proposalId && lookup && !alreadyLinked && !outcomeUnconfirmed ? (
    <TerasActionButton disabled={!canReview} onClick={() => setReviewOpen(true)}>Review link</TerasActionButton>
  ) : null;
  const review = !proposalId && reviewOpen && lookup ? <RepositoryApprovalDialog
    title="Review link" backLabel="Edit details" confirmLabel="Verify and link repository"
    description="Linking adds this repository to Repositories. GitHub settings stay unchanged. Workspace registration is a separate step."
    placeholder="Why are you linking this repository to the workspace?"
    previewMessage={preview ? "You can review the sample. Linking is disabled." : undefined}
    unavailableMessage={canReview ? "The approval connection is unavailable. You can keep your draft and try again later."
      : "Return to the form and check the repository and workspace details before continuing."}
    busyLabel="Linking repository…" pending={pending} canReview={canReview && attachmentAvailable} canSubmit={canAttach}
    note={approval} onNoteChange={setApproval} onBack={() => setReviewOpen(false)} onConfirm={() => void attach()}>
    <TerasDialogMetadata ariaLabel="Repository to approve" items={[
      {label: "GitHub repository", value: <RepositoryReference reference={lookup.canonical_url} />},
      {label: "Visibility", value: lookup.visibility === "private" ? "Private" : lookup.visibility === "internal" ? "Internal" : "Public"},
      {label: "Repository use", value: repositoryUseOptions.find(option => option.value === custodyKind)?.label},
      {label: "Workspace identifier", value: repositoryWorkspaceName(owner)},
    ]} />
  </RepositoryApprovalDialog> : null;
  return {form, reviewAction, review, dirty, pending, result};
}
