import {previewConnectionId} from "./model-review-preview.fixture.ts";
import type { ModelRegistry } from "../../work-model/model-runtime-contract.ts";

// Read-only design data. Never selected after a configured owner fails.
export function modelRuntimePreviewRegistry(): ModelRegistry {
  const cloud = "sha256:" + "a".repeat(64), local = "sha256:" + "b".repeat(64);
  const tasks = ["sample-advisor-v1/planning", "sample-assistant-v1/response", "sample-assistant-v1/review"];
  return {
    schema_version: 1, tasks,
    routing: {
      unassigned_behavior: "block",
      configuration_revision: 1,
      configuration_digest: "sha256:" + "c".repeat(64),
      tasks: Object.fromEntries(tasks.map((task, index) => [task, { source_task: index === 1 ? task : null, parent_task: null }])),
    },
    capabilities: tasks.slice(0,2).map(task=>({capability_id:task.split('/')[0],name:task.startsWith("sample-advisor-") ? "Sample Advisor" : "Sample Assistant",purpose:'Sample bounded AI assistance',selected_profile_id:task.split('/')[0],
      profiles:[{profile_id:task.split('/')[0],name:'Standard profile',state:'active',selectable:true},{profile_id:task.split('/')[0]+'-restricted',name:task.startsWith("sample-advisor-") ? "Sample Advisor · Restricted" : "Sample Assistant · Restricted",state:'active',selectable:true},{profile_id:task.split('/')[0]+'-draft',name:'Sample draft profile',state:'suspended',selectable:false}]})),
    backends: [
      { backend_id: "sample-cloud", provider: "codex-app-server", allowed_tasks: tasks, registered: true, account_login_supported: true, availability: "not-probed" },
      { backend_id: "sample-local", provider: "ollama", allowed_tasks: tasks, registered: true, account_login_supported: false, availability: "not-probed" },
      {backend_id:previewConnectionId,provider:"claude-api",allowed_tasks:tasks,registered:false,account_login_supported:false,availability:"not-probed",experimental:true,qualification:"real-account-verification-pending",catalogue_supported:true,verification_max_tokens:4096},
    ],
    configuration: {
      revision: 1, current_revision: 1, digest: "sha256:" + "c".repeat(64), history: [{ revision: 0, digest: "sha256:" + "d".repeat(64) }],
      configuration: {
        backends: { "sample-cloud": { backend_id: "sample-cloud" }, "sample-local": { backend_id: "sample-local" } },
        models: {
          [cloud]: { backend_id: "sample-cloud", model: "Sample reasoning model", supported_efforts: ["medium", "high"], model_digest: null, runtime_version: "Sample runtime", verification_ref: cloud },
          [local]: { backend_id: "sample-local", model: "Sample local model", supported_efforts: [false, true], model_digest: null, runtime_version: "Sample runtime", verification_ref: local },
        },
        default: { primary: { model_id: cloud, effort: "high" }, fallbacks: [{ model_id: local, effort: false }], on_exhausted: "fail-closed" },
        overrides: { [tasks[1]]: null },
      },
    },
  };
}

// A retained sample is available only in the disconnected design preview.
export function previewModelRevision(revision: number) {
  const snapshot = modelRuntimePreviewRegistry().configuration;
  const retained = snapshot.history.find(item => item.revision === revision);
  if (!retained || !snapshot.configuration.default) throw new Error("This sample revision is unavailable.");
  snapshot.configuration.default.primary.effort = "medium";
  return { ...snapshot, ...retained };
}
