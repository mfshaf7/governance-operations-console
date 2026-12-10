"use client";
import { useWorkspaceViewState } from "../../../../console-integration/registers/workspace-view-state.ts";
import { useEffect, useMemo, useState } from "react";
import { openExternalConsoleRoute } from "../../../../console-integration/external-route.ts";
import {
  TerasActionButton, TerasActionRow, TerasContentTray, TerasDialog, TerasDialogMetadata, TerasTextField, TerasDraftCloseGuardDialog, TerasEmptyState, TerasLoadingState,
  TerasFieldGrid, TerasFieldStack, TerasFilterBar, TerasMetadataList, TerasPanel, TerasPanelHeader, TerasPanelStack,
  TerasRecordControlOverviewGrid, TerasRecordControlSummaryPanel, TerasRecordControlActionPanel,
  TerasSelectedPanel, TerasRecordCellText, TerasRecordControlLayout, TerasRecordTable,
  TerasRegisterPanel, TerasRegisterPagination, useRegisterPage, TerasTechnicalDetails, TerasSelectField, TerasStatusPill, type TerasRecordTableColumn,
} from "@/teras";
import { modelEffortLabel } from "../../../../console-integration/governed-ai/model-selection.ts";
import { useModelRuntime } from "../../live-runtime/use-model-runtime.ts";
import {
  assertModelConfiguration, terminalModelStates, type ConfigurationSnapshot, type ModelAction, type ModelChoice,
  type ModelRoute, type ModelRuntimeOperation,
} from "../../work-model/model-runtime-contract.ts";
import {
  defaultModelScope, effectiveModelRoute, effectiveRouteLabel, eligibleModelIds,
  readRoutingDraft, routingDraftIssue, routingInput, workflowTaskLabel, type RoutingMode,
} from "../../work-model/model-runtime-routing.ts";
import { modelAccountChallengeMetadata, modelOperationGuidance, modelRouteRegisterContent, modelRouteHealthLabel, modelOperationMetadata, modelOwnerErrorMetadata, modelRoutingConflictMetadata, modelRoutingMetadata, modelRestorationChanges, modelRuntimeSummaryStatus, modelSelectedRouteMetadata, modelSavedRouteMetadata } from "./model-runtime-control-view-model.ts";

import { useProviderConnections } from "../../live-runtime/use-provider-connections.ts";
import { ModelCapabilityProfilesDialog } from "../dialogs/registrations/model-capability-profiles-dialog.tsx";
import { ModelRegistrationsDialog } from "../dialogs/registrations/model-registrations-dialog.tsx";
import { ProviderConnectionsDialog } from "../dialogs/provider-connections/provider-connections-dialog.tsx";
import { providerPresets } from "../../work-model/provider-connections-contract.ts";

type Runtime = ReturnType<typeof useModelRuntime>;
type Props = { runtime: Runtime; onDirtyChange?: (dirty: boolean) => void; onOpenProfiles: () => void };
const operationLabels: Record<ModelRuntimeOperation["state"], string> = {
  queued: "Queued", running: "Source verification in progress", "awaiting-account": "Account sign-in needed",
  retryable: "Retry available", unknown: "Completion unconfirmed", blocked: "Source evidence needs review",
  completed: "Confirmed by service", cancelled: "Cancelled", rejected: "Request rejected",
};
const operationOutcomeFilters = [{ value: "all", label: "All outcomes" },
  ...Object.entries(operationLabels).map(([value, label]) => ({ value, label }))];
const actionLabels: Record<ModelAction, string> = {
  "backend.register": "Register backend", "backend.remove": "Remove backend", "model.register": "Verify model",
  "model.remove": "Remove model", "profile.assign": "Select permission profile", "routing.save": "Save model routing", "routing.rollback": "Restore settings",
  "account.login.start": "Connect account", "account.login.cancel": "Cancel account sign-in",
};

export function ModelRuntimeControlSurface({ runtime, onDirtyChange, onOpenProfiles }: Props) {
  const registry = runtime.registry, config = registry?.configuration.configuration;
  const connections = useProviderConnections(runtime.refresh, runtime.dataMode === "live", runtime.preview);
  const [dialog, setDialog] = useState<"registration" | "routing" | "activity" | "permission" | null>(null);
  const [routingTarget, setRoutingTarget] = useState<string | null>(null);
  const [closeRouting, setCloseRouting] = useState(false);
  const [preferredBackendId,setPreferredBackendId]=useState<string|null>(null);
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const backendLabels = Object.fromEntries((registry?.backends ?? []).map(item => {
    const connection = connections.snapshot?.connections.find(value => value.connection_id === item.backend_id);
    const providerLabel = item.provider === "codex-app-server" || item.backend_id === "managed-codex" ? "Codex"
      : item.provider === "ollama" || item.backend_id === "local-ollama" ? "Ollama" : item.provider;
    const label = connection ? connection.name + " · " + providerPresets[connection.provider].label : providerLabel;
    return [item.backend_id, label + (item.experimental ? " · Experimental" : "")];
  }));
  const [taskSearch, setTaskSearch] = useWorkspaceViewState('model-routing:taskSearch', "");
  const [settingFilter, setSettingFilter] = useWorkspaceViewState('model-routing:settingFilter', "all");
  const [selectedScope, setSelectedScope] = useWorkspaceViewState<string | null>('model-routing:scope', null);
  const [mode, setMode] = useState<RoutingMode>("source");
  const [route, setRoute] = useState<ModelRoute>({ primary: { model_id: "", effort: null }, fallbacks: [], on_exhausted: "fail-closed" });
  const [editRevision, setEditRevision] = useState<number | null>(null), [dirty, setDirty] = useState(false);
  const [nextScope, setNextScope] = useState<string | null>(null), [reloadGuard, setReloadGuard] = useState(false);
  const [restoreRevision, setRestoreRevision] = useState(""), [restore, setRestore] = useState<{ revision: number; expected: number } | null>(null);
  const [restoreSnapshot, setRestoreSnapshot] = useState<ConfigurationSnapshot | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  useEffect(() => {
    if (!restore) return;
    const abort = new AbortController();
    setRestoreSnapshot(null);
    setRestoreError(null);
    void fetch("/api/model-operations/runtime/configuration/" + restore.revision, { cache: "no-store", signal: abort.signal }).then(async response => {
      if (!response.ok) throw new Error("This retained revision could not be read.");
      const snapshot = assertModelConfiguration(await response.json());
      if (snapshot.revision !== restore.revision || snapshot.current_revision !== restore.expected) throw new Error("Settings changed. Reopen the restoration review.");
      if (!abort.signal.aborted) setRestoreSnapshot(snapshot);
    }).catch(cause => {
      if (!abort.signal.aborted) setRestoreError(cause instanceof Error ? cause.message : "This retained revision could not be read.");
    });
    return () => abort.abort();
  }, [restore]);
  const operation = runtime.operation;
  const outstanding = Boolean(runtime.selectedId && (!operation || !terminalModelStates.has(operation.state)));
  const busy = runtime.pending || outstanding || connections.pending;
  const blocked = !runtime.fresh || !registry || busy;
  const draftBlocked=(!runtime.fresh&&!runtime.preview)||!registry||busy;
  const operationNotice = operation ? operationLabels[operation.state] : "Check the original operation in History.";
  const savedSettings = runtime.preview ? "Sample settings are editable in preview. Saving is disabled."
    : "Routing changes apply after you save them. Permission profiles still apply.";
  const registeredIds = Object.keys(config?.models ?? {});
  const search = taskSearch.trim().toLowerCase();
  const taskRows = useMemo(() => registry ? [defaultModelScope, ...registry.tasks].filter(task =>
    (task === defaultModelScope ? "System default" : workflowTaskLabel(task) + " " + task).toLowerCase().includes(search) &&
    (settingFilter === "all" || effectiveModelRoute(registry, task).setting === settingFilter)) : [],
  [registry, search, settingFilter]);
  const taskPage = useRegisterPage(taskRows, JSON.stringify([search, settingFilter]), "Workflow routing");
  const selectedScopeExists = selectedScope === defaultModelScope || Boolean(selectedScope && registry?.tasks.includes(selectedScope));
  const activeScope = selectedScopeExists ? selectedScope : taskPage.rows[0];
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
    setDialog("activity");
    try { await runtime.submit(action, input, revision); return true; } catch { return false; }
  };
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
    { key: "health", header: "Primary health", intent: "secondary", render: task => registry ? modelRouteHealthLabel(registry, task) : "Health unknown" },
    { key: "mode", header: "Setting", intent: "status", render: task => <TerasStatusPill tone="info">{registry ? effectiveModelRoute(registry, task).setting : "Unavailable"}</TerasStatusPill> },
  ];
  if (!registry || !config) return <TerasPanelStack fill="first"><TerasPanel spacing="normal" layout="header-body-footer" frame="padded" treatment="neutral" fit="fill">
    <TerasPanelHeader kicker="Models & routing" title="Models and routing" statusLabel={runtime.sourceError ? "Unavailable" : "Loading"} statusTone={runtime.sourceError ? "warn" : "info"} />
    {runtime.sourceError ? <TerasEmptyState fill>{runtime.sourceError}</TerasEmptyState> : <TerasLoadingState fill label="Loading models and routing…" />}
    {runtime.sourceError ? <TerasActionRow><TerasActionButton emphasis="secondary" onClick={() => void runtime.refresh().catch(() => undefined)}>Retry models and routing</TerasActionButton></TerasActionRow> : null}
  </TerasPanel>{runtime.selectedId || runtime.records.length ? <ModelRuntimeActivity runtime={runtime} /> : null}</TerasPanelStack>;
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
          description="Connect a provider before registering its models."
          boundaryKicker={runtime.sourceError ? "Model service" : outstanding ? "Current operation" : "Saved settings"}
          boundary={runtime.sourceError ?? (outstanding ? operationNotice : savedSettings)}
          tone={outstanding || runtime.sourceError ? "warn" : "info"}
          headerActions={<TerasActionButton emphasis="secondary" size="table-compact" aria-label="Operation history" aria-haspopup="dialog"
            onClick={() => setDialog("activity")}>History</TerasActionButton>}
          action={<>
            <TerasActionButton aria-haspopup="dialog"
              onClick={() => { setPreferredBackendId(null); setDialog("registration"); }}>Models &amp; connections</TerasActionButton>
            <TerasActionButton emphasis="secondary" aria-haspopup="dialog"
              disabled={draftBlocked || dirty || !registry.capabilities?.length}
              onClick={() => setDialog("permission")}>Choose permission profile</TerasActionButton>
          </>} />
      </TerasRecordControlOverviewGrid>}
      register={<TerasRegisterPanel footer={<TerasRegisterPagination density="compact" label="Workflow routing" offset={taskPage.offset} count={taskPage.rows.length} total={taskRows.length} page={taskPage.page} pending={runtime.refreshing} unavailable={!runtime.fresh && !runtime.preview} recovery={runtime.sourceError ? { label: "Retry", message: runtime.sourceError, onRetry: () => void runtime.refresh().catch(() => undefined) } : undefined} hasPrevious={taskPage.hasPrevious} hasNext={taskPage.hasNext} onPrevious={taskPage.previous} onNext={taskPage.next} nextLabel="Next" />} density="compact-control" kicker="Workflow routing" title="Choose models by workflow"
        description="See which model and settings each workflow uses."
        filterBar={<TerasFilterBar search={{ ariaLabel: "Search workflows", onValueChange: setTaskSearch, placeholder: "Search workflows...", value: taskSearch }}
          filters={[{ label: "Filter routing setting", value: settingFilter, onValueChange: setSettingFilter, options: [
            { value: "all", label: "All settings" }, ...["Default", "Inherited", "Override", "Unavailable"].map(value => ({ value, label: value })),
          ] }]} />}
        statusLabel={`${taskRows.length}/${registry.tasks.length+1} matched`} statusTone="info">
        {taskPage.rows.length ? <TerasRecordTable ariaLabel="AI workflow routing" fill columns={columns} rows={taskPage.rows} rowOffset={taskPage.offset} getRowId={task => task} onSelect={changeScope} selectedRowId={activeScope} />
          : <TerasEmptyState fill>No workflows match these filters.</TerasEmptyState>}
      </TerasRegisterPanel>}
      selected={activeScope ? <TerasSelectedPanel kicker="Selected routing" title={scope === defaultModelScope ? "System default" : workflowTaskLabel(scope)}
        description={scopeInResults ? effectiveRouteLabel(registry, scope, backendLabels) : "This selection is outside the current results."} variant="compact" selected
        status={{ label: dirty ? "Unsaved draft" : runtime.preview ? "Sample" : runtime.fresh ? "Saved configuration" : "Last known settings", tone: dirty || !runtime.fresh && !runtime.preview ? "warn" : "info" }}
        meta={modelSelectedRouteMetadata(registry, scope)}
        action={{ kicker: "Routing settings", title: dirty ? "Continue routing draft" : "Review model choices",
          description: "Inspect the primary model, reasoning level and ordered fallbacks for this workflow.",
          node: <TerasActionButton onClick={() => { setRoutingTarget(scope); setDialog("routing"); }}>Review routing</TerasActionButton> }}>
        {scopeInResults && !taskPage.rows.includes(scope) ? <TerasContentTray role="status" description="The selected workflow is on another page." /> : null}
      </TerasSelectedPanel> : <TerasEmptyState fill>Select a workflow to review its model choices.</TerasEmptyState>} />
    <ModelRegistrationsDialog preferredBackendId={preferredBackendId} open={dialog === "registration"} onClose={() => {setPreferredBackendId(null);setDialog(null);}}
      runtime={runtime} registry={registry} connections={connections} backendLabels={backendLabels}
      changesBlocked={dirty || busy} onSubmit={send} onOpenConnections={() => setConnectionsOpen(true)} />
    <TerasDialog open={dialog === "routing"} onClose={() => dirty ? setCloseRouting(true) : setDialog(null)} title="Workflow routing"
      description={editScope === defaultModelScope ? "System default" : workflowTaskLabel(editScope)} kicker="Models & routing"
      width="standard" height="content" contentOverflow="auto"
      actions={<TerasActionButton emphasis="secondary" onClick={() => dirty ? setCloseRouting(true) : setDialog(null)}>Back to Models & routing</TerasActionButton>}>
      <TerasFieldStack spacing="normal">
      <TerasContentTray kicker="Effective saved route"><TerasDialogMetadata ariaLabel="Effective saved route" items={modelSavedRouteMetadata(registry, editScope, backendLabels).map(({label, ...fact}) => ({...fact, label: String(label)}))} /></TerasContentTray>
          <TerasFieldStack spacing="normal">
            <TerasSelectField label="Selection mode" helper="Only registered models permitted for every affected workflow are shown." disabled={draftBlocked} value={mode}
              options={[...(editScope !== defaultModelScope ? [{ value: "inherit" as const, label: "Use inherited settings" }] : []), { value: "source" as const, label: "Use the purpose profile’s model" }, { value: "configured" as const, label: "Choose registered models" }]}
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
              <TerasMetadataList shape="list" items={modelRoutingMetadata(issue)} />
            </> : null}
            {moved ? <TerasMetadataList shape="list" items={modelRoutingConflictMetadata()} /> : null}
            <TerasActionRow>
              <TerasActionButton disabled={runtime.pending || runtime.preview} emphasis="secondary" onClick={() => void runtime.refresh().catch(() => undefined)}>Check current settings</TerasActionButton>
              <TerasActionButton disabled={blocked || !isCurrentEditScope || !dirty || Boolean(issue) || moved || editRevision === null} onClick={async () => {
                if (!config || editRevision === null) return;
                if (await send("routing.save", routingInput(config, editScope, mode, route), editRevision)) setDirty(false);
              }}>Save routing</TerasActionButton>
              <TerasActionButton disabled={!dirty || runtime.pending} emphasis="secondary" onClick={() => setReloadGuard(true)}>Discard draft and reload</TerasActionButton>
            </TerasActionRow>
          </TerasFieldStack>
          </TerasFieldStack>
    </TerasDialog>
    <TerasDialog open={dialog === "activity"} onClose={() => setDialog(null)} title="Model operation history"
      kicker="Models & routing" width="wide" height="fill" contentOverflow="hidden"
      actions={<TerasActionButton emphasis="secondary" onClick={() => setDialog(null)}>Back to Models & routing</TerasActionButton>}>
      <TerasFieldStack overflow="auto">
      <ModelRuntimeActivity runtime={runtime} />
      <TerasPanel frame="padded" treatment="neutral" spacing="compact">
        <TerasPanelHeader kicker="Configuration history" title="Restore previous settings" description="Restoration creates a new revision; existing history is retained." />
            <TerasSelectField label="Previous configuration" value={restoreRevision} disabled={blocked || dirty}
              options={[{ value: "", label: "Choose a retained revision" }, ...registry.configuration.history.filter(item => item.revision !== registry.configuration.revision).map(item => ({ value: String(item.revision), label: "Revision " + item.revision }))]} onValueChange={setRestoreRevision} />
            <TerasActionRow><TerasActionButton emphasis="secondary" disabled={blocked || dirty || !restoreRevision} onClick={() => setRestore({ revision: Number(restoreRevision), expected: registry.configuration.revision })}>Review restoration</TerasActionButton></TerasActionRow>
      </TerasPanel>
          </TerasFieldStack>
    </TerasDialog>
    {dialog==="permission"?<ModelCapabilityProfilesDialog registry={registry} preview={runtime.preview} blocked={blocked} pending={runtime.pending}
      onClose={() => setDialog(null)} onOpenProfiles={() => { setDialog(null); onOpenProfiles(); }} onSubmit={(input,revision)=>send("profile.assign",input,revision)}/>:null}
    <ProviderConnectionsDialog preview={runtime.preview} open={connectionsOpen} onClose={() => setConnectionsOpen(false)} runtime={connections} registry={registry} changesBlocked={dirty || runtime.pending || outstanding || (!runtime.fresh&&!runtime.preview)}
      onContinueRegistration={id=>{setConnectionsOpen(false);setPreferredBackendId(id);setDialog("registration");void runtime.refresh().catch(()=>undefined);}} />
    <TerasDraftCloseGuardDialog kicker="Routing draft" title="Discard unsaved changes?" description="The saved model settings remain unchanged until you submit new settings."
      open={nextScope !== null || reloadGuard || closeRouting} keepEditingLabel="Keep editing" leaveLabel="Discard draft"
      onKeepEditing={() => { setNextScope(null); setReloadGuard(false); setCloseRouting(false); }} onLeave={() => { setDirty(false); if (nextScope) { setSelectedScope(nextScope); setRoutingTarget(nextScope); } setNextScope(null); setReloadGuard(false); if (closeRouting) setDialog(null); setCloseRouting(false); }} />
    {restore ? <TerasDialog open onClose={() => setRestore(null)} title={`Review revision ${restore.revision}`} kicker="Configuration history"
      width="standard" height="content" contentOverflow="auto"
      description="Confirming creates a new revision. The current revision and its operation history remain available."
      actions={<>
        <TerasActionButton emphasis="secondary" onClick={() => setRestore(null)}>Cancel</TerasActionButton>
        <TerasActionButton disabled={!restoreSnapshot || blocked || restore.expected !== registry.configuration.revision}
          onClick={() => { if (restoreSnapshot) void send("routing.rollback", { revision: restore.revision }, restore.expected); setRestore(null); }}>Restore settings</TerasActionButton>
      </>}>
      {restore.expected !== registry.configuration.revision ? <TerasContentTray kicker="Settings changed" description="Close this review and compare the retained revision with the current settings again." />
        : restoreError ? <TerasContentTray kicker="Revision unavailable" description={restoreError}
        actions={<TerasActionButton emphasis="secondary" onClick={() => setRestore({ ...restore })}>Retry revision</TerasActionButton>} />
        : restoreSnapshot ? (() => {
          const changes = modelRestorationChanges(config, restoreSnapshot.configuration, backendLabels);
          return changes.length ? <TerasDialogMetadata ariaLabel="Settings affected by restoration" items={changes} />
            : <TerasEmptyState>No routing, registration or permission changes were reported between these revisions.</TerasEmptyState>;
        })() : <TerasLoadingState label="Reading the retained revision…" skeleton="details" />}
    </TerasDialog> : null}
  </>;
}

function ModelRuntimeActivity({ runtime }: { runtime: Runtime }) {
  const operation = runtime.operation, login = operation?.state === "awaiting-account" ? operation.account_login : null;
  const [lookupOpen, setLookupOpen] = useState(false);
  const [reference, setReference] = useState("");
  const historyLocked = runtime.pending || Boolean(runtime.selectedId && !runtime.lookupMissing && (!operation || !terminalModelStates.has(operation.state)));
  return <TerasPanel frame="padded" treatment="neutral" overflow="auto" spacing="compact">
    <TerasPanelHeader busy={runtime.pending || runtime.refreshing} busyLabel="Reading model operations…" kicker="Operation activity" title={operation ? actionLabels[operation.request.action] : "Operation progress"} statusLabel={runtime.preview && operation ? "Sample outcome" : operation ? operationLabels[operation.state] : runtime.selectedId ? "Unconfirmed" : "No operation selected"}
      statusTone={runtime.preview ? "info" : operation?.state === "completed" ? "ok" : runtime.error || operation && ["unknown", "blocked", "rejected"].includes(operation.state) ? "warn" : "info"} />
    <TerasFieldStack>
      {runtime.preview ? <TerasContentTray kicker="Design preview" description="Sample operations for inspection." />:null}
      {runtime.error ? <TerasMetadataList shape="list" items={modelOwnerErrorMetadata(runtime.error)} /> : null}
      {operation ? <TerasFieldStack spacing="normal"><TerasContentTray kicker="What happens next" description={modelOperationGuidance(operation)} />{login ? <TerasMetadataList shape="list" items={modelAccountChallengeMetadata(operation)} /> : null}<TerasTechnicalDetails items={modelOperationMetadata(operation)} /></TerasFieldStack> : runtime.selectedId && !runtime.error ? <TerasLoadingState label="Loading original model operation…" skeleton="details" /> : null}
      <TerasActionRow>
        {login?.verification_url ? <TerasActionButton disabled={runtime.preview} onClick={() => openExternalConsoleRoute(login.verification_url)}>Open account sign-in</TerasActionButton> : null}
        {operation?.state === "retryable" ? <TerasActionButton disabled={runtime.preview||runtime.pending} onClick={() => void runtime.control("retry")}>Retry original intent</TerasActionButton> : null}
        {operation && ["reconcile-original-operation", "review-owner-evidence"].includes(operation.next_action) ? <TerasActionButton disabled={runtime.preview||runtime.pending} onClick={() => void runtime.control("reconcile")}>Reconcile original operation</TerasActionButton> : null}
        {operation && ["awaiting-account", "retryable"].includes(operation.state) ? <TerasActionButton emphasis="secondary" disabled={runtime.preview||runtime.pending} onClick={() => void runtime.control("cancel")}>Cancel operation</TerasActionButton> : null}
        {historyLocked && runtime.selectedId ? <TerasActionButton emphasis="secondary" disabled={runtime.pending} onClick={() => void runtime.checkOriginal()}>Check original request</TerasActionButton> : null}
        {operation && terminalModelStates.has(operation.state) || runtime.selectedId && runtime.lookupMissing ? <TerasActionButton emphasis="secondary" disabled={runtime.pending} onClick={runtime.clearSelection}>Clear selection</TerasActionButton> : null}
      </TerasActionRow>
      <TerasRegisterPanel density="compact-control" title="Recorded operations" kicker="History"
        description="Select an operation to see its result and any available recovery actions."
        filterBar={<TerasFilterBar
          search={{ ariaLabel: "Search model operations", placeholder: "Search model, connection ID or reference…", value: runtime.historySearch, onValueChange: runtime.setHistorySearch }}
          filters={[{ label: "Filter operation outcome", value: runtime.historyOutcome, onValueChange: runtime.setHistoryOutcome, options: operationOutcomeFilters }]} />}
        actions={<TerasActionButton emphasis="secondary" disabled={historyLocked} onClick={() => setLookupOpen(value => !value)}>{lookupOpen ? "Hide lookup" : "Find by reference"}</TerasActionButton>}
        footer={runtime.records.length || runtime.history.hasPrevious || runtime.history.hasNext || runtime.history.issue ?
          <TerasRegisterPagination density="compact" label="Model operation history" disabled={runtime.pending}
            offset={runtime.history.offset} count={runtime.records.length} page={runtime.history.page}
            pending={runtime.history.pending} unavailable={Boolean(runtime.history.issue)} hideControls={Boolean(runtime.history.issue)}
            recovery={runtime.history.issue ? { label: runtime.history.issue.firstPage ? "Refresh first page" : "Retry",
              message: runtime.history.issue.message, onRetry: runtime.history.retry } : undefined}
            hasPrevious={runtime.history.hasPrevious} hasNext={runtime.history.hasNext}
            onPrevious={runtime.history.previous} onNext={runtime.history.next} nextLabel="Next" /> : undefined}>
        <TerasFieldStack>
          {lookupOpen ? <TerasContentTray kicker="Original operation" description="Paste the request reference from the operation’s Technical details.">
            <TerasTextField label="Operation reference" value={reference} onValueChange={setReference} />
            <TerasActionButton emphasis="secondary" disabled={historyLocked || !reference.trim()} onClick={() => void runtime.selectOperation(reference.trim())}>Read operation</TerasActionButton>
          </TerasContentTray> : null}
          {runtime.history.pending ? <TerasLoadingState label="Loading model operations…" /> :
            runtime.records.length ? <TerasRecordTable ariaLabel="Recorded model operations" density="compact"
              rows={runtime.records} rowOffset={runtime.history.offset} getRowId={item => item.request_id} selectedRowId={runtime.selectedId}
              onSelect={item => { if (!historyLocked) void runtime.selectOperation(item.request_id); }}
              columns={[
                { key: "operation", header: "Operation", intent: "primary", render: item => <TerasRecordCellText title={actionLabels[item.request.action]} /> },
                { key: "target", header: "Model or connection", intent: "secondary", render: item => String(item.request.input.model ?? item.request.input.backend_id ?? "Configuration") },
                { key: "updated", header: "Updated", intent: "secondary", render: item => item.history.at(-1) ? new Date(item.history.at(-1)!.occurred_at).toLocaleString() : "Unavailable" },
                { key: "state", header: "Outcome", intent: "status", render: item => <TerasStatusPill tone={item.state === "completed" ? "ok" : ["blocked", "unknown", "rejected"].includes(item.state) ? "warn" : "info"}>{operationLabels[item.state]}</TerasStatusPill> },
              ]} /> : <TerasEmptyState>{runtime.history.issue ? "Could not load the operation history."
                : runtime.historySearch.trim() || runtime.historyOutcome !== "all" ? "No operations match these filters."
                  : "No recorded operations."}</TerasEmptyState>}
        </TerasFieldStack>
      </TerasRegisterPanel>
    </TerasFieldStack>
  </TerasPanel>;
}
