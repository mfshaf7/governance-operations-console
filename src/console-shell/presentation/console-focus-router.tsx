"use client";

import { useRef } from "react";

import {
  CommandCenterFocus,
  CommandCenterPulseMetricFocus,
  CommandCenterSystemMoodFocus,
  type CommandCenterAttentionCandidate,
  type CommandCenterAttentionSnapshot,
  type WorkspacePulseDesignScenario,
  type WorkspacePulseRoute,
  type WorkspacePulseSignal,
  type WorkspacePulseSnapshot,
} from "../../command-center";
import {
  OperationWorkbenchHost,
  operationWorkbenchPathLabels,
  type OperationWorkbenchPathLabel,
  type OperationWorkbenchSelectorEntry,
} from "../../operation-workbench";
import {
  AlertDetailFocus,
  ComponentDetailFocus,
  ResourceMetricFocus,
  type ResourceMetricDetail,
  type RuntimeAlertItem,
  type RuntimeComponentObservation,
} from "../../runtime-readiness";
import type {
  ConsoleEntryIntent,
  ConsoleSurfaceEntryIntent,
  ConsoleWorkspaceId,
} from "../../console-architecture";
import { ConsoleShellPanel } from "../console-shell-panel";
import type { ProposalCollectionRead } from "../../domain-workspaces/proposal";

export type ConsoleFocusRouterProps = {
  activeConsoleEntryIntent: ConsoleEntryIntent | null;
  activePulseScenarioId: string;
  activePulseScenarioOptions: readonly WorkspacePulseDesignScenario[];
  attentionSnapshot: CommandCenterAttentionSnapshot;
  consoleDevMode: boolean;
  onBackFromPulse: () => void;
  onCloseSelectedWorkbenchSurface: () => void;
  onOpenAttentionCandidate: (
    candidate: CommandCenterAttentionCandidate,
  ) => void;
  onOpenPulseRoute: (route: WorkspacePulseRoute) => void;
  onOpenWorkbenchSurface: (
    surfaceLabel: OperationWorkbenchPathLabel,
    focusIntent?: ConsoleSurfaceEntryIntent | null,
  ) => void;
  onOpenWorkspace: (
    workspaceId: ConsoleWorkspaceId,
    entryIntent: ConsoleSurfaceEntryIntent,
  ) => void;
  onPulseScenarioChange: (
    signalId: WorkspacePulseSignal["id"],
    scenarioId: string,
  ) => void;
  onSelectAttentionCandidate: (candidate: CommandCenterAttentionCandidate | null) => void;
  onSelectPulseSignal: (signal: WorkspacePulseSignal) => void;
  proposalCollection: ProposalCollectionRead;
  selectedAttentionCandidate: CommandCenterAttentionCandidate | null;
  selectedAlert: RuntimeAlertItem | null;
  selectedComponent: RuntimeComponentObservation | null;
  selectedPulseSignal: WorkspacePulseSignal | null;
  selectedResourceMetric: ResourceMetricDetail | null;
  selectedWorkbenchSurface: OperationWorkbenchSelectorEntry | null;
  systemMoodOpen: boolean;
  workspacePulseSnapshot: WorkspacePulseSnapshot;
};

export function ConsoleFocusRouter({
  activeConsoleEntryIntent,
  activePulseScenarioId,
  activePulseScenarioOptions,
  attentionSnapshot,
  consoleDevMode,
  onBackFromPulse,
  onCloseSelectedWorkbenchSurface,
  onOpenAttentionCandidate,
  onOpenPulseRoute,
  onOpenWorkbenchSurface,
  onOpenWorkspace,
  onPulseScenarioChange,
  onSelectAttentionCandidate,
  onSelectPulseSignal,
  proposalCollection,
  selectedAttentionCandidate,
  selectedAlert,
  selectedComponent,
  selectedPulseSignal,
  selectedResourceMetric,
  selectedWorkbenchSurface,
  systemMoodOpen,
  workspacePulseSnapshot,
}: ConsoleFocusRouterProps) {
  const handoffReturn = useRef<{ proposalId: string; notes?: string } | null>(null);
  const returningHandoffNotes = activeConsoleEntryIntent?.requiredMoveRef === "proposal.return-to-handoff" &&
    handoffReturn.current?.proposalId === activeConsoleEntryIntent.subjectRef ? handoffReturn.current?.notes : undefined;
  return (
    <ConsoleShellPanel
      className={`focus-panel relative overflow-hidden ${
        selectedWorkbenchSurface
          ? "focus-panel-workbench"
          : selectedComponent || selectedAlert || selectedResourceMetric
            ? `focus-panel-component component-focus-panel ${
                selectedComponent
                  ? `status-card-${selectedComponent.tone}`
                  : selectedAlert
                    ? `alert-focus-panel status-card-${selectedAlert.tone}`
                    : selectedResourceMetric
                      ? `resource-focus-panel status-card-${selectedResourceMetric.tone}`
                      : ""
              }`
            : systemMoodOpen
              ? `focus-panel-system-mood status-card-${workspacePulseSnapshot.posture.tone}`
              : selectedPulseSignal
                ? `focus-panel-system-mood pulse-focus-panel status-card-${selectedPulseSignal.tone}`
                : "focus-panel-default"
      }`}
    >
      <div className="focus-panel-bottom-glow" />
      {(systemMoodOpen || selectedPulseSignal) && !selectedWorkbenchSurface ? (
        <span className="system-mood-bottom-corner-cap" aria-hidden="true" />
      ) : null}
      {(selectedComponent || selectedAlert || selectedResourceMetric) &&
      !selectedWorkbenchSurface ? (
        <span className="component-focus-side-cap" aria-hidden="true" />
      ) : null}
      <div className="relative h-full min-h-0">
        {selectedWorkbenchSurface ? (
          <OperationWorkbenchHost
            consoleDevMode={consoleDevMode}
            entryIntent={
              activeConsoleEntryIntent?.target.kind === "workbench-domain"
                ? activeConsoleEntryIntent
                : null
            }
            onClose={() => {
              handoffReturn.current = null;
              onCloseSelectedWorkbenchSurface();
            }}
            onOpenDeliveryCatalog={(repositoryId) =>
              onOpenWorkbenchSurface(operationWorkbenchPathLabels.delivery, {
                mode: "resolve",
                requiredMoveRef: "delivery.catalog.repository-reconciliation",
                subjectRef: repositoryId,
              })
            }
            onOpenProposalSurface={(proposalId) =>
              onOpenWorkbenchSurface(operationWorkbenchPathLabels.proposal, { mode: "review", requiredMoveRef: "proposal.source-review", subjectRef: proposalId })
            }
            onOpenHandoffDestination={(handoff, view) => {
              if (handoff.target === "prototype") {
                onOpenWorkbenchSurface(operationWorkbenchPathLabels.prototype, {
                  mode: "review", requiredMoveRef: "prototype.handoff-result", subjectRef: handoff.recordRef,
                });
                return;
              }
              const workItemId = /^openproject:\/\/work_packages\/([1-9][0-9]*)$/.exec(handoff.recordRef)?.[1];
              if (!workItemId) return;
              onOpenWorkbenchSurface(operationWorkbenchPathLabels.delivery, {
                mode: "review",
                requiredMoveRef: view === "intake" ? "delivery.intake.history" : "delivery.work-design.handoff-result",
                subjectRef: `delivery-${workItemId}`,
              });
            }}
            onOpenRepositorySurface={(proposalId, notes) => {
              handoffReturn.current = { proposalId, notes };
              onOpenWorkbenchSurface(operationWorkbenchPathLabels.repository, {
                mode: "resolve",
                requiredMoveRef: "repository.resolve-proposal-gate",
                subjectRef: proposalId,
              });
            }}
            onReturnToProposalHandoff={(proposalId) =>
              onOpenWorkbenchSurface(operationWorkbenchPathLabels.proposal, {
                mode: "resume",
                requiredMoveRef: "proposal.return-to-handoff",
                subjectRef: proposalId,
              })
            }
            returningHandoffNotes={returningHandoffNotes}
            onOpenWorkspace={onOpenWorkspace}
            proposalCollection={proposalCollection}
            selected={selectedWorkbenchSurface}
          />
        ) : selectedResourceMetric ? (
          <ResourceMetricFocus metric={selectedResourceMetric} />
        ) : selectedAlert ? (
          <AlertDetailFocus alert={selectedAlert} />
        ) : selectedComponent ? (
          <ComponentDetailFocus component={selectedComponent} />
        ) : systemMoodOpen ? (
          <CommandCenterSystemMoodFocus
            snapshot={workspacePulseSnapshot}
            onBack={onBackFromPulse}
            onSelectSignal={onSelectPulseSignal}
          />
        ) : selectedPulseSignal ? (
          <CommandCenterPulseMetricFocus
            activeScenarioId={activePulseScenarioId}
            designMode={consoleDevMode}
            scenarioOptions={activePulseScenarioOptions}
            signal={selectedPulseSignal}
            snapshot={workspacePulseSnapshot}
            onBack={onBackFromPulse}
            onOpenRoute={onOpenPulseRoute}
            onScenarioChange={(scenarioId) =>
              onPulseScenarioChange(selectedPulseSignal.id, scenarioId)
            }
          />
        ) : (
          <CommandCenterFocus
            onOpenCandidate={onOpenAttentionCandidate}
            onSelectCandidate={onSelectAttentionCandidate}
            selectedCandidate={selectedAttentionCandidate}
            snapshot={attentionSnapshot}
          />
        )}
      </div>
    </ConsoleShellPanel>
  );
}
