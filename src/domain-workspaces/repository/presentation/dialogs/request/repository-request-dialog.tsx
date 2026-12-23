"use client";

import {useState} from "react";
import {repositoryTextHint} from "../../shared/repository-text-hint.tsx";
import {
  TerasActionButton, TerasContentTray, TerasDialogMetadata, TerasFieldGrid, TerasFieldStack,
  TerasModalShell, TerasNoteField, TerasPanel,
  TerasPanelHeader, TerasSelectField, TerasTextField,
  TerasTrayStack, TerasLoadingState,
} from "@/teras";
import { isGitHubRepositoryName } from "../../../../operation-contracts/repository-provider-reference.ts";
import { repositoryWorkspaceName } from "../../../domain/repository-workspace-reference.ts";
import type { RepositoryCustodyClientError } from "../../../live-runtime/use-repository-custody-live-runtime.ts";
import type { RepositoryCustodyWorkflowResult } from "../../../live-runtime/repository-custody-live-types.ts";
import type { RepositoryRequestDraft } from "../../../work-model/request/repository-request-model.ts";
import {RepositoryCreationReview} from "./repository-creation-review.tsx";
import {RepositoryAssociationFields} from "../../shared/repository-association-fields.tsx";
import {RepositoryPageControls, type RepositoryPageControl} from "../../shared/repository-page-controls.tsx";
import { RepositoryRequestResult } from "./repository-request-result.tsx";
import { RepositoryDevelopmentScope } from "../../shared/repository-development-scope.tsx";
import type { RepositoryConnections } from "../../../live-runtime/repository-connections.ts";

export function RepositoryRequestDialog({
  canReview, canSubmit, onContinueOnboarding, preview = false, correction = false, resume = false, fromHistory,
  onStartNew, draft, error, onClose,
  onSubmit, onUpdateDraft, open, pending, result, proposalId, proposalTitle,
  outcomeUnconfirmed = false, onCheckCreationStatus,
  connections, connectionsLoading = false, connectionsError, onRetryConnections, historyPage,
}: {
  canReview: boolean;
  canSubmit: boolean;
  outcomeUnconfirmed?: boolean;
  onCheckCreationStatus?: () => Promise<void>;
  onContinueOnboarding?: () => void;
  preview?: boolean;
  historyPage?: RepositoryPageControl;
  connections?: RepositoryConnections | null;
  connectionsLoading?: boolean;
  connectionsError?: string | null;
  onRetryConnections?: () => void;
  proposalId?: string | null;
  proposalTitle?: string;
  correction?: boolean;
  resume?: boolean;
  fromHistory?: boolean;
  onStartNew?: () => void;
  draft: RepositoryRequestDraft;
  error?: RepositoryCustodyClientError;
  onClose: () => void;
  onSubmit: (action: "approve" | "resume") => Promise<void>;
  onUpdateDraft: <TKey extends keyof RepositoryRequestDraft>(field: TKey, value: RepositoryRequestDraft[TKey]) => void;
  open: boolean;
  pending: boolean;
  result?: RepositoryCustodyWorkflowResult;
}) {
  const [reviewOpen, setReviewOpen] = useState(false);
  if (!open) return null;
  const completed = result?.status === "succeeded";
  const editingDisabled = pending || outcomeUnconfirmed;
  const destinations = connections?.connections.filter(item => item.capabilities.provisioning) ?? [];
  const selectedDestination = destinations.find(item => item.account.toLowerCase() === draft.ownerDomain.toLowerCase());
  const invalidName = Boolean(draft.name) && !isGitHubRepositoryName(draft.name);
  const invalidVisibility = selectedDestination?.account_type === "personal" && draft.visibility === "internal";
  const needsReview = !outcomeUnconfirmed && !resume && (!result || correction);
  const closeReview = () => setReviewOpen(false);
  const busyLabel = outcomeUnconfirmed || resume ? "Checking the original request…"
    : correction ? "Applying the correction…" : "Creating repository…";

  return <>
  <TerasModalShell busy={pending && !reviewOpen && !outcomeUnconfirmed} busyLabel={busyLabel}
    bodyLayout="scroll" height="content" width="standard"
    kicker={result ? "Repository Control" : "New repository"}
    title={result ? "Repository request" : "Create a repository"}
    description={completed ? "Review the repository details recorded at creation." : result
      ? "Review the result and the original creation settings."
      : "Choose where the repository belongs and how you plan to use it. You can review the settings before creation."}
    surfaceId="repository-request" onClose={onClose}
    footer={<>
      <TerasActionButton emphasis="secondary" disabled={pending} onClick={onClose}>{fromHistory ? "Back to creation history" : completed ? "Close" : "Back to Repository"}</TerasActionButton>
      {completed && onContinueOnboarding ? <TerasActionButton onClick={onContinueOnboarding}>
        {fromHistory ? "Check registration in Registry" : "Continue onboarding in Registry"}
      </TerasActionButton> : null}
      {onStartNew ? <TerasActionButton emphasis={completed && onContinueOnboarding ? "secondary" : "primary"} onClick={onStartNew}>Start a new request</TerasActionButton> : null}
      {outcomeUnconfirmed && onCheckCreationStatus ? <TerasActionButton
        busy={pending} busyLabel="Checking…" disabled={pending} onClick={() => void onCheckCreationStatus().catch(() => undefined)}>Check creation status</TerasActionButton> : null}
      {pending && outcomeUnconfirmed && !reviewOpen ? <TerasLoadingState announceOnly label="Checking creation status…" /> : null}
      {needsReview ? <TerasActionButton disabled={!canReview} onClick={() => setReviewOpen(true)}>
        {correction ? "Review correction" : "Review creation"}
      </TerasActionButton> : null}
      {resume && !outcomeUnconfirmed ? <TerasActionButton aria-busy={pending || undefined} disabled={pending || !canSubmit}
        onClick={() => void onSubmit("resume").catch(() => undefined)}>Resume original request</TerasActionButton> : null}
    </>}>
    <TerasFieldStack spacing="loose" data-repository-request-draft="true">
      {preview ? <TerasContentTray kicker="Preview only"
        description="These are sample GitHub accounts. You can edit this form; repository creation is disabled." /> : null}
      {proposalId && !completed ? <TerasContentTray kicker="Requested by Proposal" title={proposalTitle ?? proposalId}
        description="Create the repository, complete any required onboarding in Workspace Registry, then confirm it in this request and return to Handoff." /> : null}
      {proposalId && historyPage ? <RepositoryPageControls page={historyPage} label="requests for this proposal" /> : null}

      {outcomeUnconfirmed ? <TerasContentTray kicker="Creation status" title="Creation outcome unconfirmed"
        description="Couldn’t confirm that GitHub created the repository. Check the original request before trying again.">
        {error ? <p role="alert">{error.message}</p> : null}
      </TerasContentTray> : result || error ? <RepositoryRequestResult
        result={result} error={error} onboarding={Boolean(onContinueOnboarding)}
        fromHistory={fromHistory} proposal={proposalId ? proposalTitle ?? proposalId : undefined} /> : null}

      {result && (!completed || outcomeUnconfirmed) ? <TerasPanel frame="padded" treatment="neutral" fit="content">
        <TerasPanelHeader kicker="Original request" title={`${result.request.target.owner}/${result.request.target.name}`}
          description={result.request.action === "provision-new" ? result.request.provisioning.description : undefined} />
        <TerasTrayStack topOffset="section" spacing="normal">
          <TerasDialogMetadata ariaLabel="Original creation request" items={[
            { label: "Workspace repository", value: repositoryWorkspaceName(result.request.requested_custody.workspace_owner_ref) ?? result.request.requested_custody.workspace_owner_ref },
            ...(result.request.action === "provision-new" ? [{ label: "Requested visibility", value: result.request.provisioning.visibility }] : []),
          ]} />
          {resume ? <TerasContentTray description="Continue with the approval already saved on this request." /> : null}
          {correction ? <TerasContentTray description="Review a correction to this existing repository. Its original request and failed result remain recorded." /> : null}
        </TerasTrayStack>
      </TerasPanel> : null}
      {!result ? <>
        <TerasPanel frame="padded" treatment="neutral" fit="content">
          <TerasPanelHeader kicker="Repository" title="Repository details"
            description="Choose a connected GitHub account for this repository." />
          <TerasTrayStack spacing="loose" topOffset="section">
            {connectionsError || !connectionsLoading && !destinations.length ? <TerasContentTray kicker="Create under" actionsLayout="inline"
              title={connectionsError ? "Couldn’t load GitHub accounts" : "No account can create repositories"}
              description={connectionsError ?? "Connect a GitHub account with permission to create repositories."}
              actions={connectionsError && onRetryConnections ? <TerasActionButton emphasis="secondary" onClick={onRetryConnections}>Retry connection</TerasActionButton> : undefined}
            /> : null}
            <TerasFieldGrid spacing="loose">
              {connectionsLoading ? <TerasLoadingState inline label="Loading GitHub accounts…" /> : destinations.length === 1 ? <TerasTextField label="Create under" aria-label="Create under"
                value={`${destinations[0].account} · ${destinations[0].account_type === "personal" ? "Personal" : "Organization"}`} readOnly helper="The repository will be created in this connected account." onValueChange={() => undefined} />
                : <TerasSelectField label="Create under" ariaLabel="Create under"
                  value={selectedDestination?.account ?? ""} disabled={editingDisabled || connectionsLoading || !destinations.length}
                  options={[{label: connectionsLoading ? "Loading GitHub accounts…" : "Choose a GitHub account", value: ""},
                    ...destinations.map(item => ({label: `${item.account} · ${item.account_type === "personal" ? "Personal" : "Organization"}`, value: item.account}))]}
                  onValueChange={value => onUpdateDraft("ownerDomain", value)} />}
              <TerasTextField label="Repository name" aria-label="Repository name" required
                maxLength={100} aria-invalid={invalidName} value={draft.name} disabled={editingDisabled} placeholder="client-dashboard"
                helper={repositoryTextHint(draft.name, 100, invalidName ? "Use up to 100 letters, numbers, dots, underscores or hyphens. Start with a letter or number and leave off .git." : undefined)}
                onValueChange={value => onUpdateDraft("name", value)} />
            </TerasFieldGrid>
            <TerasNoteField label="Repository purpose" aria-label="Repository purpose" minimumHeight="short"
              required maxLength={350} aria-invalid={Boolean(draft.purpose && !draft.purpose.trim())}
              helper={repositoryTextHint(draft.purpose, 350, draft.purpose && !draft.purpose.trim() ? "Describe the repository in words." : undefined)}
              disabled={editingDisabled} value={draft.purpose}
              placeholder="Describe what this repository will contain."
              onValueChange={value => onUpdateDraft("purpose", value)} />
            <TerasSelectField label="Repository visibility" ariaLabel="Repository visibility"
              value={draft.visibility} disabled={editingDisabled} onValueChange={value => onUpdateDraft("visibility", value as RepositoryRequestDraft["visibility"])}
              options={[{ label: "Private", value: "private" }, ...(selectedDestination?.account_type === "organization" || draft.visibility === "internal" ? [{ label: selectedDestination?.account_type === "personal" ? "Internal — organization only" : "Internal", value: "internal" }] : []), { label: "Public", value: "public" }]}
              helper={invalidVisibility ? "Choose Private or Public for this personal account."
                : draft.visibility === "private" ? "Only people granted access can view this repository."
                : draft.visibility === "internal" ? "Visibility is limited by the organization’s enterprise policy."
                : "Anyone can view a public repository."} />
            <RepositoryDevelopmentScope visibility={draft.visibility} />
            <RepositoryAssociationFields kind={draft.custodyKind} reference={draft.workspaceOwnerRef} disabled={editingDisabled}
              onKindChange={value => onUpdateDraft("custodyKind", value)} onReferenceChange={value => onUpdateDraft("workspaceOwnerRef", value)} />
            <TerasContentTray kicker="Workspace registration"
              description="After creation, register the repository if it should join managed workspace workflows." />
          </TerasTrayStack>
        </TerasPanel>
      </> : null}

    </TerasFieldStack>
  </TerasModalShell>
  {reviewOpen && needsReview ? <RepositoryCreationReview
    draft={draft} correction={correction} preview={preview} pending={pending}
    canSubmit={canSubmit} canReview={canReview} busyLabel={busyLabel}
    proposal={proposalTitle ?? proposalId}
    onNoteChange={note => onUpdateDraft("approvalNote", note)}
    onBack={closeReview}
    onConfirm={() => void onSubmit("approve").then(closeReview, closeReview)}
  /> : null}
  </>;
}
