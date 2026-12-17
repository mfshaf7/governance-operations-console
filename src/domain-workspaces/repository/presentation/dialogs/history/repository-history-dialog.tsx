"use client";

import { useEffect, useId, useState } from "react";
import { TerasDialogMetadata, TerasReadoutField, TerasReadFailure, TerasLoadingState, TerasDialog, TerasContentRegion, TerasEmptyState,
  formatTimelineTimestamp, TerasActionButton, TerasActionRow, TerasContentFrame, TerasContentTray, TerasLoadingIndicator, useTimelineContinuation,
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
  providerRead, custodyResults = [], custodySourceStatus = "current", custodySourceError, lifecycleSnapshot, lifecycleError, liveMode = false,
  custodyRetryable = false, lifecycleFailure, historyPage, initialFocus,
}: {
  lifecycleAudit: RepositoryLifecycleAudit | null; onClose: () => void; onRetry?: () => void; onRetryProvider?: () => void; refreshing?: boolean;
  historyPage?: RepositoryPageControl;
  initialFocus?: "github";
  receipts: RepositoryRuntimeReceipt[]; repository: RepositoryWorkspaceRecord | null;
  providerRead?: RepositoryProviderObservationSnapshot;
  custodyResults?: RepositoryCustodyWorkflowResult[]; custodySourceStatus?: "loading" | "current" | "offline";
  custodySourceError?: string | null; lifecycleSnapshot?: RepositoryLifecycleLiveSnapshot; lifecycleError?: string; liveMode?: boolean;
  custodyRetryable?: boolean; lifecycleFailure?: { code: string; retryable: boolean };
}) {
  const [selectedId, selectEvent] = useState<string | null>(null);
  const eventPanelId = useId();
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
  const loading = liveMode && (refreshing || (!lifecycleSnapshot && !lifecycleError) || custodySourceStatus === "loading");
  const partial = liveMode && (Boolean(lifecycleError) || lifecycleSnapshot?.status === "offline" || custodySourceStatus === "offline" || Boolean(lifecycleAudit && !audit));
  const historyFailed = liveMode && (custodySourceStatus === "offline" || lifecycleFailure?.retryable || Boolean(lifecycleAudit && !audit));
  const canRetryHistory = (custodySourceStatus === "offline" && custodyRetryable) || lifecycleFailure?.retryable;
  const coverage = loading ? "Loading history" : partial ? "Partial history" : liveMode ? null : "Preview history";
  const coverageDetail = historyFailed || partial
    ? "Some history sources are unavailable. You can inspect the events already loaded."
    : loading ? "Reading the available history sources."
      : canScroll ? "Scroll to the end to load more events." : "Select an event to read its notes and evidence.";
  const recordTone = repositoryRecordTone(repository);
  const providerNeedsSetup = ["repository_provider_not_configured", "repository_custody_authority_not_configured", "repository_custody_runtime_not_configured"].includes(providerRead?.code ?? "");
  const otherAccount = providerRead?.code === "repository_provider_owner_not_admitted";
  const lifecycleDisabled = lifecycleFailure?.code === "repository_lifecycle_runtime_not_configured";
  return <TerasDialog closeLabel="Close Repository history" description="Recorded actions and current repository observations, with their sources kept clear."
    kicker="Repository" title="Repository History" onClose={onClose} open contentOverflow="hidden" height="fill" width="large">
    <TerasZoneLayout variant="main-aside">
      <TerasZone fit="fill">
        <TerasPanel frame="padded" treatment="neutral" fit="content" spacing="normal">
          <TerasPanelHeader kicker="Repository" title={repository.name} description="Review recorded repository activity and current status." />
        </TerasPanel>
        <TerasPanel frame="padded" treatment="state" tone="info" fit="fill" layout="header-body" overflow="hidden" spacing="normal">
          <TerasPanelHeader kicker="Recorded activity" title="Timeline" description={<span aria-live="polite">
            {page?.loadingMore ? <><TerasLoadingIndicator /> Loading more events…</> : <>{coverage && coverage + ". "}{coverageDetail}</>}
          </span>} actionsLayout="inline"
            actions={<TerasStatusPill tone={partial ? "warn" : "info"}><span role="status">{rows.length} {rows.length === 1 ? "event" : "events"}</span></TerasStatusPill>} />
          <TerasContentFrame variant="standard" gap={liveMode ? "normal" : "none"}>
            <div>
            {liveMode ? <TerasDialogMetadata ariaLabel="History sources" items={[
              { label: "Creation and linking", value: custodySourceStatus === "current" ? "Available" : custodySourceStatus === "loading" ? "Reading" : "Unavailable" },
              { label: "Lifecycle", value: lifecycleError || lifecycleSnapshot?.status === "offline" ? "Unavailable"
                : audit ? "Available" : lifecycleSnapshot?.status === "not-initialized" ? "No recorded actions" : "Reading" },
            ]} /> : null}
            {historyFailed ? <TerasReadFailure label="History could not be loaded"
              detail={page?.denied ? "Check your sign-in or permissions to read creation and linking records." : canRetryHistory ? "The connection failed. Try loading this section again." : "The connection needs attention before this source can be shown."}
              onRetry={canRetryHistory ? onRetry : undefined} /> : null}
            {page?.continuationError ? <TerasContentTray role="alert" description={page.continuationError}>
              <TerasActionRow><TerasActionButton emphasis="secondary" onClick={page.restartRequired ? page.refresh : page.loadMore}>
                {page.restartRequired ? "Refresh history" : "Retry"}
              </TerasActionButton></TerasActionRow>
            </TerasContentTray> : null}
            </div>
            <TerasContentRegion fill>
            {rows.length ? <TerasTimeline ariaLabel="Repository receipt timeline" frame="contained" {...timeline}>{rows.map(row => (
              <TerasTimelineItem key={row.id} detail={row.detail}
                label={row.label} status={row.status} timestamp={row.timestamp} tone={row.tone}
                selection={{ controls: eventPanelId, label: `${row.label}, ${formatTimelineTimestamp(row.timestamp)}`,
                  selected: selectedId === row.id, onSelect: () => selectEvent(row.id) }} />
            ))}</TerasTimeline> : loading ? <TerasLoadingState fill label="Reading repository history…" />
              : !historyFailed ? <TerasEmptyState fill>{partial ? "No receipts are available from the readable sources." : "No recorded actions were returned by the loaded sources."}</TerasEmptyState> : null}
            {fallback ? <TerasActionRow spacing="compact"><TerasActionButton emphasis="secondary" size="table-compact" onClick={resume}>Continue history</TerasActionButton></TerasActionRow> : null}
            </TerasContentRegion>
          </TerasContentFrame>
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
        <TerasPanel frame="padded" treatment="state" fit="content" spacing="normal" tone={recordTone}>
          <TerasPanelHeader kicker="Workspace record" title="Registration" description="Archiving on GitHub does not change workspace registration."
            actionsLayout="inline" actions={<TerasStatusPill tone={recordTone}>{repositoryRecordStatusLabel(repository)}</TerasStatusPill>} />
          <TerasDialogMetadata ariaLabel="Registration facts" items={repositoryHistoryRecordFacts(repository)} />
        </TerasPanel>
        <TerasPanel id={githubPanelId} tabIndex={-1} aria-label="GitHub status" role="region"
          frame="padded" treatment="state" fit="content" spacing="normal" tone={provider.tone}>
          <TerasPanelHeader kicker="Last GitHub check" title="GitHub status" description={provider.current ? provider.detail : undefined} actionsLayout="inline"
            actions={<TerasStatusPill tone={provider.tone}>{provider.label}</TerasStatusPill>} />
          {providerRead?.loading ? <TerasLoadingState fill label="Reading GitHub status…" />
            : providerRead?.error ? <TerasReadFailure label={otherAccount ? "Different GitHub account" : providerNeedsSetup ? "GitHub connection needs setup" : "GitHub status could not be loaded"}
              detail={otherAccount ? "The current GitHub connection can’t read this repository. Connect its account or ask your workspace administrator for access." : providerRead.retryable ? "The connection failed. Try loading this section again." : providerNeedsSetup ? "Set up the GitHub connection to check this repository’s status." : "Couldn’t verify this repository’s status. Check that the GitHub connection can read this repository."}
              onRetry={providerRead.retryable ? onRetryProvider : undefined} />
            : provider.current && provider.observedAt ? <TerasDialogMetadata ariaLabel="GitHub observation date" items={[
              { label: "Last checked", value: formatTimelineTimestamp(provider.observedAt) },
            ]} /> : null}
        </TerasPanel>
        <TerasTechnicalDetails summary="Technical details" items={[
          { label: "Workspace record", value: repository.id },
          { label: "Workspace repository", value: repository.owner },
          { label: "Workspace lifecycle", value: repository.lifecycle },
          { label: "Record source", value: repository.routeSource },
          { label: "Lifecycle record", value: lifecycleDisabled ? "Not enabled for this installation" : provider.recordedProvider ?? provider.lifecycleReadState },
          ...(provider.recordedAt ? [{ label: "State recorded at", value: provider.recordedAt }] : []),
          ...(providerRead?.error ? [{ label: "Provider lookup", value: providerRead.error }] : []),
          ...(provider.retained ? [{ label: "Earlier GitHub observation", value: `${provider.retained} · ${provider.observedAt} (retained)` }] : []),
          ...(custodySourceError ? [{ label: "Receipt read", value: custodySourceError }] : []),
          ...(lifecycleError ? [{ label: "Lifecycle read", value: lifecycleError }] : []),
        ]} />
      </TerasTrayStack></TerasContentRegion></TerasZone>
    </TerasZoneLayout>
  </TerasDialog>;
}
