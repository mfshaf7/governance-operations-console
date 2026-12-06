import type { ReactNode } from "react";

import { TerasPanel } from "./teras-panel";
import type { TerasTone } from "./teras-types";
import styles from "./teras-compact-summary-panel.module.css";

type SummaryAction = {
  label: ReactNode;
  onClick: () => void;
  disabled?: boolean;
};

export function TerasCompactSummaryPanel({
  header,
  kicker,
  title,
  facts,
  summaryAction,
  primaryAction,
  secondaryAction,
  tone,
  children,
}: {
  header: ReactNode;
  kicker: ReactNode;
  title: ReactNode;
  facts: readonly { label: string; value: ReactNode }[];
  summaryAction: SummaryAction;
  primaryAction: SummaryAction;
  secondaryAction: SummaryAction;
  tone: TerasTone;
  children?: ReactNode;
}) {
  return (
    <TerasPanel className={styles.panel} frame="padded" treatment="rail" tone={tone}>
      {header}
      <div className={styles.layout}>
        <div className={styles.summaryCard}>
          <div className={styles.identity}>
            <span>{kicker}</span>
            <strong>{title}</strong>
            <dl className={styles.facts}>
              {facts.map(fact => (
                <div key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <button
            className={styles.summaryAction}
            type="button"
            disabled={summaryAction.disabled}
            onClick={summaryAction.onClick}
          >
            {summaryAction.label}
          </button>
        </div>
        <div className={styles.actions}>
          <button type="button" disabled={secondaryAction.disabled} onClick={secondaryAction.onClick}>
            <span>{secondaryAction.label}</span>
          </button>
          <button
            className={styles.primaryAction}
            type="button"
            disabled={primaryAction.disabled}
            onClick={primaryAction.onClick}
          >
            <span>{primaryAction.label}</span>
          </button>
        </div>
      </div>
      {children}
    </TerasPanel>
  );
}
