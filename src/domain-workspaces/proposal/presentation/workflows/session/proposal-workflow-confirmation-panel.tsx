import type { ReactNode } from "react";
import { TerasLoadingState, TerasActionRow, TerasPanel, TerasPanelHeader, type TerasTone } from "@/teras";

export type ProposalWorkflowConfirmation = {
  checking?: boolean;
  description: string;
  statusLabel: string;
  title: string;
  tone: TerasTone;
};

export function ProposalWorkflowConfirmationPanel({
  action,
  confirmation,
  kicker,
}: {
  action?: ReactNode;
  confirmation: ProposalWorkflowConfirmation;
  kicker: string;
}) {
  return (
    <TerasPanel aria-label={kicker} fit="content" frame="padded" spacing="normal" treatment="rail" tone={confirmation.tone}>
      <TerasPanelHeader
        description={confirmation.checking ? <TerasLoadingState compact label={confirmation.description} /> : confirmation.description}
        kicker={kicker}
        statusLabel={confirmation.statusLabel}
        statusTone={confirmation.tone}
        title={confirmation.title}
      />
      {action ? <TerasActionRow>{action}</TerasActionRow> : null}
    </TerasPanel>
  );
}
