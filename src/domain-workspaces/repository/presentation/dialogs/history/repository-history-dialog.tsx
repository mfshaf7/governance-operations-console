"use client";

import { useEffect, useId, useState } from "react";
import { TerasDialogMetadata, TerasReadNotice, TerasReadoutField, TerasReadFailure, TerasLoadingState, TerasDialog, TerasContentRegion, TerasEmptyState,
  formatTimelineTimestamp, TerasActionButton, TerasActionRow, TerasLoadingIndicator, useTimelineContinuation,
  TerasPanel, TerasPanelHeader, TerasStatusPill, TerasTechnicalDetails,
  TerasTimeline, TerasTimelineItem, TerasTrayStack, TerasZone, TerasZoneLayout } from "@/teras";
import type { RepositoryRuntimeReceipt } from "../../../local-runtime/repository-runtime.ts";
import type { RepositoryLifecycleAudit, RepositoryLifecycleLiveSnapshot } from "../../../live-runtime/repository-lifecycle-live-types.ts";
import type { RepositoryCustodyWorkflowResult } from "../../../live-runtime/repository-custody-live-types.ts";
import type { RepositoryWorkspaceRecord } from "../../../read-model/repository-workspace-read-model.ts";
import type { RepositoryProviderObservationSnapshot } from "../../../live-runtime/use-repository-provider-observations.ts";
import { repositoryProviderObservation } from "../../../live-runtime/repository-provider-observation.ts";
import { repositoryHistoryRecordFacts, repositoryHistoryTimelineRows } from "./repository-history-view-model.ts";
import { RepositoryReference } from "../../../../operation-integrations/repository-reference.tsx";
import { repositoryRecordStatusLabel, repositoryRecordTone } from "../../shared/repository-display-model.ts";
import type {RepositoryPageControl} from "../../shared/repository-page-controls.tsx";

export function RepositoryHistoryDialog({ lifecycleAudit, onClose, onRetry, onRetryProvider, refreshing = false, receipts, repository,
  providerRead, custodyResults = [], custodySourceStatus = "current", lifecycleSnapshot, lifecycleError, liveMode = false,
  custodyRetryable = false, lifecycleFailure, historyPage, initialFocus,
}: {
  lifecycleAudit: RepositoryLifecycleAudit | null; onClose: () => void; onRetry?: () => void; onRetryProvider?: () => void; refreshing?: boolean;
  historyPage?: RepositoryPageControl;
  initialFocus?: "github";
  receipts: RepositoryRuntimeReceipt[]; repository: RepositoryWorkspaceRecord | null;
  providerRead?: RepositoryProviderObservationSnapshot;
  custodyResults?: RepositoryCustodyWorkflowResult[]; custodySourceStatus?: "loading" | "current" | "offline";
  lifecycleSnapshot?: RepositoryLifecycleLiveSnapshot; lifecycleError?: string; liveMode?: boolean;
  custodyRetryable?: boolean; lifecycleFailure?: { code: string; retryable: boolean };
}) {
  const [selectedId, selectEvent] = useState<string | null>(null);
  const eventPanelId = useId();
  const timelineId = useId();
  const githubPanelId = useId();
  useEffect(() => {
    if (initialFocus !== "github" || !repository) return;
    document.getElementById(githubPanelId)?.focus();
  }, [initialFocus, repository?.id, githubPanelId]);

  // Retained matching receipts stay visible through a failed or pending read.
  // Never show another repository's audit as this repository's history.
  const identity = repository?.providerIdentity;
  const page = liveMode && identity && historyPage?.selection?.providerRepositoryId === identity.repositoryId ? historyPage : undefined;
  const audit = lifecycleAudit && identity && lifecycleAudit.repository_identity.provider === identity.provider &&
    lifecycleAudit.repository_identity.provider_repository_id === identity.repositoryId ? lifecycleAudit : null;
  const localReceipts = liveMode ? [] : receipts;
  const rows = repositoryHistoryTimelineRows(localReceipts, audit, page?.denied ? [] : custodyResults);
  const {timeline, fallback, resume, canScroll} = useTimelineContinuation({
    cursor: page?.cursor, count: rows.length,
    load: custodySourceStatus === "current" && !page?.loadingMore && !page?.continuationError && !refreshing ? page?.loadMore : undefined,
  });
  if (!repository) return null;
  const provider = repositoryProviderObservation(repository, lifecycleSnapshot, lifecycleError, refreshing, providerRead);
  const selected = rows.find(row => row.id === selectedId);
  const lifecycleDisabled = lifecycleFailure?.code === "repository_lifecycle_runtime_not_configured";
  const missingCreation = liveMode && (custodySourceStatus === "offline" || !identity);
  const missingChanges = liveMode && (!identity || lifecycleDisabled || Boolean(lifecycleError) ||
    lifecycleSnapshot?.status === "offline" || Boolean(lifecycleAudit && !audit));
  const loading = liveMode && Boolean(identity) && (refreshing || custodySourceStatus === "loading" ||
    !missingChanges && !lifecycleSnapshot);
  const partial = missingCreation || missingChanges;
  const trackingOff = lifecycleDisabled && !missingCreation;
  const failed = !rows.length && !loading && partial && !trackingOff;
  const canRetry = (missingCreation && custodyRetryable) || (missingChanges && lifecycleFailure?.retryable);
  const retryLabel = page?.denied ? "Check access again" : "Retry";
  const missing = !identity ? "This repository has no verified GitHub identity."
    : page?.denied ? "Check your sign-in or permissions to read creation and linking records."
    : missingCreation ? "Creation and linking records are unavailable." : "";
  const changes = !identity || !missingChanges ? ""
    : lifecycleDisabled ? "Archive, restore and workspace changes aren’t tracked on this installation."
    : "Archive, restore and workspace changes are unavailable.";
  const reason = [missing, changes].filter(Boolean).join(" ");
  const instructions = !liveMode ? "Preview history." : canScroll ? "Scroll to the end for more events."
    : "Select an event to see its details.";
  const showCount = rows.length > 0 || (!partial && !loading && !page?.loadingMore && !page?.continuationError && !page?.cursor);
  function retryInPlace(retry: () => void) {
    // A retry removes its button. Keep keyboard focus inside the timeline.
    document.getElementById(timelineId)?.focus({preventScroll: true});
    retry();
  }
  const retry = canRetry && onRetry ? () => retryInPlace(onRetry) : undefined;
  const continueRead = page?.restartRequired ? page.refresh : custodyRetryable ? page?.loadMore : undefined;
  const continuationLabel = page?.restartRequired ? "Refresh history" : "Retry older events";
  const continuationMessage = page?.restartRequired ? "History changed. Reload it from the beginning."
    : "The next page of creation and linking records could not be loaded.";
  const sourceNotice = !loading && !failed && partial;
  const moreNotice = rows.length > 0 && page?.continuationError;
  const timelineNote = loading
    ? rows.length > 0 && !page?.loadingMore ? <span role="status"><TerasLoadingIndicator /> Loading history…</span> : undefined
    : partial || page?.continuationError ? undefined : instructions;
  const recordTone = repositoryRecordTone(repository);
  const providerNeedsSetup = ["repository_provider_not_configured", "repository_custody_authority_not_configured", "repository_custody_runtime_not_configured"].includes(providerRead?.code ?? "");
  const otherAccount = providerRead?.code === "repository_provider_owner_not_admitted";
  return <TerasDialog closeLabel="Close Repository history" description="Review past actions alongside workspace registration and the latest GitHub check."
    kicker="Repository" title="Repository History" onClose={onClose} open contentOverflow="hidden" height="fill" width="large">
    <TerasZoneLayout variant="main-aside">
      <TerasZone fit="fill">
        <TerasPanel frame="padded" treatment="neutral" fit="content" spacing="normal">
          <TerasPanelHeader kicker="Repository" title={repository.name} description="Review recorded repository activity and current status." />
        </TerasPanel>
        <TerasPanel id={timelineId} tabIndex={-1} role="region" aria-label="Repository timeline"
          frame="padded" treatment="state" tone="info" fit="fill" overflow="hidden" spacing="normal"
          layout={sourceNotice || moreNotice ? "header-toolbar-body" : "header-body"}>
          <TerasPanelHeader kicker="Recorded activity" title="Timeline" description={timelineNote}
            statusTone={partial || page?.continuationError ? "warn" : "info"}
            statusLabel={showCount ? <span role="status">{rows.length} {rows.length === 1 ? "event" : "events"}</span> : undefined} />
          {sourceNotice || moreNotice ? <TerasTrayStack spacing="compact">
            {sourceNotice ? <TerasReadNotice title={trackingOff ? "Limited history" : "Partial history"}
              reason={reason} tone={trackingOff ? "warn" : "danger"} onRetry={retry} label={retryLabel} /> : null}
            {moreNotice ? <TerasReadNotice title="Older events unavailable" reason={continuationMessage}
              onRetry={continueRead ? () => retryInPlace(continueRead) : undefined} label={continuationLabel} /> : null}
          </TerasTrayStack> : null}
          <TerasContentRegion fill>
            {failed ? <TerasReadFailure label={missingCreation && missingChanges ? "History could not be loaded" : "Partial history"}
              detail={reason} retryLabel={retryLabel} onRetry={retry} />
            : rows.length ? <TerasTimeline ariaLabel="Repository receipt timeline" frame="contained" {...timeline}>{rows.map(row => (
              <TerasTimelineItem key={row.id} detail={row.detail}
                label={row.label} status={row.status} timestamp={row.timestamp} tone={row.tone}
                selection={{ controls: eventPanelId, label: `${row.label}, ${formatTimelineTimestamp(row.timestamp)}`,
                  selected: selectedId === row.id, onSelect: () => selectEvent(row.id) }} />
            ))}{page?.loadingMore ? <li><TerasLoadingState compact label="Loading more events…" /></li> : null}</TerasTimeline>
            : loading || page?.loadingMore ? <TerasLoadingState fill label="Reading repository history…" />
            : page?.continuationError ? <TerasReadFailure label="History could not be loaded" detail={continuationMessage}
                onRetry={continueRead ? () => retryInPlace(continueRead) : undefined} retryLabel={continuationLabel} />
            : <TerasEmptyState fill>{page?.cursor ? "No events in the records loaded so far."
              : trackingOff ? "No creation or linking records for this repository."
              : "No recorded actions for this repository."}</TerasEmptyState>}
            {fallback ? <TerasActionRow spacing="compact">
              <TerasActionButton emphasis="secondary" size="table-compact" onClick={resume}>Continue history</TerasActionButton>
            </TerasActionRow> : null}
          </TerasContentRegion>
        </TerasPanel>
      </TerasZone>
      <TerasZone fit="fill"><TerasContentRegion fill scroll><TerasTrayStack spacing="normal">
        <TerasPanel id={eventPanelId} role="region" aria-label="Event details" frame="padded" treatment="rail" tone="info"
          fit="content" layout="header-body" spacing="normal">
          <TerasPanelHeader kicker="Inspection" title={selected?.label ?? "Event details"}
            description={selected ? "Read the selected event and its original evidence." : undefined} />
          {selected ? <TerasTrayStack key={selected.id} spacing="normal">
            <TerasDialogMetadata ariaLabel="Event facts" items={[
              { label: "Recorded", value: formatTimelineTimestamp(selected.timestamp) },
              { label: "Outcome", value: selected.status },
              ...(selected.repositoryUrl ? [{ label: "Repository", value: <RepositoryReference reference={selected.repositoryUrl} /> }] : []),
            ]} />
            <TerasReadoutField label="Recorded details" value={selected.detail} />
            {selected.reference ? <TerasTechnicalDetails items={[
              { label: "Receipt reference", value: selected.reference },
              ...(selected.digest ? [{ label: "Digest", value: selected.digest }] : []),
            ]} /> : null}
          </TerasTrayStack> : <TerasEmptyState>
            {rows.length ? "Select an entry in the timeline to see its details." : "No event details to show."}
          </TerasEmptyState>}
        </TerasPanel>
        <TerasPanel role="region" aria-label="Workspace registration" frame="padded" treatment="state" fit="content" spacing="normal" tone={recordTone}>
          <TerasPanelHeader kicker="Workspace record" title="Registration" description="Archiving on GitHub does not change workspace registration."
            actionsLayout="inline" actions={<TerasStatusPill tone={recordTone}>{repositoryRecordStatusLabel(repository)}</TerasStatusPill>} />
          <TerasDialogMetadata ariaLabel="Registration facts" items={repositoryHistoryRecordFacts(repository)} />
          <TerasTechnicalDetails items={[
            { label: "Workspace record", value: repository.id },
            { label: "Workspace repository", value: repository.owner },
            { label: "Workspace lifecycle", value: repository.lifecycle },
            { label: "Record source", value: repository.routeSource },
            { label: "Lifecycle record", value: lifecycleDisabled ? "Not enabled for this installation" : provider.recordedProvider ?? provider.lifecycleReadState },
            ...(provider.recordedAt ? [{ label: "State recorded at", value: formatTimelineTimestamp(provider.recordedAt) }] : []),
          ]} />
        </TerasPanel>
        <TerasPanel id={githubPanelId} tabIndex={-1} aria-label="GitHub status" role="region"
          frame="padded" treatment="state" fit="content" spacing="normal" tone={provider.tone}>
          <TerasPanelHeader kicker="Last GitHub check" title="GitHub status" description={provider.current ? provider.detail : undefined} actionsLayout="inline"
            actions={<TerasStatusPill tone={provider.tone}>{provider.label}</TerasStatusPill>} />
          {provider.retained && provider.observedAt ? <TerasDialogMetadata ariaLabel="Earlier GitHub observation" items={[
            { label: "Earlier status", value: provider.retained, detail: formatTimelineTimestamp(provider.observedAt) },
          ]} /> : null}
          {providerRead?.loading ? <TerasLoadingState fill label="Reading GitHub status…" />
            : providerRead?.error ? <TerasReadFailure label={otherAccount ? "Different GitHub account" : providerNeedsSetup ? "GitHub connection needs setup" : "GitHub status could not be loaded"}
              detail={otherAccount ? "The current GitHub connection can’t read this repository. Connect its account or ask your workspace administrator for access." : providerRead.retryable ? "The connection failed. Try loading this section again." : providerNeedsSetup ? "Set up the GitHub connection to check this repository’s status." : providerRead.error === "GitHub status could not be loaded." ? "Check that the GitHub connection can read this repository." : providerRead.error}
              onRetry={providerRead.retryable ? onRetryProvider : undefined} />
            : provider.current && provider.observedAt ? <TerasDialogMetadata ariaLabel="GitHub observation date" items={[
              { label: "Last checked", value: formatTimelineTimestamp(provider.observedAt) },
            ]} /> : null}
        </TerasPanel>
      </TerasTrayStack></TerasContentRegion></TerasZone>
    </TerasZoneLayout>
  </TerasDialog>;
}
