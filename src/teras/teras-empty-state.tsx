import type { ReactNode } from "react";

import { TerasActionButton, TerasActionRow } from "./teras-action";
import { TerasContentTray } from "./teras-content-tray";
import { TerasRecordMetaText } from "./teras-record-table";
import styles from "./teras-patterns.module.css";
import { cx } from "./teras-utils";

export function TerasEmptyState({
  children,
  className,
  fill = false,
}: {
  children: ReactNode;
  className?: string;
  fill?: boolean;
}) {
  return (
    <div
      className={cx(styles.terasEmptyState, fill && styles.terasEmptyStateFill, className)}
    >
      {children}
    </div>
  );
}

export function TerasReadNotice({ title, reason, onRetry, label = "Retry", busy, tone = "danger" }: {
  tone?: "danger" | "warn";
  title: string;
  reason: string;
  onRetry?: () => void;
  label?: string;
  busy?: boolean;
}) {
  return <TerasContentTray role={tone === "warn" ? "status" : "alert"}>
    <TerasActionRow layout="split" end={onRetry ? <TerasActionButton emphasis="secondary" size="table-compact"
      busy={busy} onClick={onRetry}>{label}</TerasActionButton> : undefined}>
      <div>
        <strong>{title}</strong>
        <TerasRecordMetaText tone={tone}>{reason}</TerasRecordMetaText>
      </div>
    </TerasActionRow>
  </TerasContentTray>;
}

export function TerasReadFailure({ label, detail, onRetry, action, children, busy = false, retryLabel = "Retry" }: {
  label: string;
  detail: ReactNode;
  onRetry?: () => void;
  action?: ReactNode;
  children?: ReactNode;
  busy?: boolean;
  retryLabel?: string;
}) {
  return (
    <TerasEmptyState fill>
      <div className={styles.terasReadFailure} role="alert">
        <strong>{label}</strong>
        <div data-read-failure-detail="true">{detail}</div>
        {action ?? (onRetry ? <TerasActionButton emphasis="secondary" busy={busy}
          onClick={onRetry}>{retryLabel}</TerasActionButton> : null)}
        {children}
      </div>
    </TerasEmptyState>
  );
}
