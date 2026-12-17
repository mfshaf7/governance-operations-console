import type { DeliveryIntakeSource } from "../../../read-model/index.ts";

import { TerasActionButton, TerasSelectedPanel, TerasDialogMetadata, TerasTechnicalDetails } from "@/teras";

import {
  intakeActionLabel, intakeLocalReferences,
  intakeActionTitle,
  intakeSelectedSourceActionEmphasis,
  intakeSelectedSourceFacts,
  intakeSelectedSourceProjection,
} from "./intake-view-model.ts";

export function DeliveryIntakeSelectedSource({
  onOpenAction,
  source,
}: {
  onOpenAction: (source: DeliveryIntakeSource) => void;
  source: DeliveryIntakeSource | null;
}) {
  const selectedProjection = intakeSelectedSourceProjection(source);

  return (
    <TerasSelectedPanel
      selected={Boolean(source)}
      tone={selectedProjection.tone}
      variant="rich"
      status={{
        label: selectedProjection.statusLabel,
        tone: selectedProjection.statusTone,
      }}
      kicker="Selected Source"
      title={selectedProjection.title}
      description={selectedProjection.description}
      action={
        source
          ? {
              node: (
                <TerasActionButton
                  data-delivery-intake-source-action={source.accepted_source_id}
                  emphasis={intakeSelectedSourceActionEmphasis(source)}
                  onClick={() => onOpenAction(source)}
                >
                  {intakeActionLabel(source)}
                </TerasActionButton>
              ),
              description: source.intake_status === "consumed" ? "Open history to review the source and its transfer to Delivery." : source.gate_summary,
              kicker: source.intake_status === "consumed" ? "Source history" : "Required Action",
              title: intakeActionTitle(source),
            }
          : null
      }
    >
      {source ? <>
        <TerasDialogMetadata ariaLabel="Selected source" items={intakeSelectedSourceFacts(source)} />
        <TerasTechnicalDetails>
          <TerasDialogMetadata ariaLabel="Source references" items={intakeLocalReferences(source)} />
        </TerasTechnicalDetails>
      </> : null}
    </TerasSelectedPanel>
  );
}
