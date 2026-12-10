"use client";
import { useState } from "react";

import {
  TerasActionButton,
  TerasContentFrame,
  TerasContentTray,
  TerasFieldStack,
  TerasEmptyState,
  TerasLoadingState,
  TerasFilterBar,
  TerasRecordControlLayout,
  TerasRegisterPanel,
  TerasRegisterPagination,
  useRegisterPage,
  TerasSelectedPanel,
} from "@/teras";

import { modelProfileAvailability } from "../../read-model/selectors/model-profile-selectors.ts";
import { ModelProfileDashboard } from "../dashboards/model-profile/model-profile-dashboard.tsx";
import { ModelProfileRequestSupportDialog } from "../dialogs/request-support/model-profile-request-support-dialog.tsx";
import { ModelProfileRequestModal } from "../workflows/profile-request/model-profile-request-modal.tsx";
import { ModelProfileRequestHistoryDialog } from "../dialogs/request-history/model-profile-request-history-dialog.tsx";
import {
  modelProfileTitle, modelProfilePurpose,
  modelProfileAvailabilityLabel,
  modelProfileAvailabilityTone,
} from "../shared/model-profile-display-model.ts";
import { ModelOperationsControlOverviewPanel } from "./model-operations-control-overview-panel.tsx";
import { ModelProfileRegisterTable } from "./model-profile-register-table.tsx";
import {
  modelProfileSelectedMetadata,
  modelSelectedProfileAction,
} from "./model-operations-control-view-model.ts";
import type { useModelOperationsControlController } from "./use-model-operations-control-controller.ts";
import { ModelRuntimeControlSurface } from "./model-runtime-control-surface.tsx";
import { useModelRuntime } from "../../live-runtime/use-model-runtime.ts";

export type ModelOperationsView = "runtime" | "profiles";

export function ModelOperationsControlSurface({
  view,
  profiles,
  onViewChange,
  onRoutingDirtyChange,
}: {
  view: ModelOperationsView;
  profiles: ReturnType<typeof useModelOperationsControlController>;
  onViewChange: (view: ModelOperationsView) => void;
  onRoutingDirtyChange: (dirty: boolean) => void;
}) {
  const runtime = useModelRuntime(view === "runtime");
  return (
    <TerasContentFrame fill variant="single-region">
      <TerasFieldStack fill="last">
        {view === "runtime" ? (
          <ModelRuntimeControlSurface
            runtime={runtime}
            onDirtyChange={onRoutingDirtyChange}
            onOpenProfiles={() => onViewChange("profiles")}
          />
        ) : (
          <ModelProfileControlSurface controller={profiles} onOpenRouting={() => onViewChange("runtime")} />
        )}
      </TerasFieldStack>
    </TerasContentFrame>
  );
}

function ModelProfileControlSurface({controller,onOpenRouting}:{controller:ReturnType<typeof useModelOperationsControlController>;onOpenRouting:()=>void}) {
  const page = useRegisterPage(controller.profiles.filtered, JSON.stringify([controller.filters.search.trim().toLowerCase(), controller.filters.lifecycle, controller.filters.access, controller.filters.provider]), 'Purpose profiles');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyTarget, setHistoryTarget] = useState<string | null>(null);
  const openHistory = (requestId: string | null = controller.request.latest?.request_id ?? null) => { setHistoryTarget(requestId); setHistoryOpen(true); };
  const selectedProfile = controller.selectedProfile ?? page.rows[0];
  const selectionOutsidePage = selectedProfile && !page.rows.includes(selectedProfile);
  const currentProfiles = controller.source.loading || controller.source.revalidating || controller.source.unavailable || controller.request.preview
    ? [] : controller.profiles.all;

  const availability = selectedProfile
    ? modelProfileAvailability(selectedProfile)
    : null;


  return (
    <>
      <TerasRecordControlLayout
        composition="compact-control"
        data-model-operations-control-surface="true"
        mode="overview-register-selected"
        overview={
          <ModelOperationsControlOverviewPanel
            loading={controller.source.loading}
            sourceRevalidating={controller.source.revalidating}
            latestRequest={controller.request.latest}
            onOpenHistory={() => openHistory()}
            historyAvailable={controller.request.historyAvailable}
            onOpenRequest={controller.request.recoveryId ? ()=>openHistory(controller.request.recoveryId) : controller.request.show}
            recoveryPending={Boolean(controller.request.recoveryId)}
            preview={controller.request.preview}
            sourceUnavailable={controller.source.loading || controller.source.unavailable}
            onOpenRequestSupport={controller.requestSupport.show}
            requestAvailable={controller.request.recoveryId ? controller.request.historyAvailable : controller.request.available}
            summary={controller.profiles.summary}
            accessFilter={controller.filters.access}
            onAccessChange={controller.filters.onAccessChange}
            workspaceStatus={controller.readModel.workspaceStatus}
          />
        }
        register={
          <TerasRegisterPanel
            bodyProps={{
              "data-model-profile-register": "standard",
            }}
            footer={<TerasRegisterPagination density="compact" label="Purpose profiles" offset={page.offset} count={page.rows.length} total={controller.profiles.filtered.length} page={page.page} pending={controller.source.loading} unavailable={controller.source.unavailable} recovery={controller.source.unavailable ? { label: "Retry", onRetry: () => void controller.source.refresh(), message: controller.source.description } : undefined} hasPrevious={page.hasPrevious} hasNext={page.hasNext} onPrevious={page.previous} onNext={page.next} nextLabel="Next" />}
            density="compact-control"
            description={controller.source.description}
            filterBar={
              <TerasFilterBar
                filters={[
                  {
                    label: "Filter profile lifecycle",
                    onValueChange: controller.filters.onLifecycleChange,
                    options: controller.filters.lifecycleOptions,
                    value: controller.filters.lifecycle,
                  },
                  {
                    label: "Filter access readiness",
                    onValueChange: controller.filters.onAccessChange,
                    options: controller.filters.accessOptions,
                    value: controller.filters.access,
                  },
                  {
                    label: "Filter profile provider",
                    onValueChange: controller.filters.onProviderChange,
                    options: controller.filters.providerOptions,
                    value: controller.filters.provider,
                  },
                ]}
                search={{
                  ariaLabel: "Search model profiles",
                  onValueChange: controller.filters.onSearchChange,
                  placeholder: "Search profile, purpose, caller, provider...",
                  value: controller.filters.search,
                }}
              />
            }
            kicker="Profile Register"
            statusLabel={`${controller.profiles.filtered.length}/${controller.profiles.all.length} matched`}
            statusTone="info"
            title="Purpose profile register"
          >
            {controller.profiles.filtered.length > 0 ? (
              <ModelProfileRegisterTable
                onInspectProfile={controller.dashboard.open}
                onSelectProfile={controller.selectProfile}
                profiles={page.rows}
                rowOffset={page.offset}
                selectedProfileId={selectedProfile?.policy.profileId ?? null}
              />
            ) : controller.source.loading ? <TerasLoadingState fill label="Loading purpose profiles…" /> : (
              <TerasEmptyState fill>
                {controller.source.unavailable ? "Purpose profiles are unavailable." : "No profiles match the current search and filters."}
              </TerasEmptyState>
            )}
          </TerasRegisterPanel>
        }
        selected={
          selectedProfile && availability ? <TerasFieldStack overflow="auto">
            <TerasSelectedPanel
              action={{
                ...modelSelectedProfileAction(selectedProfile, availability),
                node: (
                  <TerasActionButton
                    onClick={() => controller.dashboard.open(selectedProfile)}
                  >
                    Open Profile Dashboard
                  </TerasActionButton>
                ),
              }}
              description={modelProfilePurpose(selectedProfile)}
              kicker="Selected Profile"
              meta={modelProfileSelectedMetadata(selectedProfile)}
              selected
              status={{
                label: modelProfileAvailabilityLabel(availability),
                tone: modelProfileAvailabilityTone(availability),
              }}
              title={modelProfileTitle(selectedProfile)}
              tone={modelProfileAvailabilityTone(availability)}
              variant="compact"
            >
              {selectionOutsidePage ? <TerasContentTray role="status" description="The selected profile is on another page." /> : null}
            </TerasSelectedPanel>

          </TerasFieldStack> : controller.source.loading ? <TerasLoadingState fill label="Preparing profile details…" skeleton="details" /> : (
            <TerasEmptyState fill>
              No profile matches the current filters.
            </TerasEmptyState>
          )
        }
        selectedProps={{
          "data-model-operations-selected-profile": "true",
        }}
      />
      <ModelProfileDashboard
        preview={controller.request.preview}
        onOpenRouting={onOpenRouting}
        onClose={controller.dashboard.close}
        profile={controller.dashboard.profile}
      />
      <ModelProfileRequestSupportDialog
        onClose={controller.requestSupport.close}
        open={controller.requestSupport.open}
      />
      <ModelProfileRequestModal
        preview={controller.request.preview}
        onInspectSampleResult={controller.request.inspectSampleResult}
        draft={controller.request.draft}
        error={controller.request.error}
        onClose={controller.request.close}
        workflowOptions={controller.request.options}
        submissionAllowed={controller.request.submitAvailable}
        onSubmit={controller.request.submit}
        onRecover={() => { controller.request.close(); openHistory(controller.request.result?.request_id ?? controller.request.draft.requestId); }}
        onUpdateDraft={controller.request.updateDraft}
        open={controller.request.open}
        pending={controller.request.pending}
        outcomeUnknown={Boolean(controller.request.error && controller.request.recoveryId)}
        referenceRequests={controller.request.references}
        result={controller.request.result}
      />
      <ModelProfileRequestHistoryDialog currentProfileIds={currentProfiles.map(profile => profile.policy.profileId)}
        onOpenCurrentProfile={id => {
          const profile = currentProfiles.find(candidate => candidate.policy.profileId === id);
          if (profile) { setHistoryOpen(false); controller.dashboard.open(profile); }
        }}
        preview={controller.request.preview} open={historyOpen} initialRequestId={historyTarget} requests={controller.request.all} onClose={() => setHistoryOpen(false)} onChanged={controller.request.refresh} onOriginalRead={controller.request.onRecovered} />
    </>
  );
}
