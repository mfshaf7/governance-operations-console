"use client";

import { useState } from "react";
import { TerasActionButton, TerasDraftCloseGuardDialog, TerasModalShell } from "@/teras";
import { RepositoryRequestResult } from "../request/repository-request-result.tsx";
import type { RepositoryCustodyLinkIntent, RepositoryCustodyWorkflowResult } from "../../../live-runtime/repository-custody-live-types.ts";
import { useRepositoryRequestAttachment } from "../gate-resolution/repository-request-attachment.tsx";
import type {RepositoryProviderLookup} from "../../../live-runtime/repository-provider-lookup.ts";

export function RepositoryLinkExistingDialog({ enabled, executionAvailable, results, onLink, onOpenRepository, onContinueOnboarding, onClose, onFindByProvider, onReadResult, preview = false, previewLookup }: {
  enabled: boolean;
  executionAvailable: boolean;
  results: RepositoryCustodyWorkflowResult[];
  onLink: (intent: RepositoryCustodyLinkIntent) => Promise<RepositoryCustodyWorkflowResult>;
  onOpenRepository: (result: RepositoryCustodyWorkflowResult) => void;
  onContinueOnboarding?: (result: RepositoryCustodyWorkflowResult) => void;
  onClose: () => void;
  onFindByProvider?: (providerId: string) => Promise<RepositoryCustodyWorkflowResult[]>;
  onReadResult?: (intent: { repositoryId: string; requestId: string }) => Promise<RepositoryCustodyWorkflowResult>;
  preview?: boolean; previewLookup?: RepositoryProviderLookup;
}) {
  const [leaveOpen, setLeaveOpen] = useState(false);
  const {form, reviewAction, review, dirty, pending, result: outcome} = useRepositoryRequestAttachment({
    enabled, attachmentAvailable: executionAvailable, results, preview, previewLookup,
    onFindByProvider, onReadResult, onAttach: onLink, onOpenExisting: onOpenRepository,
  });
  const result = outcome?.status === "succeeded" ? outcome : null;
  function requestClose() {
    if (pending) return;
    if (dirty && !result) setLeaveOpen(true);
    else onClose();
  }
  return <><TerasModalShell kicker="Repository Control" title={result ? "Repository link" : "Link existing repository"}
    description={result ? "Review the result of linking this GitHub repository." : "Check an existing GitHub repository, then review the link before saving it."}
    bodyLayout="scroll" height="content" width="standard"
    surfaceId="repository-link-existing" onClose={requestClose}
    footer={<>
      <TerasActionButton emphasis="secondary" disabled={pending} onClick={requestClose}>Back to Repository</TerasActionButton>
      {!result ? reviewAction : null}
      {result ? <TerasActionButton emphasis={onContinueOnboarding ? "secondary" : "primary"} onClick={() => onOpenRepository(result)}>Open repository</TerasActionButton> : null}
      {result && onContinueOnboarding ? <TerasActionButton onClick={() => onContinueOnboarding(result)}>Continue onboarding in Registry</TerasActionButton> : null}
    </>}>
    {result ? <RepositoryRequestResult result={result} onboarding={Boolean(onContinueOnboarding)} /> : form}
  </TerasModalShell>
  {!result ? review : null}
  <TerasDraftCloseGuardDialog open={leaveOpen} kicker="Unsaved changes" title="Discard repository link draft?"
    description="The details entered here will be discarded. Any request already recorded by the service stays in repository history."
    leaveLabel="Discard Draft" onKeepEditing={() => setLeaveOpen(false)} onLeave={onClose} /></>;
}
