"use client";
import { useWorkspaceViewState } from "../../../../console-integration/registers/workspace-view-state.ts";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { ConsoleSurfaceEntryIntent } from "../../../../console-architecture.ts";
import type { OperationWorkbenchDomainContract } from "../../../../operation-workbench/operation-workbench-contract.ts";
import { useConsoleRuntimeCapabilities } from "../../../../console-integration/configuration/use-console-runtime-capabilities.ts";
import { deliveryModelForScope } from "../../live-runtime/delivery-history-projection.ts";
import { useDeliveryWorkspaceLiveRuntime, type DeliveryOverviewReadFailure } from "../../live-runtime/use-delivery-workspace-live-runtime.ts";
import { projectCanonicalDeliveryWorkspace } from "../../live-runtime/delivery-workspace-live-projection.ts";
import {
  resolveConsolePrimaryRecordIsolation,
  selectConsoleAuthorityProjection,
} from "../../../../console-integration/fixture-isolation/console-fixture-isolation.ts";
import {
  getOperationWorkbenchSurfaceAttributes,
} from "../../../../operation-workbench/operation-workbench-contract.ts";
import { TerasActionButton, TerasContentTray, TerasLoadingState, TerasModalShell } from "@/teras";

import type { DeliveryIntakeSource } from "../../read-model/index.ts";
import {
  getDeliveryReadModel,
  getExecutionBoardPackages,
} from "../../read-model/index.ts";
import type { DeliveryReadModel } from "../../read-model/index.ts";

import {
  getDeliveryWorkspaceProjectionSnapshot,
  localDeliveryPackageIdForIntakeSource,
  projectDeliveryEffectiveReadModel,
  recordLocalDeliveryIntakeConsume,
  recordLocalDeliveryWorkDesignApply,
  subscribeDeliveryWorkspaceProjection,
} from "../../local-runtime/index.ts";
import { DeliveryWorkspaceModal } from "./workspace-modal.tsx";
import type {
  DeliveryWorkspaceSurfaceId,
  DeliveryPackageRegisterFocus,
} from "./workspace-types.ts";

export function DeliveryWorkspaceController({
  contract,
  entryIntent,
  onOpenProposal,
  onClose,
}: {
  contract: OperationWorkbenchDomainContract;
  entryIntent: ConsoleSurfaceEntryIntent | null;
  onOpenProposal?: (proposalId:string) => void;
  onClose: () => void;
}) {
  const consoleRuntime = useConsoleRuntimeCapabilities();
  const entrySurface = entryIntent ? deliverySurfaceIdFromRequiredMove(entryIntent.requiredMoveRef) : null;
  const [activeWorkspaceSurfaceId, setActiveWorkspaceSurfaceId] =
    useWorkspaceViewState<DeliveryWorkspaceSurfaceId>("delivery:activeWorkspaceSurfaceId", entrySurface ?? "home");
  // An explicit destination takes precedence over the last tab on entry.
  // Do not start the saved tab's reads while the new selection is applied.
  const entryKey = entryIntent ? JSON.stringify([entryIntent.requiredMoveRef, entryIntent.subjectRef]) : null;
  const [lastEntryKey, setLastEntryKey] = useState<string | null>(null);
  if (entryKey !== lastEntryKey) {
    setLastEntryKey(entryKey);
    if (entrySurface && entrySurface !== activeWorkspaceSurfaceId) setActiveWorkspaceSurfaceId(entrySurface);
  }
  const liveEnabled = consoleRuntime.status === "current" && consoleRuntime.projection?.mode === "live";
  const independent = ["catalog", "pi-planning", "intake", "execution-board"].includes(activeWorkspaceSurfaceId);
  const live = useDeliveryWorkspaceLiveRuntime(liveEnabled, !independent);
  const independentShell = useMemo(() => projectCanonicalDeliveryWorkspace({
    workflow_id: "delivery-initiatives", project: { identifier: "workspace-delivery-art" }, initiatives: [],
  }, "operating-overview-unread", new Date().toISOString()), []);
  const primaryRecordIsolation = resolveConsolePrimaryRecordIsolation({
    liveAuthorityAvailable: live.model !== null,
    runtimeMode: consoleRuntime.projection?.mode ?? null,
    runtimeStatus: consoleRuntime.status,
  });
  const selectedBaseModel = selectConsoleAuthorityProjection({
    decision: primaryRecordIsolation,
    fixture: primaryRecordIsolation.fixtureAllowed
      ? getDeliveryReadModel()
      : null,
    live: live.model,
  });

  const baseModel = selectedBaseModel ?? (liveEnabled ? independentShell : null);
  if (!baseModel) {
    return (
      <DeliveryWorkspaceUnavailable
        contract={contract}
        onClose={onClose}
        onRetry={async () => { await consoleRuntime.load(); }}
        loading={consoleRuntime.status === "loading"}
      />
    );
  }

  return (
    <AvailableDeliveryWorkspaceController
      onOpenProposal={onOpenProposal}
      activeWorkspaceSurfaceId={activeWorkspaceSurfaceId}
      setActiveWorkspaceSurfaceId={setActiveWorkspaceSurfaceId}
      baseModel={baseModel}
      currentInventoryAvailable={Boolean(selectedBaseModel)}
      operatingReadPending={!live.error}
      overviewReadFailure={live.error}
      onRetryOverview={live.refresh}
      allowLocalProjection={primaryRecordIsolation.fixtureAllowed}
      onSourceRefresh={async () => { if (independent) live.invalidate(); else await live.refresh(); }}
      contract={contract}
      entryIntent={entryIntent}
      onClose={onClose}
    />
  );
}

function AvailableDeliveryWorkspaceController({
  activeWorkspaceSurfaceId,
  setActiveWorkspaceSurfaceId,
  currentInventoryAvailable,
  operatingReadPending,
  overviewReadFailure,
  onRetryOverview,
  allowLocalProjection,
  onSourceRefresh,
  baseModel,
  contract,
  entryIntent,
  onOpenProposal,
  onClose,
}: {
  activeWorkspaceSurfaceId: DeliveryWorkspaceSurfaceId;
  setActiveWorkspaceSurfaceId: (surface: DeliveryWorkspaceSurfaceId) => void;
  currentInventoryAvailable: boolean;
  operatingReadPending: boolean;
  overviewReadFailure: DeliveryOverviewReadFailure | null;
  onRetryOverview: () => Promise<void>;
  allowLocalProjection: boolean;
  onSourceRefresh: () => Promise<void>;
  baseModel: DeliveryReadModel;
  contract: OperationWorkbenchDomainContract;
  entryIntent: ConsoleSurfaceEntryIntent | null;
  onOpenProposal?: (proposalId:string) => void;
  onClose: () => void;
}) {
  const localProjection = useSyncExternalStore(
    subscribeDeliveryWorkspaceProjection,
    getDeliveryWorkspaceProjectionSnapshot,
    getDeliveryWorkspaceProjectionSnapshot,
  );
  const [packageRegisterFocus, setPackageRegisterFocus] =
    useState<DeliveryPackageRegisterFocus | null>(null);
  const [workspaceMounted, setWorkspaceMounted] = useState(false);
  const appliedEntryIntentRef = useRef<string | null>(null);
  const [executionEntry, setExecutionEntry] = useState<{ id: string; inspectTechnicalPlan: boolean } | null>(null);
  const completeModel = useMemo(
    () =>
      allowLocalProjection ? projectDeliveryEffectiveReadModel({
        model: baseModel,
        runtimeProjection: localProjection,
      }) : baseModel,
    [allowLocalProjection, baseModel, localProjection],
  );
  const model = useMemo(() => allowLocalProjection ? completeModel : deliveryModelForScope(completeModel, "current"), [allowLocalProjection, completeModel]);
  const executionCount = useMemo(
    () => getExecutionBoardPackages(model).length,
    [model],
  );

  useEffect(() => {
    setWorkspaceMounted(true);
    return () => {
      appliedEntryIntentRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!entryIntent) {
      return;
    }

    const entryKey = `${entryIntent.subjectRef}:${entryIntent.requiredMoveRef}`;
    if (appliedEntryIntentRef.current === entryKey) {
      return;
    }

    const surfaceId = deliverySurfaceIdFromRequiredMove(
      entryIntent.requiredMoveRef,
    );
    if (!surfaceId) {
      return;
    }
    const relatedPackage = completeModel.packages.find(p => p.delivery_package_id === entryIntent.subjectRef || `delivery-package:${p.legacy_epic_id}` === entryIntent.subjectRef);
    const recordedEpic = /^(?:delivery[-:]|delivery-package:|openproject:\/\/work_packages\/)([1-9][0-9]*)$/.exec(entryIntent.subjectRef);
    const resolvedSubjectRef = relatedPackage?.delivery_package_id ??
      (recordedEpic ? `delivery-${recordedEpic[1]}` : entryIntent.subjectRef);
    appliedEntryIntentRef.current = entryKey;
    if (surfaceId === "work-design" || surfaceId === "refinement") {
      focusPackageRegister(surfaceId, resolvedSubjectRef);
      return;
    }

    setExecutionEntry(surfaceId === "execution-board" ? {
      id: resolvedSubjectRef,
      inspectTechnicalPlan: entryIntent.requiredMoveRef === "delivery.execution-board.inspect-technical-plan",
    } : null);
    setActiveWorkspaceSurfaceId(surfaceId);
  }, [entryIntent, completeModel, setActiveWorkspaceSurfaceId]);

  function changeWorkspaceSurface(surface: DeliveryWorkspaceSurfaceId) {
    setExecutionEntry(null);
    setActiveWorkspaceSurfaceId(surface);
  }

  function focusPackageRegister(
    surfaceId: Extract<
      DeliveryWorkspaceSurfaceId,
      "refinement" | "work-design"
    >,
    packageId: string,
  ) {
    setPackageRegisterFocus({
      packageId,
      surfaceId,
      token: Date.now(),
    });
    setActiveWorkspaceSurfaceId(surfaceId);
  }

  function consumeIntakeSource(source: DeliveryIntakeSource) {
    if (!allowLocalProjection) throw new Error("Use the canonical Proposal or Prototype ingress workflow in live mode.");
    const deliveryPackageId = localDeliveryPackageIdForIntakeSource(source);

    recordLocalDeliveryIntakeConsume(source);
    focusPackageRegister("work-design", deliveryPackageId);
  }

  if (!workspaceMounted) {
    return null;
  }

  return (
    <DeliveryWorkspaceModal
      onOpenProposal={onOpenProposal}
      activeSurfaceId={activeWorkspaceSurfaceId}
      currentInventoryAvailable={currentInventoryAvailable}
      operatingReadPending={operatingReadPending}
      overviewReadFailure={overviewReadFailure}
      onRetryOverview={onRetryOverview}
      contract={contract}
      entryIntent={entryIntent}
      executionCount={executionCount}
      executionEntry={executionEntry}
      onExecutionChanged={onSourceRefresh}
      model={model}
      onActiveSurfaceChange={changeWorkspaceSurface}
      onClose={onClose}
      onConsumeSource={consumeIntakeSource}
      onRequestPackageRegisterFocus={focusPackageRegister}
      onWorkDesignApplied={(deliveryPackage, record) => {
        if (!allowLocalProjection) { void onSourceRefresh(); return; }
        recordLocalDeliveryWorkDesignApply({
          deliveryPackage,
          record,
        });
      }}
      packageRegisterFocus={packageRegisterFocus}
    />
  );
}

function DeliveryWorkspaceUnavailable({
  contract,
  onClose,
  onRetry,
  loading,
}: {
  contract: OperationWorkbenchDomainContract;
  onClose: () => void;
  onRetry: () => Promise<void>;
  loading: boolean;
}) {
  const [retrying, setRetrying] = useState(false);
  const retry = async () => {
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };
  return (
    <TerasModalShell
      bodyLayout="fill"
      description={contract.surfacePurpose}
      kicker="Delivery Workspace"
      modalAttributes={getOperationWorkbenchSurfaceAttributes(contract)}
      onClose={onClose}
      height="fill"
      surfaceId="delivery-workspace-unavailable"
      title="Delivery Workspace"
      width="viewport"
    >
      {loading || retrying ? <TerasLoadingState fill label="Loading Delivery workspace…" />
        : <TerasContentTray fit="fill" role="alert" title="Delivery couldn’t load"
          description="Try reading your Delivery records again."
          actions={<TerasActionButton emphasis="secondary" onClick={() => void retry()}>Retry loading</TerasActionButton>} />}
    </TerasModalShell>
  );
}

function deliverySurfaceIdFromRequiredMove(
  requiredMoveRef: string,
): DeliveryWorkspaceSurfaceId | null {
  const surfaceId = requiredMoveRef.split(".")[1];

  if (
    surfaceId === "execution-board" ||
    surfaceId === "catalog" ||
    surfaceId === "pi-planning" ||
    surfaceId === "intake" ||
    surfaceId === "refinement" ||
    surfaceId === "work-design"
  ) {
    return surfaceId;
  }

  return null;
}
