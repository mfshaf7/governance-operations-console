import assert from "node:assert/strict";
import test from "node:test";
import { modelRuntimePreviewRegistry } from "../../src/domain-workspaces/model-operations/read-model/fixtures/model-runtime.fixture.ts";
import { projectProviderHealth } from "../../src/domain-workspaces/model-operations/work-model/model-provider-health.ts";
import { defaultModelScope, effectiveRouteLabel, routingModeHelp } from "../../src/domain-workspaces/model-operations/work-model/model-runtime-routing.ts";
import { modelRouteHealthLabel, modelSelectedRouteMetadata, modelSavedRouteMetadata, modelRestorationChanges, modelRouteRegisterContent } from "../../src/domain-workspaces/model-operations/presentation/surface/model-runtime-control-view-model.ts";
import { modelBackendStatusMetadata, modelRegistrationInspection } from "../../src/domain-workspaces/model-operations/presentation/dialogs/registrations/model-registrations-view-model.ts";

const now = Date.parse("2026-12-21T05:00:00Z");
const time = offset => new Date(now + offset).toISOString();
const success = { kind: "request", at: time(-900000), reference: "ai-routing-selection:" + "d".repeat(64) };
function example() {
  const registry = modelRuntimePreviewRegistry();
  const { revision, digest, configuration } = registry.configuration;
  const id = configuration.default.fallbacks[0].model_id;
  const row = { model_id: id, state: "available", code: "metadata-matched", observed_runtime_version: "Sample runtime",
    observed_model_digest: null, last_success: success };
  registry.health = { configuration_revision: revision, configuration_digest: digest,
    checked_at: time(-30000), expires_at: time(90000), models: [row],
    backends: [{backend_id:"sample-local",state:"available",code:"metadata-available"}] };
  // An explicit override uses the same local model as the system fallback.
  const task = registry.tasks[1];
  configuration.overrides[task] = {primary: configuration.default.fallbacks[0], fallbacks: [], on_exhausted:"fail-closed"};
  function read(at = now) {
    const health = projectProviderHealth(registry, at);
    const meta = modelSelectedRouteMetadata(registry, defaultModelScope, health);
    const inherited = modelSelectedRouteMetadata(registry, registry.tasks[0], health);
    assert.deepEqual(inherited, meta);
    assert.equal(meta.find(entry => entry.label === "Saved fallbacks").value, 1);
    const inspection = modelRegistrationInspection(registry, id, health);
    assert.equal(modelRouteHealthLabel(registry, task, health), inspection.healthLabel);
    return { health, inspection, count: meta.find(entry => entry.label === "Fallbacks with recent success").value };
  }
  return { registry, row, read };
}

test("the 15-minute boundary applies to fallback, inherited route, primary and model detail together", () => {
  const { read, row } = example();
  for (const code of ["metadata-matched","recent-model-success"]) {
    row.code = code;
    const atLimit = read();
    assert.equal(atLimit.count, 1);
    assert.equal(atLimit.inspection.healthLabel, "Recent model success");
    assert.equal(atLimit.health.nextChange, now + 1);
    const stale = read(now + 1);
    assert.equal(stale.count, 0);
    assert.equal(stale.inspection.healthLabel, "Verification needed");
    assert.equal(stale.inspection.summary[0].value, "Request · stale");
    assert.equal(stale.health.nextChange, now + 90000);
  }
});

test("metadata or a connection check alone never confirms the model", () => {
  const { registry, row, read } = example();
  row.last_success = null;
  const { health, inspection, count } = read();
  assert.equal(count, 0);
  assert.equal(inspection.healthLabel, "Verification needed");
  assert.equal(inspection.summary[0].value, "No result recorded");
  const [,local] = modelBackendStatusMetadata(health,registry.backends[1]);
  assert.equal(local.value, "Metadata current");
  const [,missing] = modelBackendStatusMetadata(health,registry.backends[0]);
  assert.equal(missing.value, "Health unknown");
  assert.equal(missing.detail, "No current connection check");
  assert.equal(modelBackendStatusMetadata(health,registry.backends[2])[1].value, "Not checked");
});

test("a newer failure, disconnection or registration change overrides an earlier success", () => {
  const { row, read } = example();
  for (const [state,code,label] of [
    ["verification-needed","last-request-failed","Last attempt failed; verify again"],
    ["verification-needed","registration-changed","Verification needed"],
    ["unavailable","connection-disconnected","Disconnected"],
    ["unavailable","account-sign-in-required","Account sign-in required"],
    ["unavailable","api-key-required","API key required"],
  ]) {
    Object.assign(row,{ state, code });
    const { count, inspection } = read();
    assert.equal(count, 0);
    assert.equal(inspection.healthLabel, label);
    assert.equal(inspection.healthTone, "warn");
    assert.equal(inspection.summary[0].value, "Request · recent");
  }
});

test("expired, missing, mismatched and unknown evidence cannot give a definite fallback count", () => {
  const { registry, row, read } = example();
  assert.equal(read(now + 90000).count, "Unknown");
  registry.health.configuration_revision++;
  assert.equal(read().count, "Unknown");
  registry.health.configuration_revision--;
  Object.assign(row,{state:"unknown",code:"provider-busy"});
  assert.equal(read().count, "Unknown");
  registry.health.models = [];
  assert.equal(read().count, "Unknown");
  assert.equal(read().inspection.healthLabel, "Health unknown");
  registry.health = null;
  assert.equal(read().count, "Unknown");
});

test("routing distinguishes an empty assignment from unavailable evidence, inheritance and provider health", () => {
  const registry = modelRuntimePreviewRegistry(), task = registry.tasks[1];
  const config = registry.configuration.configuration;
  assert.equal(effectiveRouteLabel(registry, task), "No model assigned");
  assert.equal(modelRouteHealthLabel(registry, task), "Not applicable");
  assert.equal(modelRouteRegisterContent(registry, task, {}).model, "Unassigned");
  assert.equal(modelSelectedRouteMetadata(registry, task).find(item => item.label === "Saved fallbacks").value, 0);
  assert.deepEqual(modelSavedRouteMetadata(registry, task, {}).map(item => item.label), ["Selection source", "Primary model"]);
  assert.match(routingModeHelp(registry, task, "inherit", {}), /Sample reasoning model.*system default/);
  const target = structuredClone(config);
  target.default = null;
  assert.equal(modelRestorationChanges(config, target, {})[0].value, "Remove model assignment");
  registry.routing.tasks[task].parent_task = registry.tasks[0];
  config.overrides[registry.tasks[0]] = null;
  assert.match(routingModeHelp(registry, task, "inherit", {}), /No model is assigned to Sample advisor/);
  delete registry.routing.unassigned_behavior;
  assert.equal(effectiveRouteLabel(registry, task), "Effective route unavailable");
  assert.equal(modelRouteHealthLabel(registry, task), "Route unknown");
});
