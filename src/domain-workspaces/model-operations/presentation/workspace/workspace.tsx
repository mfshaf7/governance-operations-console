"use client";

import { useState } from "react";
import { TerasDraftCloseGuardDialog, TerasModalShell, TerasSegmentedControl } from "@/teras";
import { useWorkspaceViewState } from "../../../../console-integration/registers/workspace-view-state.ts";
import {
  getOperationWorkbenchSurfaceAttributes,
  type OperationWorkbenchDomainContract,
} from "../../../../operation-workbench/operation-workbench-contract.ts";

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
  const [pendingExit, setPendingExit] = useState<ModelOperationsView | "close" | null>(null);
  const dirty = view === "profiles" ? profiles.request.dirty : routingDirty;

  function requestExit(target: ModelOperationsView | "close") {
    if (target === view) return;
    if (dirty) setPendingExit(target);
    else if (target === "close") onClose();
    else setView(target);
  }

  function discardDraft() {
    if (pendingExit === "close") {
      onClose();
    } else if (pendingExit) {
      if (view === "profiles") profiles.request.discardDraft();
      setRoutingDirty(false);
      setView(pendingExit);
      setPendingExit(null);
    }
  }

  return (
    <>
      <TerasModalShell
        bodyLayout="fill"
        description="Set what Console AI can do in Purpose profiles. Choose the models that run each workflow in Models & routing."
        headerActions={
          <TerasSegmentedControl
            ariaLabel="Model Operations pages"
            value={view}
            onValueChange={requestExit}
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
