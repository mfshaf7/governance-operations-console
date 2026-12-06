"use client";

import { Bot } from "lucide-react";
import { useState } from "react";

import {
  AgentRuntimePresenceDialog,
  AgentRuntimeStatusDialog,
  deriveAgentProviderReadinessState,
  agentRuntimeStateLabel,
  type AgentRuntimeActivityState,
  type AgentProviderStatus,
  type RecentAiActivity,
  useActiveAgentRuntimes,
} from "../../agent-console";
import {
  consoleStatusCardClass,
  consoleToneClass,
  type ConsoleTone,
} from "../console-shell-status";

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
  const [runtimeStatusOpen, setRuntimeStatusOpen] = useState(false);
  const [selectedRuntimeId, setSelectedRuntimeId] = useState<string | null>(
    null,
  );
  const activeRuntimes = useActiveAgentRuntimes();
  const selectedRuntime =
    activeRuntimes.find(
      (runtime) => runtime.runtimeId === selectedRuntimeId,
    ) ?? null;
  const providerState = deriveAgentProviderReadinessState(providerStatus);
  const providerOnline = providerState === "online";
  const runtimeHasFailure = activeRuntimes.some(
    (runtime) => runtime.state === "failed",
  );
  const runtimeIsWaiting = activeRuntimes.some(
    (runtime) => runtime.state === "waiting",
  );
  const runtimeTone: ConsoleTone = !providerStatus
    ? "info"
    : providerState === "offline" || runtimeHasFailure
      ? "danger"
      : providerState === "probing" || runtimeIsWaiting
        ? "warn"
        : "ok";
  const runtimeStateLabel = providerStatus
    ? providerState === "offline"
      ? "OFFLINE"
      : providerState === "probing"
        ? providerStatus.observedAt
          ? "STALE"
          : "UNAVAILABLE"
        : runtimeHasFailure || runtimeIsWaiting
          ? "ATTENTION"
          : "OOS REACHABLE"
    : "PROBING";
  const providerLabel = providerStatus
    ? providerOnline
      ? "Governed AI Gateway"
      : providerState === "offline"
        ? "Governed path unavailable"
        : providerStatus.observedAt
          ? "Observation stale"
          : "Governed path unavailable"
    : "Resolving governed path";
  const modelLabel = providerStatus
    ? providerOnline
      ? providerStatus.model ?? "configured profile"
      : providerState === "offline"
        ? "no model"
        : providerStatus.model ?? "waiting"
    : "waiting";
  const runtimeDetail = providerStatus
    ? providerOnline
      ? "OOS reachable; model readiness is not probed"
      : providerStatus.error ??
        (providerState === "offline"
          ? "orchestration path unavailable"
          : "Fresh governed-path observation unavailable.")
    : "Checking the governed Agent Console path.";

  return (
    <>
      <aside aria-label="Agent runtime" className={styles.dock} tabIndex={0}>
        <button
          aria-label="Open Agent Runtime status"
          className={consoleStatusCardClass(
            runtimeTone,
            styles.statusCard,
          )}
          onClick={() => setRuntimeStatusOpen(true)}
          type="button"
        >
          <div className={styles.statusHeader}>
            <span className={styles.statusTitle}>
              <Bot
                className={`h-4 w-4 ${consoleToneClass[runtimeTone]}`}
              />
              AGENT RUNTIME
            </span>
            <span className={styles.statePill}>
              {runtimeStateLabel}
            </span>
          </div>
          <div className={styles.providerShell}>
            <p className={styles.providerLabel}>Governed Path</p>
            <div className={styles.providerRow}>
              <p className={styles.providerName}>{providerLabel}</p>
              <span className={styles.modelPill}>
                {modelLabel}
              </span>
            </div>
          </div>
          <p className={styles.runtimeDetail}>{runtimeDetail}</p>
          <p className={styles.openHint}>
            Open Runtime Status
          </p>
        </button>

        <RecentAiActivityPanel onOpenItem={onOpenActivityItem} relatedWorkspaceOpen={relatedWorkspaceOpen} />
      </aside>

      <AgentRuntimeStatusDialog
        activeRuntimeCount={activeRuntimes.length}
        onClose={() => setRuntimeStatusOpen(false)}
        open={runtimeStatusOpen}
        providerStatus={providerStatus}
      >
        <details>
          <summary>Open panel diagnostics</summary>
        <section
          aria-label="Open agent panels"
          className={styles.roster}
        >
          <div className={styles.rosterHeader}>
            <p>Open agent panels</p>
            <span>{activeRuntimes.length}</span>
          </div>
          <div className={styles.runtimeList}>
            {activeRuntimes.length ? (
              activeRuntimes.map((runtime) => {
                const tone = presenceTone[runtime.state];

                return (
                  <button
                    aria-label={`Inspect ${runtime.displayName}`}
                    className={styles.runtimeRow}
                    key={runtime.runtimeId}
                    onClick={() => setSelectedRuntimeId(runtime.runtimeId)}
                    type="button"
                  >
                    <span className={styles.runtimeRowHeader}>
                      <strong>{runtime.displayName}</strong>
                      <span
                        className={`${styles.runtimeRowStatus} ${consoleToneClass[tone]}`}
                      >
                        <span aria-hidden="true" className={styles.statusDot} />
                        {agentRuntimeStateLabel[runtime.state]}
                      </span>
                    </span>
                    <span className={styles.runtimeRowMeta}>
                      <span>{runtime.ownerSurface}</span>
                      <span>{runtime.model ?? runtime.provider}</span>
                    </span>
                  </button>
                );
              })
            ) : (
              <div className={styles.emptyRoster}>
                No active agent runtime heartbeat.
              </div>
            )}
          </div>
        </section>
        </details>
      </AgentRuntimeStatusDialog>
      <AgentRuntimePresenceDialog
        onClose={() => setSelectedRuntimeId(null)}
        open={Boolean(selectedRuntime)}
        runtime={selectedRuntime}
      />
    </>
  );
}
