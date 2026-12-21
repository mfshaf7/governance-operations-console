"use client";

import { useId, useState } from "react";
import {
  formatTimelineTimestamp, TerasActionButton, TerasActionRow, TerasLoadingState, useTimelineContinuation,
  TerasContentFrame,
  TerasContentRegion,
  TerasContentTray,
  TerasDialogMetadata,
  TerasDocument,
  TerasEmptyState,
  TerasFieldStack,
  TerasPanel,
  TerasPanelHeader,
  TerasReadoutField,
  TerasSubjectHero,
  TerasTechnicalDetails,
  TerasTimeline,
  TerasTimelineItem,
  TerasZone,
  TerasZoneLayout,
} from "@/teras";

import type { ProposalOosHistory } from "../../../../live-runtime/proposal-live-types.ts";
import type { ProposalWorkflowLocalReceipt } from "../../../../local-runtime/proposal-runtime.ts";
import type { ProposalWorkflowNavigationTarget } from "../../../../work-model/proposal-workflow-navigation.ts";
import type { ProposalWorkflowStepProjection } from "../../../../work-model/proposal-workflow-step-model.ts";
import type { ProposalWorkspaceScenario } from "../../../../read-model/proposal-workspace-read-model.ts";
import { ProposalWorkflowProgressPanel } from "../../session/proposal-workflow-progress-panel.tsx";
import { proposalSubjectMetadata } from "../../../shared/proposal-display-model.ts";
import { proposalHistoryStepProjection } from "./proposal-history-step-view-model.ts";

function entrySummary(detail: string) {
  const text = detail.trim().replace(/\s+/g, " ");
  return text.length > 180 ? `${text.slice(0, 181).replace(/\s+\S*$/, "")}…` : text;
}

export function ProposalHistoryStep({
  sourceHistory = null,
  historyPending = false,
  historyError = null,
  onLoadHistory,
  onOpenDetails,
  onSelectStep,
  proposal,
  progressSteps,
  workflowReceipts,
}: {
  sourceHistory?: ProposalOosHistory | null;
  historyPending?: boolean;
  historyError?: string | null;
  onLoadHistory?: () => Promise<void>;
  onOpenDetails: () => void;
  onSelectStep: (step: ProposalWorkflowNavigationTarget) => void;
  proposal: ProposalWorkspaceScenario;
  progressSteps: ProposalWorkflowStepProjection[];
  workflowReceipts: ProposalWorkflowLocalReceipt[];
}) {
  const { historyTone, progressStatusLabel, timelineRows } = proposalHistoryStepProjection({
    proposal, workflowReceipts, sourceHistory,
  });
  const [eventId, setEventId] = useState<string | null>(null);
  const eventPanelId = useId();
  const event = timelineRows.find(entry => entry.id === eventId);
  const {timeline, fallback, resume, canScroll} = useTimelineContinuation({
    count: timelineRows.length, cursor: sourceHistory?.next_cursor,
    load: historyPending || historyError ? undefined : onLoadHistory,
  });
  const count = `${timelineRows.length} ${timelineRows.length === 1 ? "entry" : "entries"} shown`;

  return (
    <TerasContentFrame fill variant="standard" data-proposal-history-modal="true">
      <ProposalWorkflowProgressPanel
        description="Read the recorded steps for this proposal."
        onSelectStep={onSelectStep}
        statusLabel={progressStatusLabel}
        statusTone={historyTone}
        steps={progressSteps}
        title="Proposal History"
      />
      <TerasZoneLayout variant="main-aside">
        <TerasZone fit="fill">
          <TerasSubjectHero
            actionDetail="Brief and source facts"
            actionLabel="Open Proposal Record"
            onAction={onOpenDetails}
            subject={{
              eyebrow: "Selected proposal",
              meta: proposalSubjectMetadata(proposal),
              title: proposal.title,
            }}
          />
          <TerasPanel spacing="normal" frame="padded" treatment="state" tone="info" layout="header-body" overflow="hidden">
            <TerasPanelHeader
              description={canScroll ? "Scroll down for more events." : "Select an entry to read its notes and evidence."}
              kicker="Recorded events"
              statusLabel={<span role="status">{count}</span>}
              statusTone="info"
              title="Timeline"
            />
            <TerasContentRegion fill>
              {timelineRows.length ? (
                <TerasTimeline ariaLabel="Proposal history entries" frame="contained" {...timeline}>
                  {timelineRows.map(row => (
                    <TerasTimelineItem
                      detail={entrySummary(row.detail)}
                      key={row.id}
                      label={row.label}
                      status={row.status}
                      selection={{
                        controls: eventPanelId,
                        label: `${row.label}, ${formatTimelineTimestamp(row.timestamp)}`,
                        onSelect: () => setEventId(row.id),
                        selected: row.id === eventId,
                      }}
                      timestamp={row.timestamp}
                      tone={row.tone}
                    />
                  ))}
                  {historyPending ? <li><TerasLoadingState compact label="Loading more events…" /></li> : null}
                </TerasTimeline>
              ) : historyPending ? <TerasLoadingState label="Loading more events…" /> : !historyError && !historyPending && !sourceHistory?.next_cursor ? (
                <TerasEmptyState>No history entries are recorded for this proposal.</TerasEmptyState>
              ) : null}
              {historyError ? <TerasContentTray role="alert" kicker="History could not be loaded" description={historyError}>
                {sourceHistory?.next_cursor && onLoadHistory ? <TerasActionRow>
                  <TerasActionButton disabled={historyPending} emphasis="secondary" onClick={onLoadHistory}>Retry</TerasActionButton>
                </TerasActionRow> : null}
              </TerasContentTray> : fallback ? <TerasActionRow spacing="compact">
                <TerasActionButton size="table-compact" emphasis="secondary" onClick={resume}>Continue history</TerasActionButton>
              </TerasActionRow> : null}
            </TerasContentRegion>
          </TerasPanel>
        </TerasZone>
        <TerasZone fit="fill">
          <TerasPanel
            id={eventPanelId}
            aria-label="Event details"
            role="region"
            frame="padded"
            fit="fill"
            layout="header-body"
            overflow="hidden"
            spacing="normal"
            treatment="rail"
            tone="info"
          >
            <TerasPanelHeader
              kicker="Inspection"
              title={event?.label ?? "Event details"}
              description={event ? "Read the selected entry and its recorded evidence." : undefined}
            />
            {event ? (
              <TerasFieldStack key={event.id} fill={event.detail ? "middle" : undefined} overflow="auto" spacing="loose">
                <TerasDialogMetadata ariaLabel="Event facts" items={[
                  { label: "Recorded", value: formatTimelineTimestamp(event.timestamp) },
                  { label: "Outcome", value: event.status },
                  ...event.facts,
                ]} />
                {event.detail ? (
                  <TerasReadoutField label="Recorded notes" scrollHeight="fill" value={(
                    <TerasDocument ariaLabel="Full event notes" content={event.detail} />
                  )} />
                ) : null}
                {event.references.length ? (
                  <TerasTechnicalDetails items={[]}>
                    <TerasDialogMetadata ariaLabel="Event references" items={event.references} />
                  </TerasTechnicalDetails>
                ) : null}
              </TerasFieldStack>
            ) : (
              <TerasEmptyState fill>
                {timelineRows.length ? "Select an entry in the timeline to see its details." : "No event details to show."}
              </TerasEmptyState>
            )}
          </TerasPanel>
        </TerasZone>
      </TerasZoneLayout>
    </TerasContentFrame>
  );
}
