"use client";

import { useState } from "react";
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

import styles from "./teras-patterns.module.css";
import { TerasSummaryCard } from "./teras-summary-card";
import {
  TerasPanel,
  TerasPanelHeader,
} from "./teras-panel";
import { TerasStatusDetailDialog } from "./teras-status-detail-dialog";
import type { TerasTone, TerasSurfaceStatusModel } from "./teras-types";
import { cx } from "./teras-utils";

export type TerasRecordControlSummaryMetric = {
  action?: React.ComponentProps<typeof TerasSummaryCard>["action"];
  id: string;
  label: ReactNode;
  tone?: TerasTone;
  value: ReactNode;
};

export type TerasRecordControlSummaryPanelProps = {
  className?: string;
  description: ReactNode;
  kicker: string;
  metricColumns?: 3 | 5;
  metrics: TerasRecordControlSummaryMetric[];
  statusButtonAttribute?: string;
  title: ReactNode;
  surfaceStatus?: TerasSurfaceStatusModel;
} & Omit<HTMLAttributes<HTMLElement>, "children" | "title">;

function recordControlStatusSignalToneClass(tone: TerasTone) {
  switch (tone) {
    case "danger":
      return styles.toneDanger;
    case "muted":
      return styles.toneMuted;
    case "ok":
      return styles.toneOk;
    case "stale":
      return styles.toneStale;
    case "warn":
      return styles.toneWarn;
    case "info":
    default:
      return styles.toneInfo;
  }
}

function RecordControlStatusSignalButton({
  "aria-label": ariaLabel,
  className,
  current = false,
  label,
  onSelect,
  stateLabel,
  tone = "info",
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "type"> & {
  "aria-label": string;
  current?: boolean;
  label: ReactNode;
  onSelect: () => void;
  stateLabel: ReactNode;
  tone?: TerasTone;
}) {
  return (
    <button
      aria-label={ariaLabel}
      aria-pressed={current}
      className={cx(
        styles.statusSignalButton,
        recordControlStatusSignalToneClass(tone),
        className,
      )}
      data-current={current ? "true" : "false"}
      data-teras-status-signal-button="true"
      onClick={onSelect}
      type="button"
      {...props}
    >
      <span>{label}</span>
      <strong>{stateLabel}</strong>
    </button>
  );
}

export function TerasRecordControlSummaryPanel({
  className,
  description,
  kicker,
  metricColumns = 5,
  metrics,
  statusButtonAttribute,
  title,
  surfaceStatus,
  ...props
}: TerasRecordControlSummaryPanelProps) {
  const [activeStatusId, setActiveStatusId] = useState<string | null>(null);
  const activeStatus =
    surfaceStatus?.items.find((status) => status.id === activeStatusId) ??
    null;

  return (
    <>
      <TerasPanel
        {...props}
        className={cx(styles.terasRecordControlSummaryPanel, className)}
        data-teras-record-control-summary-panel="true"
        tone={surfaceStatus?.tone ?? "info"}
        treatment="rail"
      >
        <TerasPanelHeader
          actions={surfaceStatus ? (
            <div
              aria-label={surfaceStatus.ariaLabel}
              className={styles.terasRecordControlStatusPillRow}
            >
              {surfaceStatus.items.map((status) => (
                <RecordControlStatusSignalButton
                  aria-label={`Open ${status.label} status details`}
                  current={activeStatusId === status.id}
                  data-teras-surface-status-signal={status.id}
                  key={status.id}
                  label={status.signalLabel ?? status.label}
                  onSelect={() => setActiveStatusId(status.id)}
                  stateLabel={status.stateLabel}
                  tone={status.tone}
                  {...(statusButtonAttribute
                    ? { [statusButtonAttribute]: String(status.label) }
                    : {})}
                />
              ))}
            </div>
          ) : undefined}
          actionsLayout="inline"
          description={description}
          kicker={kicker}
          title={title}
        />

        <div className={styles.terasRecordControlSummaryGrid} data-columns={metricColumns}>
          {metrics.map((metric) => (
            <TerasSummaryCard
              action={metric.action}
              key={metric.id}
              label={metric.label}
              tone={metric.tone}
              value={metric.value}
              variant="prominent"
            />
          ))}
        </div>
      </TerasPanel>

      {surfaceStatus ? <TerasStatusDetailDialog
        activeStatus={activeStatus}
        model={surfaceStatus}
        onClose={() => setActiveStatusId(null)}
      /> : null}
    </>
  );
}
