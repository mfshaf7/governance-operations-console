"use client";
import { modelReadFailure } from "../../live-runtime/model-read-failure.ts";
import { TerasReadFailure, TerasReadNotice } from "@/teras";
import { useWorkspaceViewState } from "../../../../console-integration/registers/workspace-view-state.ts";
import { useEffect, useMemo, useState } from "react";
import { ModelOperationHistory, operationLabels } from "./model-operation-history.tsx";
import {
  TerasActionButton, TerasActionRow, TerasContentTray, TerasDialog, TerasDialogMetadata, TerasDraftCloseGuardDialog, TerasEmptyState, TerasLoadingState,
  TerasFieldGrid, TerasFieldStack, TerasFilterBar, TerasFactTable, TerasPanel, TerasPanelHeader, TerasPanelStack,
  TerasRecordControlOverviewGrid, TerasRecordControlSummaryPanel, TerasRecordControlActionPanel,
  TerasSelectedPanel, TerasRecordCellText, TerasRecordControlLayout, TerasRecordTable,
  TerasRegisterPanel, TerasRegisterPagination, registerReadRecovery, useRegisterPage, TerasSelectField, TerasStatusPill, type TerasRecordTableColumn,
} from "@/teras";
import { modelEffortLabel } from "../../../../console-integration/governed-ai/model-selection.ts";
import { useModelRuntime } from "../../live-runtime/use-model-runtime.ts";
import {
  terminalModelStates, type ConfigurationSnapshot, type ModelAction, type ModelChoice,
  type ModelRoute,
} from "../../work-model/model-runtime-contract.ts";
import {
  defaultModelScope, effectiveModelRoute, effectiveRouteLabel, eligibleModelIds,
  readRoutingDraft, routingDraftIssue, routingModeHelp, routingInput, workflowTaskLabel, type RoutingMode,
} from "../../work-model/model-runtime-routing.ts";
import { modelRouteRegisterContent, modelRouteHealthLabel, modelRoutingConflictMetadata, modelRoutingMetadata, modelRestorationChanges, modelRuntimeSummaryStatus, modelSelectedRouteMetadata, modelSavedRouteMetadata } from "./model-runtime-control-view-model.ts";

import { useProviderConnections } from "../../live-runtime/use-provider-connections.ts";
import { ModelCapabilityProfilesDialog } from "../dialogs/registrations/model-capability-profiles-dialog.tsx";
import { ModelRegistrationsDialog } from "../dialogs/registrations/model-registrations-dialog.tsx";
import { ProviderConnectionsDialog } from "../dialogs/provider-connections/provider-connections-dialog.tsx";
import { providerPresets } from "../../work-model/provider-connections-contract.ts";

import {linkedTasks, type ModelDestination, type RoutingDestination} from "../../work-model/model-navigation.ts";
import { modelOperationReturn } from "./model-operation-return.ts";

type Runtime = ReturnType<typeof useModelRuntime>;
type Props = { runtime: Runtime; onDirtyChange?: (dirty: boolean) => void; destination: RoutingDestination; navigate: (target:ModelDestination) => void };
export function ModelRuntimeControlSurface({ runtime, onDirtyChange, destination, navigate }: Props) {
  const registry = runtime.registry, config = registry?.configuration.configuration;
  const [dialog, setDialog] = useState<"registration" | "routing" | "activity" | "restore" | "permission" | null>(null);
  const [resumeChooser, setResumeChooser] = useState(Boolean(destination.assignment));
  const [capability, setCapability] = useState(destination.assignment);
  const [returnTarget, setReturnTarget] = useState<{id:string;scope?:string;backend?:string} | null>(null);
  const [focused, setFocused] = useState(Boolean(destination.source));
  const linked = focused ? destination.source : undefined;
  const [linkedSelection, setLinkedSelection] = useState<string | null>(null);
  const [linkedSearch, setLinkedSearch] = useState("");
  const [linkedFilter, setLinkedFilter] = useState("all");
  const [routingTarget, setRoutingTarget] = useState<string | null>(null);
  const [closeRouting, setCloseRouting] = useState(false);
  const [preferredBackendId,setPreferredBackendId]=useState<string|null>(null);
  const [preferredModel,setPreferredModel]=useState<string | undefined>();
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const needsConnections = connectionsOpen || dialog === "registration" || registry?.backends.some(item => item.experimental);
  const connections = useProviderConnections(runtime.refresh, runtime.dataMode === "live" && !runtime.accessDenied, runtime.preview, Boolean(needsConnections), runtime.accessDenied);
  const backendLabels = useMemo(() => Object.fromEntries((registry?.backends ?? []).map(item => {
    const connection = connections.snapshot?.connections.find(value => value.connection_id === item.backend_id);
    const providerLabel = item.provider === "codex-app-server" || item.backend_id === "managed-codex" ? "Codex"
      : item.provider === "ollama" || item.backend_id === "local-ollama" ? "Ollama" : item.provider;
    const label = connection ? connection.name + " · " + providerPresets[connection.provider].label : providerLabel;
    return [item.backend_id, label + (item.experimental ? " · Experimental" : "")];
  })), [registry,connections.snapshot]);
  const [savedSearch, setSavedSearch] = useWorkspaceViewState('model-routing:taskSearch', "");
  const [savedFilter, setSavedFilter] = useWorkspaceViewState('model-routing:settingFilter', "all");
  const [savedScope, setSavedScope] = useWorkspaceViewState<string | null>('model-routing:scope', null);
  const [taskSearch, setTaskSearch] = linked ? [linkedSearch, setLinkedSearch] : [savedSearch, setSavedSearch];
  const [settingFilter, setSettingFilter] = linked ? [linkedFilter, setLinkedFilter] : [savedFilter, setSavedFilter];
  const [selectedScope, setSelectedScope] = linked ? [linkedSelection, setLinkedSelection] : [savedScope, setSavedScope];
  const [mode, setMode] = useState<RoutingMode>("unassigned");
  const [route, setRoute] = useState<ModelRoute>({ primary: { model_id: "", effort: null }, fallbacks: [], on_exhausted: "fail-closed" });
  const [editRevision, setEditRevision] = useState<number | null>(null), [dirty, setDirty] = useState(false);
  const [nextScope, setNextScope] = useState<string | null>(null), [discardGuard, setDiscardGuard] = useState(false);
  const [restoreRevision, setRestoreRevision] = useState(""), [restore, setRestore] = useState<{ revision: number; expected: number } | null>(null);
  const [checkedVersion, setCheckedVersion] = useState<number | null>(null);
  const [changedVersion, setChangedVersion] = useState<number | null>(null);
  const [restoreSnapshot, setRestoreSnapshot] = useState<ConfigurationSnapshot | null>(null);
  const [restoreError, setRestoreError] = useState<ReturnType<typeof modelReadFailure> | null>(null);
  useEffect(() => {
    setChangedVersion(null);
    if (runtime.accessDenied) {
      setRestore(null);
      setRestoreRevision("");
      setRestoreSnapshot(null);
      setRestoreError(null);
      setDialog(current => current === "restore" ? null : current);
      return;
    }
    if (!restore) return;
    const abort = new AbortController();
    setRestoreSnapshot(null);
    setRestoreError(null);
    void runtime.readRevision(restore.revision, AbortSignal.any([abort.signal, AbortSignal.timeout(20_000)])).then(snapshot => {
      if (abort.signal.aborted) return;
      if (snapshot.revision !== restore.revision) throw new Error("Unexpected version.");
      if (snapshot.current_revision !== restore.expected) {
        setChangedVersion(snapshot.current_revision);
        return;
      }
      setRestoreSnapshot(snapshot);
    }).catch(cause => {
      if (!abort.signal.aborted) setRestoreError(modelReadFailure(cause, "Revision unavailable",
        "Couldn’t read the selected version. Check the current version before restoring."));
    });
    return () => abort.abort();
  }, [restore, runtime.readRevision, runtime.accessDenied]);
  useEffect(() => {
    if (dialog !== "routing" || !runtime.fresh) setCheckedVersion(null);
  }, [dialog, runtime.fresh]);
  const checkSettings = async () => {
    setCheckedVersion(null);
    const current = await runtime.refresh().catch(() => null);
    if (current) setCheckedVersion(current.configuration.revision);
  };
  const operation = runtime.operation;
  const outstanding = Boolean(runtime.selectedId && (!operation || !terminalModelStates.has(operation.state)));
  const busy = runtime.pending || outstanding || connections.pending;
  const blocked = !runtime.fresh || !registry || busy || runtime.refreshing;
  const draftBlocked=(!runtime.fresh&&!runtime.preview)||!registry||busy;
  const operationNotice = operation ? operationLabels[operation.state] : "Check the original operation in History.";
  const savedSettings = runtime.preview ? "Compare sample versions. Saving is disabled." :
    "Version " + registry?.configuration.revision + " · Compare previous versions";
  const registeredIds = Object.keys(config?.models ?? {});
  const search = taskSearch.trim().toLowerCase();
  const scopes = useMemo(() => !registry ? [] : linked ? linkedTasks(registry,linked) :
    [defaultModelScope, ...registry.tasks], [registry,linked]);
  const taskRows = useMemo(() => registry ? scopes.filter(task => {
    if (settingFilter !== "all" && effectiveModelRoute(registry, task).setting !== settingFilter) return false;
    if (!search) return true;
    const { model, connection } = modelRouteRegisterContent(registry, task, backendLabels);
    const name = task === defaultModelScope ? "System default" : workflowTaskLabel(task);
    return [name,task,model,connection].join(" ").toLowerCase().includes(search);
  }) : [], [registry, scopes, search, settingFilter, backendLabels]);
  const taskPage = useRegisterPage(taskRows, JSON.stringify([search, settingFilter,linked?.capabilityId]), linked ? "Related workflows" : "Workflow routing");
  const selectedScopeExists = selectedScope && scopes.includes(selectedScope);
  const activeScope = selectedScopeExists && (dirty || taskRows.includes(selectedScope)) ? selectedScope :
    linked && (scopes.length !== 1 || selectedScope) ? undefined : taskPage.rows[0];
  const scope = activeScope ?? defaultModelScope;
  const editScope = dialog === "routing" ? routingTarget ?? scope : scope;
  const isCurrentEditScope = editScope === defaultModelScope || Boolean(registry?.tasks.includes(editScope));
  const scopeInResults = taskRows.includes(scope);
  const eligible = registry ? eligibleModelIds(registry, editScope) : [];
  const issue = registry ? routingDraftIssue(registry, editScope, mode, route) : null;
  const moved = editRevision !== null && registry?.configuration.revision !== editRevision;

  useEffect(() => { onDirtyChange?.(dirty); return () => onDirtyChange?.(false); }, [dirty, onDirtyChange]);
  useEffect(() => {
    if (!config || dirty) return;
    const next = readRoutingDraft(config, editScope); setMode(next.mode); setRoute(next.route); setEditRevision(registry!.configuration.revision);
  }, [config, registry, editScope, dirty]);
  const send = async (action: ModelAction, input: Record<string, unknown>, revision = registry?.configuration.revision) => {
    if (revision === undefined || runtime.preview) return;
    setReturnTarget(null);
    setDialog("activity");
    try {
      const submitted = await runtime.submit(action, input, revision);
      const backend = action === "model.remove" && typeof input.model_id === "string"
        ? config?.models[input.model_id]?.backend_id : undefined;
      setReturnTarget({id:submitted.request_id,scope:action === "routing.save" ? editScope : undefined,backend});
      return true;
    } catch { return false; }
  };
  useEffect(() => {
    if (resumeChooser && registry && (runtime.fresh || runtime.preview)) {
      setResumeChooser(false);
      if (!runtime.selectedId) setDialog("permission");
    }
  }, [resumeChooser, registry, runtime.fresh, runtime.preview, runtime.selectedId]);
  useEffect(() => { if (runtime.selectedId) setDialog("activity"); }, [runtime.selectedId]);
  const changeScope = (id: string) => {
    if (id === selectedScope) return;
    if (dirty) setNextScope(id);
    else setSelectedScope(id);
  };
  const chooseModel = (id: string): ModelChoice => ({ model_id: id, effort: config?.models[id]?.supported_efforts[0] ?? null });
  const updateChoice = (index: number, value: ModelChoice) => {
    setDirty(true); setRoute(current => index < 0 ? { ...current, primary: value } : { ...current, fallbacks: current.fallbacks.map((item, i) => i === index ? value : item) });
  };
  const choiceFields = (choice: ModelChoice, index: number) => {
    const model = config?.models[choice.model_id];
    return <TerasFieldGrid columns={2}>
      <TerasSelectField label={index < 0 ? "Primary model" : "Fallback " + (index + 1)}
        value={choice.model_id} disabled={draftBlocked} onValueChange={id => updateChoice(index, chooseModel(id))}
        options={[{ value: "", label: "Choose a registered model" }, ...eligible.map(id => ({ value: id, label: config!.models[id].model + " · " + backendLabels[config!.models[id].backend_id] }))]} />
      <TerasSelectField label={index < 0 ? "Primary reasoning effort" : `Fallback ${index + 1} reasoning effort`} value={JSON.stringify(choice.effort)} disabled={draftBlocked || !model}
        options={(model?.supported_efforts ?? [null]).map(effort => ({ value: JSON.stringify(effort), label: modelEffortLabel(effort) }))}
        onValueChange={value => updateChoice(index, { ...choice, effort: JSON.parse(value) })} />
    </TerasFieldGrid>;
  };
  const columns: Array<TerasRecordTableColumn<string>> = [
    { key: "workflow", header: "Workflow", intent: "primary", render: task => <TerasRecordCellText title={task === defaultModelScope ? "System default" : workflowTaskLabel(task)} /> },
    {
      key: "selection", header: "Model", intent: "secondary",
      render: task => {
        const { model, connection } = modelRouteRegisterContent(registry!, task, backendLabels);
        return connection ? <TerasRecordCellText title={model} description={connection} /> : model;
      },
    },
    {
      key: "effort", header: "Reasoning / thinking", intent: "secondary",
      render: task => {
        const { effort, fallbacks } = modelRouteRegisterContent(registry!, task, backendLabels);
        return fallbacks ? <TerasRecordCellText title={effort} description={fallbacks} /> : effort;
      },
    },
    { key: "health", header: "Primary health", intent: "secondary", render: task => registry ? modelRouteHealthLabel(registry, task, runtime.health) : "Health unknown" },
    { key: "mode", header: "Setting", intent: "status", render: task => <TerasStatusPill tone="info">{registry ? effectiveModelRoute(registry, task).setting : "Unavailable"}</TerasStatusPill> },
  ];
  const historyDialog = dialog === "activity" && !runtime.accessDenied ? <ModelOperationHistory runtime={runtime}
    onClose={() => { setDialog(null); setReturnTarget(null); }}
    origin={registry && (runtime.fresh || runtime.preview) && !dirty && operation
      ? modelOperationReturn(registry, operation, returnTarget, {
          registration: (backendId,model) => {
            setPreferredBackendId(backendId); setPreferredModel(model); setDialog("registration");
          },
          profile: id => {setCapability(id); setDialog("permission");},
          route: target => {
            if (!scopes.includes(target)) return;
            setSelectedScope(target);
            setRoutingTarget(target);
            setDialog("routing");
          },
          versions: () => {setRestoreRevision(""); setDialog("restore");},
        }, scopes)
      : undefined} /> : null;
  const historyButton = <TerasActionButton emphasis="secondary" size="table-compact" aria-label="Operation history" aria-haspopup="dialog"
    onClick={() => setDialog("activity")}>History</TerasActionButton>;
  if (!registry || !config) return <><TerasPanelStack fill="first"><TerasPanel spacing="normal" layout="header-body-footer" frame="padded" treatment="neutral" fit="fill">
    <TerasPanelHeader kicker="Models & routing" title="Models and routing" statusLabel={runtime.sourceError ? "Unavailable" : "Loading"} statusTone={runtime.sourceError ? "warn" : "info"} />
    {runtime.sourceError ? <TerasReadFailure label="Models and routing unavailable" detail={runtime.sourceError}
      busy={runtime.refreshing} retryLabel={runtime.accessDenied ? "Check access again" : "Retry"}
      onRetry={() => void runtime.refresh().catch(() => undefined)} /> : <TerasLoadingState fill label="Loading models and routing…" />}
    {!runtime.accessDenied && (runtime.selectedId || runtime.sourceError) ? <TerasActionRow>{historyButton}</TerasActionRow> : null}
  </TerasPanel></TerasPanelStack>{historyDialog}</>;
  const routingFailure = registerReadRecovery(taskPage.rows.length, runtime.sourceError ? {
    label: "Retry", message: runtime.sourceError, onRetry: () => void runtime.refresh().catch(() => undefined),
  } : undefined, { title: "Workflow routing", pending: runtime.refreshing });
  const revisions = registry.configuration.history.filter(item => item.revision !== registry.configuration.revision);
  const retained = revisions.find(item => String(item.revision) === restoreRevision);
  const routingConfirmed = registry.routing?.unassigned_behavior === "block";
  const restoreBlocked = !routingConfirmed || draftBlocked || dirty || !retained || runtime.refreshing;
  const versionChanged = restore && (changedVersion !== null || restore.expected !== registry.configuration.revision);
  const comparison = restoreSnapshot ? modelRestorationChanges(config, restoreSnapshot.configuration, backendLabels) : [];
  const closeRestore = () => { setRestore(null); setRestoreSnapshot(null); setRestoreError(null); setChangedVersion(null); };
  const reloadVersions = async () => {
    const next = await runtime.refresh().catch(() => null);
    if (!next) return;
    if (changedVersion !== null && next.configuration.revision < changedVersion) {
      setRestoreError({ label: "Newer settings pending", retryLabel: "Reload current settings", detail: "The latest version isn’t available yet. Try again shortly." });
      return;
    }
    closeRestore();
  };
  const currentCapability = registry.capabilities?.find(item => item.capability_id === linked?.capabilityId);
  const assignmentNote = currentCapability && currentCapability.selected_profile_id !== linked?.profileId
    ? "This profile is not assigned. Changes affect the capability’s workflows." :
    "Choose a workflow to inspect its model and fallback settings.";
  const noLink = Boolean(linked && !scopes.length);
  const unassigned = activeScope && effectiveModelRoute(registry, scope).route === null;
  const routingNotice = "The model service hasn’t confirmed how empty choices are handled. Check the current settings before making changes.";
  const empty = noLink ? "No routing workflow is linked to this profile." : "No workflows match these filters.";
  return <>
    <TerasRecordControlLayout composition="compact-control" mode="overview-register-selected" data-model-runtime-control="true"
      overview={<TerasRecordControlOverviewGrid>
        <TerasRecordControlSummaryPanel kicker="Model summary" title="Models & routing"
          description={runtime.preview ? "Disconnected preview · read-only samples, not current provider or account state." : "Workflow count excludes the system default. Purpose profiles control permission to use AI."}
          surfaceStatus={modelRuntimeSummaryStatus(runtime.fresh, runtime.preview, runtime.sourceError, registry.configuration.revision)}
          metricColumns={3}
          metrics={[
            { id: "backends", label: "Connections", value: Object.keys(config.backends).length },
            { id: "models", label: "Models", value: registeredIds.length },
            { id: "workflows", label: "Workflows", value: registry.tasks.length },
          ]} />
        <TerasRecordControlActionPanel kicker="Model controls" title="Model setup"
          description="Manage models, connections and profiles."
          boundaryKicker={outstanding ? "Current operation" : runtime.sourceError ? "Last verified settings" : "Saved settings"}
          boundaryActions={<TerasActionButton size="table-compact" emphasis="secondary"
            aria-haspopup="dialog" onClick={() => {setRestoreRevision("");setDialog("restore");}}>Versions</TerasActionButton>}
          boundary={outstanding ? operationNotice : runtime.sourceError ? "You can inspect these settings. Changes are paused until the service responds." : savedSettings}
          tone={outstanding || runtime.sourceError ? "warn" : "info"}
          headerActions={historyButton}
          action={<>
            <TerasActionButton aria-haspopup="dialog"
              onClick={() => { setPreferredBackendId(null); setPreferredModel(undefined); setDialog("registration"); }}>Models &amp; connections</TerasActionButton>
            <TerasActionButton emphasis="secondary" aria-haspopup="dialog"
              disabled={draftBlocked || dirty || !registry.capabilities?.length}
              onClick={() => { setCapability(currentCapability?.capability_id); setDialog("permission"); }}>Choose permission profile</TerasActionButton>
          </>} />
      </TerasRecordControlOverviewGrid>}
      register={<TerasRegisterPanel footer={routingFailure.body ? null : noLink ? null : <TerasRegisterPagination density="compact" preferenceKey={linked ? "Related workflows" : "Workflow routing"} label="Workflow routing" offset={taskPage.offset} count={taskPage.rows.length} total={taskRows.length} page={taskPage.page} pending={runtime.refreshing} unavailable={!runtime.fresh && !runtime.preview} recovery={routingFailure.footer} hasPrevious={taskPage.hasPrevious} hasNext={taskPage.hasNext} onPrevious={taskPage.previous} onNext={taskPage.next} nextLabel="Next" />} density="compact-control" kicker="Workflow routing" title={linked ? linked.name : "Choose models by workflow"}
        description={linked ? noLink ? "Model routing is unavailable for this profile." : assignmentNote : "See which model and settings each workflow uses."}
        actions={linked ? <TerasActionButton size="table-compact" emphasis="secondary" disabled={dirty}
          onClick={() => setFocused(false)}>All workflows</TerasActionButton> : undefined}
        filterBar={noLink ? null : <TerasFilterBar search={{ ariaLabel: "Search workflows", onValueChange: setTaskSearch, placeholder: "Search workflow, model or provider…", value: taskSearch }}
          filters={[{ label: "Filter routing setting", value: settingFilter, onValueChange: setSettingFilter, options: [
            { value: "all", label: "All settings" }, ...["Default", "Inherited", "Override", "Unavailable"].map(value => ({ value, label: value })),
          ] }]} />}
        statusLabel={taskRows.length + "/" + scopes.length + " matched"} statusTone="info">
        {routingFailure.body ? routingFailure.body : taskPage.rows.length ? <TerasRecordTable ariaLabel="AI workflow routing" fill columns={columns} rows={taskPage.rows} rowOffset={taskPage.offset} getRowId={task => task} onSelect={changeScope} selectedRowId={activeScope} />
          : <TerasEmptyState fill>{empty}</TerasEmptyState>}
      </TerasRegisterPanel>}
      selected={activeScope ? <TerasSelectedPanel kicker="Selected routing" title={scope === defaultModelScope ? "System default" : workflowTaskLabel(scope)}
        description={scopeInResults ? effectiveRouteLabel(registry, scope, backendLabels) : "This draft is outside the current results."} variant="compact" selected
        status={{ label: dirty ? "Unsaved draft" : runtime.preview ? "Sample" : runtime.fresh ? "Saved configuration" : "Last known settings", tone: dirty || !runtime.fresh && !runtime.preview ? "warn" : "info" }}
        meta={modelSelectedRouteMetadata(registry, scope, runtime.health)}
        action={{ kicker: "Routing settings", title: dirty ? "Continue routing draft" : "Review model choices",
          description: unassigned ? registeredIds.length ? "Choose a registered model to use AI." : "Register a model in Models & connections, then choose it here."
            : "Inspect the primary model, reasoning level and ordered fallbacks for this workflow.",
          node: <TerasActionButton onClick={() => { setRoutingTarget(scope); setDialog("routing"); }}>Review routing</TerasActionButton> }}>
        {scopeInResults && !taskPage.rows.includes(scope) ? <TerasContentTray role="status" description="The selected workflow is on another page." /> : null}
      </TerasSelectedPanel> : <TerasEmptyState fill>{noLink ? "Go back to the profile or browse all workflows." : linked && selectedScope && !selectedScopeExists ? "The previous selection is no longer available. Select a workflow." : "Select a workflow to review its model choices."}</TerasEmptyState>} />
    <ModelRegistrationsDialog preferredBackendId={preferredBackendId} preferredModel={preferredModel} open={dialog === "registration"} onClose={() => {setPreferredBackendId(null);setDialog(null);}}
      runtime={runtime} registry={registry} connections={connections} backendLabels={backendLabels}
      changesBlocked={dirty || busy} onSubmit={send} onOpenConnections={() => setConnectionsOpen(true)} />
    <TerasDialog open={dialog === "routing"} onClose={() => dirty ? setCloseRouting(true) : setDialog(null)} title="Workflow routing"
      description={editScope === defaultModelScope ? "System default · Applies to workflows that inherit these settings." :
        workflowTaskLabel(editScope) + (linked && currentCapability?.selected_profile_id !== linked.profileId ? " · This changes workflow routing independently of the selected permission profile." : "")} kicker="Models & routing"
      width="standard" height="content" contentOverflow="auto"
      actions={<TerasActionButton emphasis="secondary" onClick={() => dirty ? setCloseRouting(true) : setDialog(null)}>Back to Models & routing</TerasActionButton>}>
      <TerasFieldStack spacing="normal">
      <TerasContentTray kicker="Effective saved route"><TerasDialogMetadata ariaLabel="Effective saved route" items={modelSavedRouteMetadata(registry, editScope, backendLabels).map(({label, ...fact}) => ({...fact, label: String(label)}))} /></TerasContentTray>
          {routingConfirmed ? <TerasFieldStack spacing="normal">
            <TerasSelectField label="Selection mode" helper={routingModeHelp(registry, editScope, mode, backendLabels)} disabled={draftBlocked} value={mode}
              options={[...(editScope !== defaultModelScope ? [{ value: "inherit" as const, label: "Use inherited settings" }] : []), { value: "configured" as const, label: "Choose registered models" }, { value: "unassigned" as const, label: "Leave unassigned" }]}
              onValueChange={value => { setMode(value); setDirty(true); }} />
            {mode === "configured" ? <>
              {choiceFields(route.primary, -1)}
              {route.fallbacks.map((choice, index) => <TerasFieldStack key={index}>
                {choiceFields(choice, index)}
                <TerasActionRow>
                  <TerasActionButton size="table-compact" emphasis="secondary" disabled={draftBlocked || index === 0} onClick={() => { const values = [...route.fallbacks]; [values[index - 1], values[index]] = [values[index], values[index - 1]]; setRoute({ ...route, fallbacks: values }); setDirty(true); }}>Move up</TerasActionButton>
                  <TerasActionButton size="table-compact" emphasis="secondary" disabled={draftBlocked || index === route.fallbacks.length - 1} onClick={() => { const values = [...route.fallbacks]; [values[index + 1], values[index]] = [values[index], values[index + 1]]; setRoute({ ...route, fallbacks: values }); setDirty(true); }}>Move down</TerasActionButton>
                  <TerasActionButton size="table-compact" emphasis="secondary" disabled={draftBlocked} onClick={() => { setRoute({ ...route, fallbacks: route.fallbacks.filter((_, i) => i !== index) }); setDirty(true); }}>Remove fallback</TerasActionButton>
                </TerasActionRow>
              </TerasFieldStack>)}
              <TerasActionRow><TerasActionButton emphasis="secondary" disabled={draftBlocked || route.fallbacks.length >= 4} onClick={() => { setRoute({ ...route, fallbacks: [...route.fallbacks, { model_id: "", effort: null }] }); setDirty(true); }}>Add fallback</TerasActionButton></TerasActionRow>
              <TerasFactTable ariaLabel="Routing details" items={modelRoutingMetadata(issue)} />
            </> : null}
          </TerasFieldStack> : <TerasReadNotice title="Routing unavailable" reason={routingNotice} />}
            {moved ? <TerasFactTable ariaLabel="Routing details" items={modelRoutingConflictMetadata()} /> : null}
            {runtime.refreshing ? <TerasLoadingState announceOnly label="Checking current settings…" />
              : runtime.sourceError ? <TerasReadNotice title="Couldn’t check current settings"
                  reason="Showing the last verified settings. Check again before saving." />
              : !moved && checkedVersion === registry.configuration.revision
                ? <TerasContentTray role="status" description={`Version ${checkedVersion} is current.` + (dirty ? " Your draft is still unsaved." : "")} /> : null}
            <TerasActionRow>
              <TerasActionButton busy={runtime.refreshing} busyLabel="Checking…" disabled={busy || runtime.preview}
                emphasis="secondary" onClick={() => void checkSettings()}>Check current settings</TerasActionButton>
              <TerasActionButton disabled={!routingConfirmed || blocked || !isCurrentEditScope || !dirty || Boolean(issue) || moved || editRevision === null} onClick={async () => {
                if (!routingConfirmed || !config || editRevision === null) return;
                if (await send("routing.save", routingInput(config, editScope, mode, route), editRevision)) setDirty(false);
              }}>Save routing</TerasActionButton>
              <TerasActionButton disabled={!dirty || runtime.pending || runtime.refreshing} emphasis="secondary" onClick={() => setDiscardGuard(true)}>Discard draft</TerasActionButton>
            </TerasActionRow>
          </TerasFieldStack>
    </TerasDialog>
    {historyDialog}
    {dialog === "restore" && !restore ? <TerasDialog open onClose={() => setDialog(null)}
      title="Configuration versions" kicker="Saved settings" width="standard" height="content" contentOverflow="auto"
      description={runtime.preview ? "Compare sample versions. Restoring is disabled." : "Compare the whole configuration with a saved version before restoring."}
      actions={<>
        <TerasActionButton emphasis="secondary" onClick={() => setDialog(null)}>Back to Models &amp; routing</TerasActionButton>
        <TerasActionButton disabled={restoreBlocked} onClick={() => {
          if (retained && !restoreBlocked) setRestore({ revision: retained.revision, expected: registry.configuration.revision });
        }}>Compare versions</TerasActionButton>
      </>}>
      {dirty ? <TerasEmptyState>Save or discard your routing draft before restoring settings.</TerasEmptyState>
        : busy ? <TerasEmptyState>Finish the current operation before restoring settings.</TerasEmptyState>
        : draftBlocked ? <TerasEmptyState>Current settings are unavailable. Check the model service and try again.</TerasEmptyState>
        : !routingConfirmed ? <TerasReadNotice title="Routing unavailable" reason={routingNotice} />
        : !revisions.length ? <TerasEmptyState>No earlier configuration is available to restore.</TerasEmptyState>
        : <TerasFieldStack spacing="normal">
          <TerasContentTray kicker={"Current version · " + registry.configuration.revision}
            description="Restore models, connections, routing and profile assignments. Empty choices leave workflows without AI. API keys and permission policies stay unchanged." />
          <TerasSelectField label="Previous version" value={retained ? restoreRevision : ""}
            options={[{ value: "", label: "Choose a version" }, ...revisions.map(item => ({ value: String(item.revision), label: "Version " + item.revision }))]}
            onValueChange={setRestoreRevision} /></TerasFieldStack>}
    </TerasDialog> : null}
    {dialog==="permission"?<ModelCapabilityProfilesDialog registry={registry} preview={runtime.preview} blocked={blocked} pending={runtime.pending}
      initialCapabilityId={capability} onClose={() => setDialog(null)}
      onOpenProfiles={(capabilityId,profileId) => navigate({view:"profiles",assignment:capabilityId,profile:{capabilityId,profileId}})} onSubmit={(input,revision)=>send("profile.assign",input,revision)}/>:null}
    <ProviderConnectionsDialog preview={runtime.preview} open={connectionsOpen} registryFresh={runtime.fresh} registryBusy={runtime.refreshing} onClose={() => setConnectionsOpen(false)} runtime={connections} registry={registry} changesBlocked={dirty || runtime.pending || outstanding || (!runtime.fresh&&!runtime.preview)}
      onContinueRegistration={id=>{setConnectionsOpen(false);setPreferredBackendId(id);setPreferredModel(undefined);setDialog("registration");void runtime.refresh().catch(()=>undefined);}} />
    <TerasDraftCloseGuardDialog kicker="Routing draft" title="Discard unsaved changes?" description="The saved model settings remain unchanged until you submit new settings."
      open={nextScope !== null || discardGuard || closeRouting} keepEditingLabel="Keep editing" leaveLabel="Discard draft"
      onKeepEditing={() => { setNextScope(null); setDiscardGuard(false); setCloseRouting(false); }} onLeave={() => { setDirty(false); if (nextScope) { setSelectedScope(nextScope); setRoutingTarget(nextScope); } setNextScope(null); setDiscardGuard(false); if (closeRouting) setDialog(null); setCloseRouting(false); }} />
    {restore ? <TerasDialog open onClose={closeRestore} title={"Version " + restore.expected + " → Version " + restore.revision} kicker="Compare configuration"
      width="standard" height="content" contentOverflow="auto"
      description={(runtime.preview ? "Sample comparison. " : "") + "Restoring creates a new version of the entire configuration. Keys, policies and previous versions stay unchanged."}
      actions={<>
        <TerasActionButton emphasis="secondary" disabled={runtime.refreshing} onClick={closeRestore}>Back to versions</TerasActionButton>
        {versionChanged ? <TerasActionButton busy={runtime.refreshing} busyLabel="Reloading…" disabled={busy || runtime.preview}
          emphasis="secondary" onClick={() => void reloadVersions()}>Reload current settings</TerasActionButton> : null}
        <TerasActionButton disabled={runtime.preview || !restoreSnapshot || restoreBlocked || blocked || restore.expected !== registry.configuration.revision || !comparison.length}
          onClick={() => { if (restoreSnapshot && !runtime.preview && !restoreBlocked && !blocked && restore.expected === registry.configuration.revision && comparison.length) { void send("routing.rollback", { revision: restore.revision }, restore.expected); closeRestore(); } }}>Restore configuration</TerasActionButton>
      </>}>
      {versionChanged ? <TerasFieldStack>
        <TerasContentTray kicker="Settings changed" description="This comparison is out of date. Reload the current settings and compare versions again before restoring." />
        {runtime.refreshing ? <TerasLoadingState announceOnly label="Reloading current settings…" />
          : runtime.sourceError ? <TerasReadNotice title="Couldn’t reload current settings" reason="Check your connection and try again." />
          : restoreError ? <TerasReadNotice title={restoreError.label} reason={restoreError.detail} /> : null}
      </TerasFieldStack>
        : restoreError ? <TerasReadFailure {...restoreError} onRetry={() => setRestore({ ...restore })} />
        : restoreSnapshot ? (() => {
          const changes = comparison;
          return changes.length ? <TerasDialogMetadata ariaLabel="Settings affected by restoration" items={changes} />
            : <TerasEmptyState>No routing, registration or permission changes were reported between these revisions.</TerasEmptyState>;
        })() : <TerasLoadingState label="Reading the retained revision…" skeleton="details" />}
    </TerasDialog> : null}
  </>;
}
