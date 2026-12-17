"use client";
import { RegisterWindowPositionError } from "../../../console-integration/registers/read-register-window.ts";
import { historySearchText } from "../work-model/model-history-query.ts";
import { useModelHistoryPage } from "./use-model-history-page.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import { createBrowserOperationDraftStore } from "../../operation-runtime/browser-draft-store.ts";
import { useConsoleRuntimeCapabilities } from "../../../console-integration/configuration/use-console-runtime-capabilities.ts";
import {modelOperationsPreview} from "../read-model/fixtures/model-review-preview.fixture.ts";
import { modelRuntimePreviewRegistry, previewModelRevision } from "../read-model/fixtures/model-runtime.fixture.ts";
import {
  assertModelCatalogue, assertModelConfiguration, assertModelRegistry, assertModelRuntimeOperation, modelIdentifier, modelRecord,
  sameModelRuntimeRequest, terminalModelStates, type ModelAction, type ModelCatalogue, type ModelRegistry,
  type ModelRuntimeControl, type ModelRuntimeOperation, type ModelRuntimeRequest,
} from "../work-model/model-runtime-contract.ts";

const recoveryKey = "console:model-operations:request-reference";
const recoveryStore = createBrowserOperationDraftStore();
const base = "/api/model-operations/runtime";
async function request(path: string, body?: unknown, signal?: AbortSignal) {
  const response = await fetch(base + path, { cache: "no-store", signal, ...(body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }) });
  const value: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const row = value && typeof value === "object" ? modelRecord(value) : {};
    throw Object.assign(new Error(typeof row.error === "string" ? row.error : "The model service could not confirm this request."), { status: response.status });
  }
  return value;
}
const operationIdentity = (row: ModelRuntimeOperation) => row.request_id;

async function readOperations(params: URLSearchParams, signal: AbortSignal, preview: boolean) {
  if (preview) {
    const q = (params.get("q") ?? "").toLowerCase();
    const state = params.get("state");
    const rows = modelOperationsPreview().filter(row => (!state || row.state === state) &&
      [row.request_id, row.request.input.model, row.request.input.backend_id].some(value =>
        typeof value === "string" && value.toLowerCase().includes(q)));
    return { rows, nextCursor: null };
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
  return { rows: list.requests.map(row => assertModelRuntimeOperation(row)), nextCursor: list.next_cursor as string | null };
}

function remember(id: string | null) {
  try { if (id) recoveryStore.writeJson(recoveryKey, id); else recoveryStore.remove(recoveryKey); } catch { /* Page-only recovery remains available. */ }
}
export function useModelRuntime(enabled = true) {
  const capabilities = useConsoleRuntimeCapabilities();
  const dataMode = capabilities.status === "current" ? capabilities.projection?.mode : capabilities.status === "unavailable" ? "invalid" : null;
  const preview = dataMode === "disconnected-preview";
  const [registry, setRegistry] = useState<ModelRegistry | null>(null);
  const [catalogue, setCatalogue] = useState<ModelCatalogue | null>(null);
  const [operation, setOperation] = useState<ModelRuntimeOperation | null>(null);
  const [historySearch, setHistorySearch] = useState("");
  const [historyOutcome, setHistoryOutcome] = useState("all");
  const historyParams = new URLSearchParams();
  if (historySearch.trim()) historyParams.set("q", historySearch.trim());
  if (historyOutcome !== "all") historyParams.set("state", historyOutcome);
  const history = useModelHistoryPage({ enabled: enabled && (dataMode === "live" || preview),
    label: "Model operation history", query: historyParams.toString(), preview, read: readOperations, identity: operationIdentity });
  const historyRefresh = useRef(history.refresh);
  historyRefresh.current = history.refresh;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pending, setPending] = useState(false), [error, setError] = useState<string | null>(null);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const refreshReads = useRef(0);
  const [fresh, setFresh] = useState(false);
  const [lookupMissing, setLookupMissing] = useState(false);
  const sequence = useRef(0), backendSequence = useRef(0), selected = useRef<string | null>(null), alive = useRef(true);
  const unconfirmedControl = useRef<{ requestId: string; input: ModelRuntimeControl } | null>(null);
  selected.current = selectedId;
  const showError = useCallback((cause: unknown) => { if (alive.current) setError(cause instanceof Error ? cause.message : "Model operation unavailable."); }, []);
  const handleRegistryFailure = useCallback((cause: unknown) => {
    setFresh(false);
    if ([401, 403].includes(Number((cause as {status?:number})?.status))) {
      setRegistry(null);
      setCatalogue(null);
      setSourceError("Check your sign-in or permissions.");
    } else {
      setSourceError("The model service did not return the current configuration.");
    }
  }, []);
  const refresh = useCallback(async (background = false) => {
    const current = ++sequence.current;
    if (dataMode !== "live") {
      setRegistry(dataMode === "disconnected-preview" ? modelRuntimePreviewRegistry() : null);
      setFresh(false);
      setSourceError(dataMode === "invalid" ? "Model service configuration is unavailable." : null);
      return null;
    }
    if (!background) {
      refreshReads.current++;
      setRefreshing(true);
    }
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
      if (!background) void historyRefresh.current(true);
      if (!background) refreshReads.current--;
      if (alive.current && refreshReads.current === 0) setRefreshing(false);
    }
  }, [dataMode, handleRegistryFailure]);
  const readRevision = useCallback(async (revision: number, signal: AbortSignal) => {
    if (dataMode === "disconnected-preview") return previewModelRevision(revision);
    if (dataMode !== "live") throw new Error("The model service is unavailable.");
    return assertModelConfiguration(await request("/configuration/" + revision, undefined, signal));
  }, [dataMode]);
  const loadOperation = useCallback(async (id: string, inspectOnly = false) => {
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
    let next: ModelRuntimeOperation;
    try {
      next = assertModelRuntimeOperation(await request("/requests/" + encodeURIComponent(id)), id);
      if (alive.current && selected.current === id) setLookupMissing(false);
    } catch (cause) {
      if (alive.current && selected.current === id) setLookupMissing(Boolean(cause && typeof cause === "object" && modelRecord(cause).status === 404));
      throw cause;
    }
    if (unconfirmedControl.current?.requestId === id && unconfirmedControl.current.input.expected_revision !== next.revision) unconfirmedControl.current = null;
    if (alive.current && selected.current === id) {
      setOperation(next); setError(null);
    }
    if (!inspectOnly && selected.current === id && terminalModelStates.has(next.state)) void refresh().catch(() => undefined);
    return next;
  }, [dataMode, refresh]);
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
      if (document.visibilityState !== "visible") return;
      const current = ++sequence.current;
      void request("/registry").then(raw => {
        const next = assertModelRegistry(raw);
        if (alive.current && current === sequence.current) { setRegistry(next); setFresh(true); setSourceError(null); }
      }).catch(cause => {
        if (alive.current && current === sequence.current) {
          handleRegistryFailure(cause);
        }
      });
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [enabled, dataMode, handleRegistryFailure]);
  useEffect(() => {
    if (!operation || !["queued", "running", "awaiting-account"].includes(operation.state)) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadOperation(operation.request_id).catch(showError);
    }, 2_000);
    return () => window.clearInterval(timer);
  }, [operation, loadOperation, showError]);
  const discover = useCallback(async (backend: string) => {
    if(dataMode === "disconnected-preview"){setCatalogue({backend_id:backend,models:[{model:"Sample new model",supported_efforts:["medium","high"],model_digest:null,runtime_version:"Sample runtime"}]});return;}
    if (dataMode !== "live") return;
    const version = ++backendSequence.current; setPending(true); setCatalogue(null);
    try {
      const next = assertModelCatalogue(await request("/catalogue?" + new URLSearchParams({ backend_id: backend })), backend);
      if (alive.current && version === backendSequence.current) { setCatalogue(next); setError(null); }
    } catch (cause) { showError(cause); }
    finally { if (alive.current) setPending(false); }
  }, [dataMode, showError]);
  const submit = useCallback(async (action: ModelAction, input: Record<string, unknown>, revision: number) => {
    if (dataMode !== "live") throw new Error("Model changes require a current owner connection.");
    const id = "model-operation:console-" + crypto.randomUUID();
    const intent: ModelRuntimeRequest = { schema_version: 1, request_id: id, idempotency_key: id + ":submit", expected_configuration_revision: revision, action, input };
    selected.current = id; setSelectedId(id); setOperation(null); setLookupMissing(false); remember(id); setPending(true); setError(null);
    try {
      const result = assertModelRuntimeOperation(await request("/requests", intent), id);
      if (alive.current) setOperation(result);
      if (terminalModelStates.has(result.state)) await refresh().catch(() => undefined);
      return result;
    } catch (cause) {
      showError(cause);
      // Read the original ID once after a lost acknowledgement. Never retry
      // the mutation with a new ID or silently change its expected revision.
      try {
        const confirmed = await loadOperation(id);
        if (!confirmed || !sameModelRuntimeRequest(confirmed.request, intent)) throw cause;
        return confirmed;
      } catch { throw cause; }
    } finally { if (alive.current) setPending(false); }
  }, [dataMode, loadOperation, refresh, showError]);
  const control = useCallback(async (action: "retry" | "reconcile" | "cancel") => {
    if (dataMode !== "live" || !operation) return;
    const id = operation.request_id; setPending(true);
    try {
      const retained = unconfirmedControl.current;
      if (retained && retained.requestId === id && retained.input.action !== action) throw new Error("Check the original control before choosing a different action.");
      const input = retained?.requestId === id ? retained.input : {
        control_id: "model-control:" + crypto.randomUUID(), expected_revision: operation.revision, action,
      };
      unconfirmedControl.current = { requestId: id, input };
      const result = assertModelRuntimeOperation(await request("/requests/" + encodeURIComponent(id) + "/controls", input), id);
      unconfirmedControl.current = null;
      if (alive.current && selected.current === id) { setOperation(result); setError(null); }
      if (terminalModelStates.has(result.state)) await refresh().catch(() => undefined);
    } catch (cause) { showError(cause); }
    finally { if (alive.current) setPending(false); }
  }, [dataMode, operation, refresh, showError]);
  const clearCatalogue=useCallback(()=>{backendSequence.current++;setCatalogue(null);},[]);
  return {
    registry, catalogue, operation, history, selectedId, pending, refreshing, fresh, error, sourceError, lookupMissing, preview, dataMode,
    records: history.rows,
    historySearch, setHistorySearch: (value: string) => setHistorySearch(historySearchText(value)),
    historyOutcome, setHistoryOutcome,
    refresh, discover, submit, control, selectOperation, readRevision,
    checkOriginal: () => selectedId ? loadOperation(selectedId).catch(showError) : Promise.resolve(),
    clearSelection: () => { if(dataMode === "live")remember(null); selected.current = null; setSelectedId(null); setOperation(null); setError(null); },
    clearCatalogue,
  };
}
