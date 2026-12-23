"use client";

import {
  DeliveryWorkspace,
  getDeliveryOperationWorkbenchContract,
} from "../domain-workspaces/delivery";
import {
  ModelOperationsWorkspace,
  getModelOperationsOperationWorkbenchContract,
} from "../domain-workspaces/model-operations";
import {
  OrchestrationWorkspace,
  getOrchestrationOperationWorkbenchContract,
} from "../domain-workspaces/orchestration";
import {
  PortfolioWorkspace,
  getPortfolioOperationWorkbenchContract,
} from "../domain-workspaces/portfolio";
import {
  ProposalWorkspace,
  getProposalOperationWorkbenchContract,
  type ProposalCollectionRead,
  type ConfirmedProposalHandoff,
} from "../domain-workspaces/proposal";
import {
  PrototypeWorkspace,
  getPrototypeOperationWorkbenchContract,
} from "../domain-workspaces/prototype";
import {
  RepositoryWorkspace,
  getRepositoryOperationWorkbenchContract,
} from "../domain-workspaces/repository";
import type { ConsoleSurfaceEntryIntent, ConsoleWorkspaceId } from "../console-architecture";
import type { OperationWorkbenchSelectorEntry } from "./operation-workbench-selector-model";
import { OperationWorkbench } from "./operation-workbench";

function assertUnreachableOperationWorkbenchDomain(domain: never): never {
  throw new Error(`Unhandled Operation Workbench domain: ${domain}`);
}

export function OperationWorkbenchHost({
  consoleDevMode,
  entryIntent,
  onClose,
  onOpenDeliveryCatalog,
  onOpenRepositorySurface,
  onOpenHandoffDestination,
  onOpenProposalSurface,
  onReturnToProposalHandoff,
  returningHandoffNotes,
  onOpenWorkspace,
  proposalCollection,
  selected,
}: {
  consoleDevMode: boolean;
  entryIntent: ConsoleSurfaceEntryIntent | null;
  onClose: () => void;
  onOpenDeliveryCatalog: (repositoryId: string) => void;
  onOpenHandoffDestination: (handoff: ConfirmedProposalHandoff, view?: "intake") => void;
  onOpenRepositorySurface: (proposalId: string, notes?: string) => void;
  onOpenProposalSurface: (proposalId: string) => void;
  onReturnToProposalHandoff: (proposalId: string) => void;
  returningHandoffNotes?: string;
  onOpenWorkspace: (workspaceId: ConsoleWorkspaceId, entryIntent: ConsoleSurfaceEntryIntent) => void;
  proposalCollection: ProposalCollectionRead;
  selected: OperationWorkbenchSelectorEntry;
}) {
  const domain = selected.domain;

  switch (domain) {
    case "proposal": {
      const contract = getProposalOperationWorkbenchContract();

      return (
        <OperationWorkbench contract={contract}>
          <ProposalWorkspace
            contract={contract}
            entryIntent={entryIntent}
            onClose={onClose}
            onOpenRepositorySurface={onOpenRepositorySurface}
        onOpenHandoffDestination={onOpenHandoffDestination}
            returningHandoffNotes={returningHandoffNotes}
          />
        </OperationWorkbench>
      );
    }
    case "repository": {
      const contract = getRepositoryOperationWorkbenchContract();

      return (
        <OperationWorkbench contract={contract}>
          <RepositoryWorkspace
            contract={contract}
            entryIntent={entryIntent}
            onClose={onClose}
            onOpenDeliveryCatalog={onOpenDeliveryCatalog}
            onOpenWorkspaceRegistration={providerId => onOpenWorkspace("workspace-registry", {mode: "resolve", subjectRef: providerId, requiredMoveRef: "workspace-registry.repository-onboarding"})}
            onOpenWorkspaceLifecycle={(recordId, action) => onOpenWorkspace("workspace-registry", {mode: "resolve", subjectRef: recordId, requiredMoveRef: `workspace-registry.repository-${action}`})}
            onOpenProposalSurface={onOpenProposalSurface}
            onReturnToProposalHandoff={onReturnToProposalHandoff}
            proposalCollection={proposalCollection}
          />
        </OperationWorkbench>
      );
    }
    case "model-operations": {
      const contract = getModelOperationsOperationWorkbenchContract();

      return (
        <OperationWorkbench contract={contract}>
          <ModelOperationsWorkspace contract={contract} onClose={onClose} />
        </OperationWorkbench>
      );
    }
    case "delivery": {
      const contract = getDeliveryOperationWorkbenchContract();

      return (
        <OperationWorkbench contract={contract}>
          <DeliveryWorkspace
            onOpenProposal={onOpenProposalSurface}
            contract={contract}
            entryIntent={entryIntent}
            onClose={onClose}
          />
        </OperationWorkbench>
      );
    }
    case "prototype": {
      const contract = getPrototypeOperationWorkbenchContract();

      return (
        <OperationWorkbench contract={contract}>
          <PrototypeWorkspace
            contract={contract}
            entryIntent={entryIntent}
            onClose={onClose}
          />
        </OperationWorkbench>
      );
    }
    case "portfolio": {
      const contract = getPortfolioOperationWorkbenchContract();

      return (
        <OperationWorkbench contract={contract}>
          <PortfolioWorkspace
            consoleDevMode={consoleDevMode}
            contract={contract}
            entryIntent={entryIntent}
            onClose={onClose}
            onOpenWorkspace={onOpenWorkspace}
          />
        </OperationWorkbench>
      );
    }
    case "orchestration": {
      const contract = getOrchestrationOperationWorkbenchContract();

      return (
        <OperationWorkbench contract={contract}>
          <OrchestrationWorkspace
            contract={contract}
            entryIntent={entryIntent}
            onClose={onClose}
          />
        </OperationWorkbench>
      );
    }
  }

  return assertUnreachableOperationWorkbenchDomain(domain);
}
