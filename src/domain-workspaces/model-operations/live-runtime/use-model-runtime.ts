"use client";
import { projectProviderHealth } from "../work-model/model-provider-health.ts";
import { modelReadFailure, modelAccessDenied as denied } from "./model-read-failure.ts";
import { RegisterWindowPositionError } from "../../../console-integration/registers/read-register-window.ts";
import { historySearchText } from "../work-model/model-history-query.ts";
import { useModelHistoryPage } from "./use-model-history-page.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import { createBrowserOperationDraftStore } from "../../operation-runtime/browser-draft-store.ts";
import { useConsoleRuntimeCapabilities } from "../../../console-integration/configuration/use-console-runtime-capabilities.ts";
import {modelOperationsPreview} from "../read-model/fixtures/model-review-preview.fixture.ts";
import { modelRuntimePreviewRegistry, previewModelRevision } from "../read-model/fixtures/model-runtime.fixture.ts";
import {
  assertOperationSummary, actionLabels, type ModelOperationSummary, assertModelCatalogue, assertModelConfiguration, assertModelRegistry, assertModelRuntimeOperation, modelIdentifier, modelRecord,
  sameModelRuntimeRequest, terminalModelStates, type ModelAction, type ModelCatalogue, type ModelRegistry,
  type ModelRuntimeControl, type ModelRuntimeOperation, type ModelRuntimeRequest,
} from "../work-model/model-runtime-contract.ts";

export async function readModelCatalogue(backend: string, signal?: AbortSignal) {
  const path = "/catalogue?" + new URLSearchParams({ backend_id: backend });
  return assertModelCatalogue(await request(path, undefined, signal), backend);
}

const accessMessage = "Check your sign-in or permissions.";
const recoveryKey = "console:model-operations:request-reference";
const recoveryStore = createBrowserOperationDraftStore();
const base = "/api/model-operations/runtime";
async function request(path: string, body?: unknown, signal?: AbortSignal) {
  const response = await fetch(base + path, { cache: "no-store", signal: signal ?? AbortSignal.timeout(30_000), ...(body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }) });
  const value: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const row = value && typeof value === "object" ? modelRecord(value) : {};
    throw Object.assign(new Error(typeof row.error === "string" ? row.error : "The model service could not confirm this request."), { status: response.status });
  }
  return value;
}
const operationIdentity = (row: ModelOperationSummary) => row.request_id;

async function readOperations(params: URLSearchParams, signal: AbortSignal, preview: boolean) {
  if (preview) {
    const q = (params.get("q") ?? "").toLowerCase();
    const state = params.get("state");
    const rows = modelOperationsPreview().filter(row => (!state || row.state === state) &&
      [row.request_id, actionLabels[row.request.action], row.request.action, row.request.input.model, row.request.input.backend_id ?? "Configuration"].some(value =>
        typeof value === "string" && value.toLowerCase().includes(q)));
    return { rows: rows.map(row => ({
      request_id: row.request_id, state: row.state, action: row.request.action,
      target: String(row.request.input.model ?? row.request.input.backend_id ?? "Configuration"),
      updated_at: row.history.at(-1)!.occurred_at,
    })).sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at) || a.request_id.localeCompare(b.request_id)), nextCursor: null };
  }

  let value: unknown;
  try {
    value = await request("/requests" + (params.size ? "?" + params : ""), undefined, signal);
  } catch (error) {
    if (params.has("cursor") && (error as { status?: number }).status === 400) {
      throw new RegisterWindowPositionError("The source page changed. Refresh the first page.");
    }
    throw error;
  }
  const list = modelRecord(value);
  if (!Array.isArray(list.requests) || list.requests.length > 100 || list.next_cursor !== null && !modelIdentifier(list.next_cursor)) {
    throw new Error("Model operation history is unavailable.");
  }
  return { rows: list.requests.map(assertOperationSummary), nextCursor: list.next_cursor as string | null };
}

export function useOperationHistory(enabled: boolean, preview: boolean) {
  const [historySearch, setHistorySearch] = useState("");
  const [historyOutcome, setHistoryOutcome] = useState("all");
  const historyParams = new URLSearchParams();
  if (historySearch.trim()) historyParams.set("q", historySearch.trim());
  if (historyOutcome !== "all") historyParams.set("state", historyOutcome);
  const history = useModelHistoryPage({ enabled,
    label: "Model operation history", query: historyParams.toString(), preview, read: readOperations, identity: operationIdentity });
  return { history,
    records: history.rows,
    historySearch, setHistorySearch: (value: string) => setHistorySearch(historySearchText(value)),
    historyOutcome, setHistoryOutcome,
  };
}

function remember(id: string | null) {
  try { if (id) recoveryStore.writeJson(recoveryKey, id); else recoveryStore.remove(recoveryKey); } catch { /* Page-only recovery remains available. */ }
}
export function useModelRuntime(enabled = true) {
  const capabilities = useConsoleRuntimeCapabilities();
  const dataMode = capabilities.status === "current" ? capabilities.projection?.mode : capabilities.status === "unavailable" ? "invalid" : null;
  const preview = dataMode === "disconnected-preview";
  const [registry, setRegistry] = useState<ModelRegistry | null>(null);
  const health = projectProviderHealth(enabled ? registry : null);
  const nextChange = health?.nextChange;
  const [, wakeHealth] = useState(0);
  useEffect(() => {
    if (nextChange === undefined) return;
    // Age the displayed evidence even if a registry read stalls. No provider call.
    const timer = window.setTimeout(() => wakeHealth(value => value + 1), Math.max(0, nextChange - Date.now()));
    return () => window.clearTimeout(timer);
  }, [nextChange]);
  const [catalogueFailure, setCatalogueFailure] = useState<ReturnType<typeof modelReadFailure> | null>(null);
  const [discovering, setDiscovering] = useState(false);
  const [catalogue, setCatalogue] = useState<ModelCatalogue | null>(null);
  const [operation, setOperation] = useState<ModelRuntimeOperation | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pending, setPending] = useState(false), [error, setError] = useState<string | null>(null);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const refreshReads = useRef(0);
  const backgroundRead = useRef(false);
  const [fresh, setFresh] = useState(false);
  const [lookupMissing, setLookupMissing] = useState(false);
  const sequence = useRef(0), backendSequence = useRef(0), selected = useRef<string | null>(null), alive = useRef(true);
  const accessVersion = useRef(0);
  const [checkingOriginal, setCheckingOriginal] = useState(false);
  // A manual check can join the same status read already started by polling.
  const statusRead = useRef<{ id: string; result: Promise<void> } | null>(null);
  const unconfirmedControl = useRef<{ requestId: string; input: ModelRuntimeControl } | null>(null);
  selected.current = selectedId;
  const revokeAccess = useCallback(() => {
    // Invalidate in-flight evidence, keeping only the reference for recovery.
    accessVersion.current++;
    statusRead.current = null;
    setCheckingOriginal(false);
    sequence.current++;
    backendSequence.current++;
    setFresh(false);
    setRegistry(null);
    setCatalogue(null);
    setDiscovering(false);
    setCatalogueFailure(null);
    setOperation(null);
    setLookupMissing(false);
    setSourceError(accessMessage);
    setError("Reopen the original request to check its current status.");
  }, []);
  const showError = useCallback((cause: unknown) => {
    if (!alive.current) return;
    if (denied(cause)) revokeAccess();
    else setError(cause instanceof Error ? cause.message : "Model operation unavailable.");
  }, [revokeAccess]);
  const handleRegistryFailure = useCallback((cause: unknown) => {
    setFresh(false);
    if (denied(cause)) revokeAccess();
    else setSourceError(current => current === accessMessage ? current : "The model service did not return the current configuration.");
  }, [revokeAccess]);
  const refresh = useCallback(async (background = false) => {
    const current = ++sequence.current;
    if (dataMode !== "live") {
      setRegistry(dataMode === "disconnected-preview" ? modelRuntimePreviewRegistry() : null);
      setFresh(false);
      setSourceError(dataMode === "invalid" ? "Model service configuration is unavailable." : null);
      return null;
    }
    refreshReads.current++;
    if (!background) setRefreshing(true);
    try {
      const next = assertModelRegistry(await request("/registry"));
      if (alive.current && current === sequence.current) {
        setRegistry(next);
        setFresh(true);
        setSourceError(null);
      }
      return next;
    } catch (cause) {
      if (alive.current && current === sequence.current) {
        handleRegistryFailure(cause);
      }
      throw cause;
    } finally {
      refreshReads.current--;
      if (alive.current && refreshReads.current === 0) setRefreshing(false);
    }
  }, [dataMode, handleRegistryFailure]);
  const readRevision = useCallback(async (revision: number, signal: AbortSignal) => {
    if (dataMode === "disconnected-preview") return previewModelRevision(revision);
    if (dataMode !== "live") throw new Error("The model service is unavailable.");
    return assertModelConfiguration(await request("/configuration/" + revision, undefined, signal));
  }, [dataMode]);
  const loadOperation = useCallback(async (id: string, inspectOnly = false, current: () => boolean = () => true) => {
    if (dataMode === "disconnected-preview") {
      const sample = modelOperationsPreview().find(item => item.request_id === id) ?? null;
      if (alive.current && selected.current === id) {
        setLookupMissing(!sample);
        setError(sample ? null : "No sample operation matches that reference.");
        setOperation(sample);
      }
      return sample;
    }
    if (dataMode !== "live") throw new Error("The model service is unavailable.");
    const version = accessVersion.current;
    let next: ModelRuntimeOperation;
    try {
      next = assertModelRuntimeOperation(await request("/requests/" + encodeURIComponent(id)), id);
      if (!alive.current || !current() || version !== accessVersion.current || selected.current !== id) return null;
      setLookupMissing(false);
    } catch (cause) {
      if (!alive.current || !current() || version !== accessVersion.current || selected.current !== id) return null;
      const missing = (cause as {status?:number})?.status === 404;
      if (missing) setOperation(null);
      setLookupMissing(missing);
      throw cause;
    }
    if (unconfirmedControl.current?.requestId === id && unconfirmedControl.current.input.expected_revision !== next.revision) unconfirmedControl.current = null;
    if (alive.current && selected.current === id) {
      setOperation(next); setError(null);
    }
    if (!inspectOnly && selected.current === id && terminalModelStates.has(next.state)) void refresh().catch(() => undefined);
    return next;
  }, [dataMode, refresh]);
  const checkStatus = useCallback((id: string) => {
    const active = statusRead.current;
    if (active?.id === id) return active.result;
    const current = () => statusRead.current?.result === result;
    const result: Promise<void> = loadOperation(id, false, current).then(() => undefined, showError)
      .finally(() => { if (current()) statusRead.current = null; });
    statusRead.current = { id, result };
    return result;
  }, [loadOperation, showError]);
  const checkOriginal = async () => {
    if (!selectedId || pending || checkingOriginal) return;
    setCheckingOriginal(true);
    try { await checkStatus(selectedId); }
    finally { if (alive.current && selected.current === selectedId) setCheckingOriginal(false); }
  };
  const selectOperation = useCallback(async (id: string, inspectOnly = true) => {
    setError(null);
    selected.current = id; setSelectedId(id); setOperation(null); setLookupMissing(false); if(dataMode === "live")remember(id);
    try { return await loadOperation(id, inspectOnly); } catch (cause) { if (selected.current === id) showError(cause); return null; }
  }, [dataMode, loadOperation, showError]);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; sequence.current++; backendSequence.current++; };
  }, []);
  useEffect(() => {
    setFresh(false);
    if (!enabled) return;
    void refresh(true).catch(() => undefined);
    if (dataMode !== "live") return;
    const id = recoveryStore.readJson(recoveryKey, value => modelIdentifier(value) ? value : null);
    if (id && id !== selected.current) void selectOperation(id, false);
  }, [enabled, dataMode, refresh, selectOperation]);
  useEffect(() => {
    if (!enabled || dataMode !== "live") return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible" || refreshReads.current || backgroundRead.current) return;
      const current = ++sequence.current;
      backgroundRead.current = true;
      void request("/registry").then(raw => {
        const next = assertModelRegistry(raw);
        if (alive.current && current === sequence.current) { setRegistry(next); setFresh(true); setSourceError(null); }
      }).catch(cause => {
        if (alive.current && current === sequence.current) {
          handleRegistryFailure(cause);
        }
      }).finally(() => { backgroundRead.current = false; });
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [enabled, dataMode, handleRegistryFailure]);
  useEffect(() => {
    if (!enabled || pending || checkingOriginal || !operation || !["queued", "running", "awaiting-account"].includes(operation.state)) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void checkStatus(operation.request_id);
    }, 2_000);
    return () => window.clearInterval(timer);
  }, [enabled, pending, checkingOriginal, operation, checkStatus]);
  const discover = useCallback(async (backend: string) => {
    if(dataMode === "disconnected-preview"){setCatalogue({backend_id:backend,models:[{model:"Sample new model",supported_efforts:["medium","high"],model_digest:null,runtime_version:"Sample runtime"}]});return;}
    if (dataMode !== "live") return;
    const version = ++backendSequence.current; setDiscovering(true); setCatalogue(null); setCatalogueFailure(null);
    try {
      const next = await readModelCatalogue(backend, AbortSignal.timeout(20_000));
      if (alive.current && version === backendSequence.current) setCatalogue(next);
    } catch (cause) {
      if (alive.current && version === backendSequence.current) {
        setCatalogueFailure(modelReadFailure(cause, "Discovery unavailable", "Couldn’t read models for this connection.", "Retry discovery"));
      }
    } finally {
      if (alive.current && version === backendSequence.current) setDiscovering(false);
    }
  }, [dataMode]);
  const submit = useCallback(async (action: ModelAction, input: Record<string, unknown>, revision: number) => {
    if (dataMode !== "live") throw new Error("Model changes require a current owner connection.");
    const version = accessVersion.current;
    const id = "model-operation:console-" + crypto.randomUUID();
    const intent: ModelRuntimeRequest = { schema_version: 1, request_id: id, idempotency_key: id + ":submit", expected_configuration_revision: revision, action, input };
    selected.current = id; setSelectedId(id); setOperation(null); setLookupMissing(false); remember(id); setPending(true); setError(null);
    try {
      const result = assertModelRuntimeOperation(await request("/requests", intent), id);
      if (version !== accessVersion.current) throw new Error(accessMessage);
      if (alive.current && selected.current === id) setOperation(result);
      if (terminalModelStates.has(result.state)) await refresh().catch(() => undefined);
      return result;
    } catch (cause) {
      if (version !== accessVersion.current) throw cause;
      showError(cause);
      if (denied(cause)) throw cause;
      // Read the original ID once after a lost acknowledgement. Never retry
      // the mutation with a new ID or silently change its expected revision.
      try {
        const confirmed = await loadOperation(id);
        if (!confirmed || !sameModelRuntimeRequest(confirmed.request, intent)) throw cause;
        return confirmed;
      } catch (readError) { if (denied(readError)) revokeAccess(); throw cause; }
    } finally { if (alive.current) setPending(false); }
  }, [dataMode, loadOperation, refresh, revokeAccess, showError]);
  const control = useCallback(async (action: "retry" | "reconcile" | "cancel") => {
    if (dataMode !== "live" || !operation || checkingOriginal) return;
    // A poll started before this decision cannot replace its result.
    statusRead.current = null;
    const version = accessVersion.current;
    const id = operation.request_id; setPending(true);
    try {
      const retained = unconfirmedControl.current;
      if (retained && retained.requestId === id && retained.input.action !== action) throw new Error("Check the original control before choosing a different action.");
      const input = retained?.requestId === id ? retained.input : {
        control_id: "model-control:" + crypto.randomUUID(), expected_revision: operation.revision, action,
      };
      unconfirmedControl.current = { requestId: id, input };
      const result = assertModelRuntimeOperation(await request("/requests/" + encodeURIComponent(id) + "/controls", input), id);
      if (version !== accessVersion.current) return;
      unconfirmedControl.current = null;
      if (alive.current && selected.current === id) { setOperation(result); setError(null); }
      if (terminalModelStates.has(result.state)) await refresh().catch(() => undefined);
    } catch (cause) { showError(cause); }
    finally { if (alive.current) setPending(false); }
  }, [dataMode, operation, refresh, showError, checkingOriginal]);
  const clearCatalogue=useCallback(()=>{backendSequence.current++;setCatalogue(null);setCatalogueFailure(null);setDiscovering(false);},[]);
  return {
    registry, health, catalogue, catalogueFailure, discovering, operation, selectedId, pending, refreshing, fresh, error, sourceError, lookupMissing, preview, dataMode,
    accessDenied: sourceError === accessMessage,
    refresh, discover, submit, control, selectOperation, readRevision,
    checkOriginal, checkingOriginal,
    clearSelection: () => { statusRead.current = null; setCheckingOriginal(false); if(dataMode === "live")remember(null); selected.current = null; setSelectedId(null); setOperation(null); setError(null); },
    clearCatalogue,
  };
}
