"use client";

import {useEffect} from "react";
import {
  TerasActionButton, TerasEmptyState, TerasDialog, TerasLoadingState, TerasReadFailure,
  TerasTimeline, TerasTimelineItem, useTimelineContinuation,
} from "@/teras";
import type {RepositoryCustodyWorkflowResult} from "../../../live-runtime/repository-custody-live-types.ts";
import {useRepositoryCustodyPages} from "../../../live-runtime/use-repository-custody-pages.ts";
import {repositoryCreationHistoryEntry} from "./repository-request-view-model.ts";

type HistoryProps = {
  live: boolean;
  selectedId?: string;
  onSelect: (result: RepositoryCustodyWorkflowResult) => void;
  onRecover?: () => void;
  onClose: () => void;
};

export function RepositoryCreationHistoryDialog({live, selectedId, onRecover, onSelect, onClose}: HistoryProps) {
  // Keep this read separate from repository-specific events and Proposal checks.
  const page = useRepositoryCustodyPages({});
  const {load} = page;
  const canRead = live && !onRecover;
  useEffect(() => {
    if (canRead) void load({view: "requests"});
  }, [canRead, load]);
  const requests = page.records.filter(item => item.request.action === "provision-new")
    .sort((a, b) => b.request.requested_at.localeCompare(a.request.requested_at));
  const {timeline, fallback, resume, canScroll} = useTimelineContinuation({
    count: requests.length, cursor: page.cursor, emptyPage: !requests.length,
    load: live && !selectedId && !onRecover && page.status === "current" && !page.loadingMore && !page.continuationError
      ? page.loadMore : undefined,
  });
  const more = Boolean(page.cursor || page.continuationError);
  const loading = !page.selection.view || page.status === "loading";
  const actions = onRecover ? <TerasActionButton onClick={onRecover}>Review unconfirmed request</TerasActionButton>
    : !live ? null
    : page.continuationError ? <TerasActionButton emphasis="secondary" onClick={page.restartRequired ? page.refresh : page.loadMore}>
        {page.restartRequired ? "Refresh history" : "Retry"}
      </TerasActionButton>
    : fallback ? <TerasActionButton emphasis="secondary" onClick={resume}>Continue history</TerasActionButton>
    : null;
  return <TerasDialog open onClose={onClose} closeLabel="Close creation history" height="content" width="standard"
    contentOverflow="hidden" kicker="Repository actions" title="Creation history" actions={actions}
    description={<span aria-live="polite">{!live ? "Previous requests require a connected Console."
      : onRecover ? "Check the outcome of your last request before switching to another one."
      : page.loadingMore ? "Select a request to review it."
      : page.continuationError ? page.continuationError
      : canScroll ? "Select a request to review it. Scroll to the end for earlier requests."
      : "Select a request to see its outcome and any available next steps."}</span>}>
    {!live || onRecover ? null
      : loading ? <TerasLoadingState label="Loading creation history…" />
      : page.status === "offline" ? <TerasReadFailure label="Creation history could not be loaded"
          detail={page.denied ? "Check your sign-in and permissions before trying again." : page.error ?? undefined}
          onRetry={page.retryable ? page.refresh : undefined} />
      : page.loadingMore && !requests.length ? <TerasLoadingState label="Loading earlier requests…" />
      : requests.length ? <TerasTimeline ariaLabel="Repository creation requests" frame="contained" {...timeline}>
          {requests.map(item => {
            const entry = repositoryCreationHistoryEntry(item);
            return <TerasTimelineItem key={item.request.request_id} timestamp={item.request.requested_at}
              label={entry.label} detail={entry.detail} status={entry.status} tone={entry.tone}
              selection={{label: entry.selectionLabel, selected: selectedId === item.request.request_id, onSelect: () => onSelect(item)}} />;
          })}
          {page.loadingMore ? <li><TerasLoadingState compact label="Loading earlier requests…" /></li> : null}
        </TerasTimeline>
      : <TerasEmptyState>{more ? "No creation requests in the records loaded so far." : "No repository creation requests yet."}</TerasEmptyState>}
  </TerasDialog>;
}
