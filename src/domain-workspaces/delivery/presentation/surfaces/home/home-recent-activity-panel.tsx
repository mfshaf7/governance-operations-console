import {
  TerasEmptyState,
  TerasActionButton,
  TerasLoadingState,
  TerasContentTray,
  TerasPanel,
  TerasPanelHeader,
  TerasTimeline,
  TerasTimelineItem,
  TerasTechnicalDetails,
} from "@/teras";

import {
  deliveryHomeRecentActivityPanelProjection,
  type DeliveryHomeRecentActivity,
} from "./home-view-model.ts";

export function DeliveryHomeRecentActivityPanel({
  recentActivity,
  live,
  loading,
  error,
  partial,
  onRetry,
  onOpenIntake,
}: {
  recentActivity: DeliveryHomeRecentActivity[];
  live: boolean;
  loading: boolean;
  error: boolean;
  partial: boolean;
  onRetry: () => void;
  onOpenIntake: () => void;
}) {
  const panelProjection = deliveryHomeRecentActivityPanelProjection(
    recentActivity.length,
  );

  return (
    <TerasPanel spacing="normal"
      fit="fill"
      frame="padded"
      treatment="neutral"
      layout="header-body"
      overflow="hidden"
    >
      <TerasPanelHeader
        kicker="Delivery Activity"
        statusLabel={loading || error ? undefined : panelProjection.statusLabel}
        statusTone={panelProjection.tone}
        title={live ? "Intake activity" : "Recent activity"}
        description={live ? partial ? "Showing verified receipts from the available page of active work." : "Dated intake receipts for current Delivery work." : undefined}
        actions={live ? <TerasActionButton emphasis="secondary" onClick={onOpenIntake}>Open Intake</TerasActionButton> : undefined}
      />
      {loading ? <TerasLoadingState fill label="Loading Intake activity…" /> :
        error ? <TerasContentTray fit="fill" role="alert" title="Intake activity couldn’t load"
          actions={<TerasActionButton emphasis="secondary" onClick={onRetry}>Retry loading</TerasActionButton>} /> :
        recentActivity.length > 0 ? (
        <TerasTimeline
          frame="contained"
          ariaLabel="Recent Delivery activity"
          data-delivery-home-activity-list="true"
        >
          {recentActivity.map((activity) => (
            <TerasTimelineItem
              detail={activity.packageLabel}
              displayTimestamp={activity.timestampLabel}
              timestamp={activity.timestamp}
              key={activity.eventId}
              label={activity.title}
              status={activity.categoryLabel}
              evidence={<TerasTechnicalDetails items={[
                { label: "Recorded detail", value: activity.detail },
                { label: "Recorded at (UTC)", value: activity.timestamp },
                { label: "Actor", value: activity.actor || "Not recorded" },
                { label: "Package reference", value: activity.packageRef },
                { label: "Receipt", value: activity.receiptLabel },
                { label: "Event reference", value: activity.eventRef },
              ]} />}
              tone={activity.tone}
            />
          ))}
        </TerasTimeline>
      ) : (
        <TerasEmptyState fill>
          {live ? "No dated receipts in this view." : "No recent Delivery events."}
        </TerasEmptyState>
      )}
    </TerasPanel>
  );
}
