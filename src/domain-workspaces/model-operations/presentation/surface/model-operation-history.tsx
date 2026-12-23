"use client";

import { useId, useState } from "react";
import {
  TerasActionButton, TerasActionRow, TerasContentRegion, TerasContentTray, TerasDialog,
  TerasDialogMetadata, TerasEmptyState, TerasFieldStack, TerasFilterBar,
  TerasLoadingState, TerasPanel, TerasPanelHeader, TerasReadFailure, TerasReadoutField,
  TerasRecordCellText, TerasRecordTable, TerasRegisterPanel, TerasRegisterPagination, registerReadRecovery,
  TerasStatusPill, TerasTextField, formatTimelineTimestamp, TerasTimeline, TerasTimelineItem, TerasTrayStack, TerasZone, TerasZoneLayout,
} from "@/teras";
import { openExternalConsoleRoute } from "../../../../console-integration/external-route.ts";
import { useOperationHistory, type useModelRuntime } from "../../live-runtime/use-model-runtime.ts";
import { terminalModelStates, actionLabels, type ModelRuntimeOperation } from "../../work-model/model-runtime-contract.ts";
import { describeEvent, eventStates, modelEventMetadata, operationTone, modelAccountChallengeMetadata, modelCancellationMetadata, modelOperationGuidance, modelOperationMetadata } from "./model-runtime-control-view-model.ts";

type Runtime = ReturnType<typeof useModelRuntime>;
export const operationLabels: Record<ModelRuntimeOperation["state"], string> = {
  queued: "Queued", running: "In progress", "awaiting-account": "Account sign-in needed",
  retryable: "Retry available", unknown: "Completion unconfirmed", blocked: "Review needed",
  completed: "Confirmed by service", cancelled: "Cancelled", rejected: "Request rejected",
};
const operationOutcomeFilters = [{ value: "all", label: "All outcomes" },
  ...Object.entries(eventStates).map(([value, label]) => ({ value, label }))];


export function ModelOperationHistory({ runtime, onClose, origin }: { runtime: Runtime; onClose: () => void; origin?: {label: string; resume: () => void} }) {
  const [lookupOpen, setLookupOpen] = useState(false);
  const [reference, setReference] = useState("");
  const [browsing, setBrowsing] = useState(false);
  const inspecting = Boolean(runtime.selectedId && !browsing);
  const list = useOperationHistory(!inspecting && (runtime.preview || runtime.dataMode === "live"), runtime.preview);
  const failure = registerReadRecovery(list.records.length, list.history.recovery,
    { title: "Operation history", denied: list.history.issue?.denied, disabled: runtime.pending });
  const operation = runtime.operation;
  const historyLocked = runtime.pending || Boolean(runtime.selectedId && !runtime.lookupMissing && (!operation || !terminalModelStates.has(operation.state)));
  const inspect = (id: string) => {
    if (historyLocked) return;
    setBrowsing(false);
    void runtime.selectOperation(id);
  };
  const close = () => {
    if (!historyLocked && runtime.selectedId) runtime.clearSelection();
    onClose();
  };
  const back = () => {
    if (historyLocked) setBrowsing(true);
    else runtime.clearSelection();
  };
  return <TerasDialog open onClose={close} title="Model operation history"
    kicker="Models & routing" width="large" height="fill" contentOverflow="hidden"
    description={(runtime.preview ? "Sample records. " : "") + "Registrations, sign-ins, profile assignments and routing changes. For policy reviews, open Manage Requests."}
    actions={<>
      {origin && !historyLocked && inspecting ? <TerasActionButton emphasis="secondary"
        onClick={() => { close(); origin.resume(); }}>{origin.label}</TerasActionButton> : null}
      {inspecting ? <TerasActionButton emphasis="secondary" onClick={back}>Back to operations</TerasActionButton> : null}
      <TerasActionButton emphasis="secondary" onClick={close}>Back to Models &amp; routing</TerasActionButton>
    </>}>
    {inspecting ? operation ? <OperationInspection key={operation.request_id} runtime={runtime} operation={operation} />
      : runtime.error ? <TerasReadFailure label={runtime.lookupMissing ? "Operation not found" : "Operation unavailable"}
          detail={runtime.error} onRetry={runtime.pending || runtime.lookupMissing ? undefined : () => void runtime.checkOriginal()}
          busy={runtime.checkingOriginal} retryLabel="Check original request" />
      : <TerasLoadingState fill label="Loading original model operation…" skeleton="details" />
    :
      <TerasRegisterPanel density="compact-control" title="Recorded operations" kicker="History"
        description={historyLocked ? "Check the current request before selecting a different operation." : "Latest updates first. Select an operation to inspect its timeline and outcome."}
        filterBar={<TerasFilterBar
          search={{ ariaLabel: "Search model operations", placeholder: "Search action, model, connection or reference…", value: list.historySearch, onValueChange: list.setHistorySearch }}
          filters={[{ label: "Filter operation outcome", value: list.historyOutcome, onValueChange: list.setHistoryOutcome, options: operationOutcomeFilters }]} />}
        actions={historyLocked && runtime.selectedId
          ? <TerasActionButton emphasis="secondary" onClick={() => setBrowsing(false)}>View current operation</TerasActionButton>
          : <TerasActionButton emphasis="secondary" disabled={historyLocked} onClick={() => setLookupOpen(value => !value)}>{lookupOpen ? "Hide lookup" : "Find by reference"}</TerasActionButton>}
        footer={!failure.body && (list.records.length || list.history.hasPrevious || list.history.hasNext) ?
          <TerasRegisterPagination density="compact" label="Model operation history" disabled={runtime.pending}
            offset={list.history.offset} count={list.records.length} page={list.history.page}
            pending={list.history.pending} unavailable={Boolean(list.history.issue)} recovery={failure.footer}
            hasPrevious={list.history.hasPrevious} hasNext={list.history.hasNext}
            onPrevious={list.history.previous} onNext={list.history.next} nextLabel="Next" /> : undefined}>
        <TerasFieldStack fill="last">
          {lookupOpen ? <TerasContentTray kicker="Original operation" description="Enter the request reference from Operation details.">
            <TerasTextField label="Operation reference" value={reference} onValueChange={setReference} />
            <TerasActionButton emphasis="secondary" disabled={historyLocked || !reference.trim()} onClick={() => inspect(reference.trim())}>Read operation</TerasActionButton>
          </TerasContentTray> : null}
          {failure.body ? failure.body : list.history.pending ? <TerasLoadingState label="Loading model operations…" /> :
            list.records.length ? <TerasRecordTable ariaLabel="Recorded model operations" density="compact" fill
              rows={list.records} rowOffset={list.history.offset} getRowId={item => item.request_id} selectedRowId={runtime.selectedId}
              onSelect={historyLocked ? undefined : item => inspect(item.request_id)}
              columns={[
                { key: "operation", header: "Operation", intent: "primary", render: item => <TerasRecordCellText title={actionLabels[item.action]} /> },
                { key: "target", header: "Model or connection", intent: "secondary", render: item => item.target },
                { key: "updated", header: "Updated", intent: "secondary", render: item => formatTimelineTimestamp(item.updated_at) },
                { key: "state", header: "Outcome", intent: "status", render: item => <TerasStatusPill tone={operationTone(item.state)}>{eventStates[item.state]}</TerasStatusPill> },
              ]} /> : <TerasEmptyState>{list.historySearch.trim() || list.historyOutcome !== "all" ? "No operations match these filters."
                  : "No recorded operations."}</TerasEmptyState>}
        </TerasFieldStack>
      </TerasRegisterPanel>}
  </TerasDialog>;
}

function OperationControls({ runtime, operation }: { runtime: Runtime; operation: ModelRuntimeOperation }) {
  const [cancelRevision, setCancelRevision] = useState<number | null>(null);
  if (terminalModelStates.has(operation.state)) return null;
  const locked = runtime.preview || runtime.pending || runtime.checkingOriginal;
  const login = operation.state === "awaiting-account" ? operation.account_login : null;
  return <TerasFieldStack>
    {login ? <TerasDialogMetadata ariaLabel="Account sign-in" items={modelAccountChallengeMetadata(operation)} /> : null}
    <TerasActionRow>
      {login?.verification_url ? <TerasActionButton disabled={locked} onClick={() => openExternalConsoleRoute(login.verification_url)}>Open account sign-in</TerasActionButton> : null}
      {operation.state === "retryable" ? <TerasActionButton disabled={locked} onClick={() => void runtime.control("retry")}>Retry original request</TerasActionButton> : null}
      {["reconcile-original-operation", "review-owner-evidence"].includes(operation.next_action) ? <TerasActionButton disabled={locked} onClick={() => void runtime.control("reconcile")}>Reconcile original operation</TerasActionButton> : null}
      {operation.state === "awaiting-account" && <TerasActionButton emphasis="secondary" disabled={locked} onClick={() => void runtime.control("cancel")}>Cancel sign-in</TerasActionButton>}
      {operation.state === "retryable" && <TerasActionButton emphasis="secondary" disabled={locked} onClick={() => setCancelRevision(operation.revision)}>Cancel operation</TerasActionButton>}
      {runtime.checkingOriginal ? <TerasLoadingState announceOnly label="Checking original request…" /> : null}
      <TerasActionButton emphasis="secondary" busy={runtime.checkingOriginal} busyLabel="Checking…" disabled={runtime.pending} onClick={() => void runtime.checkOriginal()}>Check original request</TerasActionButton>
    </TerasActionRow>
    <TerasDialog open={cancelRevision !== null && cancelRevision === operation.revision && operation.state === "retryable"}
      role="alertdialog" kicker="Model operations" title="Cancel this operation?"
      description={`“${actionLabels[operation.request.action]}” will stay in history. You won’t be able to retry this request.`}
      width="compact" height="content" contentOverflow="auto" onClose={() => setCancelRevision(null)}
      actions={<>
        <TerasActionButton autoFocus emphasis="secondary" onClick={() => setCancelRevision(null)}>Keep operation</TerasActionButton>
        <TerasActionButton tone="danger" disabled={locked} onClick={() => {
          setCancelRevision(null);
          void runtime.control("cancel");
        }}>Cancel operation</TerasActionButton>
      </>}>
      <TerasDialogMetadata ariaLabel="Operation to cancel" items={modelCancellationMetadata(operation)} />
    </TerasDialog>
  </TerasFieldStack>;
}

function OperationInspection({ runtime, operation }: { runtime: Runtime; operation: ModelRuntimeOperation }) {
  const eventPanelId = useId();
  const [selectedSequence, selectEvent] = useState<number | null>(null);
  const events = operation.history.map(describeEvent).reverse();
  const selected = events.find(event => event.sequence === selectedSequence) ?? events[0];
  return <TerasZoneLayout variant="main-aside">
    <TerasZone fit="fill">
      <TerasPanel frame="padded" treatment="neutral" fit="content" spacing="normal">
        <TerasPanelHeader kicker="Current operation" title={actionLabels[operation.request.action]}
          busy={runtime.pending} busyLabel="Checking operation…" description={modelOperationGuidance(operation)}
          statusLabel={runtime.preview ? "Sample · " + eventStates[operation.state] : operationLabels[operation.state]}
          statusTone={operationTone(operation.state)} />
        {runtime.error ? <TerasContentTray kicker="Last check failed" description={runtime.error} /> : null}
        <OperationControls runtime={runtime} operation={operation} />
      </TerasPanel>
      <TerasPanel frame="padded" treatment="state" tone="info" fit="fill" layout="header-body" overflow="hidden" spacing="normal">
        <TerasPanelHeader kicker="Recorded activity" title="Timeline" description="Select an event to inspect its recorded outcome."
          statusLabel={events.length + (events.length === 1 ? " event" : " events")} statusTone="info" />
        <TerasContentRegion fill gap="normal">
          <TerasTimeline ariaLabel="Model operation events" frame="contained">{events.map(event =>
            <TerasTimelineItem key={event.sequence} label={event.label} detail={event.detail} status={event.status}
              timestamp={event.occurred_at} tone={operationTone(event.state)}
              selection={{ controls: eventPanelId, label: "Inspect event " + event.sequence + ", " + event.label,
                selected: selected.sequence === event.sequence, onSelect: () => selectEvent(event.sequence) }} />
          )}</TerasTimeline>
        </TerasContentRegion>
      </TerasPanel>
    </TerasZone>
    <TerasZone fit="fill"><TerasContentRegion fill scroll><TerasTrayStack spacing="normal">
      <TerasPanel id={eventPanelId} role="region" aria-label="Event details" frame="padded" treatment="rail" tone="info"
        fit="content" layout="header-body" spacing="normal">
        <TerasPanelHeader kicker="Inspection" title={selected.label} />
        <TerasTrayStack spacing="normal">
          <TerasDialogMetadata ariaLabel="Event facts" items={modelEventMetadata(selected, formatTimelineTimestamp(selected.occurred_at))} />
          <TerasReadoutField label="Recorded details" value={selected.detail} />
        </TerasTrayStack>
      </TerasPanel>
      <TerasPanel frame="padded" treatment="neutral" fit="content" layout="header-body" spacing="normal">
        <TerasPanelHeader kicker="Original request" title="Operation details" />
        <TerasDialogMetadata ariaLabel="Operation details" items={modelOperationMetadata(operation)} />
      </TerasPanel>
    </TerasTrayStack></TerasContentRegion></TerasZone>
  </TerasZoneLayout>;
}
