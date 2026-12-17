import type { ComponentPropsWithRef, ReactNode } from "react";

import styles from "./teras-patterns.module.css";
import { TerasStatusPill } from "./teras-status-pill";
import type { TerasDataAttributes, TerasTone } from "./teras-types";

function timelineFormatters(timeZone?: "UTC") {
  const options = { timeZone };
  return {
    date: new Intl.DateTimeFormat("en-GB", { ...options, day: "2-digit", month: "2-digit", year: "numeric" }),
    time: new Intl.DateTimeFormat("en-GB", { ...options, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }),
  };
}

const local = timelineFormatters();
const utc = timelineFormatters("UTC");

function timelineParts(timestamp: string, timeZone?: "UTC") {
  const instant = new Date(timestamp);
  if (!Number.isFinite(instant.getTime())) return null;
  const format = timeZone === "UTC" ? utc : local;
  return { date: format.date.format(instant), time: format.time.format(instant) + (timeZone === "UTC" ? " UTC" : "") };
}

export function formatTimelineTimestamp(timestamp: string, timeZone?: "UTC") {
  const parts = timelineParts(timestamp, timeZone);
  return parts ? parts.date + " " + parts.time : "Time unavailable";
}

export type TerasTimelineItemProps = TerasDataAttributes & {
  detail: ReactNode;
  evidence?: ReactNode;
  label: ReactNode;
  status: ReactNode;
  tone: TerasTone;
} & (
  | { selection: { label: string; onSelect: () => void; selected: boolean; controls?: string };
      timestamp: string; timeZone?: "UTC"; displayTimestamp?: never }
  | { selection?: undefined; timestamp?: string; timeZone?: never; displayTimestamp: ReactNode }
);

export type TerasTimelineProps = TerasDataAttributes & Pick<ComponentPropsWithRef<"ol">, "ref" | "onScroll" | "onFocus"> & {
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
  timeZone,
  tone,
  ...dataAttributes
}: TerasTimelineItemProps) {
  const stamp = selection ? timelineParts(timestamp, timeZone) : null;
  const pill = <TerasStatusPill tone={tone}>{status}</TerasStatusPill>;
  return (
    <li
      {...dataAttributes}
      className={styles.terasTimelineItem}
      data-selectable={selection ? "true" : undefined}
      data-selected={selection?.selected}
      data-tone={tone}
    >
      <div>
        <time dateTime={selection && !stamp ? undefined : timestamp}>
          {stamp ? <>{stamp.date}<br />{stamp.time}</> : selection ? "Time unavailable" : displayTimestamp}
        </time>
        {!selection && pill}
      </div>
      <section>
        <strong>{label}</strong>
        <p>{detail}</p>
        {evidence}
      </section>
      {selection && pill}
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
