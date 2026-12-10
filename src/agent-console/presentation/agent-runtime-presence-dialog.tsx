"use client";

import { TerasDialog, TerasDialogMetadata, TerasPanel, TerasPanelHeader, TerasTechnicalDetails } from "@/teras";

import {
  agentRuntimeGovernanceLabel,
  type AgentRuntimePresence,
  agentRuntimeStateLabel,
} from "../model/agent-runtime-presence";

function formatRuntimeTimestamp(value: string) {
  const timestamp = new Date(value);

  if (Number.isNaN(timestamp.getTime())) {
    return "Unknown";
  }

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
    second: "2-digit",
    year: "numeric",
  }).format(timestamp);
}

function runtimeActivityLabel(runtime: AgentRuntimePresence) {
  if (runtime.state === "working") {
    return runtime.currentOperation ?? "Agent request running";
  }

  if (runtime.state === "failed") {
    return "The assistant service is offline."
  }

  if (runtime.state === "waiting") {
    return "Checking the assistant connection."
  }

  return "No active request";
}

function interactionModeLabel(value: string) {
  return value === "focused"
    ? "Focus"
    : value === "workspace"
      ? "Workspace"
      : value === "general"
        ? "General"
        : value;
}

export function AgentRuntimePresenceDialog({
  onClose,
  open,
  runtime,
}: {
  onClose: () => void;
  open: boolean;
  runtime: AgentRuntimePresence | null;
}) {
  if (!runtime) {
    return null;
  }

  const stateTone =
    runtime.state === "failed"
      ? "danger"
      : runtime.state === "waiting"
        ? "warn"
        : "ok";

  return (
    <TerasDialog
      contentOverflow="auto"
      height="content"
      description="Inspect this panel’s current activity and model observation."
      kicker="Agent panel"
      onClose={onClose}
      open={open}
      title={runtime.displayName}
      width="standard"
    >
      <TerasPanel frame="padded" treatment="rail" tone={stateTone} fit="content">
        <TerasPanelHeader
          kicker="Panel state"
          title="Current activity"
          description={runtimeActivityLabel(runtime)}
          statusLabel={agentRuntimeStateLabel[runtime.state]}
          statusTone={stateTone}
        />
      </TerasPanel>
      <TerasDialogMetadata ariaLabel="Agent panel details" items={[
        { label: "Workspace", value: runtime.ownerSurface },
        { label: "Mode", value: interactionModeLabel(runtime.interactionMode) },
        { label: "Observed model", value: runtime.model ?? "Not observed" },
        { label: "Last activity", value: formatRuntimeTimestamp(runtime.lastActivityAt) },
      ]} />
      <TerasTechnicalDetails items={[]}>
        <TerasDialogMetadata ariaLabel="Agent technical details" items={[
          { label: "Runtime ID", value: runtime.runtimeId },
          { label: "Provider", value: runtime.provider },
          { label: "Configured profile", value: runtime.modelProfileRef ?? "No governed profile",
            detail: runtime.modelProfileVersion ? `Version ${runtime.modelProfileVersion}` : "Profile version not observed." },
          { label: "Request policy", value: agentRuntimeGovernanceLabel[runtime.governancePosture] },
          { label: "Latest invocation", value: runtime.invocationRef ?? "No invocation recorded" },
          { label: "Durable run", value: runtime.operationRunRef ?? "No durable run" },
          { label: "Registration authority", value: runtime.sourceAuthority },
          { label: "Registration reference", value: runtime.sourceRef },
          { label: "Started", value: formatRuntimeTimestamp(runtime.startedAt) },
          { label: "Last heartbeat", value: formatRuntimeTimestamp(runtime.lastHeartbeatAt) },
        ]} />
      </TerasTechnicalDetails>
    </TerasDialog>
  );
}
