"use client";

import type { ReactNode } from "react";
import { TerasDialog, TerasDialogMetadata, TerasPanel, TerasPanelHeader, TerasTechnicalDetails } from "@/teras";
import { agentProviderSafetyMode, agentServiceObservation, type AgentProviderStatus } from "../model/agent-provider-status";

function formatProviderTimestamp(value: string | null | undefined) {
  if (!value) return "Not observed";
  const timestamp = new Date(value);
  return Number.isNaN(timestamp.getTime()) ? "Unknown" : timestamp.toLocaleString();
}

export function AgentRuntimeStatusDialog({ children, onClose, open, providerStatus }: {
  children?: ReactNode;
  onClose: () => void;
  open: boolean;
  providerStatus: AgentProviderStatus | null;
}) {
  const observation = agentServiceObservation(providerStatus);

  return (
    <TerasDialog
      busy={!providerStatus}
      busyLabel="Checking assistant connection…"
      contentOverflow="auto"
      height="content"
      description="Check the assistant service and inspect the agent panels open in this browser."
      kicker="System Health"
      onClose={onClose}
      open={open}
      width="standard"
      title="Agent diagnostics"
    >
      <TerasPanel frame="padded" treatment="rail" tone={observation.tone} fit="content">
        <TerasPanelHeader kicker="Connection" title="Assistant service" description={observation.detail}
          statusLabel={observation.label} statusTone={observation.tone} />
      </TerasPanel>
      <TerasDialogMetadata ariaLabel="Assistant connection observations" items={[
        { label: "Model reply", value: "Unverified" },
        { label: "Last check", value: formatProviderTimestamp(providerStatus?.checkedAt) },
      ]} />
      <TerasTechnicalDetails items={[]}>
        <TerasDialogMetadata ariaLabel="Assistant technical details" items={[
          { label: "Provider path", value: "Governed AI Gateway" },
          { label: "Configured profile", value: providerStatus?.model ?? "Not observed" },
          { label: "Request boundary", value: providerStatus?.safetyMode === agentProviderSafetyMode
            ? "OOS session / CGG model-safe context / manual requests" : providerStatus?.safetyMode ?? "Pending" },
          { label: "Last observation", value: formatProviderTimestamp(providerStatus?.observedAt), detail: providerStatus?.freshness },
          ...(providerStatus?.error ? [{ label: "Connection detail", value: providerStatus.error }] : []),
        ]} />
      </TerasTechnicalDetails>
      {children}
    </TerasDialog>
  );
}
