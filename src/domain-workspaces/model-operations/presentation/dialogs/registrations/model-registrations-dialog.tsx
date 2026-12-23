"use client";

import { modelTextHint } from "../../shared/model-input-feedback.ts";
import { useEffect, useState } from "react";
import {
  TerasReadFailure, TerasLoadingState, TerasActionButton, TerasActionRow, TerasContentTray, TerasDialog, TerasDialogMetadata, TerasDraftCloseGuardDialog, TerasEmptyState, TerasTechnicalDetails,
  TerasFieldStack, TerasFilterBar, TerasMetadataList, TerasPanel, TerasPanelHeader,
  TerasRecordCellText, TerasRecordControlLayout, TerasRecordTable, TerasRegisterPanel, TerasSelectField,
  TerasStatusPill, TerasTextField, TerasRegisterPagination, useRegisterPage, type TerasRecordTableColumn,
} from "@/teras";
import { workflowTaskLabel } from "../../../work-model/model-runtime-routing.ts";
import { modelEffortLabel } from "../../../../../console-integration/governed-ai/model-selection.ts";
import type { useModelRuntime } from "../../../live-runtime/use-model-runtime.ts";
import type { useProviderConnections } from "../../../live-runtime/use-provider-connections.ts";
import type { ModelAction, ModelRegistry } from "../../../work-model/model-runtime-contract.ts";
import {
  modelBackendMetadata, modelBackendStatusMetadata, modelBackendQualificationMetadata, modelBackendTechnicalMetadata,
  registeredModelsForBackend,
} from "./model-registrations-view-model.ts";

import { LocalExceptionRuntimeDialog } from "../local-runtime/local-exception-runtime-dialog.tsx";
import { RegisteredModelInspector } from "./registered-model-inspector.tsx";

type Props = {
  preferredBackendId?:string|null;
  preferredModel?:string;
  open: boolean;
  onClose: () => void;
  runtime: ReturnType<typeof useModelRuntime>;
  registry: ModelRegistry;
  connections: ReturnType<typeof useProviderConnections>;
  backendLabels: Record<string, string>;
  changesBlocked: boolean;
  onSubmit: (action: ModelAction, input: Record<string, unknown>) => Promise<boolean | undefined>;
  onOpenConnections: () => void;
};

type ModelRow = ReturnType<typeof registeredModelsForBackend>[number];

export function ModelRegistrationsDialog({
  open, onClose, preferredBackendId, preferredModel, runtime, registry, connections, backendLabels, changesBlocked, onSubmit, onOpenConnections,
}: Props) {
  const [backendId, setBackendId] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [search, setSearch] = useState("");
  const [healthFilter, setHealthFilter] = useState("all");
  const [adding, setAdding] = useState(false);
  const [candidate, setCandidate] = useState("");
  const [localRuntimeOpen, setLocalRuntimeOpen] = useState(false);
  const [removal, setRemoval] = useState<{ kind: "model" | "connection"; id: string; name: string; revision: number } | null>(null);
  const backend = registry.backends.find(item => item.backend_id === backendId)
    ?? (!backendId ? (preferredBackendId ? registry.backends.find(item=>item.backend_id===preferredBackendId) ?? null : registry.backends[0] ?? null) : null);
  const connection = connections.snapshot?.connections.find(item => item.connection_id === backend?.backend_id);
  const canProbe = !backend?.experimental || Boolean(connections.fresh && connection?.state === "active"
    && connection.credential_present && !connection.pending_operation);
  const blocked = !runtime.fresh || changesBlocked;
  const entryBlocked=runtime.discovering || (!runtime.fresh&&!runtime.preview)||changesBlocked;
  const rows = registeredModelsForBackend(registry, backend?.backend_id);
  const modelHealth = new Map(rows.map(row => [row.id, runtime.health?.models.get(row.id)?.label ?? "Health unknown"]));
  const healthOptions = [...new Set([...modelHealth.values(), ...(healthFilter === "all" ? [] : [healthFilter])])].sort();
  const registerSearch = { ariaLabel: "Search registered models", value: search,
    onValueChange: setSearch, placeholder: "Search models on this connection…" };
  const query = search.trim().toLowerCase();
  const filtered = rows.filter(row => row.model.toLowerCase().includes(query) &&
    (healthFilter === "all" || healthFilter === modelHealth.get(row.id)));
  const page = useRegisterPage(filtered, JSON.stringify([backend?.backend_id, query, healthFilter]), 'Registered models');
  const selected = filtered.find(row => row.id === selectedId) ?? page.rows[0] ?? null;
  const catalogue = runtime.catalogue?.backend_id === backend?.backend_id ? runtime.catalogue : null;
  const candidates = catalogue?.models.filter(item => !rows.some(row => row.model === item.model)) ?? [];
  const alreadyRegistered = rows.some(row => row.model === candidate);
  const candidateAvailable = backend?.catalogue_supported === false ? Boolean(candidate) : candidates.some(item => item.model === candidate);
  const backendLabel = backend ? backendLabels[backend.backend_id] : "No connection selected";
  const configuration = registry.configuration.configuration;
  const routeReferences = selected ? [
    ["System default", configuration.default] as const,
    ...Object.entries(configuration.overrides).map(([task, modelRoute]) => [workflowTaskLabel(task), modelRoute] as const),
  ].filter(([, modelRoute]) => modelRoute && [modelRoute.primary, ...modelRoute.fallbacks].some(choice => choice.model_id === selected.id)).map(([label]) => label) : [];
  const removalCurrent = removal?.revision === registry.configuration.revision;

  useEffect(() => {
    if (backendId && !registry.backends.some(item => item.backend_id === backendId)) {
      setBackendId(""); setSelectedId(""); setCandidate(""); setAdding(false); setLocalRuntimeOpen(false); runtime.clearCatalogue();
    }
  }, [backendId, registry, runtime.clearCatalogue]);

  useEffect(() => {
    if (!open || !preferredBackendId) return;
    setBackendId(preferredBackendId);
    const target = Object.entries(registry.configuration.configuration.models)
      .find(([,row]) => row.backend_id === preferredBackendId && row.model === preferredModel);
    setSelectedId(target?.[0] ?? "");
    setSearch(""); setHealthFilter("all"); setCandidate(""); setAdding(false); runtime.clearCatalogue();
  }, [open, preferredBackendId, preferredModel, runtime.clearCatalogue]);
  useEffect(() => { if (!open) { setLocalRuntimeOpen(false); setRemoval(null); } }, [open]);

  const closeRegistration = () => { setAdding(false); setCandidate(""); runtime.clearCatalogue(); };
  const submit = (action: ModelAction, input: Record<string, unknown>) => {
    setAdding(false);
    void onSubmit(action, input);
  };
  const columns: Array<TerasRecordTableColumn<ModelRow>> = [
    { key: "model", header: "Model", intent: "primary", render: row => <TerasRecordCellText title={row.model} /> },
    { key: "effort", header: "Reasoning / thinking options", intent: "secondary", render: row => row.supported_efforts.map(modelEffortLabel).join(", ") },
    { key: "health", header: "Model health", intent: "secondary", render: row => modelHealth.get(row.id) },
  ];

  return <>
    <TerasDialog busy={runtime.pending} busyLabel="Updating model registration…" open={open} onClose={onClose} title="Model registrations"
      kicker="Models & routing" width="wide" height="fill" contentOverflow="hidden"
      actions={<TerasActionButton emphasis="secondary" onClick={onClose}>Back to Models & routing</TerasActionButton>}>
      <TerasRecordControlLayout composition="compact-control" mode="overview-register-selected"
        overview={<TerasPanel data-model-backend-context="true" frame="padded" treatment="neutral" spacing="compact">
          <TerasPanelHeader kicker="Provider connection" title="Selected connection"
            description="Choose the connection whose models you want to manage."
            statusLabel={runtime.preview ? "Sample · read-only" : !runtime.fresh ? "Source unavailable" : backend?.registered ? "Registered" : "Not registered"}
            statusTone={runtime.fresh || runtime.preview ? "info" : "warn"} />
          <TerasSelectField label="Provider connection" disabled={changesBlocked || !runtime.fresh && !runtime.preview}
            value={backend?.backend_id ?? ""}
            options={registry.backends.map(item => ({ value: item.backend_id,
              label: backendLabels[item.backend_id] }))}
            onValueChange={value => {
              setBackendId(value); setSelectedId(""); setSearch(""); setHealthFilter("all"); setCandidate(""); setAdding(false); setLocalRuntimeOpen(false); runtime.clearCatalogue();
            }} />
          <TerasActionRow layout="split" end={
            <TerasActionRow>
              <TerasActionButton disabled={blocked || !backend || (backend.registered && rows.length > 0)} emphasis="secondary"
                onClick={() => {
                  if (!backend) return;
                  if (backend.registered) setRemoval({ kind: "connection", id: backend.backend_id, name: backendLabel, revision: registry.configuration.revision });
                  else submit("backend.register", { backend_id: backend.backend_id });
                }}>
                {backend?.registered ? "Unregister connection" : "Register connection"}
              </TerasActionButton>
              {backend?.account_login_supported ? <TerasActionButton disabled={blocked || !backend.registered} emphasis="secondary"
                onClick={() => submit("account.login.start", { backend_id: backend.backend_id })}>Open account sign-in</TerasActionButton> : null}
              {backend?.provider === "ollama" ? <TerasActionButton emphasis="secondary" size="table-compact"
                onClick={() => setLocalRuntimeOpen(true)}>Inspect runtime</TerasActionButton> : null}
              <TerasActionButton emphasis="secondary" disabled={changesBlocked}
                onClick={onOpenConnections}>Add / manage API connections</TerasActionButton>
            </TerasActionRow>
          }>
            <TerasMetadataList shape="line" treatment="chip" wrap items={modelBackendStatusMetadata(runtime.health, backend)} />
          </TerasActionRow>
          {backend?.registered && rows.length > 0 ? <TerasContentTray kicker="Connection in use" description={`Remove its ${rows.length} registered model${rows.length === 1 ? "" : "s"} before unregistering this connection.`} /> : null}
          {backend?.experimental ? <TerasMetadataList shape="line" treatment="chip" wrap items={modelBackendQualificationMetadata(backend)} /> : null}
          {backend ? <TerasTechnicalDetails items={modelBackendTechnicalMetadata(registry, backend)} /> : null}
        </TerasPanel>}
        register={<TerasRegisterPanel data-model-registrations-register="true" density="compact-control"
          footer={<TerasRegisterPagination density="compact" label="Registered models" disabled={runtime.pending} offset={page.offset} count={page.rows.length} total={filtered.length} page={page.page} pending={runtime.refreshing} unavailable={!runtime.fresh && !runtime.preview} hasPrevious={page.hasPrevious} hasNext={page.hasNext} onPrevious={page.previous} onNext={page.next} nextLabel="Next" />}
          kicker="Model inventory" title="Registered models" description={"Models registered through " + backendLabel + "."}
          actions={<TerasActionRow>
            <TerasStatusPill tone="info">{filtered.length}/{rows.length} matched</TerasStatusPill>
            <TerasActionButton disabled={!backend} onClick={() => setAdding(true)}>Register model</TerasActionButton>
          </TerasActionRow>}
          filterBar={healthOptions.length > 1 || healthFilter !== "all" ?
            <TerasFilterBar search={registerSearch} filters={[{
              label: "Filter model health", value: healthFilter, onValueChange: setHealthFilter,
              options: [{ value: "all", label: "All health states" }, ...healthOptions.map(value => ({ value, label: value }))],
            }]} /> : <TerasFilterBar search={registerSearch} />}>
          {filtered.length ? <TerasRecordTable ariaLabel="Registered models" fill columns={columns} rows={page.rows} rowOffset={page.offset} getRowId={row => row.id}
            selectedRowId={selected?.id} onSelect={row => setSelectedId(row.id)} />
            : <TerasEmptyState>{rows.length ? "No models match these filters on the selected connection."
              : "No models are registered on this backend. Use Register model to add one."}</TerasEmptyState>}
        </TerasRegisterPanel>}
        selected={selected ? <RegisteredModelInspector key={selected.id} registry={registry} health={runtime.health}
          modelId={selected.id} backendLabel={backendLabel} selectionOutsidePage={!page.rows.includes(selected)}
          verificationBlocked={blocked || !backend?.registered || !canProbe} removalBlocked={blocked || routeReferences.length > 0} routeReferences={routeReferences}
          onVerify={() => submit("model.register", { backend_id: selected.backend_id, model: selected.model })}
          onRemove={() => setRemoval({ kind: "model", id: selected.id, name: selected.model, revision: registry.configuration.revision })} /> : <TerasEmptyState fill>Select a registered model to inspect its verification details.</TerasEmptyState>} />
    </TerasDialog>

    <TerasDialog open={open && adding} onClose={closeRegistration} title="Register model"
      description={"Add a model through " + backendLabel + ". Verification is required before it can be used in routing."}
      kicker="Model registrations" width="standard" height="content" contentOverflow="auto"
      actions={<TerasActionButton emphasis="secondary" onClick={closeRegistration}>Back to registrations</TerasActionButton>}>
      <TerasFieldStack>
        <TerasDialogMetadata ariaLabel="Connection details" items={modelBackendMetadata(runtime.health, backend).map(({label, ...fact}) => ({...fact, label: String(label)}))} />
        {runtime.preview ? <TerasEmptyState>Design preview: edit sample selections. Discovery uses a sample catalogue; registration is disabled.</TerasEmptyState>
          : !runtime.fresh ? <TerasEmptyState>The model service is unavailable. Refresh source state before registering a model.</TerasEmptyState>
          : !backend?.registered ? <TerasEmptyState>Register this connection before discovering or verifying models.</TerasEmptyState> : null}
        {backend?.catalogue_supported === false
          ? <TerasTextField label="Exact model ID" value={candidate} onValueChange={setCandidate}
              disabled={entryBlocked || (!backend.registered&&!runtime.preview)} helper={<span role="status">{modelTextHint(candidate,200)}</span>} maxLength={200} autoComplete="off" spellCheck={false} />
          : runtime.discovering ? <TerasLoadingState label="Reading available models…" skeleton="details" />
          : runtime.catalogueFailure ? <TerasReadFailure {...runtime.catalogueFailure}
              onRetry={!entryBlocked && backend?.registered && canProbe ? () => void runtime.discover(backend.backend_id) : undefined} />
          : <>
              <TerasActionRow><TerasActionButton disabled={entryBlocked || (!runtime.preview && (!backend?.registered || !canProbe))}
                emphasis="secondary" onClick={() => backend && void runtime.discover(backend.backend_id)}>Discover models</TerasActionButton></TerasActionRow>
              <TerasSelectField label="Model" disabled={entryBlocked || (!backend?.registered&&!runtime.preview)} value={candidate}
                options={[{ value: "", label: "Choose an unregistered model" }, ...candidates.map(item => ({ value: item.model, label: item.model }))]}
                onValueChange={setCandidate} />
              {!candidates.length ? <TerasEmptyState>{catalogue
                ? "No eligible unregistered models were found on this connection. Verify an existing model from Registered models."
                : "Discover the models available through this connection."}</TerasEmptyState> : null}
            </>}
        {alreadyRegistered ? <TerasEmptyState>This model is already registered. Select it in Registered models to verify or update it.</TerasEmptyState> : null}
        <TerasActionRow><TerasActionButton disabled={blocked || !backend?.registered || !candidateAvailable || alreadyRegistered || !canProbe}
          onClick={() => {
            if (backend) { submit("model.register", { backend_id: backend.backend_id, model: candidate }); setCandidate(""); }
          }}>Verify & register model</TerasActionButton></TerasActionRow>
      </TerasFieldStack>
    </TerasDialog>
    {open && removal && (removalCurrent && !blocked ?
      <TerasDraftCloseGuardDialog open kicker="Model registrations"
        title={removal.kind === "connection" ? "Unregister this connection?" : "Remove this model registration?"}
        description={`${removal.name} has no saved dependencies. This removes its registration from the Console configuration.`}
        keepEditingLabel="Cancel" leaveLabel={removal.kind === "connection" ? "Unregister connection" : "Remove registration"}
        onKeepEditing={() => setRemoval(null)}
        onLeave={() => {
          if (removal.kind === "connection") submit("backend.remove", { backend_id: removal.id });
          else submit("model.remove", { model_id: removal.id });
          setRemoval(null);
        }} />
      : <TerasDialog open kicker="Model registrations" title={removalCurrent ? "Registration unavailable" : "Registration changed"}
          description="Nothing was submitted. Review the current registration before trying again."
          width="compact" height="content" contentOverflow="auto" onClose={() => setRemoval(null)}
          actions={<TerasActionButton onClick={() => setRemoval(null)}>Back to registrations</TerasActionButton>} />
    )}
    {open && localRuntimeOpen && backend?.provider === "ollama" ? <LocalExceptionRuntimeDialog
      key={backend.backend_id + runtime.dataMode} backendId={backend.backend_id} mode={runtime.dataMode}
      registered={rows.map(row => row.model)} onClose={() => setLocalRuntimeOpen(false)} /> : null}
  </>;
}
