"use client";

import { useState } from "react";

import {
  TerasContentRegion,
  TerasHighlightPanel,
  TerasDialog,
  TerasDialogMetadata,
  TerasDocument,
  TerasEmptyState,
  TerasLoadingState,
  TerasActionButton,
  TerasPanel,
  TerasPanelHeader,
  TerasReadoutField,
  TerasStatusPill,
  TerasTrayStack,
  TerasZone,
  TerasZoneLayout,
} from "@/teras";

import type { ProposalWorkspaceScenario } from "../../../read-model/proposal-workspace-read-model.ts";
import {
  proposalEvidenceStatusLabel,
  proposalEvidenceTone,
  proposalRecordEvidence,
  proposalRecordReferenceMetadata,
  proposalRecordSourceMetadata,
  proposalRepositoryGateMetadata,
  proposalRouteContextMetadata,
} from "./proposal-detail-view-model.ts";
import {
  proposalRepoGateLabel,
  proposalRepoGateTitle,
  proposalRepoGateTone,
  proposalStatusPillLabel,
} from "../../shared/proposal-display-model.ts";

export function ProposalDetailModal({
  onClose,
  proposal,
  open,
  loading,
  error,
  onRetry,
}: {
  onClose: () => void;
  proposal: ProposalWorkspaceScenario | null;
  open: boolean;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const [referencesOpen, setReferencesOpen] = useState(false);

  function closeProposalRecord() {
    setReferencesOpen(false);
    onClose();
  }

  if (!open) return null;
  if (!proposal || loading || error) {
    return (
      <TerasDialog
        actions={error ? <TerasActionButton onClick={onRetry}>Retry details</TerasActionButton> : undefined}
        contentOverflow="auto"
        description={proposal?.title}
        height="content"
        kicker="Proposals"
        onClose={closeProposalRecord}
        open
        title="Proposal Record"
        width="standard"
      >
        {error ? (
          <TerasEmptyState>
            <TerasTrayStack spacing="compact" role="status">
              <strong>Proposal details unavailable</strong>
              <span>{error}</span>
            </TerasTrayStack>
          </TerasEmptyState>
        ) : <TerasLoadingState label="Loading proposal details…" skeleton="details" />}
      </TerasDialog>
    );
  }

  const repoGateTone = proposalRepoGateTone(proposal);
  const repositoryFacts = proposalRepositoryGateMetadata(proposal);

  return (
    <>
      <TerasDialog
        contentOverflow="hidden"
        height="content"
        width="large"
        actions={
          <TerasActionButton
            onClick={() => setReferencesOpen(true)}
            emphasis="secondary"
          >
            View Record References
          </TerasActionButton>
        }
        closeLabel="Close proposal record"
        description="Read the proposal, where it is headed, and any repository requirements."
        kicker="Proposals"
        onClose={closeProposalRecord}
        open={Boolean(proposal)}
        title="Proposal Record"
      >
        <TerasContentRegion scroll role="region" aria-label="Proposal record content" tabIndex={0}>
          <TerasZoneLayout
            data-proposal-detail-modal="true"
            variant="main-aside"
          >
            <TerasZone fit="content" spacing="compact">
              <TerasHighlightPanel>
                <TerasTrayStack spacing="comfortable">
                  <TerasPanelHeader
                    description="The original idea and its latest recorded status."
                    kicker="Proposal brief"
                    statusLabel={proposalStatusPillLabel(proposal)}
                    statusTone={proposal.tone}
                    title={proposal.title}
                  />
                  <TerasDialogMetadata
                    ariaLabel="Proposal brief facts"
                    items={proposalRecordSourceMetadata(proposal)}
                  />
                  <TerasReadoutField
                    label="Proposal context"
                    scrollHeight="tall"
                    surface="field"
                    value={<TerasDocument ariaLabel="Proposal context" content={proposal.bodyPreview} />}
                  />
                </TerasTrayStack>
              </TerasHighlightPanel>

              <TerasPanel
                frame="padded"
                treatment="neutral"
                overflow="hidden"
                spacing="normal"
              >
                <TerasPanelHeader
                  description="Review what the recorded facts say about the current state of the proposal."
                  kicker="Recorded facts"
                  title="Evidence"
                />
                {proposal.evidence.length ? (
                  <TerasDialogMetadata ariaLabel="Recorded proposal facts" items={proposal.evidence.map(proposalRecordEvidence).map(evidence => ({
                    label: evidence.label,
                    value: evidence.detail,
                    trailing: <TerasStatusPill size="compact" tone={proposalEvidenceTone(evidence.state)}>{proposalEvidenceStatusLabel(evidence.state)}</TerasStatusPill>,
                  }))} />
                ) : <TerasEmptyState>No evidence was recorded.</TerasEmptyState>}
              </TerasPanel>
            </TerasZone>

            <TerasZone fit="content" spacing="compact">
              <TerasPanel frame="padded" treatment="neutral" spacing="normal">
                <TerasPanelHeader
                  description="See where this proposal will go and where its record stays."
                  kicker="Handoff"
                  title="Destination"
                />
                <TerasDialogMetadata
                  ariaLabel="Proposal destination"
                  items={proposalRouteContextMetadata(proposal)}
                />
                <TerasReadoutField
                  label="Route notes"
                  scrollHeight="short"
                  value={proposal.handoffRule}
                />
              </TerasPanel>

              <TerasPanel
                frame="padded"
                treatment="rail"
                spacing="normal"
                tone={repoGateTone}
              >
                <TerasPanelHeader
                  description="See what this proposal needs before it can be handed off."
                  kicker="Source"
                  statusLabel={proposalRepoGateLabel(proposal)}
                  statusTone={repoGateTone}
                  title="Repository requirements"
                />
                {repositoryFacts.length ? (
                  <TerasDialogMetadata
                    ariaLabel="Proposal repository"
                    items={repositoryFacts}
                  />
                ) : null}
                <TerasReadoutField
                  label={proposalRepoGateTitle(proposal)}
                  scrollHeight="short"
                  value={proposal.repoGate.detail}
                />
              </TerasPanel>
            </TerasZone>
          </TerasZoneLayout>
        </TerasContentRegion>
      </TerasDialog>

      <ProposalRecordReferencesDialog
        onClose={() => setReferencesOpen(false)}
        open={referencesOpen}
        proposal={proposal}
      />
    </>
  );
}

function ProposalRecordReferencesDialog({
  onClose,
  open,
  proposal,
}: {
  onClose: () => void;
  open: boolean;
  proposal: ProposalWorkspaceScenario;
}) {
  return (
    <TerasDialog
      contentOverflow="auto"
      height="content"
      width="standard"
      closeLabel={`Close ${proposal.id} proposal record references`}
      description="Inspect the exact references for this proposal."
      kicker="Proposal record"
      actions={<TerasActionButton emphasis="secondary" onClick={onClose}>Back to Proposal Record</TerasActionButton>}
      onClose={onClose}
      open={open}
      title="Record References"
    >
      <TerasDialogMetadata ariaLabel="Proposal record references" items={proposalRecordReferenceMetadata(proposal)} />
    </TerasDialog>
  );
}
