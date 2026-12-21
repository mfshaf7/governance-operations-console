"use client";
import { modelReadFailure } from "../../../live-runtime/model-read-failure.ts";

import { useEffect, useState } from "react";
import { TerasLoadingState, TerasDialog, TerasEmptyState, TerasDialogMetadata, TerasReadFailure, TerasStatusItem, TerasList } from "@/teras";
import { inventoryMetadata } from "./local-runtime-view-model.ts";
import { readModelCatalogue } from "../../../live-runtime/use-model-runtime.ts";

type Inventory = { models: string[]; readAt: string | null };

export function LocalExceptionRuntimeDialog({ backendId, mode, registered, onClose }: {
  backendId: string;
  mode: string | null | undefined;
  registered: string[];
  onClose: () => void;
}) {
  const [inventory, setInventory] = useState<Inventory | null>(null);
  const [failure, setFailure] = useState<ReturnType<typeof modelReadFailure> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const preview = mode === "disconnected-preview";
  useEffect(() => {
    if (mode !== "live") return;
    const abort = new AbortController();
    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(20_000)]);
    void readModelCatalogue(backendId, signal).then(result => {
      if (!abort.signal.aborted) setInventory({
        models: result.models.map(row => row.model), readAt: new Date().toISOString(),
      });
    }).catch(cause => {
      if (!abort.signal.aborted) setFailure(modelReadFailure(cause, "Local runtime unavailable",
        "Couldn’t read the local model list.", "Retry runtime inventory"));
    });
    return () => abort.abort();
  }, [backendId, mode, attempt]);

  const result = preview ? {models: [...registered,"Sample new model"], readAt: null} : inventory;
  return (
    <TerasDialog open onClose={onClose} contentOverflow="auto" height="content" width="standard"
      title="Local model runtime" kicker="Model registrations"
      description="Models reported by Ollama. Registration adds a model to the Console. Verify it separately before choosing it for a workflow.">
      {result ? <>
        <TerasDialogMetadata ariaLabel="Local runtime details" items={inventoryMetadata(result)} />
        {result.models.length ? <TerasList>{result.models.map(model => (
          <TerasStatusItem key={model} label={model} detail={registered.includes(model) ? "Check verification in Registered models." : "Available for registration."} tone={registered.includes(model) ? "ok" : "info"}
            status={registered.includes(model) ? "Registered" : "Not registered"} />
        ))}</TerasList> : <TerasEmptyState>No local models were reported.</TerasEmptyState>}
      </> : failure ? <TerasReadFailure {...failure}
        onRetry={() => { setFailure(null); setAttempt(value => value + 1); }} />
        : mode !== "live" ? <TerasReadFailure label="Local runtime unavailable" detail="Connect to the model service to inspect this runtime." />
      : <TerasLoadingState label="Loading local runtime inventory…" skeleton="details" />}
    </TerasDialog>
  );
}
