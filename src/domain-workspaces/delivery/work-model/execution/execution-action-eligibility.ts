import type { DeliveryApplyIntent } from "../../domain/delivery-types.ts";

export function executionActionIntentReady(applyIntent: DeliveryApplyIntent) {
  return executionActionIntentBlockers(applyIntent).length === 0;
}

export function executionActionMissingPayloadFields(applyIntent: DeliveryApplyIntent) {
  return applyIntent.required_payload_fields.filter(field => {
    const value = applyIntent.operator_payload[field]?.trim();
    return !value || value.toUpperCase() === "CHECK";
  });
}

export function executionActionIntentBlockers(
  applyIntent: DeliveryApplyIntent,
) {
  const blockers = applyIntent.gate_checks
    .filter((gate) => !gate.passed)
    .map((gate) => `${gate.label} is not clear.`);

  if (applyIntent.dirty_state === "stale") {
    blockers.push("The source revision is stale.");
  }

  for (const field of executionActionMissingPayloadFields(applyIntent)) {
    blockers.push(`${field.replaceAll("_", " ")} is required.`);
  }

  return blockers;
}
