"use client";

import { TerasModalShell, TerasSegmentedControl } from "@/teras";
import type { ConsoleSurfaceEntryIntent } from "../../../../console-architecture.ts";
import {
  getOperationWorkbenchSurfaceAttributes,
  type OperationWorkbenchDomainContract,
} from "../../../../operation-workbench/operation-workbench-contract.ts";
import { RepositoryRequestsSurface } from "../surface/repository-requests-surface.tsx";
import { RepositoryControlDialogStack } from "../surface/repository-control-dialog-stack.tsx";
import { RepositoryControlSurface } from "../surface/repository-control-surface.tsx";
import { useRepositoryControlController } from "../surface/use-repository-control-controller.ts";
import type { ProposalCollectionRead } from "../../../operation-integrations/use-proposal-repository-gate-runtime.ts";

export type RepositoryWorkspaceProps = {
  contract: OperationWorkbenchDomainContract;
  entryIntent?: ConsoleSurfaceEntryIntent | null;
  onClose: () => void;
  onOpenDeliveryCatalog?: (repositoryId: string) => void;
  onOpenWorkspaceRegistration?: (providerId: string) => void;
  onOpenWorkspaceLifecycle?: (recordId: string, action: "retire" | "restore") => void;
  onOpenProposalSurface?: (proposalId: string) => void;
  onReturnToProposalHandoff?: (proposalId: string) => void;
  proposalCollection: ProposalCollectionRead;
};

export function RepositoryWorkspace({
  contract,
  entryIntent = null,
  onClose,
  onOpenDeliveryCatalog,
  onOpenWorkspaceRegistration,
  onOpenWorkspaceLifecycle,
  onOpenProposalSurface,
  onReturnToProposalHandoff,
  proposalCollection,
}: RepositoryWorkspaceProps) {
  const controller = useRepositoryControlController({ entryIntent, onOpenDeliveryCatalog, onOpenWorkspaceRegistration, onOpenWorkspaceLifecycle, proposalCollection });
  return (
    <TerasModalShell
      bodyLayout="fill"
      description="Create or link a repository, review its workspace setup, or confirm a repository for a Proposal."
      headerActions={<TerasSegmentedControl ariaLabel="Repository views" value={controller.navigation.view}
        onValueChange={controller.navigation.setView} options={[
          {value: "requests", label: <span>Requests <span data-repository-request-count="true"
            aria-label={controller.repositoryRequests.attentionCount === null ? "Attention count unavailable" : `${controller.repositoryRequests.attentionCount} requests need attention`}
            title="Requests needing attention">({controller.repositoryRequests.attentionCount ?? "—"})</span></span>},
          {value: "repositories", label: "Repositories"},
        ]} />}
      kicker="Workspace"
      modalAttributes={getOperationWorkbenchSurfaceAttributes(contract)}
      onClose={onClose}
      height="fill"
      surfaceId="repository-control"
      title="Repositories"
      width="large"
    >
      {controller.navigation.view === "requests" ? <RepositoryRequestsSurface controller={controller}
        onOpenProposal={onOpenProposalSurface} /> : <RepositoryControlSurface entryIntent={entryIntent} controller={controller} />}
      <RepositoryControlDialogStack controller={controller} onReturnToProposalHandoff={onReturnToProposalHandoff} />
    </TerasModalShell>
  );
}
