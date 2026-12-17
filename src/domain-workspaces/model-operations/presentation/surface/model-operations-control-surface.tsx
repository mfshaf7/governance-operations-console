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
  TerasRegisterPagination, registerReadRecovery,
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

import { matchingProfile, type ModelDestination, type ProfileDestination } from "../../work-model/model-navigation.ts";

export type ModelOperationsView = ModelDestination["view"];

export function ModelOperationsControlSurface({
  view,
  profiles,
  destination,
  onViewChange,
  onRoutingDirtyChange,
}: {
  view: ModelOperationsView;
  profiles: ReturnType<typeof useModelOperationsControlController>;
  destination: ModelDestination;
  onViewChange: (target: ModelDestination) => void;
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
            destination={destination.view === "runtime" ? destination : {view:"runtime"}}
            navigate={onViewChange}
          />
        ) : (
          <ModelProfileControlSurface controller={profiles}
            destination={destination.view === "profiles" ? destination : {view:"profiles"}}
            navigate={onViewChange} />
        )}
      </TerasFieldStack>
    </TerasContentFrame>
  );
}

function ModelProfileControlSurface({controller,destination,navigate}:{
  controller: ReturnType<typeof useModelOperationsControlController>;
  destination: ProfileDestination;
  navigate: (target: ModelDestination) => void;
}) {
  const [linked, setLinked] = useState(destination.profile);
  const [fromRequest, setFromRequest] = useState(false);
  const ready = !controller.source.loading && !controller.source.revalidating && !controller.source.unavailable;
  const linkedProfile = linked && ready ? matchingProfile(controller.profiles.all, linked) : null;
  const inspected = linked ? linkedProfile : controller.dashboard.profile;
  const returnToChooser = () => navigate({view:"runtime", assignment: destination.assignment});
  const closeDashboard = () => {
    controller.dashboard.close();
    setLinked(undefined);
    setFromRequest(false);
  };
  const openDashboard: typeof controller.dashboard.open = profile => {
    controller.selectProfile(profile);
    setLinked(undefined);
    controller.dashboard.open(profile);
  };
  const page = useRegisterPage(controller.profiles.filtered, JSON.stringify([controller.filters.search.trim().toLowerCase(), controller.filters.lifecycle, controller.filters.access, controller.filters.provider]), 'Purpose profiles');
  const [retrying, setRetrying] = useState(false);
  const failure = registerReadRecovery(page.rows.length, controller.source.unavailable ? {
    label: "Retry", onRetry: () => {
      setRetrying(true);
      void controller.source.refresh().finally(() => setRetrying(false));
    },
    message: controller.source.readError ?? "Couldn’t load purpose profiles.",
  } : undefined, { title: "Purpose profiles", denied: controller.source.accessDenied, pending: retrying });
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyTarget, setHistoryTarget] = useState<string | null>(null);
  const openHistory = (requestId: string | null = controller.request.latest?.request_id ?? null) => { setHistoryTarget(requestId); setHistoryOpen(true); };
  const selectedProfile = linkedProfile ?? controller.selectedProfile ?? page.rows[0];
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
            footer={failure.body ? null : <TerasRegisterPagination density="compact" label="Purpose profiles" offset={page.offset} count={page.rows.length} total={controller.profiles.filtered.length} page={page.page} pending={controller.source.loading} unavailable={controller.source.unavailable} recovery={failure.footer} hasPrevious={page.hasPrevious} hasNext={page.hasNext} onPrevious={page.previous} onNext={page.next} nextLabel="Next" />}
            density="compact-control"
            description={linked && !linkedProfile
              ? (!ready ? controller.source.description : "The linked profile is unavailable. Choose a profile or go back.")
              : controller.source.description}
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
            statusLabel={controller.source.unavailable ? "Unavailable" : `${controller.profiles.filtered.length}/${controller.profiles.all.length} matched`}
            statusTone="info"
            title="Purpose profile register"
          >
            {failure.body ? failure.body : controller.profiles.filtered.length > 0 ? (
              <ModelProfileRegisterTable
                onInspectProfile={openDashboard}
                onSelectProfile={profile => { setLinked(undefined); controller.selectProfile(profile); }}
                profiles={page.rows}
                rowOffset={page.offset}
                selectedProfileId={selectedProfile?.policy.profileId ?? null}
              />
            ) : controller.source.loading ? <TerasLoadingState fill label="Loading purpose profiles…" /> : (
              <TerasEmptyState fill>
                No profiles match the current search and filters.
              </TerasEmptyState>
            )}
          </TerasRegisterPanel>
        }
        selected={
          linked && !linkedProfile ? <TerasContentTray kicker="Linked profile"
            description={!ready ? controller.source.description : "This profile is no longer available for the selected capability."}
            actions={<TerasActionButton emphasis="secondary" onClick={() => setLinked(undefined)}>Show register</TerasActionButton>} />
          : selectedProfile && availability ? <TerasFieldStack overflow="auto">
            <TerasSelectedPanel
              action={{
                ...modelSelectedProfileAction(selectedProfile, availability),
                node: (
                  <TerasActionButton
                    onClick={() => openDashboard(selectedProfile)}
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
              {controller.source.unavailable ? "Profile details will appear when the register loads." : "No profile matches the current filters."}
            </TerasEmptyState>
          )
        }
        selectedProps={{
          "data-model-operations-selected-profile": "true",
        }}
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
          if (profile) { setFromRequest(true); setLinked(undefined); controller.dashboard.open(profile); }
        }}
        preview={controller.request.preview} open={historyOpen} initialRequestId={historyTarget} requests={controller.request.all} onClose={() => setHistoryOpen(false)} onChanged={controller.request.refresh} onOriginalRead={controller.request.onRecovered} />
      <ModelProfileDashboard
        preview={controller.request.preview}
        onManageRequests={controller.request.historyAvailable ? () => {
          closeDashboard();
          if (!fromRequest) openHistory("");
        } : undefined}
        onOpenRouting={inspected && !fromRequest && ready ? () => navigate({
          view:"runtime",
          source: {
            profileId: inspected.policy.profileId,
            capabilityId: inspected.policy.capabilityId ?? inspected.policy.profileId,
            name: modelProfileTitle(inspected),
          },
          resumeAssignment: destination.assignment,
        }) : undefined}
        onClose={linked && destination.assignment ? returnToChooser : closeDashboard}
        profile={inspected}
      />
    </>
  );
}
