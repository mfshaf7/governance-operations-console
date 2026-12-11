"use client";
import { useRegisterPageSize } from "../../../../console-integration/registers/use-register-page-size.ts";
import { useWorkspaceViewState } from "../../../../console-integration/registers/workspace-view-state.ts";

import {useDeliveryRegisterPage} from "../../live-runtime/use-delivery-register-page.ts";
import { useEffect, useMemo, useRef, useState } from "react";

import type {
  DeliveryReadModel,
  DeliveryPackageSummary,
} from "../../read-model/index.ts";

import {
  TerasContentTray,
  TerasEmptyState,
  TerasFilterBar,
  TerasRecordControlLayout,
  TerasRegisterPanel,
  TerasRegisterPagination,
  TerasLoadingState,
  TerasActionButton,
} from "@/teras";
import { packageActionForSurface } from "../workflows/shared/package-actions/package-action-routing.ts";
import { loadWorkDesignSessionDraft } from "../../local-runtime/index.ts";
import type { WorkDesignApplyReceipt } from "../../work-model/work-design/work-design-types.ts";
import type { DeliveryPackageActionState } from "../workflows/shared/package-actions/package-action-types.ts";
import type {
  DeliverySurfaceConfig,
  DeliverySurfaceId,
} from "../workspace/workspace-types.ts";
import { projectDeliveryPackageRegisterPackage, getDeliveryPackageRegisterPackages } from "./package-register-data.ts";
import {
  deliveryWorkflowPhaseLabel,
  deliveryPackageRegisterPackageStepLabel,
  deliveryPackageRegisterStatusLabel,
  deliveryPackageRegisterStep,
  type DeliveryPackageRegisterStatusLabel,
} from "./package-register-view-model.ts";
import type { DeliveryPackageRegisterPackage } from "./package-register-types.ts";
import { DeliveryPackageWorkflowRouter } from "./package-workflow-router.tsx";
import { DeliveryPackageRegisterTable } from "./package-register-table.tsx";
import { DeliveryPackageRegisterSelectedPanel } from "./package-register-selected-panel.tsx";
import { useProjectContextChoices } from "@/agent-console";
import { deliveryPackageMatchesWorkflowPhase } from "../../domain/delivery-package-posture.ts";

function stageIsCurrent(row: DeliveryPackageSummary, surface: DeliverySurfaceConfig) {
  return !["done", "parked", "retired"].includes(row.backend_status) &&
    deliveryPackageMatchesWorkflowPhase(row, surface.id === "refinement" ? "refinement" : "work_design");
}

export function DeliveryPackageRegisterSurface({
  focusPackageId,
  focusToken,
  model,
  onRequestPackageRegisterFocus,
  onWorkDesignApplied,
  onCanonicalChanged,
  surface,
}: {
  focusPackageId?: string | null;
  focusToken?: number | null;
  model: DeliveryReadModel;
  onRequestPackageRegisterFocus?: (
    surfaceId: Extract<DeliverySurfaceId, "refinement" | "work-design">,
    packageId: string,
  ) => void;
  onWorkDesignApplied?: (
    deliveryPackage: DeliveryPackageSummary,
    record: WorkDesignApplyReceipt,
  ) => void;
  onCanonicalChanged?: () => Promise<void>;
  surface: DeliverySurfaceConfig;
}) {
  const [packageAction, setPackageAction] =
    useState<DeliveryPackageActionState | null>(null);
  const [selectedSummary, setSelectedSummary] = useState<DeliveryPackageRegisterPackage | null>(null);
  const [exactModel, setExactModel] = useState<DeliveryReadModel | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [openFailure, setOpenFailure] = useState<{id:string; message:string} | null>(null);
  const openRequest = useRef<AbortController | null>(null);
  useEffect(() => () => openRequest.current?.abort(), []);
  const [selectedPackageId, setSelectedPackageId] = useWorkspaceViewState<string | null>(`delivery-register:${surface.id}:selectedPackageId`,
    null,
  );
  const live = model.source_truth === "OpenProject-backed OOS";
  const [packagePostureFilter, setPackagePostureFilter] = useWorkspaceViewState<
    DeliveryPackageRegisterStatusLabel | "all" | "stage"
  >(`delivery-register:${surface.id}:packagePostureFilter`, live ? "stage" : "all");
  const compactStatuses = ["all", "New", "Ready", "In Progress", "Blocked", "Done", "Deferred", "Retired"];
  const filter = live && !compactStatuses.includes(packagePostureFilter) ? "stage" : packagePostureFilter;
  const stageOnly = live && filter === "stage";
  const nativeFilter = filter === "stage" ? "all" : filter;
  const [packageSearch, setPackageSearch] = useWorkspaceViewState(`delivery-register:${surface.id}:packageSearch`, "");
  const [registerRevision, setRegisterRevision] = useState(0);
  const preferenceKey = "Delivery packages:" + surface.id;
  const { pageSize } = useRegisterPageSize(preferenceKey);
  const localPageKey = JSON.stringify([surface.id, packageSearch, pageSize]);
  const [stagePosition, setStagePosition] = useState({ key: "", page: 1 });
  const stagePage = stagePosition.key === localPageKey ? stagePosition.page : 1;
  const page = useDeliveryRegisterPage({
    surface: surface.id, scope: "all", query: packageSearch.trim().toLowerCase(), status: nativeFilter,
  }, live && !stageOnly);
  const compactList = live && !stageOnly;
  const handledFocusTokenRef = useRef<number | null>(null);
  const packages: DeliveryPackageRegisterPackage[] = useMemo(() => {
    if (compactList) return page.model?.packages ?? [];
    return getDeliveryPackageRegisterPackages({
      model,
      surface,
      workDesignSessionForPackage: loadWorkDesignSessionDraft,
    });
  }, [compactList, page.model, model, surface, registerRevision]);
  const history = model.history_scope === "history";
  const statusLabel = history ? (row: DeliveryPackageRegisterPackage) => row.package_posture : deliveryPackageRegisterStatusLabel;
  const packagePostureOptions: Array<DeliveryPackageRegisterStatusLabel|"all"|"stage">=live?["stage","all","New","Ready","In Progress","Blocked","Done","Deferred" ,"Retired"]:["all",...Array.from(new Set(packages.map(statusLabel)))];
  const normalizedPackageSearch = packageSearch.trim().toLowerCase();
  const filteredPackages = compactList ? packages : packages.filter((deliveryPackage) => {
    const matchesPosture =
      packagePostureFilter === "all" || packagePostureFilter === "stage" ||
      statusLabel(deliveryPackage) === packagePostureFilter;
    const matchesSearch = normalizedPackageSearch
      ? [
          deliveryPackage.backend_status,
          deliveryPackage.delivery_package_id,
          `Epic #${deliveryPackage.legacy_epic_id}`,
          deliveryPackage.display_name,
          deliveryPackage.package_posture,
          deliveryPackageRegisterStatusLabel(deliveryPackage),
          deliveryPackage.source_ref,
          deliveryPackage.summary,
          deliveryPackage.delivery_package_register_recovery?.recoveryAction ??
            "",
          deliveryPackage.delivery_package_register_recovery?.statusLabel ?? "",
          deliveryPackage.target_pi ?? "",
          deliveryWorkflowPhaseLabel(deliveryPackage.workflow_phase),
          deliveryPackageRegisterPackageStepLabel(deliveryPackage),
        ]
          .join(" ")
          .toLowerCase()
          .includes(normalizedPackageSearch)
      : true;

    return matchesPosture && matchesSearch;
  });
  const maxStagePage = Math.max(1, Math.ceil(filteredPackages.length / pageSize));
  const visibleStagePage = Math.min(stagePage, maxStagePage);
  const stageOffset = (visibleStagePage - 1) * pageSize;
  const visibleRows = stageOnly ? filteredPackages.slice(stageOffset, stageOffset + pageSize) : filteredPackages;

  const defaultSelectedPackage =
    surface.id === "work-design"
      ? (visibleRows.find(
          (deliveryPackage) =>
            deliveryPackageRegisterStep(deliveryPackage) === "build",
        ) ??
        visibleRows.find(
          (deliveryPackage) =>
            deliveryPackageRegisterStatusLabel(deliveryPackage) === "Ready",
        ) ??
        visibleRows[0])
      : visibleRows[0];
  const retainedSelection = compactList && page.model && !page.error && selectedSummary?.delivery_package_id === selectedPackageId
    ? selectedSummary
    : null;
  const selectedPackage = compactList && page.error && !page.model ? null :
    packages.find(row => row.delivery_package_id === selectedPackageId) ??
    retainedSelection ?? defaultSelectedPackage ?? packages[0] ?? null;
  const outsidePage = Boolean(retainedSelection &&
    !visibleRows.some(row => row.delivery_package_id === retainedSelection.delivery_package_id));
  const staged = live && !page.error && model.projection_state.status === "fresh" && selectedPackage
    ? model.packages.find(row => row.delivery_package_id === selectedPackage.delivery_package_id &&
        row.backend_status === selectedPackage.backend_status && stageIsCurrent(row, surface))
    : null;
  const displayedPackage = staged
    ? projectDeliveryPackageRegisterPackage(surface, staged, loadWorkDesignSessionDraft(staged.delivery_package_id))
    : selectedPackage;
  const inspectOnly = live && !staged;

  function selectPackage(row: DeliveryPackageRegisterPackage) {
    openRequest.current?.abort();
    setOpeningId(null);
    setOpenFailure(null);
    setSelectedSummary(row);
    setSelectedPackageId(row.delivery_package_id);
  }
  useProjectContextChoices(live && displayedPackage && !page.error
    ? [{ kind: "delivery", id: displayedPackage.delivery_package_id, title: displayedPackage.display_name }] : []);
  const packageActionSummary = displayedPackage
    ? inspectOnly
      ? {
          ...packageActionForSurface(surface, displayedPackage),
          buttonLabel: `View ${surface.title}`,
          title: `View ${surface.title} record`,
          description: "Open this package to check the original workflow record.",
        }
      : packageActionForSurface(surface, displayedPackage)
    : null;

  async function openPackage(row: DeliveryPackageRegisterPackage) {
    if (!packageActionSummary) return;
    if (!live) {
      setPackageAction({ deliveryPackage: row, route: packageActionSummary.route, surface });
      return;
    }
    openRequest.current?.abort();
    const controller = new AbortController();
    openRequest.current = controller;
    setOpenFailure(null);
    setOpeningId(row.delivery_package_id);
    try {
      const query = new URLSearchParams({ view: "register", scope: "all", surface: surface.id, id: row.delivery_package_id });
      const response = await fetch(`/api/delivery/workspace?${query}`, {
        cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]),
      });
      const body = await response.json();
      const original: DeliveryReadModel | undefined = body.projection;
      const held = original?.packages?.[0];
      if (!response.ok || body.mode !== "live" || original?.source_truth !== "OpenProject-backed OOS" ||
          original.packages.length !== 1 || held?.delivery_package_id !== row.delivery_package_id ||
          held.source_ref !== row.source_ref) {
        throw Error(response.status === 401 || response.status === 403
          ? "Access to this package could not be confirmed."
          : "The original package could not be verified. Try opening it again.");
      }
      if (controller.signal.aborted) return;
      setExactModel(original);
      setPackageAction({
        deliveryPackage: held, route: packageActionSummary.route, surface,
        readOnly: !stageIsCurrent(held, surface),
      });
    } catch (error) {
      if (!controller.signal.aborted) {
        setOpenFailure({ id: row.delivery_package_id, message: error instanceof Error ? error.message : "The package could not be opened." });
      }
    } finally {
      if (!controller.signal.aborted) setOpeningId(null);
    }
  }

  useEffect(() => {
    if (surface.id === "work-design" || surface.id === "refinement") {
      setRegisterRevision((revision) => revision + 1);
    }
  }, [surface.id]);

  useEffect(() => {
    if (
      !focusPackageId ||
      !focusToken ||
      handledFocusTokenRef.current === focusToken
    ) {
      return;
    }

    const source = model.packages.find(row => row.delivery_package_id === focusPackageId);
    if (!live && !source) return;
    const inStage = live && source && stageIsCurrent(source, surface);
    handledFocusTokenRef.current = focusToken;
    openRequest.current?.abort();
    setOpeningId(null);
    setOpenFailure(null);
    setSelectedSummary(null);
    setPackagePostureFilter(inStage ? "stage" : "all");
    setPackageSearch(live ? focusPackageId : "");
    setSelectedPackageId(focusPackageId);
  }, [focusPackageId, focusToken, live, model.packages, surface, setPackagePostureFilter, setPackageSearch, setSelectedPackageId]);

  return (
    <>
      <TerasRecordControlLayout
        composition="fullscreen-register"
        data-delivery-surface-register={surface.id}
        mode="register-selected"
        register={
          <TerasRegisterPanel
            footer={stageOnly?<TerasRegisterPagination density="compact" label={`${surface.title} packages`} preferenceKey={preferenceKey} nextLabel="Next"
              offset={stageOffset} count={visibleRows.length} total={filteredPackages.length} page={visibleStagePage}
              hasPrevious={visibleStagePage > 1} hasNext={visibleStagePage < maxStagePage}
              onPrevious={() => setStagePosition({ key: localPageKey, page: visibleStagePage - 1 })}
              onNext={() => setStagePosition({ key: localPageKey, page: visibleStagePage + 1 })}/>:compactList?<TerasRegisterPagination density="compact" label={`${surface.title} packages`} preferenceKey={preferenceKey} offset={page.offset} count={filteredPackages.length} page={page.pageNumber} pending={page.loading} unavailable={Boolean(page.error)}
              hasPrevious={page.hasPrevious} hasNext={Boolean(page.nextCursor)} onReset={page.error&&page.hasPrevious?page.first:undefined} onPrevious={page.previous} onNext={page.next} nextLabel="Next"/>:undefined}
            description={live ? "Find active and completed Delivery packages. Open a package to inspect its " + surface.title + " record." : model.history_scope === "history" ? "All retained packages. Inspect the full workflow without editing, applying or restarting work." : "Filter projected packages, then select a row to inspect the current context."}
            filterBar={
              <TerasFilterBar
                search={{
                  ariaLabel: `Search ${surface.title} packages`,
                  onValueChange: value => {
                    openRequest.current?.abort();
                    setOpeningId(null);
                    setOpenFailure(null);
                    setSelectedSummary(null);
                    setSelectedPackageId(null);
                    setPackageSearch(value);
                  },
                  placeholder: stageOnly ? "Search work in this stage" : live ? "Search by package title or Epic number" : "Search package, source, evidence...",
                  value: packageSearch,
                }}
                filters={[
                  {
                    label: live?"Show packages":`Filter ${surface.title} status`,
                    onValueChange: value => {
                      openRequest.current?.abort();
                      setOpeningId(null);
                      setOpenFailure(null);
                      setSelectedSummary(null);
                      setSelectedPackageId(null);
                      setPackagePostureFilter(value);
                    },
                    options: packagePostureOptions.map((posture) => ({
                      label: posture === "stage" ? "Work in this stage" : posture === "all" ? live?"All packages":"All status" : posture,
                      value: posture,
                    })),
                    value: filter,
                  },
                ]}
              />
            }
            kicker={surface.title}
            statusLabel={stageOnly ? `${filteredPackages.length} in this stage` : compactList ? page.error ? page.model ? "Last loaded" : "Unavailable"
              : page.loading && !page.model ? "Loading" : `${filteredPackages.length} on this page`
              : `${filteredPackages.length}/${packages.length} shown`}
            statusTone="warn"
            title={`${surface.title} Register`}
          >
            {compactList && page.model && page.error ? <TerasContentTray role="status" title="Showing the last loaded packages"
              description="The refresh failed. Open an item for its current details."
              actions={<TerasActionButton busy={page.loading} emphasis="secondary" onClick={() => void page.refresh()}>Retry loading</TerasActionButton>} /> : null}
            {compactList && !page.model && page.loading ? <TerasLoadingState fill label="Loading matching packages…" />
              : compactList && !page.model && page.error ? <TerasContentTray fit="fill" role="alert" title="Work packages couldn’t load"
                description={page.error}
                actions={<TerasActionButton emphasis="secondary" onClick={() => void page.refresh()}>Retry loading</TerasActionButton>} />
              : filteredPackages.length > 0 ? (
              <DeliveryPackageRegisterTable
                history={model.history_scope === "history"}
                packageStatuses={compactList}
                onSelectPackage={selectPackage}
                onViewPackage={selectPackage}
                rowOffset={stageOnly ? stageOffset : compactList ? page.offset : 0}
                packages={visibleRows}
                selectedPackageId={selectedPackage?.delivery_package_id ?? null}
              />
            ) : (
              <TerasEmptyState fill>
                {compactList&&page.nextCursor?"No matching packages on this page. Select Next to check the remaining results.":"No packages match these filters."}
              </TerasEmptyState>
            )}
          </TerasRegisterPanel>
        }
        selected={
          <DeliveryPackageRegisterSelectedPanel
            action={packageActionSummary}
            deliveryPackage={displayedPackage}
            onOpenAction={openPackage}
            inspectOnly={inspectOnly}
            outsidePage={outsidePage}
            opening={openingId === displayedPackage?.delivery_package_id}
            openError={openFailure && openFailure.id === displayedPackage?.delivery_package_id ? openFailure.message : null}
            surface={surface}
          />
        }
      />

      <DeliveryPackageWorkflowRouter
        model={exactModel ?? model}
        onCloseRefinement={() => {
          setPackageAction(null);
          setExactModel(null);
          if (packageAction?.readOnly) return;
          setRegisterRevision((revision) => revision + 1);
          if(live)void page.refresh();
        }}
        onCloseWorkDesign={() => {
          setPackageAction(null);
          setExactModel(null);
        }}
        onOpenRefinementPackage={onRequestPackageRegisterFocus}
        onRefreshRegister={() => {
          setRegisterRevision((revision) => revision + 1);
          if(live)void page.refresh();
        }}
        onWorkDesignApplied={onWorkDesignApplied}
      onCanonicalChanged={onCanonicalChanged}
        packageAction={packageAction}
      />
    </>
  );
}
