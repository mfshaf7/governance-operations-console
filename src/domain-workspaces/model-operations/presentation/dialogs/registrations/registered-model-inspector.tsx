"use client";

import {
  TerasActionButton, TerasActionRow, TerasContentTray, TerasDialogMetadata, TerasList,
  TerasPanel, TerasPanelHeader, TerasStatusItem, TerasTechnicalDetails,
} from "@/teras";
import type { CurrentHealth } from "../../../work-model/model-provider-health.ts";
import type { ModelRegistry } from "../../../work-model/model-runtime-contract.ts";
import { modelRegistrationInspection } from "./model-registrations-view-model.ts";

export function RegisteredModelInspector({
  registry, health, modelId, backendLabel, selectionOutsidePage, verificationBlocked, removalBlocked, routeReferences, onVerify, onRemove,
}: {
  registry: ModelRegistry;
  health: CurrentHealth;
  modelId: string;
  backendLabel: string;
  selectionOutsidePage: boolean;
  verificationBlocked: boolean;
  removalBlocked: boolean;
  routeReferences: string[];
  onVerify: () => void;
  onRemove: () => void;
}) {
  const model = registry.configuration.configuration.models[modelId];
  const inspection = modelRegistrationInspection(registry, modelId, health);

  return <TerasPanel data-model-registration-selection="true" frame="padded" treatment="neutral"
    spacing="compact" fit="fill" overflow="auto">
    <TerasPanelHeader kicker="Selected model" title={model.model} description={backendLabel}
      statusLabel={inspection.healthLabel} statusTone={inspection.healthTone} />
    {selectionOutsidePage ? <TerasContentTray role="status" description="The selected model is on another page. Verify and Remove apply to the model shown here." /> : null}
    <TerasList ariaLabel="Model verification summary" frame="contained">
      {inspection.summary.map(row => <TerasStatusItem key={row.id} label={row.label}
        detail={row.detail} status={row.value} tone={row.tone} />)}
    </TerasList>
    <TerasDialogMetadata ariaLabel="Model registration details" items={inspection.technical.slice(0,2).map(({label, ...fact}) => ({...fact, label: String(label)}))} />
    {routeReferences.length ? <TerasContentTray kicker="Used in routing" description={`Update the saved settings for ${routeReferences.join(", ")} before removing this registration.`} /> : null}
    <TerasActionRow>
      <TerasActionButton disabled={verificationBlocked} onClick={onVerify}>Verify & update registration</TerasActionButton>
      <TerasActionButton disabled={removalBlocked} emphasis="secondary" onClick={onRemove}>Remove selected registration</TerasActionButton>
    </TerasActionRow>
    <TerasTechnicalDetails items={inspection.technical.slice(2)} />
  </TerasPanel>;
}
