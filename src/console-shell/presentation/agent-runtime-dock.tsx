"use client";

import { Activity } from "lucide-react";
import { useState } from "react";

import {
  AgentRuntimePresenceDialog,
  AgentRuntimeStatusDialog,
  agentRuntimeStateLabel,
  type AgentRuntimeActivityState,
  type AgentRuntimePresence,
  type AgentProviderStatus,
  type RecentAiActivity,
  useActiveAgentRuntimes,
} from "../../agent-console";
import {
  consoleStatusCardClass,
  consoleToneClass,
  type ConsoleTone,
} from "../console-shell-status";

import {
  TerasActionButton, TerasContentTray, TerasEmptyState, TerasRecordCellText,
  TerasRecordTable, TerasStatusPill, type TerasRecordTableColumn,
} from "@/teras";
import { SystemHealthWorkspace } from "../../runtime-readiness/presentation/system-health-workspace";
import { summarizeSystemHealth } from "../../runtime-readiness/model/system-health-summary";
import type { ComponentHealthPage } from "../../runtime-readiness/model/system-component-diagnostics";
import { projectionUnavailable, useDiagnosticRead, useSystemStatus } from "../../runtime-readiness/state/use-system-status";
import styles from "./agent-runtime-dock.module.css";
import { RecentAiActivityPanel } from "./recent-ai-activity-panel";

const presenceTone: Record<AgentRuntimeActivityState, ConsoleTone> = {
  failed: "danger",
  idle: "ok",
  waiting: "warn",
  working: "ok",
};

export function AgentRuntimeDock({
  providerStatus,
  onOpenActivityItem,
  relatedWorkspaceOpen,
}: {
  onOpenActivityItem?: (item: RecentAiActivity) => void;
  relatedWorkspaceOpen: boolean;
  providerStatus: AgentProviderStatus | null;
}) {
  const [systemHealthOpen, setSystemHealthOpen] = useState(false);
  const [runtimeStatusOpen, setRuntimeStatusOpen] = useState(false);
  const { status, connectionLost } = useSystemStatus(false);
  const [readinessRetry, setReadinessRetry] = useState(0);
  const readiness = useDiagnosticRead<ComponentHealthPage>("/api/system-status/components", true, 15_000, projectionUnavailable, readinessRetry);
  const componentPage = readiness?.value ?? null;
  const componentsLost = readiness?.connectionLost ?? false;
  const health = summarizeSystemHealth(status, connectionLost, componentPage, componentsLost, providerStatus);
  const [selectedRuntimeId, setSelectedRuntimeId] = useState<string | null>(
    null,
  );
  const activeRuntimes = useActiveAgentRuntimes();
  const panelColumns: TerasRecordTableColumn<AgentRuntimePresence>[] = [
    { key: "panel", header: "Agent panel", intent: "primary",
      render: runtime => <TerasRecordCellText title={runtime.displayName} description={runtime.ownerSurface} /> },
    { key: "status", header: "Status", intent: "status",
      render: runtime => <TerasStatusPill size="compact" tone={presenceTone[runtime.state]}>
        {agentRuntimeStateLabel[runtime.state]}
      </TerasStatusPill> },
    { key: "inspect", header: "Action", intent: "action",
      render: runtime => <TerasActionButton size="table-compact" emphasis="secondary"
        aria-label={`Inspect ${runtime.displayName}`}
        onClick={() => setSelectedRuntimeId(runtime.runtimeId)}>Inspect</TerasActionButton> },
  ];
  const selectedRuntime =
    activeRuntimes.find(
      (runtime) => runtime.runtimeId === selectedRuntimeId,
    ) ?? null;

  return (
    <>
      <aside aria-label="System status and AI activity" className={styles.dock} tabIndex={0}>
        <button
          aria-label="Open System Health"
          className={consoleStatusCardClass(
            health.tone,
            styles.statusCard,
          )}
          onClick={() => setSystemHealthOpen(true)}
          type="button"
        >
          <div className={styles.statusHeader}>
            <span className={styles.statusTitle}>
              <Activity
                className={`h-4 w-4 ${consoleToneClass[health.tone]}`}
              />
              SYSTEM STATUS
            </span>
            <span className={styles.statePill}>
              {health.label}
            </span>
          </div>
          <div className={styles.providerShell}>
            <p className={styles.providerLabel}>Health summary</p>
            <div className={styles.providerRow}>
              <p className={styles.providerName} title={health.title}>{health.title}</p>
              <span className={styles.modelPill}>
                {health.attention === "startup" ? "Startup" : health.attention === "assistant" ? "AI connection" : "Services"}
              </span>
            </div>
          </div>
          <p className={styles.runtimeDetail}>{health.detail}</p>
          <p className={styles.openHint}>
            Open System Health
          </p>
        </button>

        <RecentAiActivityPanel onOpenItem={onOpenActivityItem} relatedWorkspaceOpen={relatedWorkspaceOpen} />
      </aside>

      {systemHealthOpen ? <SystemHealthWorkspace
        status={status} statusLost={connectionLost} providerStatus={providerStatus}
        summary={health} componentPage={componentPage} componentsLost={componentsLost}
        onRetryReadiness={() => setReadinessRetry(previous => previous + 1)}
        onClose={() => setSystemHealthOpen(false)} onOpenAgent={() => setRuntimeStatusOpen(true)}
      /> : null}
      <AgentRuntimeStatusDialog
        onClose={() => setRuntimeStatusOpen(false)}
        open={runtimeStatusOpen}
        providerStatus={providerStatus}
      >
        <TerasContentTray
          title="Open agent panels"
          description="Select Inspect to see a panel’s activity and model."
          actions={<TerasStatusPill size="compact" tone="muted">{activeRuntimes.length}</TerasStatusPill>}
          actionsLayout="inline"
        />
        {activeRuntimes.length ? (
          <TerasRecordTable
            ariaLabel="Open agent panels"
            columns={panelColumns}
            density="compact"
            getRowId={runtime => runtime.runtimeId}
            rows={activeRuntimes}
          />
        ) : <TerasEmptyState>No agent panels are open in this browser.</TerasEmptyState>}
      </AgentRuntimeStatusDialog>
      <AgentRuntimePresenceDialog
        onClose={() => setSelectedRuntimeId(null)}
        open={Boolean(selectedRuntime)}
        runtime={selectedRuntime}
      />
    </>
  );
}
