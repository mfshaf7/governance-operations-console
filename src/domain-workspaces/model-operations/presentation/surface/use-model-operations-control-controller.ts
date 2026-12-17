"use client";
import { useWorkspaceViewState } from "../../../../console-integration/registers/workspace-view-state.ts";

import { useMemo, useState } from "react";

import {
  consoleActionExecutable,
  resolveConsoleFixtureIsolation,
  selectConsoleAuthorityProjection,
} from "../../../../console-integration/fixture-isolation/console-fixture-isolation.ts";
import { unavailableModelOperationsReadModel } from "../../live-runtime/model-operations-live-projection.ts";
import { useModelOperationsLiveRuntime } from "../../live-runtime/use-model-operations-live-runtime.ts";
import type {
  ModelProfileRequestDraft,
  ModelProfileRequestProjection,
} from "../../live-runtime/model-operations-live-types.ts";
import {useModelProfileRequestOptions} from "../../live-runtime/use-model-profile-request-options.ts";
import {modelProfileOptionsPreview} from "../../read-model/fixtures/model-review-preview.fixture.ts";
import {modelProfileDraftFromRequest} from "../../work-model/profile-requests/model-profile-review-model.ts";
import {modelProfileRequestsPreview} from "../../read-model/fixtures/model-review-preview.fixture.ts";
import { modelOperationsReadModel } from "../../read-model/model-operations-read-model.ts";
import { modelOperationsSummaryFromProfiles, modelProfileAvailability } from "../../read-model/selectors/model-profile-selectors.ts";
import type { ModelProfileRecord } from "../../read-model/types/model-operations-types.ts";
import {
  emptyModelProfileRequestDraft,
} from "../../work-model/profile-requests/model-profile-request-model.ts";
import {
  filterModelProfiles,
  modelProfileAccessOptions,
  modelProfileLifecycleOptions,
  modelProfileProviderOptions,
  type ModelProfileAccessFilter,
  type ModelProfileLifecycleFilter,
} from "./model-operations-control-view-model.ts";

export function useModelOperationsControlController(enabled = true) {
  const liveRuntime = useModelOperationsLiveRuntime(enabled);
  const fixtureIsolation = resolveConsoleFixtureIsolation({
    mode: liveRuntime.snapshot?.mode ?? null,
    status: liveRuntime.snapshot?.status ?? "loading",
  });
  const readModel =
    selectConsoleAuthorityProjection({
      decision: fixtureIsolation,
      fixture: modelOperationsReadModel,
      live: liveRuntime.snapshot?.readModel ?? null,
    }) ??
    unavailableModelOperationsReadModel(
      liveRuntime.snapshot?.error ??
        "Model Operations source state is still loading.",
    );
  const [search, setSearch] = useWorkspaceViewState('model-profiles:search', "");
  const [lifecycle, setLifecycle] =
    useWorkspaceViewState<ModelProfileLifecycleFilter>('model-profiles:lifecycle', "all");
  const [access, setAccess] = useWorkspaceViewState<ModelProfileAccessFilter>('model-profiles:access', "all");
  const [provider, setProvider] = useWorkspaceViewState('model-profiles:provider', "all");
  const [selectedProfileId, setSelectedProfileId] =
    useWorkspaceViewState<string | null>('model-profiles:selectedProfileId', null);
  const [dashboardProfileId, setDashboardProfileId] = useState<string | null>(null);
  const dashboardProfile = readModel.profiles.find(
    (profile) => profile.policy.profileId === dashboardProfileId,
  ) ?? null;
  const [requestSupportOpen, setRequestSupportOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestDraft, setRequestDraft] = useState<ModelProfileRequestDraft>(() =>
    emptyModelProfileRequestDraft(),
  );
  const [requestResult, setRequestResult] =
    useState<ModelProfileRequestProjection | null>(null);

  const requestOptions=useModelProfileRequestOptions(requestOpen,fixtureIsolation.fixtureAllowed);
  const matchingProfiles = useMemo(
    () =>
      filterModelProfiles({
        access: "all",
        lifecycle,
        profiles: readModel.profiles,
        provider,
        search,
      }),
    [lifecycle, provider, readModel.profiles, search],
  );
  const summary = useMemo(() => modelOperationsSummaryFromProfiles(matchingProfiles), [matchingProfiles]);
  const filteredProfiles = useMemo(() => access === "all" ? matchingProfiles
    : matchingProfiles.filter(profile => modelProfileAvailability(profile) === access), [access, matchingProfiles]);
  const selectedProfile = filteredProfiles.find(profile => profile.policy.profileId === selectedProfileId);
  const [requestEdited, setRequestEdited] = useState(false);
  const requestDirty = requestEdited && !requestResult && !liveRuntime.recoveryId;

  function discardRequestDraft() {
    setRequestOpen(false);
    setRequestEdited(false);
    setRequestDraft(emptyModelProfileRequestDraft());
  }

  const openRequest = () => {
    if (liveRuntime.pending) return;
    if (requestDirty) {
      setRequestOpen(true); return;
    }
    const id=`model-profile-request:console-${globalThis.crypto.randomUUID()}`;
    setRequestDraft(fixtureIsolation.fixtureAllowed ? {...modelProfileDraftFromRequest(modelProfileRequestsPreview()[0]),requestId:id,workflowId:modelProfileOptionsPreview().workflows[0].workflow_id,setupDigest:modelProfileOptionsPreview().workflows[0].setup_digest,operationalExpectations:""} : emptyModelProfileRequestDraft(id));
    setRequestEdited(false);
    setRequestResult(null);
    setRequestOpen(true);
  };

  const submitRequest = async () => {
    if(!consoleActionExecutable(fixtureIsolation,"durable-command")||!liveRuntime.current||liveRuntime.snapshot?.status!=="current")return;
    const result = await liveRuntime.submitCreate(requestDraft);
    setRequestResult(result);
    if (result) setRequestEdited(false);
  };

  return {
    dashboard: {
      close: () => setDashboardProfileId(null),
      open: (profile: ModelProfileRecord) => setDashboardProfileId(profile.policy.profileId),
      profile: dashboardProfile,
    },
    filters: {
      access,
      accessOptions: modelProfileAccessOptions(
        readModel.profiles,
      ),
      lifecycle,
      lifecycleOptions: modelProfileLifecycleOptions(
        readModel.profiles,
      ),
      onAccessChange: setAccess,
      onLifecycleChange: setLifecycle,
      onProviderChange: setProvider,
      onSearchChange: setSearch,
      provider,
      providerOptions: modelProfileProviderOptions(
        readModel.profiles,
      ),
      search,
    },
    profiles: {
      all: readModel.profiles,
      filtered: filteredProfiles,
      summary,
    },
    readModel,
    source: {
      loading: !liveRuntime.snapshot,
      revalidating: !fixtureIsolation.fixtureAllowed && liveRuntime.snapshot?.status === "current" && !liveRuntime.current,
      unavailable: liveRuntime.snapshot?.status === "offline",
      accessDenied: liveRuntime.accessDenied,
      readError: liveRuntime.snapshot?.error,
      refresh: liveRuntime.refresh,
      description: fixtureIsolation.fixtureAllowed
        ? "Disconnected design preview; these sample profiles are not current Platform state."
        : liveRuntime.snapshot?.status === "offline"
          ? "Search profiles by name, purpose or the workflow that uses them."
          : !liveRuntime.current && liveRuntime.snapshot
            ? "Showing the last loaded profiles while checking current source state."
            : "Search profiles by name, purpose or the workflow that uses them.",
    },
    request: {
      dirty: requestDirty,
      discardDraft: discardRequestDraft,
      preview: fixtureIsolation.fixtureAllowed,
      options:requestOptions,
      submitAvailable:consoleActionExecutable(fixtureIsolation,"durable-command")&&liveRuntime.current&&liveRuntime.snapshot?.status==="current",
      inspectSampleResult:()=>{if(fixtureIsolation.fixtureAllowed){setRequestResult(modelProfileRequestsPreview()[0]);}},
      available: fixtureIsolation.fixtureAllowed ||
        consoleActionExecutable(fixtureIsolation, "durable-command") &&
        liveRuntime.current && liveRuntime.snapshot?.status === "current" && !liveRuntime.pending,
      recoveryId: fixtureIsolation.fixtureAllowed ? null : liveRuntime.recoveryId,
      onRecovered: (request:ModelProfileRequestProjection) => {liveRuntime.clearRecovery(request.request_id);if(requestDraft.requestId===request.request_id)setRequestResult(request);},
      close: () => {if(!liveRuntime.pending)setRequestOpen(false);},
      draft: requestDraft,
      error: liveRuntime.error,
      references: fixtureIsolation.fixtureAllowed ? modelProfileRequestsPreview() : liveRuntime.snapshot?.requests ?? [],
      latest: requestResult,
      all: fixtureIsolation.fixtureAllowed ? modelProfileRequestsPreview() : liveRuntime.snapshot?.requests ?? [],
      historyAvailable: fixtureIsolation.fixtureAllowed || liveRuntime.snapshot?.mode === "live",
      refresh: liveRuntime.refresh,
      open: requestOpen,
      pending: liveRuntime.pending,
      result: requestResult,
      show: openRequest,
      submit: submitRequest,
      updateDraft: <TKey extends keyof ModelProfileRequestDraft>(
        key: TKey,
        value: ModelProfileRequestDraft[TKey],
      ) => {
        setRequestEdited(true);
        setRequestDraft(current => ({ ...current, [key]: value }));
      },
    },
    requestSupport: {
      close: () => setRequestSupportOpen(false),
      open: requestSupportOpen,
      show: () => setRequestSupportOpen(true),
    },
    selectedProfile,
    selectProfile: (profile: ModelProfileRecord) =>
      setSelectedProfileId(profile.policy.profileId),
  };
}
