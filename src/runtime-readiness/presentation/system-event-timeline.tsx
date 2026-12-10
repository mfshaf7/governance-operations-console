import {
  TerasEmptyState,
  TerasLoadingState,
  TerasRecordTable,
  TerasStatusPill,
  type TerasActivityLogEntry,
  type TerasRecordTableColumn,
} from "@/teras";

import { diagnosticLabels, type ComponentEventPage } from "../model/system-component-diagnostics";
import styles from "./system-health-workspace.module.css";

type EventRow = TerasActivityLogEntry & { id: string };
export function formatSystemTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" }).format(new Date(value));
}

export function componentEventRows(page: ComponentEventPage | null): TerasActivityLogEntry[] {
  return (page?.events ?? []).map(({ code, at, source }) => ({
    detail: diagnosticLabels[code],
    formattedTimestamp: formatSystemTime(at),
    marker: source === "workload" ? "Workload" : "Health",
    timestamp: at,
    tone: code.endsWith("-failed") || code === "instances-unavailable" ? "danger"
      : code === "instances-partly-ready" ? "warn"
      : code === "instances-ready" ? "ok" : "info",
  }));
}

export function SystemEventTimeline({ label, rows, loading, retained, unavailable, workloadEventsUnavailable, emptyMessage, markerLabel = "Source" }: {
  label: string;
  rows: TerasActivityLogEntry[];
  loading: boolean;
  retained: boolean;
  unavailable?: boolean;
  workloadEventsUnavailable?: boolean;
  emptyMessage: string;
  markerLabel?: string;
}) {
  const columns: TerasRecordTableColumn<EventRow>[] = [
    { key: "event", header: "Event", intent: "primary", render: (row) => row.detail },
    { key: "type", header: markerLabel, intent: "status", render: (row) => <TerasStatusPill tone={row.tone}>{row.marker}</TerasStatusPill> },
    { key: "time", header: "Recorded at", intent: "secondary", render: (row) =>
      <time dateTime={row.timestamp}>{row.formattedTimestamp}</time> },
  ];
  return (
    <div className={styles.timeline} aria-busy={loading}>
      {retained && rows.length ? <p className={styles.note}>Showing the last available events. A current read is unavailable.</p> : null}
      {workloadEventsUnavailable && !unavailable
        ? <p className={styles.note}>Workload events were unavailable at the last check.</p> : null}
      {loading ? <TerasLoadingState label="Loading events…" />
        : rows.length ? <TerasRecordTable ariaLabel={label} viewportLabel={label} columns={columns}
          density="compact" rows={rows.map((row, index) => ({ ...row, id: `${row.timestamp}-${index}` }))}
          getRowId={(row) => row.id} />
        : <TerasEmptyState>{unavailable || retained ? "Events are unavailable for this source." : emptyMessage}</TerasEmptyState>}
    </div>
  );
}
