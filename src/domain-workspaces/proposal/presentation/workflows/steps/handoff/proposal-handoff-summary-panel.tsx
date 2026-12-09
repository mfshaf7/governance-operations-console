import { TerasContentRegion, TerasDialogMetadata, TerasDocument, TerasFieldGrid, TerasFieldStack, TerasPanel, TerasPanelHeader, TerasReadoutField } from "@/teras";

import { RepositoryReference } from "../../../../../operation-integrations/repository-reference.tsx";
import type { ProposalRepositoryGateResolution } from "../../../../../operation-integrations/proposal-repository-request-projection.ts";
import type { ProposalRepositoryFulfilment } from "../../../../../operation-integrations/use-proposal-repository-fulfilment.ts";
import type { ProposalDecisionDraft, ProposalRouteSelectionDraft } from "../../../../work-model/proposal-disposition-model.ts";
import { proposalHandoffSummaryFacts, type proposalHandoffReceivedRecord } from "./proposal-handoff-step-view-model.ts";

export function ProposalHandoffSummaryPanel({
  decisionDraft,
  handoffRecorded,
  receivedRecord,
  repositoryFulfilment,
  repositoryGateResolution,
  routeSelectionDraft,
  triageSummary,
}: {
  decisionDraft: ProposalDecisionDraft;
  handoffRecorded: boolean;
  receivedRecord: ReturnType<typeof proposalHandoffReceivedRecord>;
  repositoryFulfilment: ProposalRepositoryFulfilment | null;
  repositoryGateResolution?: ProposalRepositoryGateResolution | null;
  routeSelectionDraft: ProposalRouteSelectionDraft;
  triageSummary: string;
}) {
  const facts = proposalHandoffSummaryFacts({ decisionDraft, receivedRecord, repositoryFulfilment, repositoryGateResolution, routeSelectionDraft });
  const waitingForConfirmation = repositoryFulfilment?.status === "confirmation-pending" ? repositoryFulfilment : null;
  const decisionNotes = [
    { label: "Decision notes", text: decisionDraft.appliedAt ? decisionDraft.notes.trim() : "", empty: "No recorded decision notes available." },
    { label: "Route rationale", text: routeSelectionDraft.appliedAt ? routeSelectionDraft.rationale.trim() : "", empty: "No recorded route rationale available." },
  ];

  return (
    <TerasPanel
      aria-label="Handoff summary"
      density="compact"
      fit="fill"
      frame="padded"
      treatment="state"
      layout="header-body"
      overflow="hidden"
      spacing="compact"
      tone="info"
    >
      <TerasPanelHeader
        description={handoffRecorded ? "Review the recorded decision, destination, and source." : "Review the recorded decision, destination, and source before sending."}
        kicker={handoffRecorded ? "Recorded review" : "Final review"}
        title="Handoff summary"
      />
      <TerasContentRegion fill>
        <TerasFieldStack fill="middle" spacing="compact">
          <TerasDialogMetadata
            ariaLabel="Handoff summary facts"
            items={facts.map(fact => {
              if (fact.label !== "Source") return fact;
              const verifiedRef = fact.detail === "Confirmation pending" && fact.value === waitingForConfirmation?.repositoryName
                ? waitingForConfirmation.repositoryUrl : fact.value;
              return verifiedRef?.startsWith("https://") ? { ...fact, value: <RepositoryReference reference={verifiedRef} /> } : fact;
            })}
          />
          <TerasReadoutField
            label="Triage summary"
            scrollHeight="fill"
            value={triageSummary.trim() ? <TerasDocument ariaLabel="Triage summary" content={triageSummary} /> : "No recorded triage summary available."}
          />
          <TerasFieldGrid columns={2}>
            {decisionNotes.map(({ label, text, empty }) => (
              <TerasReadoutField
                key={label}
                fit="content"
                label={label}
                scrollHeight="short"
                value={text ? <TerasDocument ariaLabel={label} content={text} /> : empty}
              />
            ))}
          </TerasFieldGrid>
        </TerasFieldStack>
      </TerasContentRegion>
    </TerasPanel>
  );
}
