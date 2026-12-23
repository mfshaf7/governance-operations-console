"use client";

import type { ConsoleSurfaceEntryIntent } from "../../../../console-architecture.ts";
import type { OperationWorkbenchDomainContract } from "../../../../operation-workbench/operation-workbench-contract.ts";
import { DeliveryWorkspaceController } from "./workspace-controller.tsx";

export type DeliveryWorkspaceProps = {
  contract: OperationWorkbenchDomainContract;
  entryIntent?: ConsoleSurfaceEntryIntent | null;
  onOpenProposal?: (proposalId:string) => void;
  onClose: () => void;
};

export function DeliveryWorkspace({
  contract,
  entryIntent = null,
  onOpenProposal,
  onClose,
}: DeliveryWorkspaceProps) {
  return (
    <DeliveryWorkspaceController
      onOpenProposal={onOpenProposal}
      contract={contract}
      entryIntent={entryIntent}
      onClose={onClose}
    />
  );
}
