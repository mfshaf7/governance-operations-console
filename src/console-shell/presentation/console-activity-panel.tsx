"use client";

import { Download, History } from "lucide-react";
import { useId, type ReactNode } from "react";

import type { GovernanceActivitySnapshot } from "@/governance-activity/governance-activity-types";
import {
  TerasActionButton, TerasActionRow, TerasContentFrame, TerasContentRegion, TerasContentTray,
  TerasDialog, TerasEmptyState, TerasFieldGrid, TerasTextField, TerasFactTable, TerasFilterBar, TerasLoadingIndicator, TerasLoadingState,
  TerasPanel, TerasPanelHeader, TerasReadFailure, TerasReadoutField, TerasRecordMetaText, TerasStatusPill,
  formatTimelineTimestamp, TerasTechnicalDetails, TerasTimeline, TerasTimelineItem, TerasTrayStack, useTimelineContinuation,
  TerasZone, TerasZoneLayout, type TerasTone,
} from "@/teras";

import {
  consoleActivityOutcomeLabels, type ConsoleActivityEvent, type ConsoleActivityOutcome,
} from "../activity/console-activity-model";
import { useActivityEvidence } from "../activity/use-activity-evidence.ts";
import { timeOptions } from "../activity/activity-history-page.ts";
import { activityPresentation } from "../activity/console-activity-view-model.ts";
import { useConsoleActivityController } from "../activity/use-console-activity-controller.ts";
import { ConsoleShellPanel, ConsoleShellSectionTitle } from "../console-shell-panel";
import styles from "./console-activity-panel.module.css";

const tones: Record<ConsoleActivityOutcome, TerasTone> = {
  blocked: "danger", failed: "danger", informational: "muted", stale: "stale",
  started: "info", succeeded: "ok", waiting: "warn",
};

type ActivityView = GovernanceActivitySnapshot & {
  retry?: () => void;
  accessDenied?: boolean;
  denyAccess?: () => void;
  retrying?: boolean;
};

function sourceNote(page: GovernanceActivitySnapshot, { history = false } = {}) {
  if (page.mode === "disconnected-preview") return "Preview data";
  if (page.status === "offline") return "";
  const unavailable = page.sources.filter(source => source.state !== "current");
  if (history && unavailable.length) {
    const affected = unavailable.slice(0, 2).map(source => {
      const label = source.label.replace(/^OOS workflow activity$/i, "Workflow activity")
        .replace(/^WGCF (?:governance )?/i, "Governance ");
      return label + (source.state === "stale" ? " out of date" : " unavailable");
    });
    if (unavailable.length > 2) affected.push("+" + (unavailable.length - 2) + " more affected");
    return affected.join(" · ");
  }
  if (unavailable.length) return "Incomplete activity · " + unavailable.length + (unavailable.length === 1 ? " source affected" : " sources affected");
  if (page.truncated || page.status === "partial" || page.sources.some(source => source.truncated)) return "Showing a limited history";
  if (page.nextCursor && !history) return "More history available";
  return "";
}

function sentenceCase(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function counts(shown: number, total = shown) {
  return (shown === total ? String(shown) : shown + " of " + total) + (total === 1 ? " event" : " events");
}

export function ConsoleActivityPanel({ snapshot }: { snapshot: ActivityView }) {
  const {
    dialogOpen, outcome, setOutcome, query, setQuery, source, setSource, includeRoutine, setIncludeRoutine,
    recentEvents, visibleHead, selectedEvent, filteredEvents, dialogSelectedEvent,
    sourceOptions, outcomeOptions, setRecentEventId, setHistoryEventId, openFullActivity, closeHistory,
    currentPage, loading, error, loadMore, retryHistory, exportActivity, hasPage, continuation, dropped,
    period, changePeriod, from, setFrom, to, setTo, invalid,
  } = useConsoleActivityController(snapshot);
  // An explicit retry can replace its own button. Keep focus in the affected view.
  const recentId = useId();
  const historyId = useId();
  function retry(older = false) {
    document.getElementById(dialogOpen ? historyId : recentId)?.focus({ preventScroll: true });
    if (older) void retryHistory();
    else snapshot.retry?.();
  }

  const pending = snapshot.status !== "offline" && snapshot.observedAt === new Date(0).toISOString();
  const offline = snapshot.status === "offline";
  const failed = offline && !snapshot.events.length;
  const readState = pending ? <TerasLoadingState fill label="Loading governance activity…" /> : failed ? (
    <TerasReadFailure label={snapshot.accessDenied ? "Activity access denied" : "Activity could not be refreshed"}
      detail={snapshot.accessDenied ? "Check your access to governance activity, then try again." : "Workflow and governance events are unavailable."}
      retryLabel={snapshot.accessDenied ? "Check access again" : "Retry"} onRetry={() => retry()} busy={snapshot.retrying} />
  ) : null;
  const stale = offline && !failed ? <ReadNotice
    title="Activity could not be refreshed" reason="Showing the last successful check."
    onRetry={() => retry()} busy={snapshot.retrying} /> : null;
  const historyState = snapshot.accessDenied ? readState : null;
  const timelineState = invalid ? <TerasEmptyState fill>{invalid}</TerasEmptyState> :
    hasPage ? null : error ? <TerasReadFailure label="Activity history unavailable"
      detail="Try loading these events again." onRetry={() => retry(true)} busy={loading} /> :
      <TerasLoadingState fill label="Searching activity…" />;
  const pageCount = dropped ? "Matches " + (dropped + 1) + "–" + (dropped + filteredEvents.length) :
    counts(filteredEvents.length);
  const historyNote = sourceNote(currentPage, { history: true });

  return (
    <>
      <ConsoleShellPanel className="lg:col-span-3">
        <TerasTrayStack spacing="normal">
          <TerasActionRow layout="split" end={
            <TerasActionButton emphasis="secondary" aria-haspopup="dialog" onClick={openFullActivity}>
              <History aria-hidden="true" size={15} /> View all activity
            </TerasActionButton>
          }>
            <ConsoleShellSectionTitle kicker="Governance Activity" title="Workflow and governance events" />
          </TerasActionRow>
          {stale}
          <div id={recentId} tabIndex={-1} className={styles.recent} role="region" aria-label="Recent governance activity">
            {readState ?? <ActivityBrowser
              deferred={snapshot.evidenceDeferred} onDenied={snapshot.denyAccess}
              events={recentEvents} selected={selectedEvent} onSelect={setRecentEventId}
              count={counts(recentEvents.length, visibleHead.length)} note={sourceNote(snapshot)}
              empty="No recent activity to show."
            />}
          </div>
        </TerasTrayStack>
      </ConsoleShellPanel>

      <TerasDialog contentOverflow="hidden" height="fill" kicker="Governance Activity"
        title="Activity History" width="wide" onClose={closeHistory} open={dialogOpen}
        description="Search recorded events by time, source or outcome. Export JSON includes the events shown.">
        <TerasContentRegion fill id={historyId} tabIndex={-1} role="region" aria-label="History results">
          {historyState ?? <TerasContentFrame variant="standard" fill gap="none">
            <TerasFilterBar style={{ marginBlockStart: 0 }}
              action={<TerasActionButton emphasis="secondary" onClick={exportActivity} disabled={!filteredEvents.length || loading}>
                <Download aria-hidden="true" size={14} /> Export JSON
              </TerasActionButton>}
              filters={[
                { label: "Time range", onValueChange: changePeriod, options: timeOptions, value: period },
                { label: "Source", onValueChange: setSource, options: sourceOptions, value: source },
                { label: "Outcome", onValueChange: value => setOutcome(value as ConsoleActivityOutcome | "all"),
                  options: outcomeOptions, value: outcome },
              ]}
              search={{ ariaLabel: "Search governance activity", onValueChange: setQuery, placeholder: "Search activity", value: query }}
            />
            <TerasZone fit="fill" spacing="compact">
              {period === "custom" ? <TerasFieldGrid columns={2}>
                <TerasTextField type="datetime-local" label="From (UTC)" value={from} onValueChange={setFrom} />
                <TerasTextField type="datetime-local" label="Before (UTC)" value={to} onValueChange={setTo} />
              </TerasFieldGrid> : null}
              <ActivityBrowser history events={filteredEvents} selected={dialogSelectedEvent} onSelect={setHistoryEventId}
                timelineState={timelineState}
                timelineNotice={hasPage && error ? <ReadNotice title="More events could not be loaded" reason="The current results are still shown."
                  onRetry={() => retry(true)} busy={loading} /> : null}
                count={pageCount} note={historyNote}
                controls={<RecordLookupFilter checked={includeRoutine} onValueChange={setIncludeRoutine} />}
                offset={dropped} cursor={currentPage.nextCursor} continuation={continuation} loadingOlder={hasPage && loading}
                loadOlder={continuation && !error && !loading ? loadMore : undefined}
                empty={continuation ? "No matches yet." :
                  currentPage.status !== "current" ? "No matches in available records." : "No events match these filters."}
              />
            </TerasZone>
          </TerasContentFrame>}
        </TerasContentRegion>
      </TerasDialog>
    </>
  );
}

function RecordLookupFilter({ checked, onValueChange }: { checked: boolean; onValueChange: (checked: boolean) => void }) {
  const hintId = useId();
  return <div className={styles.recordAccess}>
    <label>
      <input type="checkbox" checked={checked} aria-describedby={hintId}
        onChange={event => onValueChange(event.currentTarget.checked)} />
      Include record lookups
    </label>
    <span role="tooltip" id={hintId}>Show when the system checks a saved record, such as a past approval.</span>
  </div>;
}

function ReadNotice({ title, reason, onRetry, label = "Retry", busy }: {
  title: string;
  reason: string;
  onRetry?: () => void;
  label?: string;
  busy?: boolean;
}) {
  return <TerasContentTray role="alert">
    <TerasActionRow layout="split" end={<TerasActionButton emphasis="secondary" size="table-compact"
      busy={busy} onClick={onRetry}>{label}</TerasActionButton>}>
      <div>
        <strong>{title}</strong>
        <TerasRecordMetaText tone="danger">{reason}</TerasRecordMetaText>
      </div>
    </TerasActionRow>
  </TerasContentTray>;
}

function ActivityBrowser({ deferred, onDenied, history = false, events, selected, onSelect, controls, count, note, empty,
  timelineNotice, timelineState, offset, cursor, continuation, loadingOlder, loadOlder }: {
  deferred?: boolean;
  onDenied?: () => void;
  history?: boolean;
  events: readonly ConsoleActivityEvent[];
  selected: ConsoleActivityEvent | null;
  onSelect: (id: string) => void;
  controls?: ReactNode;
  timelineNotice?: ReactNode;
  timelineState?: ReactNode;
  offset?: number;
  cursor?: string | null;
  continuation?: "first" | "added" | "empty" | null;
  loadingOlder?: boolean;
  loadOlder?: () => void;
  count: string;
  note: string;
  empty: string;
}) {
  const inspectorId = useId();
  const {timeline, fallback, canScroll, resume} = useTimelineContinuation({
    cursor: continuation ? cursor : null, count: events.length, offset, load: loadOlder, emptyPage: continuation === "empty",
  });
  const keepSearching = fallback && loadOlder ? <TerasActionButton emphasis="secondary" size="table-compact"
    onClick={resume}>Continue search</TerasActionButton> : null;
  const guidance = timelineState ? "Choose which events to include." :
    note || (canScroll ? "Scroll down for older events." :
      events.length ? "Select an event to see what happened." : "");
  return (
    <TerasZoneLayout variant="main-aside">
      <TerasZone fit="fill" spacing="compact">
        {timelineNotice}
        <TerasPanel role={history ? "region" : undefined} aria-label={history ? "Governance activity history" : undefined}
          treatment="state" tone="info" frame="padded" fit="fill" layout="header-body" overflow="hidden" spacing="normal">
          <TerasPanelHeader kicker={history ? "Activity history" : "Recent activity"} title="Event timeline"
            description={loadingOlder ? <span aria-live="polite"><TerasLoadingIndicator /> Loading older events… {note}</span> :
              guidance ? <span aria-live="polite">{guidance}</span> : undefined}
            actionsLayout="inline" actions={<div className={styles.timelineHeader}>
              {!timelineState && <TerasStatusPill tone="info" wrap="nowrap"><span role="status">{count}</span></TerasStatusPill>}
              {controls}
            </div>} />
          {timelineState ?? (events.length ? <TerasContentRegion fill>
            <TerasTimeline ariaLabel={history ? "Activity history events" : "Recent events"} frame="contained"
              {...timeline}>
              {events.map(event => {
                const display = activityPresentation(event);
                const status = consoleActivityOutcomeLabels[event.outcome];
                const time = formatTimelineTimestamp(event.occurredAt, "UTC");
                return <TerasTimelineItem key={event.eventId} label={display.action}
                  detail={<><span className={styles.eventSource}>{display.source}</span>{" · "}{display.subject}</>}
                  status={status}
                  timestamp={event.occurredAt} timeZone="UTC" tone={tones[event.outcome]}
                  selection={{ controls: inspectorId, label: [display.action, display.source, display.subject, status, time].join(", "),
                    selected: selected?.eventId === event.eventId, onSelect: () => onSelect(event.eventId) }} />;
              })}
            </TerasTimeline>
            {keepSearching && <TerasActionRow spacing="compact">{keepSearching}</TerasActionRow>}
          </TerasContentRegion> : <TerasEmptyState fill>
            {keepSearching ? <TerasTrayStack spacing="normal">{empty}{keepSearching}</TerasTrayStack> : empty}
          </TerasEmptyState>)}
        </TerasPanel>
      </TerasZone>
      <TerasZone fit="fill">
        <TerasPanel id={inspectorId} role="region" aria-label="Event details" frame="padded" treatment="rail" tone="info"
          fit="fill" layout="header-body" overflow="hidden" spacing="normal">
          {selected ? <EventInspector key={selected.eventId} event={selected} deferred={deferred} onDenied={onDenied} /> : <>
            <TerasPanelHeader kicker="Inspection" title="Event details" />
            <TerasEmptyState fill>{timelineState ? "No event selected." : "Select an event to see its details."}</TerasEmptyState>
          </>}
        </TerasPanel>
      </TerasZone>
    </TerasZoneLayout>
  );
}

function EventInspector({ event, deferred, onDenied }: {
  event: ConsoleActivityEvent; deferred?: boolean; onDenied?: () => void;
}) {
  const { evidence, failed, retry, setOpen } = useActivityEvidence(event, deferred, onDenied);
  const display = activityPresentation(event);
  const references = [
    { label: "Original source", value: event.source.label },
    ...(event.source.owner !== event.source.authority ? [{ label: "Source component", value: event.source.owner }] : []),
    { label: "Event ID", value: event.eventId },
    { label: "Original subject", value: event.subject.ref },
    ...(event.subject.ref !== event.subject.label ? [{ label: "Subject label", value: event.subject.label }] : []),
    { label: "Original action", value: event.action.label },
    { label: "Action ID", value: event.action.id },
    { label: "Projected category", value: event.category },
    { label: "Original summary", value: event.summary },
    { label: "Source authority", value: event.source.authority },
    { label: "Source record", value: event.source.ref },
    { label: "Source mode", value: event.source.mode },
    { label: "Evidence origin", value: event.durability },
    { label: "Receipt", value: evidence?.receiptRef },
    { label: "Correlation", value: evidence?.correlationId },
    { label: "Causation", value: evidence?.causationId },
    ...(evidence?.evidenceRefs ?? []).map((value, index) => ({ label: "Evidence " + (index + 1), value })),
  ].filter(item => item.value);
  return <>
    <TerasPanelHeader kicker="Selected event" title={display.action}
      statusLabel={consoleActivityOutcomeLabels[event.outcome]} statusTone={tones[event.outcome]} />
    <TerasContentRegion fill scroll gap="normal">
      <TerasTrayStack spacing="normal">
        <TerasFactTable ariaLabel="Governance event" items={[
          { label: "Subject", value: display.subject },
          { label: "Occurred", value: formatTimelineTimestamp(event.occurredAt, "UTC") },
          { label: "Source", value: display.source },
          { label: "Category", value: sentenceCase(display.category) },
          { label: "Actor", value: event.actor.ref },
          ...(event.nextActions ?? []).map(({ action, ownerRef, reviewAt }, i, all) => ({
            label: all.length === 1 ? "Next action" : "Action " + (i + 1),
            value: sentenceCase(action.replaceAll(/[-_]+/g, " ")),
            detail: [ownerRef, reviewAt].filter(Boolean).join(" · "),
          })),
        ]} />
        {display.summary ? <TerasReadoutField label="Recorded details" fit="content" value={display.summary} /> : null}
        <TerasTechnicalDetails summary="Technical evidence and original record" onToggle={setOpen} items={evidence ? references : []}>
          {failed ? <TerasReadFailure label="Evidence unavailable" detail="Try loading this record again." onRetry={retry} /> :
            !evidence ? <TerasLoadingState label="Loading evidence…" /> : null}
        </TerasTechnicalDetails>
      </TerasTrayStack>
    </TerasContentRegion>
  </>;
}
