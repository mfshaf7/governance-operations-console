import type { ReactNode } from "react";

import styles from "./teras-patterns.module.css";
import { TerasStatusPill } from "./teras-status-pill";
import type { TerasDataAttributes, TerasTone } from "./teras-types";

export type TerasTimelineItemProps = TerasDataAttributes & {
  detail: ReactNode;
  displayTimestamp: ReactNode;
  evidence?: ReactNode;
  label: ReactNode;
  selection?: { label: string; onSelect: () => void; selected: boolean; controls?: string };
  status: ReactNode;
  timestamp?: string;
  tone: TerasTone;
};

export type TerasTimelineProps = TerasDataAttributes & {
  ariaLabel?: string;
  frame?: "contained" | "none";
  children: ReactNode;
};

export function TerasTimelineItem({
  detail,
  displayTimestamp,
  evidence,
  label,
  selection,
  status,
  timestamp,
  tone,
  ...dataAttributes
}: TerasTimelineItemProps) {
  return (
    <li
      {...dataAttributes}
      className={styles.terasTimelineItem}
      data-selectable={selection ? "true" : undefined}
      data-selected={selection?.selected}
      data-tone={tone}
    >
      <div>
        <time dateTime={timestamp}>{displayTimestamp}</time>
        <TerasStatusPill tone={tone}>{status}</TerasStatusPill>
      </div>
      <section>
        <strong>{label}</strong>
        <p>{detail}</p>
        {evidence}
      </section>
      {selection ? (
        <button
          aria-controls={selection.controls}
          aria-label={selection.label}
          aria-pressed={selection.selected}
          className={styles.terasTimelineSelection}
          onClick={selection.onSelect}
          type="button"
        />
      ) : null}
    </li>
  );
}

export function TerasTimeline({
  ariaLabel,
  frame = "none",
  children,
  ...dataAttributes
}: TerasTimelineProps) {
  return (
    <ol
      {...dataAttributes}
      aria-label={ariaLabel}
      className={styles.terasTimeline}
      data-teras-timeline="true"
      data-frame={frame}
    >
      {children}
    </ol>
  );
}
