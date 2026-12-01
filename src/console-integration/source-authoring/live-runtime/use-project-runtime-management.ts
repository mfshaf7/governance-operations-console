"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sourceDigest, sourceExact, sourceId, sourceObject } from "../source-editor-contract.ts";
import {
  runtimeCommit, runtimeInteger, runtimeRecipe, type RuntimeInstance, type RuntimeOperation,
  type RuntimeSettings,
} from "../project-runtime-management-contract.ts";
import {
  controlRuntimeInstance, ProjectRuntimeRequestError, readCurrentRuntimeInstance,
  readRuntimeConfiguration, readSelectedRuntimeOperation, runtimeRequestMessage, saveRuntimeConfiguration,
  type InstanceCommand, type SetupCommand,
} from "./project-runtime-management-api.ts";

type Pending = { kind: "configuration"; command: SetupCommand } | { kind: "instance"; command: InstanceCommand };
type Current = { settings: RuntimeSettings; instance: RuntimeInstance };

function readPending(key: string): Pending | null {
  const stored = sessionStorage.getItem(key);
  if (!stored) return null;
  const record = sourceObject(JSON.parse(stored)), command = sourceObject(record.command);
  sourceId(command.command_id);
  if (record.kind === "configuration") {
    sourceExact(command, ["command_id", "expected_revision", "source_commit", "recipe_id", "changes"]);
    if (command.expected_revision !== null) sourceId(command.expected_revision);
    runtimeCommit(command.source_commit);
    runtimeRecipe(command.recipe_id);
    sourceExact(sourceObject(command.changes), []);
  } else if (record.kind === "instance") {
    const reset = command.action === "reset";
    if (!reset && command.action !== "stop" && command.action !== "resume") throw Error("Unknown retained runtime action.");
    sourceExact(command, ["command_id", "action", "expected_revision", ...(reset ? ["confirmed_data_revision"] : [])]);
    runtimeInteger(command.expected_revision, 1);
    if (reset) sourceDigest(command.confirmed_data_revision);
  } else throw Error("Unknown retained runtime command.");
  return record as Pending;
}

export function useProjectRuntimeManagement(endpoint: string, onSetupChanged: () => void, runtimeRevision?: string) {
  const key = `console:project-runtime:original:${endpoint}`;
  const [current, setCurrent] = useState<Current | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [original, setOriginal] = useState<Pending | null>(null);
  const [restored, setRestored] = useState(false);
  const [usableStorage, setUsableStorage] = useState(true);
  const [canReplay, setCanReplay] = useState(false);
  const [result, setResult] = useState<RuntimeOperation | null>(null);
  const activeRead = useRef<AbortController | null>(null);
  const activeAction = useRef(false);
  const commandRef = useRef<Pending | null>(null);

  useEffect(() => {
    try {
      commandRef.current = readPending(key);
      setOriginal(commandRef.current);
    } catch {
      setActionError("The original runtime action could not be read from this browser. Editing is unavailable here.");
      setUsableStorage(false);
    }
    setRestored(true);
  }, [key]);

  const refresh = useCallback(async () => {
    activeRead.current?.abort();
    const request = new AbortController();
    activeRead.current = request;
    setLoading(true);
    setCurrent(null);
    setLoadError(null);
    try {
      const [settings, instance] = await Promise.all([
        readRuntimeConfiguration(endpoint, request.signal), readCurrentRuntimeInstance(endpoint, request.signal),
      ]);
      if (settings.project_ref !== instance.project_ref || settings.source_session_id !== instance.source_session_id ||
          settings.read_only !== instance.read_only) throw Error("The runtime setup and instance belong to different source sessions.");
      if (!request.signal.aborted) setCurrent({ settings, instance });
    } catch (error) {
      if (!request.signal.aborted) setLoadError(error instanceof Error ? error.message : runtimeRequestMessage(error));
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    void refresh();
    return () => activeRead.current?.abort();
  }, [refresh, runtimeRevision]);

  function finish(pending: Pending) {
    // A request might finish while the dialog is closed. Remove only the
    // matching retained command so a later deliberate action stays recoverable.
    if (readPending(key)?.command.command_id === pending.command.command_id) sessionStorage.removeItem(key);
    commandRef.current = null;
    setOriginal(null);
    setCanReplay(false);
    if (pending.kind === "configuration") onSetupChanged();
    void refresh();
  }

  function observe(pending: Pending, operation: RuntimeOperation) {
    setResult(operation);
    if (operation.state === "unknown") {
      setCanReplay(true);
      setNotice("Platform recorded this action. Its final result is still unknown.");
      return;
    }
    if (["preparing", "building", "starting"].includes(operation.state)) return;
    setNotice(operation.data_reset ? "Project data was reset." : "Platform confirmed the result of the original action.");
    finish(pending);
  }

  async function act(operation: () => Promise<void>) {
    if (activeAction.current) return;
    activeAction.current = true;
    setSending(true);
    setActionError(null);
    setNotice(null);
    setCanReplay(false);
    try { await operation(); }
    catch (error) { setActionError(runtimeRequestMessage(error)); }
    finally {
      activeAction.current = false;
      setSending(false);
    }
  }

  async function send(pending: Pending, replay = false) {
    if (!restored || !usableStorage || activeAction.current ||
        (replay ? !canReplay || commandRef.current?.command.command_id !== pending.command.command_id : Boolean(commandRef.current))) return;
    await act(async () => {
      if (!replay) {
        sessionStorage.setItem(key, JSON.stringify(pending));
        commandRef.current = pending;
        setOriginal(pending);
      }
      setResult(null);
      try {
        if (pending.kind === "configuration") {
          const saved = await saveRuntimeConfiguration(endpoint, pending.command);
          setNotice(saved.changed ? "Runtime setup saved." : "The selected setup was already saved.");
          finish(pending);
        } else {
          const operation = await controlRuntimeInstance(endpoint, pending.command);
          setResult(operation);
          setNotice("Platform accepted the action. Check the original result to confirm it.");
          void refresh();
        }
      } catch (error) {
        if (error instanceof ProjectRuntimeRequestError && error.status >= 400 && error.status < 500 &&
            ![401, 408, 409, 429].includes(error.status)) finish(pending);
        throw error;
      }
    });
  }

  async function checkOriginal() {
    const pending = commandRef.current;
    if (!pending) return;
    await act(async () => {
      if (pending.kind === "configuration") {
        const saved = await readRuntimeConfiguration(endpoint);
        if (saved.save_command_id === pending.command.command_id) {
          setNotice("Platform confirmed the original setup save.");
          finish(pending);
        } else {
          setCanReplay(!saved.read_only);
          setNotice("The current setup does not show the original save.");
        }
        return;
      }
      try {
        observe(pending, await readSelectedRuntimeOperation(endpoint, pending.command.command_id));
      } catch (error) {
        if (error instanceof ProjectRuntimeRequestError && error.status === 404) setCanReplay(true);
        throw error;
      }
    });
  }

  return {
    current, loading, loadError, refresh, actionError, sending, original, result, notice,
    editable: restored && usableStorage && current?.settings.read_only === false && !original && !sending,
    canReplay, send, checkOriginal,
  };
}
