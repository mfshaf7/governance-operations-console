import { TerasDialogMetadata, TerasPanel, TerasPanelHeader } from "@/teras";

import { type ProposalRouteSelectionDraft } from "../../../../work-model/proposal-disposition-model.ts";
import { proposalHandoffRouteStateMetadata } from "./proposal-handoff-step-view-model.ts";

export function ProposalHandoffRouteStatePanel({
  repositoryGateRef,
  repositoryGateResolved,
  routeSelectionDraft,
}: {
  repositoryGateRef?:string;
  repositoryGateResolved: boolean;
  routeSelectionDraft: ProposalRouteSelectionDraft;
}) {
  return (
    <TerasPanel
      frame="padded"
      treatment="state"
      layout="header-body"
      overflow="hidden"
      spacing="normal"
      tone="info"
    >
      <TerasPanelHeader
        description="Review where this proposal will go and where its files will live."
        kicker="Route"
        title="Destination and source"
      />
      <TerasDialogMetadata
        ariaLabel="Handoff destination and source"
        items={proposalHandoffRouteStateMetadata({
          repositoryGateRef,
          repositoryGateResolved,
          routeSelectionDraft,
        })}
      />
    </TerasPanel>
  );
}
