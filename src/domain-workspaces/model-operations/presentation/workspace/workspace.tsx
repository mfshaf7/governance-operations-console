"use client";

import { useState } from "react";
import { TerasActionButton, TerasDraftCloseGuardDialog, TerasModalShell, TerasSegmentedControl } from "@/teras";
import { useWorkspaceViewState } from "../../../../console-integration/registers/workspace-view-state.ts";
import {
  getOperationWorkbenchSurfaceAttributes,
  type OperationWorkbenchDomainContract,
} from "../../../../operation-workbench/operation-workbench-contract.ts";

import type { ModelDestination } from "../../work-model/model-navigation.ts";
import { ModelOperationsControlSurface, type ModelOperationsView } from "../surface/model-operations-control-surface.tsx";
import { useModelOperationsControlController } from "../surface/use-model-operations-control-controller.ts";

export type ModelOperationsWorkspaceProps = {
  contract: OperationWorkbenchDomainContract;
  onClose: () => void;
};

export function ModelOperationsWorkspace({
  contract,
  onClose,
}: ModelOperationsWorkspaceProps) {
  const [view, setView] = useWorkspaceViewState<ModelOperationsView>("model:view", "profiles");
  const profiles = useModelOperationsControlController(view === "profiles");
  const [routingDirty, setRoutingDirty] = useState(false);
  const [destination, setDestination] = useState<ModelDestination>({view});
  const [pendingExit, setPendingExit] = useState<ModelDestination | "close" | null>(null);
  const dirty = view === "profiles" ? profiles.request.dirty : routingDirty;

  function navigate(target: ModelDestination | "close") {
    setPendingExit(null);
    if (target === "close") { onClose(); return; }
    profiles.dashboard.close();
    setDestination(target);
    setView(target.view);
  }

  function requestExit(target: ModelDestination | "close") {
    if (dirty) setPendingExit(target);
    else navigate(target);
  }

  const returnPath = destination.view === "runtime" && view === "runtime" && destination.source
    ? { label: "Back to profile", target: { view: "profiles", profile: destination.source, assignment: destination.resumeAssignment } as const }
    : destination.view === "profiles" && view === "profiles" && destination.assignment
      ? { label: "Back to profile selection", target: { view: "runtime", assignment: destination.assignment } as const }
      : undefined;

  function discardDraft() {
    if (!pendingExit) return;
    if (view === "profiles") profiles.request.discardDraft();
    setRoutingDirty(false);
    navigate(pendingExit);
  }

  return (
    <>
      <TerasModalShell
        bodyLayout="fill"
        description="Set what Console AI can do in Purpose profiles. Choose the models that run each workflow in Models & routing."
        footer={returnPath ? (
          <TerasActionButton emphasis="secondary" onClick={() => requestExit(returnPath.target)}>
            {returnPath.label}
          </TerasActionButton>
        ) : undefined}
        headerActions={
          <TerasSegmentedControl
            ariaLabel="Model Operations pages"
            value={view}
            onValueChange={next => { if (next !== view) requestExit({view: next}); }}
            options={[
              { value: "profiles", label: "Purpose profiles" },
              { value: "runtime", label: "Models & routing" },
            ]}
          />
        }
        kicker="Workspace"
        modalAttributes={getOperationWorkbenchSurfaceAttributes(contract)}
        onClose={() => requestExit("close")}
        height="fill"
        surfaceId="model-operations-control"
        title="Model Operations"
        width="large"
      >
        <ModelOperationsControlSurface
          view={view}
          profiles={profiles}
          destination={destination}
          onViewChange={requestExit}
          onRoutingDirtyChange={setRoutingDirty}
        />
      </TerasModalShell>
      <TerasDraftCloseGuardDialog
        kicker={view === "profiles" ? "Profile request" : "Routing draft"}
        title={view === "profiles" ? "Discard this profile request draft?" : "Discard unsaved routing changes?"}
        description="The unsaved changes will be lost. Submitted requests can still be opened from history."
        open={pendingExit !== null}
        keepEditingLabel="Keep editing"
        leaveLabel={pendingExit === "close" ? "Discard draft and close" : "Discard draft"}
        onKeepEditing={() => setPendingExit(null)}
        onLeave={discardDraft}
      />
    </>
  );
}
