"use client";
import { modelAccessDenied, modelReadFailure } from "./model-read-failure.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import { createBrowserOperationDraftStore } from "../../operation-runtime/browser-draft-store.ts";
import {modelConnectionsPreview} from "../read-model/fixtures/model-review-preview.fixture.ts";
import { modelIdentifier, modelRecord } from "../work-model/model-runtime-contract.ts";
import {
  assertProviderConnections, assertSafeConnectionCommand, assertConnectionOperation, assertConnectionReceipt, safeCredentialCommand,
  type SafeConnectionCommand, type ConnectionAction, type ConnectionOperation, type ConnectionReceipt, type ProviderConnections,
} from "../work-model/provider-connections-contract.ts";

const recoveryKey = "console:model-operations:connection-command";
const store = createBrowserOperationDraftStore();
const base = "/api/model-operations/runtime/connections";
async function request(path: string, body?: unknown) {
  const response = await fetch(base + path, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(30_000), ...(body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }) });
  const value: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const row = value && typeof value === "object" ? modelRecord(value) : {};
    const rejectedBeforeEffect = ["revision-conflict", "connection-in-use", "connection-limit"].includes(String(row.code).replace(/^model_operations_/, ""));
    throw Object.assign(new Error("The connection owner could not confirm this action."), { rejectedBeforeEffect, status: response.status });
  }
  return value;
}
export function useProviderConnections(onChanged: () => Promise<unknown>, enabled = true, preview = false, visible = true, accessDenied = false) {
  const [snapshot, setSnapshot] = useState<ProviderConnections | null>(null), [fresh, setFresh] = useState(false);
  const [readFailure, setReadFailure] = useState<ReturnType<typeof modelReadFailure> | null>(null);
  const [reading, setReading] = useState(false);
  const [registryError, setRegistryError] = useState<string | null>(null);
  const access = useRef(0);
  const denied = useRef(false);
  const readingNow = useRef(false);
  const receiptKnown=useRef(false);
  const [rejected, setRejected] = useState(false);
  const [error, setError] = useState<string | null>(null), [pending, setPending] = useState(false);
  const [command, setCommand] = useState<SafeConnectionCommand | null>(null), [originalId, setOriginalId] = useState<string | null>(null);
  const [operation, setOperation] = useState<ConnectionOperation | null>(null), [receipt, setReceipt] = useState<ConnectionReceipt | null>(null);
  const alive = useRef(true), inFlight = useRef(false), version = useRef(0), selected = useRef<string | null>(null);
  const remember = useCallback((safe: SafeConnectionCommand | null) => {
    setCommand(safe); setOriginalId(safe?.command_id ?? null); selected.current = safe?.command_id ?? null;
    try { if (safe) store.writeJson(recoveryKey, assertSafeConnectionCommand(safe)); else store.remove(recoveryKey); } catch { /* Canonical pending_operation remains recoverable. */ }
  }, []);
  const fail = useCallback(() => { if (alive.current) setError(receiptKnown.current?"The original operation could not be read again. Its last confirmed receipt is retained.":"Connection completion is unconfirmed. Check or reconcile the original operation; a key is never retried automatically."); }, []);
  const revoke = useCallback((cause: unknown) => {
    // Preserve only the reference for an explicit check. No late result can restore the receipt.
    access.current++;
    denied.current = true;
    version.current++;
    readingNow.current = false;
    setReading(false);
    setSnapshot(null);
    setFresh(false);
    setOperation(null);
    setReceipt(null);
    setCommand(null);
    if (selected.current) {
      try { store.writeJson(recoveryKey, selected.current); } catch { /* Keep in-memory recovery. */ }
    }
    setRejected(false);
    receiptKnown.current = false;
    setError(null);
    setRegistryError(null);
    setReadFailure(modelReadFailure(cause, "Connections unavailable", "Couldn’t read the connections."));
  }, []);
  const refresh = useCallback(async () => {
    if (!enabled) return null;
    const current = ++version.current;
    readingNow.current = true;
    setReading(true);
    try {
      const next = assertProviderConnections(await request(""));
      if (alive.current && version.current === current) {
        denied.current = false;
        setSnapshot(next);
        setFresh(true);
        setReadFailure(null);
      }
      return next;
    } catch (cause) {
      if (alive.current && version.current === current) {
        if (modelAccessDenied(cause)) revoke(cause);
        else {
          setFresh(false);
          setReadFailure(modelReadFailure(cause, "Connections unavailable",
            "Current connection state could not be refreshed. Retry the read before changing connections.", "Retry connections"));
        }
      }
      throw cause;
    } finally {
      if (alive.current && version.current === current) {
        readingNow.current = false;
        setReading(false);
      }
    }
  }, [enabled, revoke]);
  const refreshRegistry = useCallback(async () => {
    const token = access.current;
    try {
      await onChanged();
      if (alive.current && access.current === token) setRegistryError(null);
    } catch {
      if (alive.current && access.current === token) setRegistryError("The operation is confirmed, but the model register could not be refreshed.");
    }
  }, [onChanged]);
  const check = useCallback(async (id: string, reconcile = false) => {
    if (!enabled || !modelIdentifier(id) || inFlight.current) return;
    const token = access.current;
    inFlight.current = true; setPending(true);
    // A canonical pending reference may be recovered without any browser draft.
    if (selected.current !== id) { remember(null); selected.current = id; setOriginalId(id); setOperation(null); setReceipt(null);receiptKnown.current=false; }
    try {
      const next = assertConnectionOperation(await request(reconcile ? "/reconcile" : "/operations/" + encodeURIComponent(id), reconcile ? { command_id: id } : undefined), id);
      if (!alive.current || token !== access.current) return;
      if (selected.current === id) { setOperation(next); setReceipt(next.receipt); receiptKnown.current=Boolean(next.receipt); setError(null); }
      await refresh().catch(()=>undefined);
      if (token === access.current && next.state !== "pending") await refreshRegistry();
    } catch (cause) {
      if (!alive.current || token !== access.current) return;
      if (modelAccessDenied(cause)) revoke(cause);
      else fail();
    }
    finally { inFlight.current = false; if (alive.current) setPending(false); }
  }, [enabled, fail, refreshRegistry, refresh, remember, revoke]);
  useEffect(() => {
    alive.current = true;
    if (!enabled) {
      if (preview) {
        setSnapshot(modelConnectionsPreview());
        setReadFailure(null);
      } else if (accessDenied) revoke({status: 403});
      else { setSnapshot(null); setReadFailure(null); }
      setFresh(false);
      return () => { alive.current = false; version.current++; };
    }
    const safe = store.readJson(recoveryKey, value => {
      if (typeof value === "string" && modelIdentifier(value)) return value;
      try { return assertSafeConnectionCommand(value); } catch { return null; }
    });
    if (typeof safe === "string") {
      selected.current = safe;
      setOriginalId(safe);
    } else if (safe && !denied.current) {
      remember(safe);
      void check(safe.command_id);
    }
    return () => { alive.current = false; version.current++; };
  }, [check, enabled, preview, remember, revoke, accessDenied]);
  useEffect(() => {
    if (!enabled || !visible) { readingNow.current = false; setReading(false); setFresh(false); return; }
    void refresh().catch(()=>undefined);
    const timer = window.setInterval(() => { if (document.visibilityState === "visible" && !inFlight.current && !readingNow.current && !denied.current) void refresh().catch(()=>undefined); }, 15_000);
    return () => { version.current++; window.clearInterval(timer); };
  }, [enabled, refresh, visible]);
  const dispatch = useCallback(async (safe: SafeConnectionCommand, ingress?: unknown) => {
    if (!enabled || inFlight.current) return;
    const token = access.current;
    inFlight.current = true; setPending(true); remember(safe); setOperation(null); setReceipt(null); receiptKnown.current=false;setError(null); setRegistryError(null);setRejected(false);
    try {
      // Raw ingress is sent once, outside the generic queued model-request store.
      const next = assertConnectionReceipt(await request(safe.action === "connection.credentials" ? "/credentials" : "/commands", ingress ?? safe));
      if (next.command_id !== safe.command_id || next.action !== safe.action) throw new Error("Connection receipt does not match its original command.");
      if (!alive.current || token !== access.current) return;
      setReceipt(next); receiptKnown.current = true;
      await refresh().catch(()=>undefined);
      if (token === access.current) await refreshRegistry();
    } catch (cause) {
      if (!alive.current || token !== access.current) return;
      if (modelAccessDenied(cause)) { revoke(cause); return; }
      if (cause && typeof cause === "object" && modelRecord(cause).rejectedBeforeEffect === true) {
        if (alive.current) { setRejected(true); setError("The owner rejected this command before applying it. Refresh, clear the rejected command and review current settings."); }
        await refresh().catch(() => undefined);
      } else fail();
    }
    finally { inFlight.current = false; if (alive.current) setPending(false); }
  }, [enabled, fail, refreshRegistry, refresh, remember, revoke]);
  const submit = useCallback(async (action: ConnectionAction, input: SafeConnectionCommand["input"]) => {
    if (!enabled || !fresh || !snapshot) return;
    await dispatch(assertSafeConnectionCommand({ command_id: "connection:console-" + crypto.randomUUID(), expected_revision: snapshot.revision, action, input }));
  }, [dispatch, enabled, fresh, snapshot]);
  const credentials = useCallback(async (connectionId: string, apiKey: string) => {
    if (!enabled || !fresh || !snapshot) return;
    const ingress = { command_id: "connection:console-" + crypto.randomUUID(), expected_revision: snapshot.revision, connection_id: connectionId, api_key: apiKey };
    await dispatch(safeCredentialCommand(ingress), ingress);
  }, [dispatch, enabled, fresh, snapshot]);
  return {
    snapshot, fresh, error, readFailure, reading, registryError, refreshRegistry, pending, rejected, command, originalId, operation, receipt, refresh, submit, credentials, check,
    replayMetadata: async () => { if (command && command.action !== "connection.credentials" && !receipt && !operation) await dispatch(command); },
    clearCompleted: () => { if (receipt || rejected || operation?.state === "cancelled") { setRejected(false); remember(null); setReceipt(null);receiptKnown.current=false; setOperation(null); setError(null); } },
  };
}
