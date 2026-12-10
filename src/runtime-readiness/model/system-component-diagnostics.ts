export const componentDiagnosticsCatalog = {
  openproject: {
    name: "OpenProject",
    role: "Keeps delivery work items and their status.",
    workflow: "Reading and updating delivery work",
  },
  "oos-api": {
    name: "Workflow service",
    role: "Handles Console workflow requests and coordinates owner services.",
    workflow: "Loading and submitting workflows",
  },
  "wgcf-api": {
    name: "Governance service",
    role: "Evaluates readiness and applies workspace rules.",
    workflow: "Governance checks and receipt readback",
  },
  "cgg-api": {
    name: "Context gateway",
    role: "Prepares and checks information before it is sent to AI assistants.",
    workflow: "Admitting context for assistant requests",
  },
  "temporal-frontend": {
    name: "Temporal",
    role: "Tracks long-running operations so they can resume.",
    workflow: "Running and resuming durable operations",
  },
  vault: {
    name: "Vault",
    role: "Holds credentials used by the installation’s connections.",
    workflow: "Credential-dependent service connections",
  },
} as const;

export type ComponentDiagnosticsId = keyof typeof componentDiagnosticsCatalog;
export type ComponentReadiness = "available" | "degraded" | "unavailable";

export function isComponentDiagnosticsId(value: string): value is ComponentDiagnosticsId {
  return Object.hasOwn(componentDiagnosticsCatalog, value);
}

export type ComponentHealth = {
  id: ComponentDiagnosticsId;
  state: ComponentReadiness;
  ready: number;
  desired: number;
  reason: "runtime_not_found" | "runtime_scaled_down" | "runtime_partially_ready" | "runtime_not_ready" | null;
  checkedAt: string;
};

export const diagnosticLabels = {
  "instances-ready": "Expected instances are ready",
  "instances-partly-ready": "Some expected instances are ready",
  "instances-unavailable": "No expected instances are ready",
  "replicas-adjusted": "The workload adjusted its instance count",
  "instance-created": "The workload created an instance",
  "instance-removed": "The workload removed an instance",
  "instance-creation-failed": "The workload could not create an instance",
  "instance-removal-failed": "The workload could not remove an instance",
  "instance-update-failed": "The workload could not update an instance",
} as const;

export type DiagnosticCode = keyof typeof diagnosticLabels;
export type ComponentHealthPage = { mode: "current" | "review" | "unavailable"; components: ComponentHealth[] };
export type ComponentEventPage = {
  mode: ComponentHealthPage["mode"] | "retained";
  observedAt: string | null;
  nativeAvailable: boolean;
  events: { code: DiagnosticCode; at: string; source: "health" | "workload" }[];
};

type RecoveryGuidance = {
  readOnlyCheck: string;
  steps: readonly string[];
  escalation: string;
};

export const startupRecoveryGuidance: RecoveryGuidance = {
  readOnlyCheck: "Use the last recorded attempt to see which phase completed and where startup stopped.",
  steps: [
    "In Events, select Startup and recovery. Note the time, phase, and result of the latest recorded attempt.",
    "If startup is still in progress, let that attempt finish and check the latest recorded result before starting another.",
    "If the record shows a stopped attempt or missing observation, ask your administrator to check the current installation status before retrying.",
  ],
  escalation: "If startup stops again or System Health is unavailable, share the last known attempt time, phase, and result with your administrator.",
};

export const recoveryChecks: Record<ComponentDiagnosticsId, RecoveryGuidance & { related: ComponentDiagnosticsId[] }> = {
  openproject: {
    related: ["oos-api"],
    readOnlyCheck: "Check OpenProject access through its owner procedure. Determine whether work-item readback fails in OpenProject itself or only through the Console workflow service.",
    steps: [
      "Open the original work item in the OpenProject instance configured for your workspace.",
      "Compare its recorded status with the same item in Delivery. If OpenProject loads but Delivery fails, note which Console operation failed.",
    ],
    escalation: "Share the work item reference, where the error appeared, and the time with your administrator.",
  },
  "oos-api": {
    related: ["temporal-frontend", "wgcf-api", "openproject", "cgg-api"],
    readOnlyCheck: "Check the workflow service readiness and the original request or run readback before retrying. For a durable run, verify Temporal and the worker bound to that run.",
    steps: [
      "Return to the original workflow and check its request or result. A timeout can occur while the request is still running or after it has completed.",
      "For a long-running operation, open its original run in Orchestration. Check the latest recorded step and any linked result before using the workflow's recovery action.",
    ],
    escalation: "If the request outcome remains unclear, give your administrator the original request or run reference and the last visible result.",
  },
  "wgcf-api": {
    related: ["oos-api", "temporal-frontend"],
    readOnlyCheck: "Check governance service readiness and the original validation receipt. Separate governance API access from the worker that handles a durable validation run.",
    steps: [
      "Open the workflow that requested the check and look for its original result or receipt.",
      "For a check that runs in the background, inspect the original run in Orchestration. Compare the last recorded step with any completed check results.",
    ],
    escalation: "Share the affected work item and the check or receipt reference with your administrator if you cannot confirm the result.",
  },
  "cgg-api": {
    related: ["oos-api"],
    readOnlyCheck: "Check the gateway and the original context admission or projection outcome. Failure to produce a model-safe receipt and failure to reach the model are distinct.",
    steps: [
      "Open the original conversation or AI activity record. Check whether the failure was recorded while preparing context or while requesting a reply.",
      "If the record says the context could not be used, follow the reason in that record before retrying.",
    ],
    escalation: "Share the request reference and displayed error with your administrator. Keep private source and conversation content in its existing workspace.",
  },
  "temporal-frontend": {
    related: ["oos-api", "wgcf-api"],
    readOnlyCheck: "Inspect the original durable run, its active queue and the relevant worker status. A ready Temporal frontend does not prove that a worker is polling the correct queue. Check the original run before retrying.",
    steps: [
      "Open the original run in Orchestration. Check its most recent step and any recorded result.",
      "If progress has stopped, ask your administrator to verify that the worker assigned to the run is listening for jobs on the run’s queue.",
      "Use the recovery action on the original run once its state is confirmed.",
    ],
    escalation: "If progress remains stalled or the run outcome is unclear, share the run reference, last recorded step, and time with your administrator.",
  },
  vault: {
    related: [],
    readOnlyCheck: "Ask your administrator to check that Vault is unsealed and that the affected service can access the credentials it needs.",
    steps: [
      "Note which Console integration reports a credential or connection failure and when it occurred.",
      "Ask your administrator to verify Vault’s seal status and a read through the affected service’s approved connection.",
    ],
    escalation: "Share the integration name and error reference. Your administrator uses the installation’s recovery procedure and keeps recovery keys in approved storage.",
  },
};
