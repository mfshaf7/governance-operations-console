import type { ReactNode } from "react";

import styles from "./teras-patterns.module.css";
import type { TerasTone } from "./teras-types";
import { cx } from "./teras-utils";

export function TerasSummaryCard({
  action,
  className,
  label,
  tone = "info",
  value,
  variant = "default",
}: {
  action?: { onClick: () => void; pressed: boolean };
  className?: string;
  label: ReactNode;
  tone?: TerasTone;
  value: ReactNode;
  variant?: "default" | "dense" | "prominent";
}) {
  const cardProps = {
    className: cx(styles.terasSummaryCard, className),
    "data-teras-summary-card": "true",
    "data-tone": tone,
    "data-variant": variant,
  };
  const content = (
      <span className={styles.terasSummaryCardContent}>
        <span
          className={styles.terasSummaryCardLabel}
          data-teras-summary-label="true"
        >
          {label}
        </span>
        <strong
          className={styles.terasSummaryCardValue}
          data-teras-summary-value="true"
        >
          {value}
        </strong>
      </span>
  );
  return action ? (
    <button {...cardProps} aria-pressed={action.pressed} onClick={action.onClick} type="button">{content}</button>
  ) : <div {...cardProps}>{content}</div>;
}

export function TerasSummaryCardGrid({
  children,
  className,
  columns = "auto",
  density = "default",
}: {
  children: ReactNode;
  className?: string;
  columns?: "auto" | 5;
  density?: "compact" | "default";
}) {
  return (
    <div
      className={cx(styles.terasSummaryCardGrid, className)}
      data-columns={columns}
      data-density={density}
    >
      {children}
    </div>
  );
}
