"use client";

import { ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  TerasActionButton,
  TerasActionRow,
  TerasDialog,
  TerasLoadingState,
  TerasFactTable,
  TerasTechnicalDetails,
  TerasUtilityButton,
} from "@/teras";
import {
  AiActivityAccessDenied,
  aiActivityDestination,
  fetchAiActivityPage,
  selectRecentAiActivity,
  useRecentAiActivity,
  type AiActivitySnapshot,
  type RecentAiActivity,
} from "../../agent-console";
import { consoleToneClass } from "../console-shell-status";
import styles from "./agent-runtime-dock.module.css";

const stateLabels = { working: "Working", completed: "Completed", cancelled: "Cancelled", failed: "Failed", interrupted: "Unconfirmed" } as const;
const stateTones = { working: "info", completed: "ok", cancelled: "muted", failed: "danger", interrupted: "warn" } as const;

function activityTime(value: string, observedAt: string | null) {
  const minutes = Math.max(0, Math.floor((Date.parse(observedAt ?? value) - Date.parse(value)) / 60_000));
  return minutes < 1 ? "Just now" : minutes < 60 ? `${minutes}m ago` : minutes < 1440 ? `${Math.floor(minutes / 60)}h ago` : `${Math.floor(minutes / 1440)}d ago`;
}

function activitySubject(item: RecentAiActivity) {
  const deliveryId = /^delivery-(?:package:)?([1-9][0-9]*)$/.exec(item.subject)?.[1];
  return deliveryId ? `Delivery #${deliveryId}` : item.subject;
}

function displayPage(snapshot: AiActivitySnapshot) {
  const preview = selectRecentAiActivity({ ...snapshot, status: snapshot.status === "stale" ? "offline" : snapshot.status });
  return { examples: preview.examples, items: preview.examples ? preview.items : snapshot.items,
    message: preview.examples ? preview.message : snapshot.error ?? (snapshot.status === "loading" ? "Checking AI activity…" : snapshot.status === "offline" ? "AI request history is unavailable." : snapshot.items.length ? "Recorded requests · latest source observation" : "No recorded AI requests.") };
}

function ActivityRow({ item, observedAt, fullTime = false, onOpen }: {
  item: RecentAiActivity;
  observedAt: string | null;
  fullTime?: boolean;
  onOpen: () => void;
}) {
  const timestamp = new Date(item.occurredAt).toLocaleString();
  const itemLabel = activitySubject(item);

  return (
    <button
      aria-haspopup="dialog"
      aria-label={`Inspect activity: ${item.task} · ${itemLabel} · ${stateLabels[item.state]} · ${timestamp}`}
      className={styles.runtimeRow}
      data-activity-row={item.id}
      onClick={onOpen}
      type="button"
    >
      <span className={styles.runtimeRowHeader}>
        <strong>{item.task}</strong>
        <span className={styles.activityRowEnd}>
          <span className={`${styles.runtimeRowStatus} ${consoleToneClass[stateTones[item.state]]}`}>
            <span aria-hidden="true" className={styles.statusDot} />{stateLabels[item.state]}
          </span>
          <ChevronRight aria-hidden="true" size={13} />
        </span>
      </span>
      <span className={styles.runtimeRowMeta}>
        <span>{item.surface} · {itemLabel}</span>
        <time dateTime={item.occurredAt} title={timestamp}>
          {fullTime ? timestamp : activityTime(item.occurredAt, observedAt)}
        </time>
      </span>
    </button>
  );
}

type ActivityDetail = {
  item: RecentAiActivity;
  examples: boolean;
  observedAt: string | null;
};

function ActivityDetailDialog({ detail, fromHistory, open, onClose, onOpenItem }: {
  detail: ActivityDetail;
  fromHistory: boolean;
  open: boolean;
  onClose: () => void;
  onOpenItem?: (item: RecentAiActivity) => void;
}) {
  const { item, examples, observedAt } = detail;
  const destination = examples ? null : aiActivityDestination(item);
  const openRelated = destination && onOpenItem ? (
    <TerasActionButton emphasis="secondary" onClick={() => onOpenItem(item)}>
      {destination.label}
    </TerasActionButton>
  ) : undefined;

  return (
    <TerasDialog
      actions={fromHistory ? (
        <TerasActionRow fill layout="split" end={openRelated}>
          <TerasActionButton emphasis="secondary" onClick={onClose}>
            Back to history
          </TerasActionButton>
        </TerasActionRow>
      ) : openRelated}
      contentOverflow="auto"
      description={item.detail}
      height="content"
      kicker={examples ? "AI activity example" : "AI activity"}
      onClose={onClose}
      open={open}
      title={item.task}
      width="compact"
    >
      <div className={styles.activityDetail}>
        <TerasFactTable ariaLabel="AI activity" items={[
          { label: "Item", value: activitySubject(item) },
          { label: "Result", value: stateLabels[item.state], tone: stateTones[item.state] },
          { label: "Workspace", value: item.surface },
          { label: "Requested", value: new Date(item.occurredAt).toLocaleString() },
        ]} />
        {!examples ? (
          <TerasTechnicalDetails items={[
            { label: "Activity record", value: item.id },
            { label: "Source", value: "OOS request record" },
            { label: "Observed", value: observedAt ? new Date(observedAt).toLocaleString() : "Not observed" },
            { label: "Receipt", value: item.receiptRef ?? "No invocation receipt recorded for this request path" },
            { label: "Model audit", value: item.auditRef ?? "Not recorded" },
            { label: "Context evidence", value: item.contextRef ?? "Not recorded" },
            ...(item.errorCode ? [{ label: "Failure code", value: item.errorCode }] : []),
          ]} />
        ) : null}
      </div>
    </TerasDialog>
  );
}

export function RecentAiActivityPanel({ onOpenItem, relatedWorkspaceOpen }: {
  onOpenItem?: (item: RecentAiActivity) => void;
  relatedWorkspaceOpen: boolean;
}) {
  const { snapshot, refresh, denied, clearAccess } = useRecentAiActivity();
  const head = displayPage(snapshot);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [detail, setDetail] = useState<ActivityDetail | null>(null);
  const [historyPage, setHistoryPage] = useState<AiActivitySnapshot | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = useRef<AbortController | null>(null);
  const returnedFromRelated = useRef(false);
  const historyTrigger = useRef<HTMLButtonElement>(null);
  const recentList = useRef<HTMLDivElement>(null);
  const historyList = useRef<HTMLDivElement>(null);
  useEffect(() => () => active.current?.abort(), []);

  useEffect(() => {
    if (!denied) return;
    active.current?.abort();
    active.current = null;
    returnedFromRelated.current = false;
    setHistoryPage(null);
    setHistoryOpen(false);
    setPageNumber(1);
    setLoading(false);
    setError(null);
    setDetail(null);
  }, [denied]);

  const currentPage = denied ? snapshot : historyPage ?? snapshot;
  const current = displayPage(currentPage);

  function closeDetail() {
    const list = historyOpen ? historyList : recentList;
    const itemId = detail?.item.id;
    setDetail(null);
    if (!returnedFromRelated.current) return;
    returnedFromRelated.current = false;
    requestAnimationFrame(() => {
      const row = list.current?.querySelector<HTMLButtonElement>(`[data-activity-row="${CSS.escape(itemId ?? "")}"]`);
      (row ?? historyTrigger.current)?.focus();
    });
  }

  function openRelatedItem(item: RecentAiActivity) {
    if (!onOpenItem) return;
    returnedFromRelated.current = true;
    onOpenItem(item);
  }

  function stopPaging() {
    active.current?.abort();
    active.current = null;
    setLoading(false);
  }

  function openHistoryDetail(item: RecentAiActivity) {
    stopPaging();
    if (!historyPage) setHistoryPage(currentPage);
    setDetail({ item, examples: current.examples, observedAt: currentPage.observedAt });
  }

  function closeHistory() {
    stopPaging();
    setHistoryOpen(false);
    requestAnimationFrame(() => historyTrigger.current?.focus({ preventScroll: true }));
  }

  function latest() {
    stopPaging();
    setHistoryPage(null);
    setPageNumber(1);
    setError(null);
    void refresh();
  }

  async function older() {
    if (!currentPage.nextCursor || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setError(null);
    try {
      const next = await fetchAiActivityPage(currentPage.nextCursor, controller.signal);
      if (!controller.signal.aborted) {
        setHistoryPage(next);
        setPageNumber(value => value + 1);
      }
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure instanceof AiActivityAccessDenied) return clearAccess();
      setError("Earlier activity is unavailable. This page is retained; try again.");
    } finally {
      if (active.current === controller) {
        active.current = null;
        setLoading(false);
      }
    }
  }

  return (
    <>
      <section aria-label="Recent AI activity" className={styles.roster}>
        <div className={styles.rosterHeader}>
          <p>Recent AI activity</p>
          {denied ? <button className={styles.historyButton} onClick={() => void refresh()} type="button">Check access again</button> :
          <button aria-haspopup="dialog" className={styles.historyButton} onClick={() => setHistoryOpen(true)} ref={historyTrigger} type="button">
            See full history
          </button>}
        </div>
        {snapshot.status === "loading" && !head.items.length ? (
          <TerasLoadingState inline label="Loading AI activity…" />
        ) : (
          <p className={styles.activityCoverage} role={snapshot.error ? "status" : undefined}>{head.message}</p>
        )}
        <div aria-label="Recent requests" className={styles.runtimeList} ref={recentList} role="group">
          {head.items.map(item => (
            <ActivityRow
              key={item.id}
              item={item}
              observedAt={snapshot.observedAt}
              onOpen={() => setDetail({ item, examples: head.examples, observedAt: snapshot.observedAt })}
            />
          ))}
          {!denied && !head.items.length && snapshot.status !== "loading" ? (
            <p className={styles.emptyRoster}>
              {snapshot.status === "offline" ? "Restore the service connection or refresh AI activity." : "Requests appear here after you ask an assistant."}
            </p>
          ) : null}
        </div>
      </section>

      <TerasDialog
        contentOverflow="auto"
        description={current.examples ? "Preview examples for layout review. These requests were not executed and have no source receipts or linked records." : currentPage.coverage}
        height="content"
        kicker="Agent Runtime"
        onClose={closeHistory}
        open={!denied && historyOpen && !relatedWorkspaceOpen}
        title="AI Activity History"
        width="standard"
      >
        <div className={styles.activityHistoryActions}>
          <p role="status">Page {pageNumber}{currentPage.status === "stale" ? " · retained observation" : ""}</p>
          <TerasUtilityButton disabled={loading} onClick={latest}>Latest / refresh</TerasUtilityButton>
          <TerasUtilityButton busy={loading} disabled={loading || !currentPage.nextCursor} onClick={() => void older()}>
            {loading ? "Loading earlier activity" : "Earlier activity"}
          </TerasUtilityButton>
        </div>
        {error ? <p className={styles.activityDescription} role="alert">{error}</p> : null}
        {snapshot.error && historyPage ? (
          <p className={styles.activityDescription} role="alert">Source refresh is unavailable. This page retains its recorded observation.</p>
        ) : null}
        <div aria-label="AI activity history" className={styles.activityHistoryList} ref={historyList}>
          {current.items.length ? current.items.map(item => (
            <ActivityRow key={item.id} item={item} observedAt={currentPage.observedAt} fullTime onOpen={() => openHistoryDetail(item)} />
          )) : <p className={styles.emptyRoster}>{current.message}</p>}
        </div>
      </TerasDialog>

      {!denied && detail ? (
        <ActivityDetailDialog detail={detail} fromHistory={historyOpen} onClose={closeDetail} onOpenItem={onOpenItem ? openRelatedItem : undefined} open={!relatedWorkspaceOpen} />
      ) : null}
    </>
  );
}
