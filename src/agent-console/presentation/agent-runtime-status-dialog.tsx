"use client";

import type { ReactNode } from "react";

import {
  TerasContentTray,
  TerasDialog,
  TerasMetadataList,
  TerasTechnicalDetails,
} from "@/teras";

import {
  agentProviderSafetyMode,
  deriveAgentProviderReadinessState,
  type AgentProviderStatus,
} from "../model/agent-provider-status";

function formatProviderTimestamp(value: string | null | undefined) {
  if (!value) {
    return "Not observed";
  }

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

export function AgentRuntimeStatusDialog({
  activeRuntimeCount,
  children,
  onClose,
  open,
  providerStatus,
}: {
  activeRuntimeCount: number;
  children?: ReactNode;
  onClose: () => void;
  open: boolean;
  providerStatus: AgentProviderStatus | null;
}) {
  const readiness = deriveAgentProviderReadinessState(providerStatus);
  const statusLabel =
    readiness === "online"
      ? "Connection available"
      : readiness === "offline"
        ? "Connection unavailable"
        : providerStatus
          ? providerStatus.observedAt
            ? "Last observation is stale"
            : "Unavailable"
          : "Checking connection";
  const statusTone =
    readiness === "online"
      ? "ok"
      : readiness === "offline"
        ? "danger"
        : providerStatus
          ? "warn"
          : "info";

  return (
    <TerasDialog
      busy={!providerStatus}
      busyLabel="Checking assistant connection…"
      contentOverflow="auto"
      height="content"
      description="Check the assistant connection and the agent panels open in this browser."
      kicker="Agent Runtime"
      onClose={onClose}
      open={open}
      width="standard"
      title="Agent Runtime Status"
    >
      <TerasContentTray
        title={statusLabel}
        description={readiness === "online"
          ? "The workflow service responded. This check covers the connection. Model responses are checked separately."
          : providerStatus?.error ?? "A current connection check is pending or unavailable."}
      />
      <TerasMetadataList wrap items={[
        { label: "Last check", tone: statusTone, value: formatProviderTimestamp(providerStatus?.checkedAt) },
        { label: "Open agent panels", value: String(activeRuntimeCount) },
      ]} />
      <TerasTechnicalDetails summary="Connection and model details" items={[
        { label: "Provider path", value: "Governed AI Gateway" },
        { label: "Configured profile", value: providerStatus?.model ?? "Not resolved" },
        { label: "Request boundary", value: providerStatus?.safetyMode === agentProviderSafetyMode
          ? "OOS session / CGG model-safe context / manual requests" : providerStatus?.safetyMode ?? "Pending" },
        { label: "Last observation", value: formatProviderTimestamp(providerStatus?.observedAt), detail: providerStatus?.freshness },
      ]} />
      {children}
    </TerasDialog>
  );
}
