"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  TerasActionButton, TerasActionRow, TerasContentTray, TerasDialog, TerasEmptyState, TerasFieldGrid, TerasFieldStack,
  TerasLoadingState, TerasMetadataList, TerasReadoutField, TerasSegmentedControl, TerasTechnicalDetails,
} from "@/teras";
import { TerasSelectControl } from "@/teras/teras-select-control";
import {
  runtimeRecipes, runtimeStates, type RuntimeInstance, type RuntimeOperation, type RuntimeRecipe, type RuntimeSettings,
} from "../project-runtime-management-contract.ts";
import { inspectRuntimeConfiguration, readCurrentRuntimeInstance, runtimeRequestMessage, type InstanceCommand } from "../live-runtime/project-runtime-management-api.ts";
import { useProjectRuntimeManagement } from "../live-runtime/use-project-runtime-management.ts";
import { ProjectRuntimeInstances } from "./project-runtime-instances.tsx";
import type { SourceDraft } from "../source-editor-contract.ts";

const tabs = [
  { value: "overview", label: "Overview" }, { value: "instances", label: "Project instances" }, { value: "history", label: "Run history" },
] as const;

type Status = ReturnType<typeof useProjectRuntimeManagement>;

export function ProjectRuntimeManagement({ endpoint, projectLabel, draft, history, onClose, onSetupChanged, runtimeRevision }: {
  endpoint: string; projectLabel: string; draft: SourceDraft | null; history: ReactNode; onClose: () => void; onSetupChanged: () => void;
  runtimeRevision?: string;
}) {
  const [tab, setTab] = useState<(typeof tabs)[number]["value"]>("overview");
  const runtime = useProjectRuntimeManagement(endpoint, onSetupChanged, runtimeRevision);

  return <TerasDialog open width="wide" height="fill" contentOverflow="auto" kicker="Development runtime"
    title="Manage project runtime" description="Review the setup, what is running and the results for your saved source."
    onClose={onClose}>
    <TerasFieldStack spacing="normal">
      <TerasSegmentedControl
        ariaLabel="Project runtime view"
        layout="fill"
        size="large"
        options={tabs}
        value={tab}
        onValueChange={setTab}
      />
      {runtime.original || runtime.actionError || runtime.notice ? <OriginalAction runtime={runtime} /> : null}
      {tab === "overview" ? <RuntimeOverview runtime={runtime} endpoint={endpoint} projectLabel={projectLabel} draft={draft} /> : null}
      {tab === "instances" ? <ProjectRuntimeInstances endpoint={endpoint} /> : null}
      {tab === "history" ? history : null}
    </TerasFieldStack>
  </TerasDialog>;
}

function OriginalAction({ runtime }: { runtime: Status }) {
  const { original, sending, actionError, notice, result } = runtime;
  return <TerasContentTray kicker="Action status" title={original ? "Original runtime action" : "Latest result"}
    description={original ? "Check the operation already sent to Platform before starting another action." : undefined}>
    <TerasFieldStack spacing="compact">
      {sending ? <TerasLoadingState inline label="Waiting for Platform…" /> : null}
      {actionError ? <TerasEmptyState>{actionError}</TerasEmptyState> : null}
      {notice ? <p role="status">{notice}</p> : null}
      {result ? <OperationOutcome operation={result} /> : null}
      {original ? <TerasActionRow>
        <TerasActionButton disabled={sending} onClick={() => void runtime.checkOriginal()}>Check original result</TerasActionButton>
        {runtime.canReplay && runtime.current?.settings.read_only === false ? <TerasActionButton emphasis="secondary"
          disabled={sending} onClick={() => void runtime.send(original, true)}>Retry original action</TerasActionButton> : null}
      </TerasActionRow> : null}
    </TerasFieldStack>
  </TerasContentTray>;
}

function OperationOutcome({ operation }: { operation: RuntimeOperation }) {
  return <TerasReadoutField fit="content" label="Observed state"
    value={operation.data_reset ? "Stopped · Project data reset" : operation.reason === "idle" ?
      "Stopped after inactivity" : runtimeStates[operation.state]} />;
}

function RuntimeOverview({ runtime, endpoint, projectLabel, draft }: { runtime: Status; endpoint: string; projectLabel: string; draft: SourceDraft | null }) {
  const [setupOpen, setSetupOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  if (runtime.loading) return <TerasLoadingState label="Loading project setup and current instance…" skeleton="details" />;
  const data = runtime.current;
  if (!data) return <TerasContentTray title="Runtime overview unavailable"
    description={runtime.loadError ?? "The current runtime overview is unavailable."}>
    <TerasActionButton emphasis="secondary" onClick={() => void runtime.refresh()}>Retry runtime overview</TerasActionButton>
  </TerasContentTray>;

  const { settings, instance } = data;
  const observation = instance.instance?.operation;
  const control = (action: "stop" | "resume") => {
    if (!instance.instance || !runtime.editable) return;
    void runtime.send({ kind: "instance", command: {
      command_id: crypto.randomUUID(), action, expected_revision: instance.instance.revision,
    } });
  };
  const stopped = observation?.state === "stopped" && Boolean(instance.instance?.last_qualified);
  return <TerasFieldStack spacing="normal">
    <TerasFieldGrid>
      <TerasContentTray kicker="Project" title="Development environment"
        description={settings.read_only ? "This source session is closed. Its records are available to read." :
          "This is the project and folder connected to the active source workspace."}>
        <TerasMetadataList items={[
          { label: "Project", value: settings.subject.kind === "delivery" ? `Delivery #${settings.subject.ref.slice("work-item-".length)}` : projectLabel },
          { label: "App folder", value: !settings.scope.app_root || settings.scope.app_root === "." ? "Repository root" : settings.scope.app_root },
          { label: "Environment", value: settings.scope.environment_ref },
        ]} />
        <TerasTechnicalDetails items={[
          { label: "Project reference", value: settings.project_ref },
          { label: "Repository reference", value: String(settings.scope.repository_id) },
        ]} />
      </TerasContentTray>
      <TerasContentTray kicker="Platform readback" title="Current instance"
        description={observation ? "The latest state reported by Platform for this project." : "Platform has no instance recorded for this project."}>
        {observation ? <TerasFieldStack spacing="compact">
          <OperationOutcome operation={observation} />
          <TerasTechnicalDetails items={[
            { label: "Last observed", value: new Date(observation.observed_at).toLocaleString() },
            { label: "Setup used by the instance", value: observation.configuration_revision },
            ...(instance.instance?.last_qualified ? [
              { label: "Source manifest used by the instance", value: instance.instance.last_qualified.source_manifest_digest },
            ] : []),
          ]} />
        </TerasFieldStack> : null}
        <TerasActionRow>
          {runtime.editable && observation?.state === "ready" ? <TerasActionButton emphasis="secondary"
            onClick={() => control("stop")}>Stop instance</TerasActionButton> : null}
          {runtime.editable && stopped ? <>
            <TerasActionButton onClick={() => control("resume")}>Resume instance</TerasActionButton>
            <TerasActionButton emphasis="secondary" onClick={() => setResetOpen(true)}>Reset project data</TerasActionButton>
          </> : null}
          <TerasActionButton emphasis="secondary" onClick={() => void runtime.refresh()}>Refresh overview</TerasActionButton>
        </TerasActionRow>
      </TerasContentTray>
      <TerasContentTray kicker="Configuration" title={settings.setup ? runtimeRecipes[settings.setup.recipe_id] : "Runtime setup required"}
        description={settings.setup ? "The saved configuration used to start a project run." :
          "Review a suggested setup before running your saved source."}>
        {runtime.editable && settings.source_commit ? <TerasActionRow>
          <TerasActionButton emphasis="secondary" onClick={() => setSetupOpen(true)}>
            {settings.setup ? "Review runtime setup" : "Set up runtime"}
          </TerasActionButton>
        </TerasActionRow> : null}
      </TerasContentTray>
      <TerasContentTray kicker="Saved source" title="Source selected for the next run"
        description={settings.source_commit ? "A running instance can still be using an earlier saved revision." :
          "An exact repository revision is required before a setup can be reviewed."}>
        <TerasMetadataList items={[
          { label: "Saved draft", value: draft ? new Date(draft.revision).toLocaleString() : "No saved draft in this workspace" },
          { label: "Admitted source revision", value: settings.source_commit?.slice(0, 12) ?? "No source revision admitted" },
          { label: "Source used for setup", value: settings.configured_source_commit?.slice(0, 12) ?? "Setup has not been saved" },
        ]} />
      </TerasContentTray>
    </TerasFieldGrid>
    {setupOpen ? <SetupReview endpoint={endpoint} existing={settings} onClose={() => setSetupOpen(false)}
      onSave={(source, recipe) => {
        if (!runtime.editable || !source.source_commit) return;
        setSetupOpen(false);
        void runtime.send({ kind: "configuration", command: {
          command_id: crypto.randomUUID(), expected_revision: settings.setup?.configuration_revision ?? null,
          source_commit: source.source_commit, recipe_id: recipe, changes: {},
        } });
      }} /> : null}
    {resetOpen && instance.instance ? <ResetReview endpoint={endpoint} original={instance}
      onClose={() => setResetOpen(false)} onConfirm={command => {
        if (!runtime.editable) return;
        setResetOpen(false);
        void runtime.send({ kind: "instance", command });
      }} /> : null}
  </TerasFieldStack>;
}

function SetupReview({ endpoint, existing, onClose, onSave }: {
  endpoint: string; existing: RuntimeSettings; onClose: () => void;
  onSave: (inspected: RuntimeSettings, recipe: RuntimeRecipe) => void;
}) {
  const [source, setSource] = useState<RuntimeSettings | null>(null);
  const [recipe, setRecipe] = useState<RuntimeRecipe | "">("");
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    void inspectRuntimeConfiguration(endpoint, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (value.project_ref !== existing.project_ref || value.source_session_id !== existing.source_session_id ||
          value.source_commit !== existing.source_commit || value.setup?.configuration_revision !== existing.setup?.configuration_revision ||
          value.read_only || !value.recommended_recipe) throw Error("The source or current setup changed. Close and refresh the overview.");
      setSource(value);
      setRecipe(existing.setup && value.compatible_recipes?.includes(existing.setup.recipe_id) ?
        existing.setup.recipe_id : value.recommended_recipe);
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : runtimeRequestMessage(failure));
    });
    return () => controller.abort();
  }, [endpoint, existing, retry]);
  return <TerasDialog open width="standard" height="content" contentOverflow="auto" kicker="Development runtime"
    title="Review runtime setup" description="Choose how Platform should run the selected source." onClose={onClose}
    actions={<TerasActionRow>
      <TerasActionButton emphasis="secondary" onClick={onClose}>Cancel</TerasActionButton>
      <TerasActionButton disabled={!source || !recipe} onClick={() => { if (source && recipe) onSave(source, recipe); }}>Save runtime setup</TerasActionButton>
    </TerasActionRow>}>
    {!source && !error ? <TerasLoadingState label="Inspecting the selected source…" skeleton="details" /> : null}
    {error ? <TerasContentTray title="Inspection unavailable" description={error}>
      <TerasActionButton emphasis="secondary" onClick={() => setRetry(value => value + 1)}>Retry inspection</TerasActionButton>
    </TerasContentTray> : null}
    {source ? <TerasContentTray title="Run type" description={`Suggested setup · ${runtimeRecipes[source.recommended_recipe!]}`}>
      <TerasSelectControl ariaLabel="Run type" value={recipe} menuPlacement="portal" placeholder="Choose a run type"
        options={source.compatible_recipes?.map(value => ({ value, label: runtimeRecipes[value] })) ?? []}
        onValueChange={setRecipe} />
    </TerasContentTray> : null}
  </TerasDialog>;
}

function ResetReview({ endpoint, original, onClose, onConfirm }: {
  endpoint: string; original: RuntimeInstance; onClose: () => void; onConfirm: (command: InstanceCommand) => void;
}) {
  const [ready, setReady] = useState<RuntimeInstance["instance"]>(null);
  const [error, setError] = useState<string | null>(null);
  const confirmed = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    void readCurrentRuntimeInstance(endpoint, controller.signal, true).then(value => {
      if (controller.signal.aborted) return;
      if (value.read_only || value.project_ref !== original.project_ref || value.source_session_id !== original.source_session_id ||
          value.instance?.revision !== original.instance?.revision || !value.instance?.reset_data_revision) {
        setError("The stopped instance or its project data changed. Cancel and refresh the overview.");
      } else setReady(value.instance);
    }, failure => { if (!controller.signal.aborted) setError(runtimeRequestMessage(failure)); });
    return () => controller.abort();
  }, [endpoint, original]);
  return <TerasDialog open role="alertdialog" width="standard" height="content" contentOverflow="auto" kicker="Project data"
    title="Reset project data?" description="This permanently removes development data for this stopped instance. The next Resume starts with empty project data."
    onClose={onClose} actions={<TerasActionRow>
      <TerasActionButton emphasis="secondary" onClick={onClose}>Cancel</TerasActionButton>
      <TerasActionButton disabled={!ready} onClick={() => {
        if (!ready?.reset_data_revision || confirmed.current) return;
        confirmed.current = true;
        onConfirm({ command_id: crypto.randomUUID(), action: "reset", expected_revision: ready.revision,
          confirmed_data_revision: ready.reset_data_revision });
      }}>Confirm data reset</TerasActionButton>
    </TerasActionRow>}>
    {error ? <TerasEmptyState>{error}</TerasEmptyState> : !ready ?
      <TerasLoadingState inline label="Checking the stopped instance and its data…" /> : null}
  </TerasDialog>;
}
