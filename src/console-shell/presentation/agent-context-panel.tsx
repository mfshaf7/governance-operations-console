"use client";

import { useState } from "react";
import { ScanSearch, ShieldCheck } from "lucide-react";

import { TerasContentTray, TerasDialog, TerasFactTable, TerasTechnicalDetails } from "@/teras";

import {
  evaluateAgentContextPolicy,
  type AgentContextDecision,
  type AgentInteractionMode,
} from "../../agent-console/model/agent-context-policy";
import type { AgentContextCandidate } from "../context/agent-context-candidate";
import {
  ConsoleShellPanel,
  ConsoleShellSectionTitle,
} from "../console-shell-panel";
import styles from "./agent-context-panel.module.css";

type AgentContextProjection = {
  detail: string;
  label: string;
  state: "available" | "detached" | "unavailable";
};

function contextProjection(
  decision: AgentContextDecision,
): AgentContextProjection {
  if (decision.code === "general-detached") {
    return {
      detail: "General requests do not receive console context.",
      label: "Detached",
      state: "detached",
    };
  }

  if (decision.code === "workspace-unavailable") {
    return {
      detail:
        "Workspace mode requires a governed workspace packet source.",
      label: "Unavailable",
      state: "unavailable",
    };
  }

  if (decision.code === "cgg-required") {
    return {
      detail:
        "The assistant can use this information after it passes the check on send.",
      label: "Checked on send",
      state: "available",
    };
  }

  return {
    detail: decision.reason,
    label:
      decision.code === "context-budget-exceeded"
        ? "Over budget"
        : "Unavailable",
    state: "unavailable",
  };
}

function modeLabel(mode: AgentInteractionMode) {
  return mode === "focused"
    ? "Focus"
    : mode === "workspace"
      ? "Workspace"
      : "General";
}

function sourceModeLabel(sourceMode: AgentContextCandidate["sourceMode"]) {
  return sourceMode === "source-projected"
    ? "Source projected"
    : sourceMode === "live"
      ? "Live"
      : sourceMode === "synthetic"
        ? "Synthetic"
        : "Unavailable";
}

function formatContextTimestamp(value: string | null) {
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

export function AgentContextPanel({
  candidate,
  mode,
}: {
  candidate: AgentContextCandidate | null;
  mode: AgentInteractionMode;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const decision = evaluateAgentContextPolicy({ candidate, mode });
  const projection = contextProjection(decision);
  const references = candidate?.refs ?? [];
  const sourceTitle =
    candidate?.title ??
    (mode === "workspace"
      ? "Workspace context is not connected"
      : "No console context selected");
  const sourceDetail =
    candidate?.summary ??
    (mode === "workspace"
      ? "Use Focus mode for the active page context."
      : "Switch to Focus mode to make page context available.");

  return (
    <>
      <ConsoleShellPanel className={styles.panel}>
        <div className={styles.header}>
          <ConsoleShellSectionTitle
            kicker="Agent input context"
            title="Agent Context"
          />
          <span className={styles.state} data-state={projection.state}>
            {projection.label}
          </span>
        </div>
        <p className={styles.description}>
          Inspect what context is proposed for the agent and which checks must run before model use.
        </p>

        <div className={styles.source}>
          <span className={styles.sourceLabel}>Current source</span>
          <strong title={sourceTitle}>{sourceTitle}</strong>
          <p title={sourceDetail}>{sourceDetail}</p>
        </div>

        <div className={styles.facts}>
          <div className={styles.fact}>
            <span>Mode</span>
            <strong>{modeLabel(mode)}</strong>
          </div>
          <div className={styles.fact}>
            <span>Source mode</span>
            <strong>
              {candidate
                ? sourceModeLabel(candidate.sourceMode)
                : "Unavailable"}
            </strong>
          </div>
          <div className={styles.fact}>
            <span>Scope</span>
            <strong>
              {candidate
                ? candidate.scope === "workspace"
                  ? "Workspace"
                  : "Page"
                : "None"}
            </strong>
          </div>
          <div className={styles.fact}>
            <span>Freshness</span>
            <strong>{candidate?.freshness ?? "Unavailable"}</strong>
          </div>
        </div>

        <div className={styles.requestUse}>
          <span className={styles.requestUseIcon}>
            <ShieldCheck aria-hidden="true" size={14} />
          </span>
          <div>
            <span>Request use</span>
            <p>{projection.detail}</p>
          </div>
        </div>

        <div className={styles.actions}>
          <button
            className={styles.inspectButton}
            disabled={!candidate}
            onClick={() => setDetailsOpen(true)}
            type="button"
          >
            <ScanSearch aria-hidden="true" size={13} />
            Inspect context
          </button>
        </div>
      </ConsoleShellPanel>

      <TerasDialog
        contentOverflow="auto"
        height="content"
        description="Review the information available for the next message."
        kicker="Agent Context"
        onClose={() => setDetailsOpen(false)}
        open={detailsOpen && Boolean(candidate)}
        title="Inspect context"
        width="standard"
      >
        {candidate ? (
          <>
            <TerasContentTray
              title={candidate.title}
              description={candidate.summary}
            />
            <TerasFactTable ariaLabel="Context details" items={[
              { label: "Scope", value: modeLabel(mode) },
              { label: "Next message", value: projection.label, detail: projection.detail },
              { label: "Source status", value: candidate.freshness },
              { label: "Information available", value: candidate.signals.join(" / ") || "No additional information available." },
            ]} />
            <TerasTechnicalDetails items={[
              { label: "Local policy", value: decision.policyProfile },
              { label: "Source authority", value: candidate.sourceAuthority },
              { label: "Source mode", value: sourceModeLabel(candidate.sourceMode) },
              { label: "Observed", value: formatContextTimestamp(candidate.observedAt) },
              { label: "Projected", value: formatContextTimestamp(candidate.projectedAt) },
              { label: "Context size", value: `${decision.candidateChars} characters proposed · ${decision.budgetUsedChars}/${decision.budgetLimitChars} used` },
              { label: "Input screening", value: "Secret-like input is rejected before a request." },
              { label: "Admission receipt", value: "Recorded for each admitted request." },
              { label: "Guidance scope", value: candidate.safeActions.join(" / ") || "No guidance scope declared." },
              { label: "References", value: references.join(" / ") || "No references declared." },
              { label: "Boundary", value: candidate.boundary },
            ]} />
          </>
        ) : null}
      </TerasDialog>
    </>
  );
}
