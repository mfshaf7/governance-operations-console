"use client";
import { modelTextHint } from "../../shared/model-input-feedback.ts";
import { useEffect, useRef, useState } from "react";
import {
  TerasPanel, TerasPanelHeader, TerasTrayStack, TerasReadFailure, TerasReadNotice, TerasActionButton, TerasActionRow, TerasDialog, TerasDraftCloseGuardDialog, TerasEmptyState, TerasLoadingState,
  TerasFieldStack, TerasDialogMetadata, TerasSelectField, TerasTextField,
} from "@/teras";
import type { useProviderConnections } from "../../../live-runtime/use-provider-connections.ts";
import type { ModelRegistry } from "../../../work-model/model-runtime-contract.ts";
import { connectionOperationMetadata } from "./provider-connections-view-model.ts";
import { experimentalLabel, type ApiProvider, type ConnectionAction } from "../../../work-model/provider-connections-contract.ts";

type Runtime = ReturnType<typeof useProviderConnections>;
export function ProviderConnectionsDialog({ open, onClose, runtime, registry, registryFresh, registryBusy, changesBlocked, onContinueRegistration, preview=false }: {
  registryFresh: boolean; registryBusy: boolean; preview?:boolean; open: boolean; onClose: () => void; runtime: Runtime; registry: ModelRegistry; changesBlocked: boolean; onContinueRegistration?: (connectionId:string)=>void;
}) {
  const [provider, setProvider] = useState<ApiProvider>("claude-api"), [name, setName] = useState("");
  const [connectionId, setConnectionId] = useState(""), [apiKey, setApiKey] = useState("");
  const seenCreated=useRef<string|null>(null);
  const [confirmation, setConfirmation] = useState<{
    action: "connection.disconnect" | "connection.remove"; id: string; revision: number;
  } | null>(null);
  const snapshot = runtime.snapshot, item = snapshot?.connections.find(value => value.connection_id === connectionId);
  const preset = snapshot?.presets.find(value => value.provider === (item?.provider ?? provider));
  const unresolved = Boolean(runtime.originalId && !runtime.receipt && runtime.operation?.state !== "cancelled");
  const fieldBlocked=runtime.pending || changesBlocked || (!runtime.fresh&&!preview) || !snapshot;
  const blocked = runtime.pending || changesBlocked || !runtime.fresh || !snapshot;
  const models = Object.values(registry.configuration.configuration.models).filter(value => value.backend_id === item?.connection_id);
  const removing = confirmation?.action === "connection.remove";
  const current = Boolean(confirmation && snapshot && item && confirmation.id === item.connection_id &&
    confirmation.revision === snapshot.revision && (removing ? !models.length && item.state !== "removing" : item.state === "active"));
  const keyValid = apiKey.length >= 8 && apiKey.length <= 8192 && !/[^\x21-\x7e]/.test(apiKey);
  useEffect(() => { setApiKey(""); setConfirmation(null); }, [open, connectionId, provider]);
  useEffect(() => {
    const clear = () => setApiKey(""); window.addEventListener("pagehide", clear);
    return () => { window.removeEventListener("pagehide", clear); };
  }, []);
  useEffect(() => {
    if (snapshot && connectionId && !snapshot.connections.some(value => value.connection_id === connectionId)) { setConnectionId(""); setApiKey(""); }
  }, [snapshot, connectionId]);
  useEffect(()=>{
    const receipt=runtime.receipt;
    if(receipt?.action!=="connection.create"||seenCreated.current===receipt.command_id||!snapshot?.connections.some(value=>value.connection_id===receipt.connection_id))return;
    seenCreated.current=receipt.command_id;setConnectionId(receipt.connection_id);setName("");
  },[runtime.receipt,snapshot]);
  useEffect(() => {
    if (!runtime.fresh || changesBlocked) setConfirmation(null);
    if (!snapshot) {
      setApiKey("");
      setConnectionId("");
      setConfirmation(null);
    }
  }, [snapshot, runtime.fresh, changesBlocked]);
  const registerFailed = Boolean(runtime.registryError && !registryFresh);
  const confirmedWithReadIssue = runtime.receipt && (runtime.readFailure || registerFailed);
  const retryRead = () => { void runtime.refresh().catch(() => undefined); };
  const close = () => { setApiKey(""); setConfirmation(null); onClose(); };
  const act = (action: ConnectionAction) => { if (item) { setApiKey(""); void runtime.submit(action, { connection_id: item.connection_id }); } };
  return <>
    <TerasDialog closeDisabled={runtime.pending} busy={runtime.pending} busyLabel="Contacting connection service…" open={open} onClose={close} kicker="Models & routing" title="API connections"
      description={experimentalLabel + ". Keys are sent only when you save them. They stay out of browser storage and advisor requests."}
      width="standard" height="content" contentOverflow="auto">
      {!snapshot ? runtime.readFailure
        ? <TerasReadFailure {...runtime.readFailure} busy={runtime.reading} onRetry={retryRead} />
        : <TerasLoadingState label="Loading provider connections…" skeleton="details" />
      : <TerasFieldStack>
        {confirmedWithReadIssue ? (
          <TerasPanel frame="padded" treatment="rail" tone="ok" fit="content">
            <TerasPanelHeader kicker="Connection change" title="Change saved" statusLabel="Confirmed" statusTone="ok"
              description={runtime.readFailure && registerFailed ? "The connection list and model register could not refresh. Refresh them before making another change."
                : runtime.readFailure ? "Refresh the connection list before making another change." : "Refresh the model register to see the latest changes."} />
            <TerasTrayStack topOffset="section">
              <TerasActionRow>
                {runtime.readFailure && <TerasActionButton emphasis="secondary" busy={runtime.reading} busyLabel="Refreshing…" disabled={runtime.pending} onClick={retryRead}>Retry connections</TerasActionButton>}
                {registerFailed && <TerasActionButton emphasis="secondary" busy={registryBusy} busyLabel="Refreshing…" disabled={runtime.pending} onClick={() => void runtime.refreshRegistry()}>Retry model register</TerasActionButton>}
              </TerasActionRow>
            </TerasTrayStack>
          </TerasPanel>
        ) : <>
          {runtime.readFailure ? <TerasReadNotice title="Showing the last verified connections"
            reason={runtime.readFailure.detail} label="Retry connections" busy={runtime.reading} onRetry={retryRead} /> : null}
          {runtime.registryError && !registryFresh ? <TerasReadNotice title="Model register unavailable"
            reason={runtime.registryError} label="Retry model register" busy={runtime.pending || registryBusy}
            onRetry={() => void runtime.refreshRegistry()} /> : null}
        </>}
        {preview ? <TerasEmptyState>Design preview: inspect a sample connection or draft a new one. Key storage and provider changes are disabled.</TerasEmptyState>:null}
        <TerasSelectField label="Named connection" value={connectionId} disabled={runtime.pending}
          options={[{ value: "", label: "Add a new connection" }, ...(snapshot?.connections ?? []).map(value => ({ value: value.connection_id, label: value.name }))]}
          onValueChange={value => { setApiKey(""); setConnectionId(value); }} />
        {!item ? <TerasSelectField label="Provider" value={provider} disabled={fieldBlocked} options={snapshot.presets.map(value => ({ value: value.provider, label: value.label }))}
            onValueChange={value => { setApiKey(""); setProvider(value as ApiProvider); }} /> : null}
        <TerasDialogMetadata fit="content" ariaLabel={item ? "Connection status" : "Connection operation"}
          items={connectionOperationMetadata(runtime, preset, item, preview, models.length).map(({label, ...fact}) => ({...fact, label: String(label)}))} />
        {!item ? <>
          <TerasTextField label="Connection name" value={name} helper={<span role="status">{modelTextHint(name,100)}</span>} maxLength={100} autoComplete="off" disabled={fieldBlocked} onValueChange={setName} />
          <TerasActionRow><TerasActionButton disabled={blocked || unresolved || !name.trim() || /[\x00-\x1f\x7f]/.test(name) || snapshot.connections.length >= 16}
            onClick={() => void runtime.submit("connection.create", { provider, name })}>Create named connection</TerasActionButton></TerasActionRow>
        </> : <>
          {item.state === "active" && !item.pending_operation ? <TerasTextField label={item.credential_present ? "Replacement API key" : "API key"} value={apiKey} onValueChange={setApiKey}
            type="password" autoComplete="off" spellCheck={false} maxLength={8192} disabled={blocked || unresolved} /> : null}
          <TerasActionRow>
            {item.state === "active" && !item.pending_operation ? <TerasActionButton disabled={blocked || unresolved || !keyValid}
              onClick={() => { const key = apiKey; setApiKey(""); void runtime.credentials(item.connection_id, key); }}>{item.credential_present ? "Replace stored key" : "Store key securely"}</TerasActionButton> : null}
            {item.state === "active" ? <TerasActionButton emphasis="secondary" disabled={blocked || unresolved} onClick={() => setConfirmation({ action: "connection.disconnect", id: item.connection_id, revision: snapshot.revision })}>Disconnect & clear key</TerasActionButton> : null}
            {item.state === "disconnected" ? <TerasActionButton emphasis="secondary" disabled={blocked || unresolved || Boolean(item.pending_operation)} onClick={() => act("connection.reconnect")}>Reconnect</TerasActionButton> : null}
            <TerasActionButton emphasis="secondary" disabled={blocked || unresolved || models.length > 0 || item.state === "removing"} onClick={() => setConfirmation({ action: "connection.remove", id: item.connection_id, revision: snapshot.revision })}>Remove connection</TerasActionButton>
          </TerasActionRow>
          {item.pending_operation ? <TerasActionRow><TerasActionButton emphasis="secondary" disabled={runtime.pending}
            onClick={() => void runtime.check(item.pending_operation!)}>Check pending service operation</TerasActionButton></TerasActionRow> : null}
        </>}
        {item?.state==="active" && item.credential_present && !item.pending_operation && onContinueRegistration ? <TerasActionRow>
          <TerasActionButton disabled={fieldBlocked||unresolved} emphasis="primary" onClick={()=>{close();onContinueRegistration(item.connection_id);}}>Continue to model registration</TerasActionButton>
        </TerasActionRow>:null}
        {runtime.originalId || runtime.rejected || runtime.receipt || runtime.operation?.state==="cancelled" ? <TerasActionRow>
          {unresolved && runtime.originalId ? <>
            <TerasActionButton emphasis="secondary" disabled={runtime.pending} onClick={() => void runtime.check(runtime.originalId!)}>Check original operation</TerasActionButton>
            <TerasActionButton emphasis="secondary" disabled={runtime.pending} onClick={() => void runtime.check(runtime.originalId!, true)}>Reconcile original operation</TerasActionButton>
          </> : null}
          {unresolved && runtime.command && runtime.command.action !== "connection.credentials" && !runtime.operation ? <TerasActionButton emphasis="secondary" disabled={blocked}
            onClick={() => void runtime.replayMetadata()}>Replay original metadata command</TerasActionButton> : null}
          {runtime.receipt || runtime.rejected || runtime.operation?.state === "cancelled" ? <TerasActionButton emphasis="secondary" disabled={runtime.pending} onClick={runtime.clearCompleted}>{runtime.rejected ? "Clear rejected command" : "Clear completed operation"}</TerasActionButton> : null}
        </TerasActionRow> : null}
      </TerasFieldStack>}
    </TerasDialog>
    {open && confirmation && !blocked && !unresolved && item ? current ?
      <TerasDraftCloseGuardDialog open kicker="API connections"
        title={removing ? "Remove this named connection?" : "Disconnect and clear its stored key?"}
        description={removing
          ? `Remove “${item.name}” and clear its stored key. To use this provider again, create a new connection.`
          : `Disconnect “${item.name}” and clear its stored key. Saved routes stay in place. Reconnect and add a key to use it again.`}
        keepEditingLabel="Cancel" leaveLabel={removing ? "Remove connection" : "Disconnect"}
        onKeepEditing={() => setConfirmation(null)}
        onLeave={() => { act(confirmation.action); setConfirmation(null); }} />
      : <TerasDialog open title="Connection changed" kicker="API connections" width="compact" height="content" contentOverflow="auto"
          description="Review the current connection before confirming this change. Nothing was submitted."
          onClose={() => setConfirmation(null)} actions={<TerasActionButton onClick={() => setConfirmation(null)}>Back to connections</TerasActionButton>} />
      : null}
  </>;
}
