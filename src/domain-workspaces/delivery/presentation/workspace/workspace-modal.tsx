"use client";

import { useCallback, useEffect, useState } from "react";
import type { ConsoleSurfaceEntryIntent } from "../../../../console-architecture.ts";
import {
  getOperationWorkbenchSurfaceAttributes,
  type OperationWorkbenchDomainContract,
} from "../../../../operation-workbench/operation-workbench-contract.ts";

import type {
  DeliveryIntakeSource,
  DeliveryPackageSummary,
  DeliveryReadModel,
} from "../../read-model/index.ts";

import {
  TerasActionButton,
  TerasContentTray,
  TerasDraftCloseGuardDialog,
  TerasLoadingState,
  TerasModalShell,
  TerasFullscreenSurfaceFrame,
  TerasSurfaceNav,
  TerasSurfaceNavButton,
  TerasSurfaceSummaryHeader,
} from "@/teras";
import { projectOperationSurfaceStatusItems } from "@/domain-workspaces/operation-projections";
import type { TerasSurfaceStatusItem } from "@/teras";
import { DeliveryHomeSurface } from "../surfaces/home/home-surface.tsx";
import type { DeliveryHomeTarget } from "../surfaces/home/home-view-model.ts";
import type { ExecutionTreeEditState } from "../surfaces/execution-board/execution-board-surface.tsx";
import type { ExecutionWorkBoardSummary } from "../surfaces/execution-board/execution-package-work-board.tsx";
import { DeliveryExecutionSurface } from "../surfaces/execution-board/execution-surface.tsx";
import { DeliveryIntakeSurface } from "../surfaces/intake/intake-surface.tsx";
import { DeliveryCatalogSurface } from "../surfaces/catalog/catalog-surface.tsx";
import { DeliveryRefinementSurface } from "../surfaces/refinement/refinement-surface.tsx";
import { DeliveryWorkDesignSurface } from "../surfaces/work-design/work-design-surface.tsx";
import type { WorkDesignApplyReceipt } from "../../work-model/work-design/work-design-types.ts";
import type { CatalogDeliveryLinkTarget } from "../../live-runtime/catalog-live-types.ts";
import { packageActionForSurface } from "../workflows/shared/package-actions/package-action-routing.ts";
import type { DeliveryPackageActionState } from "../workflows/shared/package-actions/package-action-types.ts";
import {
  deliverySurfaces,
  deliveryWorkspaceSurfaces,
} from "./workspace-config.ts";
import type {
  DeliveryWorkspaceSurfaceId,
  DeliveryPackageRegisterFocus,
} from "./workspace-types.ts";
import {
  deliverySurfaceItemCount,
  deliveryWorkspaceComponentStatuses,
  deliveryWorkspaceSummaryDescription,
  deliveryWorkspaceSummaryStats,
  deliveryWorkspaceSummaryTitle,
} from "./workspace-view-model.ts";
import { DeliveryPackageWorkflowRouter } from "../package-register/index.ts";
import { DeliveryPIPlanningSurface } from "../surfaces/pi-planning/pi-planning-surface.tsx";
import { PIPlanningPreviewContext } from "./pi-planning-preview-context.ts";
import { useDeliveryIntakeActivity } from "../../live-runtime/use-delivery-intake-activity.ts";
import { useDeliveryPackageSummary } from "../../live-runtime/use-delivery-package-summary.ts";
import type { DeliveryWorkspaceSummaryCard } from "./workspace-summary-model.ts";

export function DeliveryWorkspaceModal({
  activeSurfaceId,
  currentInventoryAvailable = true,
  operatingReadPending = false,
  contract,
  entryIntent,
  executionCount,
  executionEntry,
  onExecutionChanged,
  model,
  onActiveSurfaceChange,
  onClose,
  onConsumeSource,
  onRequestPackageRegisterFocus,
  onWorkDesignApplied,
  packageRegisterFocus,
}: {
  activeSurfaceId: DeliveryWorkspaceSurfaceId;
  currentInventoryAvailable?: boolean;
  operatingReadPending?: boolean;
  contract: OperationWorkbenchDomainContract;
  entryIntent: ConsoleSurfaceEntryIntent | null;
  executionCount: number;
  executionEntry: { id: string; inspectTechnicalPlan: boolean } | null;
  onExecutionChanged?: () => Promise<void>;
  model: DeliveryReadModel;
  onActiveSurfaceChange: (surfaceId: DeliveryWorkspaceSurfaceId) => void;
  onClose: () => void;
  onConsumeSource: (source: DeliveryIntakeSource) => void;
  onRequestPackageRegisterFocus: (
    surfaceId: Extract<
      DeliveryWorkspaceSurfaceId,
      "refinement" | "work-design"
    >,
    packageId: string,
  ) => void;
  onWorkDesignApplied: (
    deliveryPackage: DeliveryPackageSummary,
    record: WorkDesignApplyReceipt,
  ) => void;
  packageRegisterFocus: DeliveryPackageRegisterFocus | null;
}) {
  const localPlanning = model.source_truth === "mock";
  const [planningSource, setPlanningSource] = useState<DeliveryReadModel | null>(null);
  const [planningDraftDirty, setPlanningDraftDirty] = useState(false);
  const [planningIncrement, setPlanningIncrement] = useState("");
  const [planningHandoff, setPlanningHandoff] = useState<{ packageId: string; from: "refinement" | "execution-board" } | null>(null);
  const workspaceSections = [
    ...deliveryWorkspaceSurfaces.slice(0, 4),
    { id: "pi-planning" as const, title: "PI Planning", tone: "info" as const },
    ...deliveryWorkspaceSurfaces.slice(4),
  ];
  const [workspacePackageAction, setWorkspacePackageAction] =
    useState<DeliveryPackageActionState | null>(null);
  const [catalogDeliveryLinkTarget, setCatalogDeliveryLinkTarget] =
    useState<CatalogDeliveryLinkTarget | null>(null);
  const [workspaceIntakeFocus, setWorkspaceIntakeFocus] = useState<{
    returnSurfaceId: DeliveryWorkspaceSurfaceId;
    sourceId: string;
    token: number;
  } | null>(null);
  const [executionWorkBoardSummary, setExecutionWorkBoardSummary] = useState<ExecutionWorkBoardSummary | null>(null);
  const [executionPISummary, setExecutionPISummary] = useState<DeliveryWorkspaceSummaryCard[] | null>(null);
  const [executionTreeEditState, setExecutionTreeEditState] =
    useState<ExecutionTreeEditState>({
      active: false,
      dirty: false,
      packageLabel: null,
    });
  const [pendingWorkspaceExit, setPendingWorkspaceExit] = useState<
    | {
        type: "close";
      }
    | {
        surfaceId: DeliveryWorkspaceSurfaceId;
        type: "surface";
      }
    | null
  >(null);
  const [workspaceExecutionFocus, setWorkspaceExecutionFocus] = useState<string | null>(null);
  const compactBoardLayout = activeSurfaceId === "execution-board" || activeSurfaceId === "pi-planning";
  const workBoardSummary = activeSurfaceId === "execution-board" ? executionWorkBoardSummary : null;
  const nativeExecution = activeSurfaceId === "execution-board" && !localPlanning;
  const nativeIntake = activeSurfaceId === "intake" && !localPlanning;
  const operatingSummary = useDeliveryPackageSummary("operating", !localPlanning);
  const intakeActivity = useDeliveryIntakeActivity(model, activeSurfaceId === "home" || nativeIntake);
  const refreshAfterChange = useCallback(async () => {
    const refreshSummary = operatingSummary.refresh();
    await Promise.all([onExecutionChanged?.(), refreshSummary, intakeActivity.refresh()]);
  }, [onExecutionChanged, operatingSummary.refresh, intakeActivity.refresh]);
  const recordWorkDesignApplied: typeof onWorkDesignApplied = (deliveryPackage, receipt) => {
    onWorkDesignApplied(deliveryPackage, receipt);
    void operatingSummary.refresh();
  };
  const waitForOperatingRead = !currentInventoryAvailable && !nativeExecution && !nativeIntake &&
    activeSurfaceId !== "catalog" && activeSurfaceId !== "pi-planning";
  const workspaceSummaryStats = workBoardSummary?.metrics ?? (nativeExecution ? executionPISummary ?? [
    { id: "pi-packages", label: "Packages", tone: "info", value: "—" },
    { id: "pi-active", label: "In Progress", tone: "info", value: "—" },
    { id: "pi-blocked", label: "Blocked", tone: "warn", value: "—" },
    { id: "pi-done", label: "Done", tone: "ok", value: "—" },
  ] : deliveryWorkspaceSummaryStats({
    activeSurfaceId,
    executionCount,
    model: activeSurfaceId === "pi-planning" && planningSource ? planningSource : model,
    planningIncrement,
    currentInventoryAvailable,
    activeCounts: operatingSummary.snapshot?.counts,
    currentIntakeReceipts: intakeActivity.receivedInCurrentWork,
    currentIntakeIssues: intakeActivity.unverifiedInCurrentWork,
  }));
  const overviewStatus = currentInventoryAvailable ? deliveryWorkspaceComponentStatuses(model) : [];
  const modelStatuses = projectOperationSurfaceStatusItems(overviewStatus);
  const statusItems: TerasSurfaceStatusItem[] = (() => {
    if (localPlanning) return modelStatuses;
    const ownerStatus = operatingSummary.status;
    const ownerTone = ownerStatus === "current" ? "ok" : ownerStatus === "loading" ? "muted" : "danger";
    const ownerLabel = ownerStatus === "current" ? "Online"
      : ownerStatus === "loading" ? "Checking" : ownerStatus === "denied" ? "Access denied" : "Unavailable";
    const ownerDetail = "Delivery package counts are checked with the Broker independently of the operating work overview.";
    const projection = modelStatuses.find(item => item.id === "projection");
    const ownerFacts = operatingSummary.snapshot ? [{ label: "Last verified", value: operatingSummary.snapshot.observedAt }] : [];
    return [
      { id: "backend", label: "Backend", stateLabel: ownerLabel, tone: ownerTone, detail: ownerDetail, facts: ownerFacts },
      projection ?? { id: "projection", label: "Projection", stateLabel: waitForOperatingRead ? (operatingReadPending ? "Loading" : "Unavailable") : "Separate read",
        tone: waitForOperatingRead && !operatingReadPending ? "danger" : "muted", detail: "This area has its own data read.", facts: [] },
      { id: "write-path", label: "Write Path", stateLabel: "Per action", tone: "info",
        detail: "Each workflow checks its source and permissions before making a change.", facts: [] },
      { id: "oos", label: "OOS", stateLabel: ownerLabel, tone: ownerTone, detail: ownerDetail, facts: ownerFacts },
    ];
  })();
  const workspaceSummaryDescription =
    deliveryWorkspaceSummaryDescription(activeSurfaceId);
  const recordExecutionTreeEditState = useCallback(
    (nextState: ExecutionTreeEditState) => {
      setExecutionTreeEditState((current) =>
        current.active === nextState.active &&
        current.dirty === nextState.dirty &&
        current.packageLabel === nextState.packageLabel
          ? current
          : nextState,
      );
    },
    [],
  );

  useEffect(() => {
    if (
      !entryIntent ||
      !entryIntent.requiredMoveRef.startsWith("delivery.intake.")
    ) {
      return;
    }

    setWorkspaceIntakeFocus({
      returnSurfaceId: "home",
      sourceId: entryIntent.subjectRef,
      token: Date.now(),
    });
  }, [entryIntent]);

  function dirtyExecutionTreeDraftActive() {
    return executionTreeEditState.dirty;
  }

  function requestWorkspaceClose() {
    if (planningDraftDirty || dirtyExecutionTreeDraftActive()) {
      setPendingWorkspaceExit({ type: "close" });
      return;
    }

    onClose();
  }

  function requestActiveSurfaceChange(surfaceId: DeliveryWorkspaceSurfaceId) {
    if (surfaceId === activeSurfaceId) {
      return;
    }

    if (planningDraftDirty || dirtyExecutionTreeDraftActive()) {
      setPendingWorkspaceExit({
        surfaceId,
        type: "surface",
      });
      return;
    }

    if (surfaceId !== "catalog") setCatalogDeliveryLinkTarget(null);
    if (surfaceId === "execution-board") setWorkspaceExecutionFocus(null);
    setPlanningHandoff(null);
    onActiveSurfaceChange(surfaceId);
  }

  function keepExecutionTreeDraft() {
    setPendingWorkspaceExit(null);
  }

  function leaveExecutionTreeDraft() {
    const pendingExit = pendingWorkspaceExit;

    setPendingWorkspaceExit(null);

    if (!pendingExit) {
      return;
    }

    if (pendingExit.type === "close") {
      onClose();
      return;
    }

    setPlanningHandoff(null);
    onActiveSurfaceChange(pendingExit.surfaceId);
  }

  function openWorkspacePackageAction(target: DeliveryHomeTarget) {
    if (target.surfaceId === "intake" && target.sourceId) {
      setWorkspaceIntakeFocus({
        returnSurfaceId: activeSurfaceId,
        sourceId: target.sourceId,
        token: Date.now(),
      });
      onActiveSurfaceChange("intake");
      return;
    }

    if (!target.packageId) {
      onActiveSurfaceChange(target.surfaceId);
      return;
    }

    if (target.surfaceId === "execution-board") {
      setWorkspaceExecutionFocus(target.packageId);
      onActiveSurfaceChange("execution-board");
      return;
    }

    const targetSurface = deliverySurfaces.find(
      (surface) => surface.id === target.surfaceId,
    );
    const targetPackage = model.packages.find(
      (deliveryPackage) =>
        deliveryPackage.delivery_package_id === target.packageId,
    );

    if (!targetSurface || !targetPackage) {
      onActiveSurfaceChange(target.surfaceId);
      return;
    }

    setWorkspacePackageAction({
      deliveryPackage: targetPackage,
      route: packageActionForSurface(targetSurface, targetPackage).route,
      surface: targetSurface,
    });
  }

  function closeFocusedIntakeSource() {
    const returnSurfaceId = workspaceIntakeFocus?.returnSurfaceId ?? "home";

    setWorkspaceIntakeFocus(null);
    onActiveSurfaceChange(returnSurfaceId);
  }

  return (
    <PIPlanningPreviewContext.Provider value={{
      plans: model.preview_pi_plans ?? {},
      preview: localPlanning,
      openPeriod: pi => {
        if (dirtyExecutionTreeDraftActive()) return;
        setPlanningHandoff(null);
        setPlanningIncrement(pi);
        onActiveSurfaceChange("pi-planning");
      },
      open: (packageId) => {
        if (activeSurfaceId !== "refinement" && activeSurfaceId !== "execution-board") return;
        if (dirtyExecutionTreeDraftActive()) return;
        setPlanningHandoff({ packageId, from: activeSurfaceId });
        onActiveSurfaceChange("pi-planning");
      },
    }}>
    <TerasModalShell
      agentHost
      bodyLayout="fill"
      description={localPlanning ? "Disconnected preview of the Delivery workspace." : contract.surfacePurpose}
      kicker="Delivery Workspace"
      modalAttributes={getOperationWorkbenchSurfaceAttributes(contract)}
      onClose={requestWorkspaceClose}
      height="fill"
      surfaceId="delivery-workspace-modal"
      title="Delivery Workspace"
      width="viewport"
    >
      <TerasFullscreenSurfaceFrame
        data-compact-toolbar={compactBoardLayout ? "true" : undefined}
        nav={
          <TerasSurfaceNav
            ariaLabel="Delivery workspace sections"
            description="Switch between delivery control surfaces."
            keepCurrentVisible={compactBoardLayout}
            kicker="Workspace Nav"
            title="Delivery Areas"
          >
            {workspaceSections.map((surface, index) => {
              const count = deliverySurfaceItemCount({
                executionCount,
                model,
                surfaceId: surface.id,
              });

              return (
                <TerasSurfaceNavButton
                  current={activeSurfaceId === surface.id}
                  data-delivery-workspace-section={surface.id}
                  key={surface.id}
                  kicker={String(index + 1).padStart(2, "0")}
                  meta={
                    surface.id === "home"
                      ? "Command"
                      : surface.id === "catalog"
                        ? undefined
                        : surface.id === "intake" && !localPlanning ? undefined
                          : currentInventoryAvailable ? String(count) : "—"
                  }
                  onClick={() => requestActiveSurfaceChange(surface.id)}
                  title={surface.id === "pi-planning" ? surface.title : workspaceNavTitle(surface.id)}
                  tone={surface.tone}
                />
              );
            })}
          </TerasSurfaceNav>
        }
        summary={
          <TerasSurfaceSummaryHeader
            ariaLabel="Delivery workspace summary"
            description={workspaceSummaryDescription}
            metrics={workspaceSummaryStats.map(metric => {
              const detail = "detail" in metric && typeof metric.detail === "string" ? metric.detail : undefined;
              const source = metric.id === "parked" || activeSurfaceId === "home" && metric.id === "blocked" ? operatingSummary.snapshot : null;
              const stale = source?.status === "stale";
              const title = stale ? `Last verified ${new Date(source.observedAt).toLocaleTimeString()}. ${detail ?? ""}`
                : detail ?? (metric.value === "—" ? "This count is currently unavailable." : undefined);
              return {
                ...metric,
                tone: stale ? "stale" : metric.tone,
                value: title ? <span title={title} aria-label={metric.value === "—" ? "Total not available" : undefined}>
                  {metric.value}{stale ? " · Last checked" : ""}
                </span> : metric.value,
              };
            })}
            statuses={statusItems}
            title={workBoardSummary?.title ?? deliveryWorkspaceSummaryTitle(activeSurfaceId)}
          />
        }
      >
        {waitForOperatingRead && activeSurfaceId !== "execution-board" ? (
          operatingReadPending ? <TerasLoadingState fill label="Loading Delivery workspace…" /> :
            <TerasContentTray fit="fill" role="alert" title="Current Delivery work couldn’t load"
              description="Retry the current work read or open another Delivery area."
              actions={<TerasActionButton emphasis="secondary" onClick={() => void refreshAfterChange()}>Retry loading</TerasActionButton>} />
        ) : activeSurfaceId === "pi-planning" ? <DeliveryPIPlanningSurface
          model={model}
          source={localPlanning ? null : planningSource}
          previousPI={planningIncrement}
          focusPackageId={planningHandoff?.packageId ?? null}
          onDirtyChange={setPlanningDraftDirty}
          onPlanningIncrementChange={setPlanningIncrement}
          onCanonicalChanged={refreshAfterChange}
          onModelRead={setPlanningSource}
          returnLabel={planningHandoff ? "Back to " + workspaceNavTitle(planningHandoff.from) : undefined}
          onReturn={planningHandoff ? () => {
            if (planningHandoff.from === "refinement") onRequestPackageRegisterFocus("refinement", planningHandoff.packageId);
            else onActiveSurfaceChange("execution-board");
            setPlanningHandoff(null);
          } : undefined}
        /> : <DeliveryWorkspaceSurfaceContent
          intakeActivity={intakeActivity}
          statusItems={statusItems}
          onExecutionChanged={refreshAfterChange}
          key={activeSurfaceId}
          activeSurfaceId={activeSurfaceId}
          catalogDeliveryLinkTarget={catalogDeliveryLinkTarget}
          catalogRepositoryFocusId={
            entryIntent?.requiredMoveRef ===
            "delivery.catalog.repository-reconciliation"
              ? entryIntent.subjectRef
              : null
          }
          inspectTechnicalPlan={Boolean(executionEntry?.inspectTechnicalPlan)}
          executionFocusPackageId={workspaceExecutionFocus ?? executionEntry?.id ?? null}
          onExecutionPISummaryChange={setExecutionPISummary}
          model={model}
          onActiveSurfaceChange={requestActiveSurfaceChange}
          onClearIntakeFocus={() => setWorkspaceIntakeFocus(null)}
          onCloseFocusedIntakeSource={closeFocusedIntakeSource}
          onConsumeSource={onConsumeSource}
          onExecutionTreeEditStateChange={recordExecutionTreeEditState}
          onExecutionWorkBoardSummaryChange={setExecutionWorkBoardSummary}
          onOpenCatalogForDelivery={(target) => {
            setCatalogDeliveryLinkTarget(target);
            onActiveSurfaceChange("catalog");
          }}
          intakeFocus={workspaceIntakeFocus}
          onOpenPackageAction={openWorkspacePackageAction}
          onRequestPackageRegisterFocus={onRequestPackageRegisterFocus}
          onWorkDesignApplied={recordWorkDesignApplied}
          packageRegisterFocus={packageRegisterFocus}
        />}
      </TerasFullscreenSurfaceFrame>
      <DeliveryPackageWorkflowRouter
        model={model}
        onCloseRefinement={() => setWorkspacePackageAction(null)}
        onCloseWorkDesign={() => setWorkspacePackageAction(null)}
        onOpenRefinementPackage={onRequestPackageRegisterFocus}
        onRefreshRegister={() => undefined}
        onWorkDesignApplied={recordWorkDesignApplied}
        packageAction={workspacePackageAction}
      />
      <TerasDraftCloseGuardDialog
        description={
          planningDraftDirty ? "This PI plan has unsaved changes. Record the plan or discard the draft before leaving."
            : pendingWorkspaceExit?.type === "close"
            ? `An execution tree draft${executionTreeEditState.packageLabel ? ` for ${executionTreeEditState.packageLabel}` : ""} has unsaved changes. Closing Delivery Workspace will discard it.`
            : `An execution tree draft${executionTreeEditState.packageLabel ? ` for ${executionTreeEditState.packageLabel}` : ""} has unsaved changes. Switching Delivery areas will discard it.`
        }
        kicker={planningDraftDirty ? "PI Planning Draft" : "Execution Tree Draft"}
        keepEditingLabel="Keep Editing"
        leaveLabel={
          pendingWorkspaceExit?.type === "close"
            ? "Close Workspace"
            : "Switch Area"
        }
        onKeepEditing={keepExecutionTreeDraft}
        onLeave={leaveExecutionTreeDraft}
        open={Boolean(pendingWorkspaceExit)}
        title={
          pendingWorkspaceExit?.type === "close"
            ? "Close Delivery Workspace?"
            : planningDraftDirty ? "Leave PI Planning?" : "Leave Execution Board?"
        }
      />
    </TerasModalShell>
    </PIPlanningPreviewContext.Provider>
  );
}

function DeliveryWorkspaceSurfaceContent({
  intakeActivity,
  statusItems,
  onExecutionChanged,
  activeSurfaceId,
  catalogDeliveryLinkTarget,
  catalogRepositoryFocusId,
  executionFocusPackageId,
  onExecutionPISummaryChange,
  inspectTechnicalPlan,
  model,
  onActiveSurfaceChange,
  onClearIntakeFocus,
  onCloseFocusedIntakeSource,
  onConsumeSource,
  onExecutionTreeEditStateChange,
  onExecutionWorkBoardSummaryChange,
  onOpenCatalogForDelivery,
  intakeFocus,
  onOpenPackageAction,
  onRequestPackageRegisterFocus,
  onWorkDesignApplied,
  packageRegisterFocus,
}: {
  intakeActivity: ReturnType<typeof useDeliveryIntakeActivity>;
  statusItems: TerasSurfaceStatusItem[];
  onExecutionChanged?: () => Promise<void>;
  activeSurfaceId: DeliveryWorkspaceSurfaceId;
  catalogDeliveryLinkTarget: CatalogDeliveryLinkTarget | null;
  catalogRepositoryFocusId: string | null;
  executionFocusPackageId: string | null;
  onExecutionPISummaryChange: (cards: DeliveryWorkspaceSummaryCard[] | null) => void;
  inspectTechnicalPlan: boolean;
  model: DeliveryReadModel;
  onActiveSurfaceChange: (surfaceId: DeliveryWorkspaceSurfaceId) => void;
  onClearIntakeFocus: () => void;
  onCloseFocusedIntakeSource: () => void;
  onConsumeSource: (source: DeliveryIntakeSource) => void;
  onExecutionTreeEditStateChange: (state: ExecutionTreeEditState) => void;
  onExecutionWorkBoardSummaryChange: (summary: ExecutionWorkBoardSummary | null) => void;
  onOpenCatalogForDelivery: (target: CatalogDeliveryLinkTarget | null) => void;
  intakeFocus: {
    returnSurfaceId: DeliveryWorkspaceSurfaceId;
    sourceId: string;
    token: number;
  } | null;
  onOpenPackageAction: (target: DeliveryHomeTarget) => void;
  onRequestPackageRegisterFocus: (
    surfaceId: Extract<
      DeliveryWorkspaceSurfaceId,
      "refinement" | "work-design"
    >,
    packageId: string,
  ) => void;
  onWorkDesignApplied: (
    deliveryPackage: DeliveryPackageSummary,
    record: WorkDesignApplyReceipt,
  ) => void;
  packageRegisterFocus: DeliveryPackageRegisterFocus | null;
}) {
  if (activeSurfaceId === "home") {
    return (
      <DeliveryHomeSurface
        activity={intakeActivity}
        statusItems={statusItems}
        model={model}
        onActiveSurfaceChange={onActiveSurfaceChange}
        onOpenPackageAction={onOpenPackageAction}
      />
    );
  }

  if (activeSurfaceId === "catalog") {
    return (
      <DeliveryCatalogSurface
        deliveryLinkTarget={catalogDeliveryLinkTarget}
        model={model}
        repositoryFocusId={catalogRepositoryFocusId}
      />
    );
  }

  const activeSurface = deliverySurfaces.find(
    (surface) => surface.id === activeSurfaceId,
  );

  if (!activeSurface) {
    return <DeliveryCatalogSurface model={model} />;
  }

  if (activeSurface.id === "execution-board") {
    return (
      <DeliveryExecutionSurface
        onCanonicalChanged={onExecutionChanged}
        onPISummaryChange={onExecutionPISummaryChange}
        focusPackageId={executionFocusPackageId}
        inspectFocusedTechnicalPlan={inspectTechnicalPlan}
        model={model}
        onOpenCatalog={onOpenCatalogForDelivery}
        onTreeEditStateChange={onExecutionTreeEditStateChange}
        onWorkBoardSummaryChange={onExecutionWorkBoardSummaryChange}
      />
    );
  }

  if (activeSurface.id === "intake") {
    return (
      <DeliveryIntakeSurface
        focusSourceId={intakeFocus?.sourceId ?? null}
        focusToken={intakeFocus?.token ?? null}
        model={model}
        onCloseFocusedSource={onCloseFocusedIntakeSource}
        onConsumeSource={(source) => {
          onClearIntakeFocus();
          onConsumeSource(source);
          onActiveSurfaceChange("work-design");
        }}
        surface={activeSurface}
      />
    );
  }

  const focusedPackageId =
    packageRegisterFocus?.surfaceId === activeSurface.id
      ? packageRegisterFocus.packageId
      : null;
  const focusedToken =
    packageRegisterFocus?.surfaceId === activeSurface.id
      ? packageRegisterFocus.token
      : null;

  if (activeSurface.id === "work-design") {
    return (
      <DeliveryWorkDesignSurface
        focusPackageId={focusedPackageId}
        focusToken={focusedToken}
        model={model}
        onRequestPackageRegisterFocus={onRequestPackageRegisterFocus}
        onWorkDesignApplied={onWorkDesignApplied}
        surface={activeSurface}
      />
    );
  }

  return (
    <DeliveryRefinementSurface
      focusPackageId={focusedPackageId}
      focusToken={focusedToken}
      model={model}
      onCanonicalChanged={onExecutionChanged}
      onRequestPackageRegisterFocus={onRequestPackageRegisterFocus}
      onWorkDesignApplied={onWorkDesignApplied}
      surface={activeSurface}
    />
  );
}

function workspaceNavTitle(surfaceId: DeliveryWorkspaceSurfaceId) {
  switch (surfaceId) {
    case "execution-board":
      return "Execution";
    case "catalog":
      return "Catalog";
    default:
      return (
        deliveryWorkspaceSurfaces.find((surface) => surface.id === surfaceId)
          ?.title ?? surfaceId
      );
  }
}
