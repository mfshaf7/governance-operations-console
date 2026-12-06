"use client";

import {
  AgentConsoleSessionProvider,
  AgentConnectionStatusProvider,
  type AgentProviderStatus,
  type AgentRuntimeIdentity,
  AgentRuntimePresenceProvider,
  aiActivityDestination,
  DraftAdvisorScopeProvider,
  ModelInteractionDock,
  useAgentConsoleSession,
  useAgentProviderStatus,
} from "../agent-console";
import { CommandCenterWorkspacePulse } from "../command-center";
import { EnvironmentLifecycleWorkspace } from "../environment-lifecycle";
import { LifecycleTransitionsWorkspace } from "../lifecycle-transitions";
import { OperationWorkbenchSelector } from "../operation-workbench/operation-workbench-selector";
import { operationWorkbenchSelectorEntries } from "../operation-workbench/operation-workbench-selector-model";
import { WslResourceUsage } from "../runtime-readiness";
import { WorkspaceRegistryWorkspace } from "../workspace-registry/presentation/workspace-registry-workspace";
import { ConsoleShellFrame } from "./console-shell-frame";
import type { AgentContextCandidate } from "./context/agent-context-candidate";
import { ConsolePrimaryNavigation } from "./navigation/console-primary-navigation";
import { AgentRuntimeDock } from "./presentation/agent-runtime-dock";
import { AgentContextPanel } from "./presentation/agent-context-panel";
import { ConsoleActivityPanel } from "./presentation/console-activity-panel";
import { ConsoleCommandBar } from "./presentation/console-command-bar";
import { ConsoleReleaseNotice, ConsoleReleaseProvider } from "../console-integration/configuration/console-release-notice";
import { ConsoleFocusRouter } from "./presentation/console-focus-router";
import { useConsoleShellController } from "./use-console-shell-controller";
import { WorkspaceViewStateProvider } from "../console-integration/registers/workspace-view-state";

const embeddedAgentRuntimeIdentity = {
  callerId: "console-ai.embedded",
  displayName: "Embedded Context Agent",
  ownerSurface: "Command Center",
  runtimeId: "console-ai.embedded-context",
  sourceAuthority: "agent-console",
  sourceRef: "console-shell:embedded-agent",
} satisfies AgentRuntimeIdentity;

const dockingAgentRuntimeIdentity = {
  callerId: "console-ai.docking",
  displayName: "Docking Agent",
  ownerSurface: "Console Shell",
  runtimeId: "console-ai.docking-agent",
  sourceAuthority: "agent-console",
  sourceRef: "console-shell:docking-agent",
} satisfies AgentRuntimeIdentity;

export function GovernanceConsoleShell() {
  const providerStatus = useAgentProviderStatus();

  return (
    <AgentRuntimePresenceProvider>
      <AgentConnectionStatusProvider status={providerStatus}>
      <DraftAdvisorScopeProvider>
      <WorkspaceViewStateProvider>
        <ConsoleReleaseProvider><GovernanceConsoleContent providerStatus={providerStatus} /></ConsoleReleaseProvider>
      </WorkspaceViewStateProvider>
      </DraftAdvisorScopeProvider>
      </AgentConnectionStatusProvider>
    </AgentRuntimePresenceProvider>
  );
}

function GovernanceConsoleContent({
  providerStatus,
}: {
  providerStatus: AgentProviderStatus | null;
}) {
  const controller = useConsoleShellController();
  const liveAgentContext = controller.liveAgentContext;
  const focusedContext = liveAgentContext.page ?? (controller.selectedWorkbenchSurface ? liveAgentContext.pageFor(controller.selectedWorkbenchSurface.label) : controller.activeAgentContextCandidate);

  return (
    <ConsoleShellFrame
      hasFocusedRuntimeSurface={Boolean(
        controller.selectedComponent ||
        controller.selectedAlert ||
        controller.selectedResourceMetric,
      )}
      hasFocusedSystemSurface={Boolean(
        controller.systemMoodOpen || controller.selectedPulseSignal,
      )}
      hasSelectedWorkbenchSurface={Boolean(controller.selectedWorkbenchSurface)}
      navigation={
        <ConsolePrimaryNavigation
          activeWorkspaceId={controller.activeConsoleWorkspaceId}
          onOpenConsole={controller.openConsoleHome}
          onOpenWorkbenchDomain={controller.selectWorkbenchSurface}
          onOpenWorkspace={controller.openConsoleWorkspace}
          selectedWorkbenchSurface={controller.selectedWorkbenchSurface}
          workspaceEntries={[
            "lifecycle-transitions",
            "workspace-registry",
            "dev-integration",
            "governed-releases",
          ]}
          workbenchEntries={operationWorkbenchSelectorEntries}
        />
      }
    >
      <div ref={controller.consoleHomeRef}>
        <ConsoleCommandBar />
      </div>
      <ConsoleReleaseNotice workspaceOpen={Boolean(controller.selectedWorkbenchSurface || controller.activeConsoleWorkspaceId)} />
      <OperationWorkbenchSelector
        selected={controller.selectedWorkbenchSurface}
        onSelect={controller.selectWorkbenchSurface}
      />
      <div className="command-main-grid">
        <CommandCenterWorkspacePulse
          posture={controller.systemMood}
          pulseSignals={controller.pulseSignals}
          sources={controller.workspacePulseSnapshot.sources}
          selectedPulseSignal={controller.selectedPulseSignal}
          systemMoodOpen={controller.systemMoodOpen}
          onPulseSignalChange={controller.setPulseSignalSelection}
          onSystemMoodChange={controller.setSystemMoodSelection}
        />
        <div
          ref={controller.commandCenterFocusRef}
          className="command-center-focus-anchor"
        >
          <ConsoleFocusRouter
            activeConsoleEntryIntent={controller.activeConsoleEntryIntent}
            activePulseScenarioId={controller.activePulseScenarioId}
            activePulseScenarioOptions={
              controller.activePulseScenarioOptions
            }
            attentionSnapshot={controller.attentionSnapshot}
            consoleDevMode={controller.consoleDevMode}
            proposalCollection={liveAgentContext.proposals}
            onBackFromPulse={() => {
              controller.setPulseSignalSelection(null);
              controller.setSystemMoodSelection(false);
            }}
            selectedAlert={controller.selectedAlert}
            selectedComponent={controller.selectedComponent}
            selectedPulseSignal={controller.selectedPulseSignal}
            selectedResourceMetric={controller.selectedResourceMetric}
            selectedWorkbenchSurface={controller.selectedWorkbenchSurface}
            onCloseSelectedWorkbenchSurface={() =>
              controller.selectWorkbenchSurface(null)
            }
            onOpenAttentionCandidate={controller.openAttentionCandidate}
            onOpenWorkbenchSurface={controller.openWorkbenchSurface}
            onOpenWorkspace={(workspaceId, focusIntent) =>
              controller.openConsoleWorkspace(workspaceId, {
                ...focusIntent,
                target: {
                  id: workspaceId,
                  kind: "workspace",
                  workspaceId,
                },
              })
            }
            onOpenPulseRoute={controller.openPulseRoute}
            onPulseScenarioChange={controller.setPulseScenario}
            onSelectAttentionCandidate={
              controller.setSelectedAttentionCandidateId
            }
            onSelectPulseSignal={controller.setPulseSignalSelection}
            selectedAttentionCandidate={
              controller.selectedAttentionCandidate
            }
            systemMoodOpen={controller.systemMoodOpen}
            workspacePulseSnapshot={controller.workspacePulseSnapshot}
          />
        </div>
        <WslResourceUsage
          activeComponentScenario={controller.activeComponentScenario}
          activeResourceScenario={controller.activeResourceScenario}
          componentScenarioId={controller.componentScenarioId}
          componentSourceError={controller.componentSourceError}
          componentSourceLoading={controller.componentSourceLoading}
          consoleDevMode={controller.consoleDevMode}
          onComponentScenarioChange={controller.setComponentScenario}
          onSelectAlert={controller.selectAlert}
          onSelectComponent={controller.selectComponent}
          onSelectResourceMetric={controller.selectResourceMetric}
          onResourceScenarioChange={controller.setResourceScenario}
          resourceScenarioId={controller.resourceScenarioId}
          selectedAlert={controller.selectedAlert}
          selectedComponent={controller.selectedComponent}
          selectedResourceMetric={controller.selectedResourceMetric}
        />
        <EmbeddedAgentConsole
          contextCandidate={focusedContext}
          workspaceContextCandidate={liveAgentContext.workspace}
          providerStatus={providerStatus}
        />
        <ConsoleActivityPanel snapshot={controller.consoleActivity} />
      </div>
      <DockingAgent
        contextCandidate={focusedContext}
          workspaceContextCandidate={liveAgentContext.workspace}
        providerStatus={providerStatus}
      />
      <AgentRuntimeDock
        providerStatus={providerStatus}
        relatedWorkspaceOpen={Boolean(controller.selectedWorkbenchSurface)}
        onOpenActivityItem={item => {
          const destination = aiActivityDestination(item);
          if (!destination) return;
          controller.openWorkbenchSurface(destination.workspace, {
            mode: "inspect",
            subjectRef: destination.subjectRef,
            requiredMoveRef: destination.move,
          });
        }}
      />
      {controller.activeConsoleWorkspaceId === "lifecycle-transitions" ? (
        <LifecycleTransitionsWorkspace
          entryIntent={controller.activeConsoleEntryIntent}
          onClose={controller.closeConsoleWorkspace}
          onOpenWorkbenchSurface={controller.openWorkbenchSurface}
          runtimePosture={controller.lifecycleTransitionRuntimePosture}
          transitions={controller.lifecycleTransitions}
        />
      ) : null}
      {controller.activeConsoleWorkspaceId === "workspace-registry" ? (
        <WorkspaceRegistryWorkspace
          consoleDevMode={controller.consoleDevMode}
          entryIntent={controller.activeConsoleEntryIntent}
          onClose={controller.closeConsoleWorkspace}
        />
      ) : null}
      {controller.activeConsoleWorkspaceId === "dev-integration" ||
      controller.activeConsoleWorkspaceId === "governed-releases" ? (
        <EnvironmentLifecycleWorkspace
          activeWorkspaceId={controller.activeConsoleWorkspaceId}
          entryIntent={controller.activeConsoleEntryIntent}
          onClose={controller.closeConsoleWorkspace}
          profileHistory={controller.devIntegrationProfileHistory}
          products={controller.environmentLifecycleProducts}
          profiles={controller.devIntegrationProfiles}
        />
      ) : null}
    </ConsoleShellFrame>
  );
}

function EmbeddedAgentConsole({
  contextCandidate,
  workspaceContextCandidate,
  providerStatus,
}: {
  contextCandidate: AgentContextCandidate | null;
  workspaceContextCandidate: AgentContextCandidate | null;
  providerStatus: AgentProviderStatus | null;
}) {
  return (
    <AgentConsoleSessionProvider
      initialContextMode="focused"
      providerStatus={providerStatus}
      runtimeIdentity={embeddedAgentRuntimeIdentity}
    >
      <EmbeddedAgentConsoleContent
        contextCandidate={contextCandidate}
        workspaceContextCandidate={workspaceContextCandidate}
        providerStatus={providerStatus}
      />
    </AgentConsoleSessionProvider>
  );
}

function EmbeddedAgentConsoleContent({
  contextCandidate,
  workspaceContextCandidate,
  providerStatus,
}: {
  contextCandidate: AgentContextCandidate | null;
  workspaceContextCandidate: AgentContextCandidate | null;
  providerStatus: AgentProviderStatus | null;
}) {
  const { agentContextMode } = useAgentConsoleSession();

  return (
    <>
      <ModelInteractionDock
        className="model-dock-large lg:col-span-2"
        contextFallbackLabel="Page context unavailable"
        contextCandidate={contextCandidate}
        workspaceContextCandidate={workspaceContextCandidate}
        placement="embedded"
        listenForOpenEvent={false}
        providerStatus={providerStatus}
        title="Agent Console"
      />
      <AgentContextPanel
        mode={agentContextMode}
        candidate={agentContextMode === "workspace" ? workspaceContextCandidate : contextCandidate}
      />
    </>
  );
}

function DockingAgent({
  contextCandidate,
  workspaceContextCandidate,
  providerStatus,
}: {
  contextCandidate: AgentContextCandidate | null;
  workspaceContextCandidate: AgentContextCandidate | null;
  providerStatus: AgentProviderStatus | null;
}) {
  return (
    <AgentConsoleSessionProvider
      initialContextMode="focused"
      providerStatus={providerStatus}
      runtimeIdentity={dockingAgentRuntimeIdentity}
    >
      <ModelInteractionDock
        className="model-dock-floating"
        contextFallbackLabel="Floating context unavailable"
        contextCandidate={contextCandidate}
        workspaceContextCandidate={workspaceContextCandidate}
        listenForOpenEvent={true}
        placement="floating"
        providerStatus={providerStatus}
        title="Docking Agent"
      />
    </AgentConsoleSessionProvider>
  );
}
