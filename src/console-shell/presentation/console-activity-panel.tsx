"use client";

import { Download, History } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";

import { TerasLoadingIndicator, TerasLoadingState,
  TerasDialog,
  TerasMetadataList,
  TerasTechnicalDetails,
  TerasFilterBar,
} from "@/teras";
import type { GovernanceActivitySnapshot } from "@/governance-activity/governance-activity-types";

import {
  consoleActivityOutcomeLabels,
  type ConsoleActivityEvent,
  type ConsoleActivityOutcome,
} from "../activity/console-activity-model";
import {
  ConsoleShellPanel,
  ConsoleShellSectionTitle,
} from "../console-shell-panel";
import {activityPresentation} from "../activity/console-activity-view-model.ts";
import {useConsoleActivityController} from "../activity/use-console-activity-controller.ts";
import { ConsoleSurfaceTechnicalDetails } from "../console-surface-controls";
import styles from "./console-activity-panel.module.css";

const recentActivityLimit = 8;

function ActivityButton({
  busy = false,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
  return (
    <button
      {...props}
      aria-busy={busy || undefined}
      className={styles.activityButton}
      disabled={busy || disabled}
      type="button"
    >
      {busy ? <TerasLoadingIndicator /> : null}
      {children}
    </button>
  );
}

const dateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
  minute: "2-digit",
  month: "short",
  timeZone: "UTC",
});

const fullDateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
  minute: "2-digit",
  month: "short",
  second: "2-digit",
  timeZone: "UTC",
  year: "numeric",
});

export function ConsoleActivityPanel({
  snapshot,
}: {
  snapshot: GovernanceActivitySnapshot;
}) {
  const {
    dialogOpen,outcome,setOutcome,query,setQuery,source,setSource,includeRoutine,setIncludeRoutine,
    recentEvents,visibleHead,hiddenRoutineCount,selectedEvent,filteredEvents,dialogSelectedEvent,
    sourceOptions,outcomeOptions,setRecentEventId,setHistoryEventId,openFullActivity,closeHistory,currentPage,
    pageNumber,loading,error,loadOlder,latest,exportActivity,
  }=useConsoleActivityController(snapshot);

  return (
    <>
      <ConsoleShellPanel className="lg:col-span-3">
        <div className={styles.header}>
          <ConsoleShellSectionTitle
            kicker="Governance Activity"
            title="Material system events"
          />
          <ActivityButton onClick={openFullActivity}>
            <History aria-hidden="true" size={14} />
            View all activity
          </ActivityButton>
        </div>
        <p className={styles.description}>{activityDescription(snapshot)}</p>

        <div className={styles.layout}>
          <section
            aria-label="Recent governance activity"
            className={styles.recentSurface}
          >
            <div className={styles.surfaceHeader}>
              <div className={styles.surfaceIdentity}>
                <span>Recent activity</span>
                {hiddenRoutineCount > 0 ? <span className={styles.filterNote}>{hiddenRoutineCount} routine reads hidden</span> : null}
              </div>
              <div className={styles.surfaceActions}>
                <span className={styles.surfaceCount}>
                  {Math.min(recentEvents.length, recentActivityLimit)} of{" "}
                  {visibleHead.length}
                </span>
                <ActivityButton aria-pressed={includeRoutine} onClick={() => setIncludeRoutine(!includeRoutine)}>
                  {includeRoutine ? "Show operator activity" : "Show all events"}
                </ActivityButton>
              </div>
            </div>
            {snapshot.status !== "offline" && snapshot.observedAt === new Date(0).toISOString() ? <TerasLoadingState label="Loading governance activity…" /> : <ActivityList
              emptyLabel="No operator activity in this loaded page. Show all events or open history to inspect older pages."
              events={recentEvents}
              onSelect={setRecentEventId}
              selectedEventId={selectedEvent?.eventId ?? null}
            />}
          </section>

          <ActivityDetail event={selectedEvent} />
        </div>
      </ConsoleShellPanel>

      <TerasDialog
        contentOverflow="hidden"
        description="OOS workflow activity and WGCF governance history. This window does not claim to include every Console action."
        height="fill"
        kicker="Governance Activity"
        onClose={closeHistory}
        open={dialogOpen}
        title="Activity History"
        width="wide"
      >
        <div className={styles.dialogLayout}>
          <div>
            <p className={styles.description} role="status">
              Loaded history page {pageNumber + 1}. Search and filters apply to this page only. Outcomes describe individual events, not overall project completion.
              {currentPage.truncated ? " Source history is partial; this is not the complete audit history." : " No additional truncation reported for this page."}
              {!includeRoutine ? " Routine evidence reads are hidden; choose All events to inspect them." : " Routine reads are included."}
            </p>
            <TerasTechnicalDetails summary="Source coverage and limits"
              items={currentPage.sources.map(source => ({ label: source.label,
                value: `${source.state}; ${source.truncated ? "additional records exist outside this source window" : "no source truncation reported"}. Responsible component: ${source.authority}. Source: ${source.sourceId}.`,
              }))} />
            {error ? <p role="alert" className={styles.description}>{error}</p> : null}
          </div>
          <TerasFilterBar
            action={
              <ActivityButton onClick={exportActivity}>
                <Download aria-hidden="true" size={13} />
                <span>Export JSON</span>
              </ActivityButton>
            }
            filters={[
              { label: "Events", onValueChange: value => setIncludeRoutine(value === "all"), options: [{label: "Operator activity", value: "operator"}, {label: "All events", value: "all"}], value: includeRoutine ? "all" : "operator" },
              {
                label: "Source",
                onValueChange: setSource,
                options: sourceOptions,
                value: source,
              },
              {
                label: "Outcome",
                onValueChange: value => setOutcome(value as ConsoleActivityOutcome | "all"),
                options: outcomeOptions,
                value: outcome,
              },
            ]}
            search={{
              ariaLabel: "Search governance activity",
              onValueChange: setQuery,
              placeholder: "Search activity",
              value: query,
            }}
          />

          <div className={styles.dialogContent}>
            <section
              aria-label="Governance activity history"
              className={styles.historySurface}
            >
              <div className={styles.surfaceHeader}>
                <span>Activity history</span>
                <div className={styles.surfaceActions}>
                  <span className={styles.surfaceCount}>
                    {filteredEvents.length}{" "}
                    {filteredEvents.length === 1 ? "event" : "events"}
                  </span>
                  <div aria-label="Activity history pages" className={styles.historyNavigation} role="group">
                    <ActivityButton disabled={loading || pageNumber === 0} onClick={latest}>Back to latest</ActivityButton>
                    <ActivityButton busy={loading} disabled={!currentPage.continuations?.length} onClick={() => void loadOlder()}>{loading ? "Loading older events" : "Older events"}</ActivityButton>
                  </div>
                </div>
              </div>
              <ActivityList
                emptyLabel="No activity matches the current filters."
                events={filteredEvents}
                onSelect={setHistoryEventId}
                selectedEventId={dialogSelectedEvent?.eventId ?? null}
              />
            </section>

            <ActivityDetail event={dialogSelectedEvent} inHistory />
          </div>
        </div>
      </TerasDialog>
    </>
  );
}

function ActivityList({
  emptyLabel = "No material activity has been recorded.",
  events,
  onSelect,
  selectedEventId,
}: {
  emptyLabel?: string;
  events: readonly ConsoleActivityEvent[];
  onSelect: (eventId: string) => void;
  selectedEventId: string | null;
}) {
  if (events.length === 0) {
    return <p className={styles.emptyState}>{emptyLabel}</p>;
  }

  return (
    <div className={styles.activityList}>
      {events.map((event) => (
        <button
          aria-pressed={event.eventId === selectedEventId}
          className={styles.activityRow}
          data-selected={event.eventId === selectedEventId}
          key={event.eventId}
          onClick={() => onSelect(event.eventId)}
          type="button"
        >
          <span className={styles.rowMeta}>
            <time
              dateTime={event.occurredAt}
              title={fullDateTimeFormatter.format(new Date(event.occurredAt))}
            >
              {dateTimeFormatter.format(new Date(event.occurredAt))}
            </time>
            <span title={event.source.label}>{event.source.label}</span>
          </span>
          <span className={styles.rowContent}>
            <strong>{activityPresentation(event).title}</strong>
            <span>{activityPresentation(event).summary}</span>
          </span>
          <OutcomePill outcome={event.outcome} />
        </button>
      ))}
    </div>
  );
}

function ActivityDetail({
  event,
  inHistory = false,
}: {
  event: ConsoleActivityEvent | null;
  inHistory?: boolean;
}) {
  if (!event) {
    return (
      <aside className={styles.detailSurface}>
        <p className={styles.emptyState}>
          Select an activity event to inspect its source facts.
        </p>
      </aside>
    );
  }

  const display = activityPresentation(event);
  const facts = [
    { label: "Occurred", value: `${fullDateTimeFormatter.format(new Date(event.occurredAt))} UTC` },
    { label: "Category", value: display.category },
    { label: "Actor", value: event.actor.ref },
    { label: "Evidence origin", value: event.durability === "source-projected" ? "Source projection (source-projected)" : humanize(event.durability) },
  ];
  const EvidenceDetails = inHistory ? TerasTechnicalDetails : ConsoleSurfaceTechnicalDetails;
  const references = [
    { label: "Original subject", value: event.subject.ref },
    { label: "Original action", value: event.action.label },
    { label: "Projected category", value: event.category },
    { label: "Original summary", value: event.summary },
    { label: "Source record", value: event.source.ref },
    event.receiptRef
      ? { label: "Receipt", value: event.receiptRef }
      : null,
    event.correlationId
      ? { label: "Correlation", value: event.correlationId }
      : null,
    event.causationId
      ? { label: "Causation", value: event.causationId }
      : null,
    ...event.evidenceRefs.map((value, index) => ({
      label: `Evidence ${index + 1}`,
      value,
    })),
  ].filter((reference): reference is { label: string; value: string } =>
    Boolean(reference),
  );

  return (
    <aside className={styles.detailSurface}>
      <div className={styles.detailHeader}>
        <div>
          <span className={styles.detailKicker}>Selected event</span>
          <h3>{display.action}</h3>
        </div>
        <OutcomePill outcome={event.outcome} />
      </div>

      <div className={styles.subjectBlock}>
        <span>Subject</span>
        <strong>{display.subject}</strong>
      </div>

      <p className={styles.eventSummary}>{display.summary}</p>

      {inHistory ? (
        <>
          <TerasMetadataList topOffset="compact" wrap items={facts} />
          <TerasMetadataList columns={1} topOffset="compact" wrap items={[
            { label: "Source authority", value: event.source.authority },
          ]} />
        </>
      ) : (
        <>
          <dl className={styles.detailFacts}>
            {facts.map(fact => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
          <div className={styles.sourceBlock}>
            <span>Source authority</span>
            <strong>{event.source.authority}</strong>
          </div>
        </>
      )}

      {event.nextActions && event.nextActions.length > 0 ? (
        <div className={styles.sourceBlock}>
          <span>Next action</span>
          <strong>{humanize(event.nextActions[0].action)}</strong>
          <p>{event.nextActions[0].ownerRef}</p>
        </div>
      ) : null}

      {references.length > 0 ? (
        <EvidenceDetails summary="Technical evidence and original record" items={references} />
      ) : null}
    </aside>
  );
}

function OutcomePill({ outcome }: { outcome: ConsoleActivityOutcome }) {
  return (
    <span className={styles.outcomePill} data-outcome={outcome} title="Outcome of this event; this does not establish overall workflow or project completion.">
      {consoleActivityOutcomeLabels[outcome]}
    </span>
  );
}

function humanize(value: string) {
  return value.replaceAll("-", " ");
}

function activityDescription(snapshot: GovernanceActivitySnapshot) {
  if (snapshot.status !== "offline" && snapshot.observedAt === new Date(0).toISOString()) return "Loading activity from workflow and governance services.";
  if (snapshot.mode === "disconnected-preview") {
    return "Disconnected preview of commands, receipts, state changes, blockers, and runtime changes.";
  }
  if (snapshot.status === "offline") {
    return "Activity could not be refreshed. Any events shown are from the last successful check.";
  }
  if (snapshot.status === "partial") {
    const unavailable = snapshot.sources
      .filter((source) => source.state !== "current")
      .map((source) => source.label);
    if (unavailable.length) return `Activity is incomplete. Check ${[...new Set(unavailable)].join(", ")}.`;
    if (snapshot.continuations?.length) return "Showing the latest events. Open View all activity for older events.";
    return "Showing a limited history. Open View all activity to check source coverage.";
  }
  return "Live commands, receipts, state changes, blockers, and runtime changes from their source systems.";
}
