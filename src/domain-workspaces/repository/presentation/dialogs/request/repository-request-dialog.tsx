"use client";

import {
  TerasActionButton, TerasContentTray, TerasDialogMetadata, TerasFieldGrid, TerasFieldStack,
  TerasModalShell, TerasNoteField, TerasPanel,
  TerasPanelHeader, TerasSelectableRow, TerasSelectField, TerasTextField,
  TerasTrayStack, TerasLoadingState, TerasRecordMetaText,
} from "@/teras";
import { isGitHubRepositoryName } from "../../../../operation-contracts/repository-provider-reference.ts";
import { repositoryWorkspaceName } from "../../../domain/repository-workspace-reference.ts";
import type { RepositoryCustodyClientError } from "../../../live-runtime/use-repository-custody-live-runtime.ts";
import type { RepositoryCustodyWorkflowResult } from "../../../live-runtime/repository-custody-live-types.ts";
import type { RepositoryRequestDraft } from "../../../work-model/request/repository-request-model.ts";
import { repositoryProvisioningChecks, repositoryRequestHistoryLabel } from "./repository-request-view-model.ts";
import {isRepositoryUse} from "../../../domain/repository-use.ts";
import {RepositoryAssociationFields} from "../../shared/repository-association-fields.tsx";
import {RepositoryPageControls, type RepositoryPageControl} from "../../shared/repository-page-controls.tsx";
import { RepositoryRequestResult } from "./repository-request-result.tsx";
import { RepositoryDevelopmentScope } from "../../shared/repository-development-scope.tsx";
import type { RepositoryConnections } from "../../../live-runtime/repository-connections.ts";

export function RepositoryRequestDialog({
  canSubmit, onContinueOnboarding, preview = false, correction = false, resume = false, retainedRequests = [],
  selectedRequestId = "new", onSelectRetained, draft, error, onClose,
  onSubmit, onUpdateDraft, open, pending, result, proposalId, proposalTitle,
  outcomeUnconfirmed = false, onCheckCreationStatus,
  connections, connectionsLoading = false, connectionsError, onRetryConnections, historyPage,
}: {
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
  retainedRequests?: readonly RepositoryCustodyWorkflowResult[];
  selectedRequestId?: string;
  onSelectRetained?: (requestId: string) => void;
  draft: RepositoryRequestDraft;
  error?: RepositoryCustodyClientError;
  onClose: () => void;
  onSubmit: () => Promise<void>;
  onUpdateDraft: <TKey extends keyof RepositoryRequestDraft>(field: TKey, value: RepositoryRequestDraft[TKey]) => void;
  open: boolean;
  pending: boolean;
  result?: RepositoryCustodyWorkflowResult;
}) {
  if (!open) return null;
  const completed = result?.status === "succeeded";
  const editingDisabled = pending || outcomeUnconfirmed;
  const destinations = connections?.connections.filter(item => item.capabilities.provisioning) ?? [];
  const selectedDestination = destinations.find(item => item.account.toLowerCase() === draft.ownerDomain.toLowerCase());
  const invalidName = Boolean(draft.name.trim()) && !isGitHubRepositoryName(draft.name);
  const invalidVisibility = selectedDestination?.account_type === "personal" && draft.visibility === "internal";
  const showApproval = !completed && !resume && (!result || correction);
  const missing = repositoryProvisioningChecks(draft, result, resume)
    .filter(check => check.status === "required").map(check => check.label);
  const actionLabel = resume ? "Resume original request" : correction
    ? "Apply reviewed correction" : "Create repository";

  return <TerasModalShell busy={pending} busyLabel={outcomeUnconfirmed || resume ? "Checking the original request…" : "Creating repository…"}
    bodyLayout="scroll" height="content" width="standard"
    kicker={result ? "Repository request" : "New repository"}
    title={result ? "Repository request" : "Create a repository"}
    description={result
      ? "Inspect the original request and its recorded result."
      : "Choose the repository details, review workspace association and approve creation."}
    surfaceId="repository-request" onClose={onClose}
    footer={<>
      {showApproval && !preview && !pending && !canSubmit && (invalidVisibility || missing.length) ? (
        <TerasRecordMetaText>{invalidVisibility ? "Choose Private or Public for this personal account." : missing.join(" ")}</TerasRecordMetaText>
      ) : null}
      {completed && onContinueOnboarding ? <TerasActionButton onClick={onContinueOnboarding}>Continue onboarding in Registry</TerasActionButton> : null}
      <TerasActionButton emphasis="secondary" onClick={onClose}>{completed ? "Close" : "Back to Repository"}</TerasActionButton>
      {outcomeUnconfirmed && onCheckCreationStatus ? <TerasActionButton
        busy={pending} disabled={pending} onClick={() => void onCheckCreationStatus().catch(() => undefined)}>Check creation status</TerasActionButton> : null}
      {!completed && !outcomeUnconfirmed && (!result || correction || resume) ? <TerasActionButton
        busy={pending} data-repository-request-submit="true" disabled={preview || !canSubmit || (!resume && !isRepositoryUse(draft.custodyKind))}
        onClick={() => void onSubmit().catch(() => undefined)}>{actionLabel}</TerasActionButton> : null}
    </>}>
    <TerasFieldStack spacing="loose" data-repository-request-draft="true">
      {preview ? <TerasContentTray kicker="Preview only"
        description="These are sample GitHub accounts. You can edit this form; repository creation is disabled." /> : null}
      {proposalId ? <TerasContentTray kicker="Requested by Proposal" title={proposalTitle ?? proposalId}
        description="Create the repository, complete any required onboarding in Workspace Registry, then confirm it in this request and return to Handoff." /> : null}
      {retainedRequests.length && onSelectRetained ? <TerasContentTray kicker="Creation history" actionsLayout="inline"
        description="Choose an earlier request to see its recorded result below."
        actions={<TerasSelectField label="Request" ariaLabel="Repository request" disabled={editingDisabled}
          value={selectedRequestId} onValueChange={onSelectRetained}
          options={[...(!proposalId || !retainedRequests.some(item => item.status === "succeeded" || item.status === "applying" || item.retryable ||
              Boolean(item.provider_operation.provider_repository_id)) ? [{ label: "New repository request", value: "new" }] : []),
            ...retainedRequests.map(item => ({ label: repositoryRequestHistoryLabel(item), value: item.request.request_id }))]} />}
      /> : null}
      {!preview ? <RepositoryPageControls page={historyPage} label="requests" /> : null}

      {pending && !outcomeUnconfirmed ? <TerasLoadingState inline label="Creating repository…" /> : null}
      {outcomeUnconfirmed ? <TerasContentTray kicker="Creation status" title="Creation outcome unconfirmed"
        description="Couldn’t confirm that GitHub created the repository. Check the original request before trying again.">
        {error ? <p role="alert">{error.message}</p> : null}
      </TerasContentTray> : result || error ? <RepositoryRequestResult result={result} error={error} /> : null}

      {result ? <TerasPanel frame="padded" treatment="neutral" fit="content">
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
      </TerasPanel> : <>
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
                  onValueChange={value => { onUpdateDraft("ownerDomain", value); onUpdateDraft("templateReviewed", false); }} />}
              <TerasTextField label="Repository name" aria-label="Repository name" required
                aria-invalid={invalidName} value={draft.name} disabled={editingDisabled} placeholder="client-dashboard"
                helper={invalidName ? "Use up to 100 letters, numbers, dots, underscores or hyphens. Start with a letter or number and leave off .git." : undefined}
                onValueChange={value => onUpdateDraft("name", value)} />
            </TerasFieldGrid>
            <TerasNoteField label="Repository purpose" aria-label="Repository purpose" minimumHeight="short"
              required maxLength={350} disabled={editingDisabled} value={draft.purpose}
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
      </>}

      {showApproval ? <TerasPanel frame="padded" treatment="neutral" fit="content">
        <TerasPanelHeader kicker="Approval" title={correction ? "Approve this correction" : "Review and approve"}
          description="Confirm the repository defaults and record why this request is approved." />
        <TerasTrayStack topOffset="section" spacing="loose">
          <TerasSelectableRow ariaLabel="Confirm provider baseline review" label="I reviewed the repository defaults"
            detail="Initialize a README, enable Issues, allow squash merges only and delete merged branches."
            selected={draft.templateReviewed} status={draft.templateReviewed ? "Reviewed" : "Review needed"}
            tone={draft.templateReviewed ? "ok" : "warn"}
            onSelect={() => { if (!editingDisabled) onUpdateDraft("templateReviewed", !draft.templateReviewed); }} />
          <TerasNoteField label="Approval note" aria-label="Provisioning approval note" minimumHeight="short" required
            minLength={12} disabled={editingDisabled} value={draft.approvalNote}
            placeholder="Explain why this repository and these settings are approved (at least 12 characters)."
            onValueChange={value => onUpdateDraft("approvalNote", value)} />
        </TerasTrayStack>
      </TerasPanel> : null}
    </TerasFieldStack>
  </TerasModalShell>;
}
