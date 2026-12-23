"use client";

import { TerasReadFailure } from "@/teras";
import { useCallback, useRef, useState } from "react";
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
  TerasTechnicalDetails,
  TerasModalShell,
  TerasRecordMetaText,
  TerasFullscreenSurfaceFrame,
  TerasSurfaceNav,
  TerasSurfaceNavButton,
  TerasSurfaceSummaryHeader,
} from "@/teras";
import { deliveryWorkspaceStatusDetails, deliveryWorkspaceStatusItems } from "./workspace-status-model.ts";
import { DeliveryHomeSurface } from "../surfaces/home/home-surface.tsx";
import type { DeliveryHomeTarget } from "../surfaces/home/home-view-model.ts";
import type { ExecutionTreeEditState } from "../surfaces/execution-board/execution-board-surface.tsx";
import type { ExecutionWorkBoardSummary } from "../surfaces/execution-board/execution-package-work-board.tsx";
import { DeliveryExecutionSurface } from "../surfaces/execution-board/execution-surface.tsx";
import { useDeliveryIntakeRegisterPage } from "../../live-runtime/use-delivery-intake-register-page.ts";
import { intakeStatus, intakeStatusDetails } from "../surfaces/intake/intake-handoff-view-model.ts";
import {useIntakeReviewCount,useIntakeRequests} from "../../live-runtime/use-intake-requests.ts";
import {IntakeRequestsPanel,intakeRequestStatus,intakeRequestCounts} from "../surfaces/intake/intake-requests.tsx";
import { IntakeHandoffRegister } from "../surfaces/intake/intake-handoff-register.tsx";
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
  deliveryWorkspaceSummaryDescription,
  deliveryWorkspaceSummaryStats,
  deliveryWorkspaceSummaryTitle,
} from "./workspace-view-model.ts";
import { DeliveryPackageWorkflowRouter } from "../package-register/index.ts";
import { DeliveryPIPlanningSurface } from "../surfaces/pi-planning/pi-planning-surface.tsx";
import { PIPlanningPreviewContext } from "./pi-planning-preview-context.ts";
import { useDeliveryIntakeActivity, type ActivityReturn } from "../../live-runtime/use-delivery-intake-activity.ts";
import { useDeliveryPackageSummary } from "../../live-runtime/use-delivery-package-summary.ts";
import type { DeliveryOverviewReadFailure } from "../../live-runtime/use-delivery-workspace-live-runtime.ts";
import type { DeliveryWorkspaceSummaryCard } from "./workspace-summary-model.ts";

export function DeliveryWorkspaceModal({
  activeSurfaceId,
  currentInventoryAvailable = true,
  operatingReadPending = false,
  overviewReadFailure = null,
  onRetryOverview,
  contract,
  entryIntent,
  executionCount,
  executionEntry,
  onExecutionChanged,
  model,
  onActiveSurfaceChange,
  onOpenProposal,
  onClose,
  onConsumeSource,
  onRequestPackageRegisterFocus,
  onWorkDesignApplied,
  packageRegisterFocus,
}: {
  activeSurfaceId: DeliveryWorkspaceSurfaceId;
  currentInventoryAvailable?: boolean;
  operatingReadPending?: boolean;
  overviewReadFailure?: DeliveryOverviewReadFailure | null;
  onRetryOverview: () => Promise<void>;
  contract: OperationWorkbenchDomainContract;
  entryIntent: ConsoleSurfaceEntryIntent | null;
  executionCount: number;
  executionEntry: { id: string; inspectTechnicalPlan: boolean } | null;
  onExecutionChanged?: () => Promise<void>;
  model: DeliveryReadModel;
  onActiveSurfaceChange: (surfaceId: DeliveryWorkspaceSurfaceId) => void;
  onOpenProposal?: (proposalId:string) => void;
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
  const [retryingOverview, setRetryingOverview] = useState(false);
  const [planningSource, setPlanningSource] = useState<DeliveryReadModel | null>(null);
  const [planningDraftDirty, setPlanningDraftDirty] = useState(false);
  const [planningIncrement, setPlanningIncrement] = useState("");
  const [planningHandoff, setPlanningHandoff] = useState<{ packageId: string; from: "home" | "refinement" | "execution-board" } | null>(null);
  const entryPlanningId = /^delivery\.pi-planning\./.test(entryIntent?.requiredMoveRef ?? "")
    ? entryIntent?.subjectRef ?? null : null;
  const [dismissedPlanningIntent, setDismissedPlanningIntent] = useState<string | null>(null);
  const planningFocus = planningHandoff?.packageId ?? (entryPlanningId !== dismissedPlanningIntent ? entryPlanningId : null);
  const [activityReturn,setActivityReturn] = useState<ActivityReturn>();
  const homeQueueOrigin = useRef<string | null>(null);
  const workspaceSections = [
    ...deliveryWorkspaceSurfaces.slice(0, 4),
    { id: "pi-planning" as const, title: "PI Planning", tone: "info" as const },
    ...deliveryWorkspaceSurfaces.slice(4),
  ];
  const [workspacePackageAction, setWorkspacePackageAction] =
    useState<DeliveryPackageActionState | null>(null);
  const [catalogDeliveryLinkTarget, setCatalogDeliveryLinkTarget] =
    useState<CatalogDeliveryLinkTarget | null>(null);
  // Resolve the incoming link before the register starts its first read.
  // Remember a dismissed link so returning to Intake opens the normal list.
  const intakeEntry = entryIntent?.requiredMoveRef.startsWith("delivery.intake.")
    ? entryIntent.subjectRef : null;
  const [lastIntakeEntry, setLastIntakeEntry] = useState(intakeEntry);
  const [workspaceIntakeFocus, setWorkspaceIntakeFocus] = useState<{
    returnSurfaceId: DeliveryWorkspaceSurfaceId;
    sourceId: string;
    token: number;
  } | null>(() => intakeEntry ? {returnSurfaceId:"home", sourceId:intakeEntry, token:1} : null);
  if (intakeEntry !== lastIntakeEntry) {
    setLastIntakeEntry(intakeEntry);
    setWorkspaceIntakeFocus(previous => intakeEntry
      ? {returnSurfaceId:"home", sourceId:intakeEntry, token:(previous?.token ?? 0) + 1} : null);
  }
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
  const [workspaceExecutionFocus, setWorkspaceExecutionFocus] = useState<{packageId: string; pi?: string} | null>(null);
  const compactBoardLayout = activeSurfaceId === "execution-board" || activeSurfaceId === "pi-planning";
  const workBoardSummary = activeSurfaceId === "execution-board" ? executionWorkBoardSummary : null;
  const nativeExecution = activeSurfaceId === "execution-board" && !localPlanning;
  const nativeIntake = activeSurfaceId === "intake" && !localPlanning;
  const operatingSummary = useDeliveryPackageSummary("operating", !localPlanning && !nativeIntake);
  const intakeActivity = useDeliveryIntakeActivity(model, activeSurfaceId === "home");
  const requests = useIntakeRequests(nativeIntake,Boolean(workspaceIntakeFocus));
  const reviewing = nativeIntake && requests.view !== "links";
  const register = useDeliveryIntakeRegisterPage(nativeIntake && !reviewing, workspaceIntakeFocus);
  const homeReviewCount=useIntakeReviewCount(!localPlanning&&activeSurfaceId==="home");
  const pendingCount=reviewing&&requests.data
    ? (requests.data.counts.pending??0)+(requests.data.counts.applying??0)
    : homeReviewCount;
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
    handoffCounts: register.stale ? undefined : register.data?.counts,

  }));
  const statusItems = reviewing ? [intakeRequestStatus(requests)] : nativeIntake ? [intakeStatus(register)] : deliveryWorkspaceStatusItems(model, operatingSummary, currentInventoryAvailable, operatingReadPending, overviewReadFailure?.kind);
  async function retryOverview() {
    setRetryingOverview(true);
    try { await onRetryOverview(); }
    finally { setRetryingOverview(false); }
  }
  const overviewDenied = overviewReadFailure?.kind === "denied";
  const overviewRetry = <TerasActionButton busy={retryingOverview} emphasis="secondary"
    onClick={() => void retryOverview()}>{overviewDenied ? "Check access again" : "Retry loading"}</TerasActionButton>;
  const overviewDetails = overviewReadFailure?.reference ? (
    <TerasTechnicalDetails items={[{ label: "Request reference", value: overviewReadFailure.reference }]} />
  ) : null;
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

  function restoreHomeQueueFocus() {
    const key = homeQueueOrigin.current;
    homeQueueOrigin.current = null;
    if (!key) return;
    requestAnimationFrame(() => {
      const home = document.querySelector('[data-delivery-home="home"]');
      const actions = home?.querySelectorAll<HTMLButtonElement>("[data-delivery-attention-key]");
      const row = Array.from(actions ?? []).find(action => action.dataset.deliveryAttentionKey === key);
      (row ?? home?.querySelector<HTMLElement>('[aria-label="Search attention queue"]'))?.focus();
    });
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

    setActivityReturn(undefined);
    if (surfaceId !== "intake") setWorkspaceIntakeFocus(null);
    if (surfaceId !== "catalog") setCatalogDeliveryLinkTarget(null);
    if (surfaceId === "execution-board") setWorkspaceExecutionFocus(null);
    setPlanningHandoff(null);
    setDismissedPlanningIntent(entryPlanningId);
    setPlanningSource(null);
    onActiveSurfaceChange(surfaceId);
    if (surfaceId === "home") restoreHomeQueueFocus();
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
    setDismissedPlanningIntent(entryPlanningId);
    setPlanningSource(null);
    onActiveSurfaceChange(pendingExit.surfaceId);
    if (pendingExit.surfaceId === "home") restoreHomeQueueFocus();
  }

  function openWorkspacePackageAction(target: DeliveryHomeTarget, key: string, origin?: ActivityReturn) {
    setActivityReturn(origin);
    homeQueueOrigin.current = origin ? null : key;
    if (target.surfaceId === "pi-planning" && target.packageId) {
      setPlanningSource(null);
      setPlanningHandoff({ packageId: target.packageId, from: "home" });
      onActiveSurfaceChange("pi-planning");
      return;
    }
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
      setWorkspaceExecutionFocus({ packageId: target.packageId, pi: target.planningIncrement });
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
      returnLabel: "Back to Home",
      surface: targetSurface,
    });
  }

  function closeFocusedIntakeSource() {
    const returnSurfaceId = workspaceIntakeFocus?.returnSurfaceId ?? "home";

    setWorkspaceIntakeFocus(null);
    onActiveSurfaceChange(returnSurfaceId);
    if (returnSurfaceId === "home") restoreHomeQueueFocus();
  }

  return (
    <PIPlanningPreviewContext.Provider value={{
      plans: model.preview_pi_plans ?? {},
      preview: localPlanning,
      openPeriod: pi => {
        if (dirtyExecutionTreeDraftActive()) return;
        setPlanningHandoff(null);
        setPlanningSource(null);
        setPlanningIncrement(pi);
        onActiveSurfaceChange("pi-planning");
      },
      open: (packageId) => {
        if (activeSurfaceId !== "home" && activeSurfaceId !== "refinement" && activeSurfaceId !== "execution-board") return;
        if (dirtyExecutionTreeDraftActive()) return;
        setPlanningSource(null);
        setPlanningHandoff({ packageId, from: activeSurfaceId });
        onActiveSurfaceChange("pi-planning");
      },
    }}>
    <TerasModalShell
      agentHost
      bodyLayout="fill"
      description={localPlanning ? "Disconnected preview of the Delivery workspace." : contract.surfacePurpose}
      kicker="Workspace"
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
            description="Open a Delivery area to review or continue work."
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

              const handoffsHidden = surface.id === "intake" && nativeIntake && (register.denied || !register.data);
              const showCount = count !== "—" && !handoffsHidden && currentInventoryAvailable && !["home","catalog"].includes(surface.id);
              const unit = surface.id === "intake" ? localPlanning ? "handoff" : "link" : "package";
              return (
                <TerasSurfaceNavButton
                  current={activeSurfaceId === surface.id}
                  data-delivery-workspace-section={surface.id}
                  key={surface.id}
                  kicker={String(index + 1).padStart(2, "0")}
                  meta={surface.id==="intake" && !localPlanning ? pendingCount!==undefined ? pendingCount+" for review" : nativeIntake && register.data&&!register.stale ? (register.data.handoff_total??register.data.total)+" linked" : undefined : showCount ? `${count} ${unit}${count === 1 ? "" : "s"}` : undefined}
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
            titleKicker="Workspace overview"
            metrics={reviewing ? [...intakeRequestCounts(requests)] : workspaceSummaryStats.map(metric => {
              if(!localPlanning&&activeSurfaceId==="home"&&metric.id==="intake")return {
                ...metric,label:"Intake review",value:homeReviewCount??"—",tone:homeReviewCount?"warn":"muted",
              };
              const filter = metric.id === "receipts" ? "consumed" : "unverified";
              const detail = "detail" in metric && typeof metric.detail === "string" ? metric.detail : undefined;
              const source = metric.id === "parked" || activeSurfaceId === "home" && metric.id === "blocked" ? operatingSummary.snapshot : null;
              const stale = source?.status === "stale";
              const title = stale ? `Last verified ${new Date(source.observedAt).toLocaleTimeString()}. ${detail ?? ""}`
                : detail ?? (metric.value === "—" ? "This count is currently unavailable." : undefined);
              return {
                ...metric,
                action: nativeIntake && !workspaceIntakeFocus && !register.stale && register.data ? {
                  pressed: register.status === filter,
                  onClick: () => register.setStatus(register.status === filter ? "all" : filter),
                } : undefined,
                tone: stale ? "stale" : metric.tone,
                value: title ? <span title={title} aria-label={metric.value === "—" ? "Total not available" : undefined}>
                  {metric.value}{stale ? " · Last checked" : ""}
                </span> : metric.value,
              };
            })}
            statuses={statusItems}
            statusDetails={nativeIntake ? intakeStatusDetails : deliveryWorkspaceStatusDetails}
            title={reviewing ? "Delivery Intake" : workBoardSummary?.title ?? deliveryWorkspaceSummaryTitle(activeSurfaceId)}
          />
        }
      >
        {waitForOperatingRead && activeSurfaceId !== "execution-board" ? (
          operatingReadPending ? <TerasLoadingState fill label="Loading Delivery workspace…" /> :
            <TerasReadFailure label={overviewDenied ? "Delivery work access denied" : "Current Delivery work couldn’t load"}
              detail={overviewDenied ? "This session does not have access to current Delivery work. Check your sign-in or permissions."
                : "Retry the current overview or open another Delivery area."}
              action={overviewRetry}>{overviewDetails}</TerasReadFailure>
        ) : activeSurfaceId === "pi-planning" ? <DeliveryPIPlanningSurface
          model={model}
          source={localPlanning ? null : planningSource}
          previousPI={planningIncrement}
          key={planningFocus ?? "planning-overview"}
          focusPackageId={planningFocus}
          onDirtyChange={setPlanningDraftDirty}
          onPlanningIncrementChange={setPlanningIncrement}
          onCanonicalChanged={refreshAfterChange}
          onModelRead={setPlanningSource}
          returnLabel={planningHandoff ? "Back to " + workspaceNavTitle(planningHandoff.from) : undefined}
          onReturn={planningHandoff ? () => {
            if (planningHandoff.from === "refinement") onRequestPackageRegisterFocus("refinement", planningHandoff.packageId);
            else onActiveSurfaceChange(planningHandoff.from);
            if (planningHandoff.from === "home") restoreHomeQueueFocus();
            setPlanningHandoff(null);
            setPlanningSource(null);
          } : undefined}
        /> : <DeliveryWorkspaceSurfaceContent
          register={nativeIntake ? register : null}
          requests={requests}
          activityReturn={activityReturn}
          intakeActivity={intakeActivity}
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
          executionFocusPackageId={workspaceExecutionFocus?.packageId ?? executionEntry?.id ?? null}
          executionPreferredPI={workspaceExecutionFocus?.pi ?? model.packages.find(
            item => item.delivery_package_id === executionEntry?.id,
          )?.target_pi ?? undefined}
          onExecutionPISummaryChange={setExecutionPISummary}
          model={model}
          onActiveSurfaceChange={requestActiveSurfaceChange}
          onOpenProposal={onOpenProposal}
          onClearIntakeFocus={() => {setActivityReturn(undefined);setWorkspaceIntakeFocus(null);}}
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
          homeOverviewNotice={activeSurfaceId === "home" && model.projection_state.status === "stale" ? (
            <TerasContentTray fit="content" role="status" title="Showing the last verified Delivery work"
              actionsLayout="inline" description={<TerasRecordMetaText tone="danger">Refresh failed. Check again for changes.</TerasRecordMetaText>} actions={overviewRetry}>{overviewDetails}</TerasContentTray>
          ) : null}
        />}
      </TerasFullscreenSurfaceFrame>
      <DeliveryPackageWorkflowRouter
        model={model}
        onCloseRefinement={() => { setWorkspacePackageAction(null); restoreHomeQueueFocus(); }}
        onCloseWorkDesign={() => { setWorkspacePackageAction(null); restoreHomeQueueFocus(); }}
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
  requests,
  register,
  activityReturn,
  intakeActivity,
  homeOverviewNotice,
  onExecutionChanged,
  activeSurfaceId,
  catalogDeliveryLinkTarget,
  catalogRepositoryFocusId,
  executionFocusPackageId,
  executionPreferredPI,
  onExecutionPISummaryChange,
  inspectTechnicalPlan,
  model,
  onActiveSurfaceChange,
  onOpenProposal,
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
  requests: ReturnType<typeof useIntakeRequests>;
  register: ReturnType<typeof useDeliveryIntakeRegisterPage> | null;
  activityReturn?: ActivityReturn;
  intakeActivity: ReturnType<typeof useDeliveryIntakeActivity>;
  homeOverviewNotice: React.ReactNode;
  onExecutionChanged?: () => Promise<void>;
  activeSurfaceId: DeliveryWorkspaceSurfaceId;
  catalogDeliveryLinkTarget: CatalogDeliveryLinkTarget | null;
  catalogRepositoryFocusId: string | null;
  executionFocusPackageId: string | null;
  executionPreferredPI?: string;
  onExecutionPISummaryChange: (cards: DeliveryWorkspaceSummaryCard[] | null) => void;
  inspectTechnicalPlan: boolean;
  model: DeliveryReadModel;
  onActiveSurfaceChange: (surfaceId: DeliveryWorkspaceSurfaceId) => void;
  onOpenProposal?: (proposalId:string) => void;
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
  onOpenPackageAction: (target: DeliveryHomeTarget, key: string, origin?: ActivityReturn) => void;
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
        activityReturn={activityReturn}
        activity={intakeActivity}
        overviewNotice={homeOverviewNotice}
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
        preferredPI={executionPreferredPI}
        inspectFocusedTechnicalPlan={inspectTechnicalPlan}
        model={model}
        onOpenCatalog={onOpenCatalogForDelivery}
        onTreeEditStateChange={onExecutionTreeEditStateChange}
        onWorkBoardSummaryChange={onExecutionWorkBoardSummaryChange}
      />
    );
  }

  if (activeSurface.id === "intake") {
    if (register && requests.view!=="links") return <IntakeRequestsPanel requests={requests}
      accepted={()=>{void onExecutionChanged?.().catch(()=>undefined);}}
      openDesign={id=>onRequestPackageRegisterFocus("work-design",id)}/>;
    if (register) return <IntakeHandoffRegister requests={requests} onOpenProposal={onOpenProposal} register={register} focus={intakeFocus}
      onCloseFocus={onCloseFocusedIntakeSource} onClearFocus={()=>{requests.selectView("links");onClearIntakeFocus();}} />;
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
