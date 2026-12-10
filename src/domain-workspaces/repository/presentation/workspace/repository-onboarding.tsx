"use client";

import {useEffect, useMemo, useState} from "react";
import {openExternalConsoleRoute} from "../../../../console-integration/external-route.ts";
import {TerasActionButton, TerasContentTray, TerasDialogMetadata, TerasFieldStack, TerasLoadingState, TerasModalShell, TerasSelectField} from "@/teras";
import {useWorkspaceContinuityRuntime} from "../../../../workspace-continuity/live-runtime/use-workspace-continuity-runtime.ts";
import {useRepositoryRegistrationStatus} from "../../../../workspace-registry/live-runtime/use-repository-registration-status.ts";
import {useRepositoryCustodyLiveRuntime} from "../../live-runtime/use-repository-custody-live-runtime.ts";
import {readRepositoryCustodyRegister} from "../../live-runtime/repository-custody-live-readback.ts";
import {projectRepositoryCustodyResults, projectRepositoryProvisioningResults} from "../../live-runtime/repository-custody-live-projection.ts";
import {projectRepositoryCurrentInventory} from "../../live-runtime/repository-inventory-live-projection.ts";
import type {RepositoryCustodyWorkflowResult} from "../../live-runtime/repository-custody-live-types.ts";
import type {WorkspaceIntakeDecision} from "../../../../console-integration/workspace-intake/workspace-intake-live-types.ts";
import {RepositoryIntakeDialog} from "../dialogs/admission/repository-intake-dialog.tsx";
import {repositoryProposedRecords} from "../../read-model/fixtures/records/repository-proposed-records.fixture.ts";

// Registry's public adapter to the existing custody-bound repository form.
// No new registration record, approval path or client-owned readiness flag.
export function RepositoryOnboarding(props: {
  providerId?: string | null; fixtureMode?: boolean; onActivate: (name: string, route?: "activation" | "lifecycle") => void; onClose: () => void;
  onReviewActivation: (recordId: string) => void;
}) {
  if (props.fixtureMode) return <RepositoryIntakeDialog preview repository={{...repositoryProposedRecords[0],
    id: "preview-repository-onboarding", name: "sample-notes-app", githubUrl: "https://github.com/example/sample-notes-app",
    purpose: "A small notes application for an individual user. This repository holds its source and documentation."}}
    ownerRepositories={["sample-notes-app"]} onClose={props.onClose} />;
  return <LiveRepositoryOnboarding {...props} />;
}

function LiveRepositoryOnboarding({providerId = null, fixtureMode = false, onActivate, onReviewActivation, onClose}: {
  providerId?: string | null; fixtureMode?: boolean; onActivate: (name: string, route?: "activation" | "lifecycle") => void; onClose: () => void;
  onReviewActivation: (recordId: string) => void;
}) {
  const custody = useRepositoryCustodyLiveRuntime(), continuity = useWorkspaceContinuityRuntime();
  const [selection, setSelection] = useState(providerId ?? "");
  const [selected, setSelected] = useState<RepositoryCustodyWorkflowResult | null>(null);
  const [error, setError] = useState<string | null>(null), [reading, setReading] = useState(false), [editing, setEditing] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (fixtureMode) return;
    void continuity.load();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void continuity.load(); }, 15000);
    return () => window.clearInterval(timer);
  }, [fixtureMode, continuity.load]);
  useEffect(() => {
    if (!selection || fixtureMode) return;
    let active = true; const lifetime = new AbortController();
    setReading(true); setSelected(null); setError(null);
    void readRepositoryCustodyRegister(fetch, {view: "register", providerRepositoryId: selection, signal: lifetime.signal})
      .then(page => { if (active) { if (page.records.length !== 1) throw new Error("The exact repository connection could not be confirmed."); setSelected(page.records[0]); } })
      .catch(() => { if (active) setError("The selected repository could not be verified. Retry before onboarding it."); })
      .finally(() => { if (active) setReading(false); });
    return () => { active = false; lifetime.abort(); };
  }, [selection, fixtureMode, reload]);
  const recordId = selected?.request.requested_custody.workspace_owner_ref;
  const name = recordId?.startsWith("repo:") ? recordId.slice(5) : "";
  const registration = useRepositoryRegistrationStatus(name ? [name] : [], Boolean(name && !fixtureMode));
  const native = registration.value?.mode === "current" ? registration.value.records.find(row => row.record_id === `repo:${name}`) : undefined;
  const repository = useMemo(() => {
    if (!selected) return null;
    const records = selected.request.action === "provision-new"
      ? projectRepositoryProvisioningResults([], {[selected.request.request_id]: selected})
      : projectRepositoryCustodyResults([], {selected});
    return projectRepositoryCurrentInventory(records, continuity.projection, registration.value)[0] ?? null;
  }, [selected, continuity.projection, registration.value]);
  const legacy = continuity.projection?.intake.find(row => row.kind === "repo" && row.name === name);
  const classification = native?.phase === "intake" ? native.status as WorkspaceIntakeDecision : legacy?.status;
  const active = repository?.admissionState === "admitted";
  const inventoryPosture = native?.phase === "inventory" ? native.status : continuity.projection?.inventory.find(row => row.kind === "repo" && row.name === name)?.posture;
  const inactiveRecord = inventoryPosture === "suspended" || inventoryPosture === "retired";
  const current = Boolean(name && !fixtureMode && continuity.mode === "live" && registration.value && repository && !repository.blockers.some(blocker => blocker.id === "current-inventory-unavailable"));
  if (editing && repository && selected) return <RepositoryIntakeDialog key={selected.request.request_id} repository={repository} custodyResult={selected}
    internalRegistration={registration.value?.mode === "current" && !legacy && !inventoryPosture}
    ownerRepositories={continuity.projection?.inventory.filter(row => row.kind === "repo" && row.posture === "active").map(row => row.name) ?? []}
    classification={classification} onActivate={() => { if (recordId && name) onReviewActivation(recordId); }} onClose={() => { setEditing(false); setReload(value => value + 1); void continuity.load(); }} />;
  return <TerasModalShell title="Repository onboarding" kicker="Workspace Registry" width="standard" height="content" bodyLayout="scroll"
    busy={reading} busyLabel="Verifying the selected repository…" surfaceId="repository-onboarding"
    description="Review the repository, complete setup if needed, then approve and activate it for project work."
    onClose={onClose} footer={<TerasActionButton emphasis="secondary" onClick={onClose}>Back to Registry</TerasActionButton>}>
    <TerasFieldStack spacing="loose">
      {!providerId && custody.sourceStatus === "loading" ? <TerasLoadingState label="Loading verified repositories…" /> : null}
      {!providerId ? <TerasSelectField label="Repository to register" value={selection} disabled={reading || fixtureMode || custody.sourceStatus === "loading"}
        helper="Choose a repository already created or linked in Repositories. No GitHub details need to be entered again."
        options={[{label: "Select a verified repository", value: ""}, ...custody.registerResults.map(result => ({
          label: result.provider_readback?.canonical_url?.replace(/^https:\/\/github\.com\//, "") ?? result.request.target.name,
          value: result.provider_readback?.repository_identity.provider_repository_id ?? "",
        })).filter(option => option.value)]} onValueChange={setSelection} /> : null}
      {fixtureMode ? <TerasContentTray kicker="Preview only" description="Live repository onboarding requires the verified repository connection and current workspace records." /> : null}
      {!providerId && custody.sourceError ? <TerasContentTray actionsLayout="inline" role="alert" kicker="Repository list unavailable" description={custody.sourceError}
        actions={<TerasActionButton onClick={() => void custody.refresh()}>Retry repository list</TerasActionButton>} /> : null}
      {!providerId && custody.catalog.continuationError ? <TerasContentTray kicker="More repositories could not be loaded" description={custody.catalog.continuationError} /> : null}
      {!providerId && custody.catalog.cursor ? <TerasActionButton busy={custody.catalog.loadingMore} emphasis="secondary" onClick={() => void custody.catalog.loadMore()}>Load more repositories</TerasActionButton> : null}
      {reading ? <TerasLoadingState label="Reading repository and onboarding status…" /> : error ? <TerasContentTray actionsLayout="inline" role="alert" kicker="Unable to verify repository" description={error}
        actions={<TerasActionButton onClick={() => setReload(value => value + 1)}>Retry repository</TerasActionButton>} /> : null}
      {selected ? <>
        <TerasContentTray kicker="Selected repository" title={selected.provider_readback?.canonical_url?.replace(/^https:\/\/github\.com\//, "")} description="Creation or linking is complete. Workspace onboarding is tracked separately below."
          actions={selected.provider_readback?.canonical_url ? <TerasActionButton emphasis="secondary" onClick={() => openExternalConsoleRoute(selected.provider_readback?.canonical_url)}>Open on GitHub</TerasActionButton> : undefined}>
          <TerasDialogMetadata ariaLabel="Repository onboarding status" items={[
            {label: "Visibility", value: selected.provider_readback?.visibility ?? "Unavailable"},
            {label: "Workspace review", value: !current ? "Unverified" : active || inactiveRecord ? "Previously recorded" : classification === "admitted" ? "Approved · Activation required" : classification === "proposed" ? "In progress" : classification === "out-of-scope" ? "Outside managed workspace" : "Required"},
            {label: "Source controls", value: !current ? "Unverified" : inactiveRecord ? "Recheck before restoration" : active || classification === "admitted" ? "Recorded during approval" : "Verify during onboarding"},
            {label: "Workspace activation", value: active ? "Active" : inactiveRecord ? inventoryPosture === "suspended" ? "Suspended" : "Retired" : "Not active"},
          ]} />
        </TerasContentTray>
        {!current ? name && (continuity.mode === "loading" || !registration.value && !registration.error) ? <TerasLoadingState label="Checking current workspace records…" /> : <TerasContentTray actionsLayout="inline" kicker="Onboarding unavailable" description={registration.error ?? continuity.error?.message ?? "Current workspace records must be confirmed before continuing. Project use remains blocked."}
          actions={<TerasActionButton onClick={() => { setReload(value => value + 1); void continuity.load(); }}>Retry onboarding status</TerasActionButton>} /> : active
          ? <TerasContentTray kicker="Onboarding complete" description="This repository is active in the managed workspace. Project actions still recheck current readiness and their own permissions." />
          : inactiveRecord ? <TerasContentTray kicker="Project use blocked" title={inventoryPosture === "suspended" ? "Repository suspended" : "Repository retired"}
            description="This repository already has a Registry record. Review its lifecycle and any required restoration; repeating onboarding will not activate it."
            actions={<TerasActionButton onClick={() => onActivate(name, "lifecycle")}>View existing Registry record</TerasActionButton>} />
          : classification === "admitted" && recordId ? <TerasContentTray kicker="Next action" title="Activate repository" description="Review activation for this approved repository to add it to active workspace inventory."
            actions={<TerasActionButton onClick={() => onReviewActivation(recordId)}>Review activation</TerasActionButton>} />
            : classification === "out-of-scope" ? <TerasContentTray kicker="Recorded decision" title="Outside the managed workspace"
              description="This repository is available on GitHub. Its recorded decision excludes it from managed project use." />
            : <TerasContentTray kicker="Next action" title="Complete workspace setup" description="Review purpose and responsibilities, then record it for setup. Completed setup can be approved and activated here; project use remains blocked until activation."
              actions={<TerasActionButton onClick={() => setEditing(true)}>Continue onboarding</TerasActionButton>} />}
      </> : !reading && !error && !fixtureMode ? <TerasContentTray kicker="Choose a repository" description="Create or link the repository in Repositories first. Its verified identity will be reused here." /> : null}
    </TerasFieldStack>
  </TerasModalShell>;
}
