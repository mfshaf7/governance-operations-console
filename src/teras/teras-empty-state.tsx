import type { ReactNode } from "react";

import { TerasActionButton } from "./teras-action";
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
