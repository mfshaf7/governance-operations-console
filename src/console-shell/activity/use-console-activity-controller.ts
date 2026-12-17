"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { downloadConsoleBlob } from "../../console-integration/browser-download.ts";
import { activityOwners, type ActivityQuery, type GovernanceActivitySnapshot } from "../../governance-activity/governance-activity-types.ts";
import { consoleActivityOutcomeLabels, filterConsoleActivity, type ConsoleActivityOutcome } from "./console-activity-model.ts";
import { activityPresentation, isRoutineActivityRead } from "./console-activity-view-model.ts";
import { ActivityAccessError, activityRange, appendHistory, historyWindow, readActivityHistory } from "./activity-history-page.ts";

type ActivitySnapshot = GovernanceActivitySnapshot & {
  accessDenied?: boolean; denyAccess?: () => void;
};

export function useConsoleActivityController(snapshot: ActivitySnapshot) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [query, setQuery] = useState(""), [source, setSource] = useState("all");
  const [outcome, setOutcome] = useState<ConsoleActivityOutcome | "all">("all");
  const [period, setPeriod] = useState("all"), [from, setFrom] = useState(""), [to, setTo] = useState("");
  const [anchor, setAnchor] = useState(Date.now);
  const [recentEventId, setRecentEventId] = useState<string | null>(null);
  const [historyEventId, setHistoryEventId] = useState<string | null>(null);
  const [includeRoutine, setIncludeRoutine] = useState(false);
  const [loaded, setLoaded] = useState<{ key: string; page: GovernanceActivitySnapshot; dropped: number; continuation: "first" | "added" | "empty" } | null>(null);
  const [loading, setLoading] = useState(false), [error, setError] = useState(false);
  const active = useRef<AbortController | null>(null);
  const live = snapshot.mode === "live";
  const visibleHead = snapshot.events.filter(event => !isRoutineActivityRead(event));
  const recentEvents = visibleHead.slice(0, 8);
  const selectedEvent = recentEvents.find(event => event.eventId === recentEventId) ?? recentEvents[0] ?? null;
  const range = activityRange(period, from, to, anchor);
  // Freeze the upper bound even if one stream supplies the entire first page.
  const end = live && (!range.end || Date.parse(range.end) > anchor) ? new Date(anchor).toISOString() : range.end;
  const selection: ActivityQuery = { outcome, source, query: query.trim(), includeRoutine, start: range.start, end };
  const invalid = range.error ?? (range.start && end && range.start >= end ? "Choose a start time in the past." :
    selection.query.length > 128 ? "Use 128 characters or fewer." : "");
  const key = JSON.stringify(selection);
  const current = !invalid && loaded?.key === key && !snapshot.accessDenied ? loaded : null;
  const currentPage = current?.page ?? snapshot;
  const filteredEvents = invalid || snapshot.accessDenied ? [] : live ? current?.page.events ?? [] :
    filterConsoleActivity(snapshot.events.filter(event => (includeRoutine || !isRoutineActivityRead(event)) &&
      (!range.start || Date.parse(event.occurredAt) >= Date.parse(range.start)) &&
      (!range.end || Date.parse(event.occurredAt) < Date.parse(range.end))), selection);
  const dialogSelectedEvent = filteredEvents.find(event => event.eventId === historyEventId) ?? filteredEvents[0] ?? null;
  const sourceOptions = useMemo(() => {
    const labels = new Map<string, string>();
    if (live) {
      labels.set(activityOwners.oos, "Workflow");
      labels.set(activityOwners.wgcf, "Governance");
    } else for (const event of snapshot.events) labels.set(event.source.owner, activityPresentation(event).source);
    return [{ label: "All sources", value: "all" }, ...Array.from(labels, ([value, label]) => ({ label, value }))];
  }, [snapshot.events, live]);
  const outcomeOptions = [{ label: "All outcomes", value: "all" },
    ...Object.entries(consoleActivityOutcomeLabels).map(([value, label]) => ({ value, label }))];

  function cancel() {
    active.current?.abort();
    active.current = null;
    setLoading(false);
    setError(false);
  }
  function openFullActivity() {
    setIncludeRoutine(false);
    setHistoryEventId(selectedEvent?.eventId ?? null);
    setAnchor(Date.now());
    setDialogOpen(true);
  }
  function closeHistory() {
    cancel();
    setLoaded(null);
    setDialogOpen(false);
  }
  function changePeriod(value: string) {
    setAnchor(Date.now());
    setPeriod(value);
  }
  async function read(more: boolean) {
    if (active.current || invalid || snapshot.accessDenied || !dialogOpen || !live || (more && !current?.page.nextCursor)) return;
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setError(false);
    try {
      const page = await readActivityHistory(selection, more ? current?.page.nextCursor : null,
        AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]));
      if (controller.signal.aborted) return;
      if (more && current) {
        const { added, ...merged } = appendHistory(current.page, page);
        const removed = Math.max(0, current.page.events.length + added - historyWindow);
        setLoaded({ key, page: merged, dropped: current.dropped + removed, continuation: added ? "added" : "empty" });
      } else setLoaded({ key, page, dropped: 0, continuation: "first" });
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure instanceof ActivityAccessError) {
        setLoaded(null);
        snapshot.denyAccess?.();
      } else setError(true);
    } finally {
      if (active.current === controller) {
        active.current = null;
        setLoading(false);
      }
    }
  }
  useEffect(() => {
    cancel();
    setLoaded(null);
    if (snapshot.accessDenied) {
      setRecentEventId(null);
      setHistoryEventId(null);
      setSource("all"); setQuery(""); setOutcome("all");
      setIncludeRoutine(false);
      setPeriod("all"); setFrom(""); setTo("");
      return;
    }
    if (!dialogOpen || !live || invalid) return;
    setLoading(true);
    const timer = setTimeout(() => void read(false), selection.query ? 250 : 0);
    return () => { clearTimeout(timer); active.current?.abort(); active.current = null; };
    // Polling the recent list must never replace a history window.
  }, [key, invalid, dialogOpen, snapshot.accessDenied, live]);

  function exportActivity() {
    if (loading || snapshot.accessDenied || !filteredEvents.length) return;
    const exportedAt = new Date().toISOString();
    const payload = {
      eventCount: filteredEvents.length, events: filteredEvents, exportedAt,
      filters: { outcome, source, query: selection.query, includeRoutineReads: includeRoutine,
        startInclusive: range.start ?? null, endExclusive: end ?? null, timeZone: "UTC" },
      observedAt: currentPage.observedAt, projectionMode: currentPage.mode, projectionStatus: currentPage.status,
      schemaVersion: 3, scope: "governance-activity-displayed-events", source: "governance-operations-console",
      sources: currentPage.sources, truncated: currentPage.truncated, hasOlderPages: Boolean(currentPage.nextCursor),
      newerMatchesRemoved: current?.dropped ?? 0,
    };
    downloadConsoleBlob(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }),
      "governance-activity-" + exportedAt.slice(0, 10) + ".json");
  }

  return {
    dialogOpen, outcome, setOutcome, query, setQuery, source, setSource, includeRoutine, setIncludeRoutine,
    recentEvents, visibleHead, selectedEvent,
    filteredEvents, dialogSelectedEvent, sourceOptions, outcomeOptions, setRecentEventId, setHistoryEventId,
    openFullActivity, closeHistory, currentPage, loading, error, exportActivity,
    period, changePeriod, from, setFrom, to, setTo, invalid,
    loadMore: () => read(true), retryHistory: () => read(Boolean(current)), hasPage: Boolean(current) || !live,
    continuation: current?.page.nextCursor ? current.continuation : null, dropped: current?.dropped ?? 0,
  };
}
