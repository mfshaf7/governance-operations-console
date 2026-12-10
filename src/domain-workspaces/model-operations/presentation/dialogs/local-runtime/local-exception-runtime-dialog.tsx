"use client";

import { TerasLoadingState, TerasDialog, TerasEmptyState, TerasDialogMetadata, TerasActionButton } from "@/teras";

import {
  resolveConsoleFixtureIsolation,
  selectConsoleAuthorityProjection,
} from "../../../../../console-integration/fixture-isolation/console-fixture-isolation.ts";
import { useModelOperationsLiveRuntime } from "../../../live-runtime/use-model-operations-live-runtime.ts";
import { modelOperationsReadModel } from "../../../read-model/model-operations-read-model.ts";
import { localExceptionRuntimeMetadata } from "../../shared/model-profile-display-model.ts";

export function LocalExceptionRuntimeDialog({
  onClose,
  open,
}: {
  onClose: () => void;
  open: boolean;
}) {
  const source = useModelOperationsLiveRuntime();
  const snapshot = source.snapshot;
  const decision = resolveConsoleFixtureIsolation({
    mode: snapshot?.mode ?? null,
    status: snapshot?.status ?? "loading",
  });
  const runtime = selectConsoleAuthorityProjection({
    decision,
    fixture: modelOperationsReadModel,
    live: snapshot?.readModel ?? null,
  })?.localExceptionRuntime;
  return (
    <TerasDialog
      contentOverflow="auto"
      height="content"
      description="See the reported local model inventory. Verify a registered model separately before using it for a workflow."
      kicker="Model registrations"
      onClose={onClose}
      open={open}
      width="standard"
      title="Local model runtime"
    >
      {runtime ? <TerasDialogMetadata ariaLabel="Local runtime details" items={localExceptionRuntimeMetadata(runtime).map(({label, ...fact}) => ({...fact, label: String(label)}))} />
        : snapshot ? <TerasEmptyState>{snapshot.error ?? "Local runtime inventory is unavailable."}<TerasActionButton emphasis="secondary" onClick={() => void source.refresh()}>Retry runtime inventory</TerasActionButton></TerasEmptyState> : <TerasLoadingState label="Loading local runtime inventory…" skeleton="details" />}
      {runtime && runtime.models.length === 0 ? (
        <TerasEmptyState>
          No local models were reported.
        </TerasEmptyState>
      ) : null}
    </TerasDialog>
  );
}
