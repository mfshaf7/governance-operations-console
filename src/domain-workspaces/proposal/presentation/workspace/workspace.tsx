"use client";

import { useState } from "react";
import { TerasDraftCloseGuardDialog, TerasModalShell } from "@/teras";
import type { ConfirmedProposalHandoff } from "../../live-runtime/proposal-live-types.ts";
import type { ConsoleSurfaceEntryIntent } from "../../../../console-architecture.ts";
import {
  getOperationWorkbenchSurfaceAttributes,
  type OperationWorkbenchDomainContract,
} from "../../../../operation-workbench/operation-workbench-contract.ts";
import { ProposalControlSurface } from "../surface/proposal-control-surface.tsx";

export type ProposalWorkspaceProps = {
  contract: OperationWorkbenchDomainContract;
  entryIntent?: ConsoleSurfaceEntryIntent | null;
  returningHandoffNotes?: string;
  onClose: () => void;
  onOpenHandoffDestination?: (handoff: ConfirmedProposalHandoff, view?: "intake") => void;
  onOpenRepositorySurface?: (proposalId: string, notes?: string) => void;
};

export function ProposalWorkspace({
  contract,
  entryIntent = null,
  returningHandoffNotes,
  onClose,
  onOpenRepositorySurface,
  onOpenHandoffDestination,
}: ProposalWorkspaceProps) {
  const [draftState, setDraftState] = useState<"clean" | "edited" | "pending">("clean");
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  function requestClose() {
    if (draftState === "pending") return;
    if (draftState === "edited") setConfirmDiscard(true);
    else onClose();
  }

  return (
    <>
    <TerasModalShell
      bodyLayout="fill"
      description="Capture a new idea or select a proposal to see its status and next step."
      kicker="Workspace"
      modalAttributes={getOperationWorkbenchSurfaceAttributes(contract)}
      onClose={requestClose}
      height="fill"
      surfaceId="proposal-control"
      title="Proposals"
      width="large"
    >
      <ProposalControlSurface
        entryIntent={entryIntent}
        returningHandoffNotes={returningHandoffNotes}
        onOpenRepositorySurface={onOpenRepositorySurface}
        onOpenHandoffDestination={onOpenHandoffDestination}
        onDraftStateChange={setDraftState}
      />
    </TerasModalShell>
    <TerasDraftCloseGuardDialog
      description="Closing Proposals discards the edits you haven’t submitted."
      kicker="Proposals"
      leaveLabel="Discard drafts"
      onKeepEditing={() => setConfirmDiscard(false)}
      onLeave={onClose}
      open={confirmDiscard}
      title="Discard proposal edits?"
    />
    </>
  );
}
