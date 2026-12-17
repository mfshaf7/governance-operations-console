"use client";

import { useEffect, useLayoutEffect, useMemo, useState, type ComponentProps } from "react";
import { TerasActionButton, TerasActionField, TerasContentTray, TerasEmptyState, TerasLoadingState } from "@/teras";
import { controlBoardPostureTone, type ControlBoardFamilyGroup, type ControlBoardPackage } from "@/product-apps/control-board";
import { ControlBoardHeaderSelect } from "@/product-apps/control-board/control-board-inspection-layout";
import { useWorkspaceViewState } from "../../../../../console-integration/registers/workspace-view-state.ts";
import { useCatalogLiveRuntime } from "../../../live-runtime/use-catalog-live-runtime.ts";
import { useExecutionPIBoard, useExecutionPIInspection } from "../../../live-runtime/use-execution-pi.ts";
import { planningWindowForTargetPi, targetPiCatalogId } from "../../../work-model/catalog/catalog-selectors.ts";
import { calendarDateNumber, calendarDateRange, currentPlanningIncrement } from "../../../work-model/catalog/planning-calendar.ts";
import type { DeliveryWorkspaceSummaryCard } from "../../workspace/workspace-summary-model.ts";
import { usePIPlanningPreview } from "../../workspace/pi-planning-preview-context.ts";
import { DeliveryExecutionBoard } from "./execution-board-surface.tsx";

type BoardProps = Pick<ComponentProps<typeof DeliveryExecutionBoard>,
  "model" | "focusPackageId" | "inspectFocusedTechnicalPlan" | "onCanonicalChanged" | "onOpenCatalog" |
  "onTreeEditStateChange" | "onWorkBoardSummaryChange">;

export function DeliveryExecutionSurface({
  onPISummaryChange, preferredPI, ...props
}: BoardProps & { preferredPI?: string; onPISummaryChange: (cards: DeliveryWorkspaceSummaryCard[] | null) => void }) {
  return props.model.source_truth === "OpenProject-backed OOS"
    ? <LiveExecutionPIBoard {...props} preferredPI={preferredPI} onPISummaryChange={onPISummaryChange} />
    : <DeliveryExecutionBoard {...props} />;
}

function LiveExecutionPIBoard({
  model, focusPackageId, onCanonicalChanged, onPISummaryChange, preferredPI, ...boardProps
}: BoardProps & { preferredPI?: string; onPISummaryChange: (cards: DeliveryWorkspaceSummaryCard[] | null) => void }) {
  const calendar = useCatalogLiveRuntime();
  const planning = usePIPlanningPreview();
  const calendarValues = calendar.readModel?.values;
  const periodChoices = useMemo(() => {
    if (!calendarValues) return [];
    const current = currentPlanningIncrement(calendarValues);
    const choices = calendarValues
      .filter(value => value.catalog_item_id === targetPiCatalogId && /^PI-\d{4}-\d{2}$/u.test(value.value_key))
      .map(value => {
        const { startDate, endDate } = planningWindowForTargetPi(calendarValues, value.value_key);
        const date = Number.isFinite(calendarDateNumber(startDate)) && Number.isFinite(calendarDateNumber(endDate))
          ? calendarDateRange(startDate, endDate) : "Dates unavailable";
        const currentLabel = value.value_key === current ? "Current PI · " : "";
        return { value: value.value_key, name: value.label, detail: currentLabel + date, current: value.value_key === current, startDate, endDate };
      });
    return [...choices, { value: "unscheduled", name: "Unscheduled", detail: "Work without a PI assignment", current: false, startDate: "", endDate: "" }];
  }, [calendarValues]);

  const [requested, setRequested] = useWorkspaceViewState("delivery-execution:planning-increment", "");
  const [chosenPI, setChosenPI] = useState<string | null>(null);
  const selectedPI = periodChoices.find(choice => choice.value === chosenPI) ??
    periodChoices.find(choice => focusPackageId && choice.value === preferredPI) ??
    periodChoices.find(choice => choice.value === requested) ??
    periodChoices.find(choice => choice.current) ?? periodChoices.find(choice => choice.value === "unscheduled");
  const pi = selectedPI?.value ?? null;
  const [selection, setSelection] = useState<{ scope: string | null; id: string } | null>(null);
  const selectedId = selection?.scope === pi ? selection.id : focusPackageId ?? "";
  const [revision, setRevision] = useState(0);
  const [inspectionRevision, setInspectionRevision] = useState(0);
  const previousPI = selectedPI?.current ? periodChoices.filter(period => period.endDate && period.endDate < selectedPI.startDate)
    .sort((left, right) => right.endDate.localeCompare(left.endDate))[0]?.value : undefined;
  const board = useExecutionPIBoard(pi, revision, previousPI);
  const inspection = useExecutionPIInspection(pi, selectedId, true, inspectionRevision);
  const selectedCard = inspection.card ?? board.data?.packages.find(row => `delivery-${row.id}` === selectedId);
  const summary = useMemo<DeliveryWorkspaceSummaryCard[]>(() => {
    const packages = board.data?.packages;
    return [
      { id: "pi-packages", label: "Packages", tone: "info", value: String(board.data?.total ?? "—"), detail: "All packages in the selected view." },
      { id: "pi-active", label: "In Progress", tone: "info",
        value: String(packages?.filter(row => row.posture === "In Progress").length ?? "—") },
      { id: "pi-blocked", label: "Blocked", tone: "warn",
        value: String(packages?.filter(row => row.posture === "Blocked").length ?? "—") },
      { id: "pi-done", label: "Done", tone: "ok",
        value: String(packages?.filter(row => row.posture === "Done").length ?? "—") },
    ];
  }, [board.data]);

  useLayoutEffect(() => { onPISummaryChange(summary); }, [summary, onPISummaryChange]);
  useEffect(() => () => onPISummaryChange(null), [onPISummaryChange]);

  const cards = (board.data?.packages ?? []).map<ControlBoardPackage>(row => ({
    packageId: `delivery-${row.id}`, sourceRef: row.source_ref, sourceLabel: `Epic #${row.id}`,
    displayName: row.title, posture: row.posture, tone: controlBoardPostureTone(row.posture) as ControlBoardPackage["tone"],
    openChildCount: row.progress.open,
    progress: {
      completedChildCount: row.progress.completed, retiredChildCount: row.progress.retired,
      totalChildCount: row.progress.total, progressPercent: Math.round(100 * row.progress.completed / Math.max(row.progress.total, 1)),
    },
    supplementalStatus: row.progress.moved ? `${row.progress.moved} moved` : undefined,
  }));
  const familyGroups = new Map<string, ControlBoardFamilyGroup>();
  for (const row of board.data?.packages ?? []) {
    const family = row.family || "Unassigned";
    const group = familyGroups.get(family) ?? {
      id: family, label: family.split(/[-_]/u).map(word => word === "ai" ? "AI" : word.charAt(0).toUpperCase() + word.slice(1)).join(" "), packageIds: [],
    };
    group.packageIds.push(`delivery-${row.id}`);
    familyGroups.set(family, group);
  }
  const showPI = (next: string, id = "") => {
    setRequested(next);
    setChosenPI(next);
    setSelection({ scope: next, id });
  };
  const choosePackage = (id: string) => setSelection({ scope: pi, id });
  const selector = <ControlBoardHeaderSelect
    label="Planning Increment" menuMinWidth={270} value={pi ?? ""} disabled={!periodChoices.length}
    onValueChange={value => showPI(value, focusPackageId ? selectedId : "")}
    options={periodChoices.map(period => ({ value: period.value, label: `${period.name} · ${period.detail}` }))}
  />;
  const retry = () => setRevision(value => value + 1);
  const retryInspection = () => setInspectionRevision(value => value + 1);
  const failure = calendar.projectionError && !calendarValues ? <TerasContentTray
    title="Planning increments couldn’t load" role="alert"
    actions={<TerasActionButton onClick={() => void calendar.refresh().catch(() => undefined)}>Retry loading</TerasActionButton>} /> :
    board.error ? <TerasContentTray title="This PI board couldn’t load" role="alert"
      actions={<TerasActionButton onClick={retry}>Retry loading</TerasActionButton>} /> : null;
  const overviewFallback = failure ?? (calendar.loading || board.loading
    ? <TerasLoadingState fill label="Loading PI board…" />
    : board.data?.total === 0 ? <TerasEmptyState fill>No packages in this view.</TerasEmptyState> : undefined);
  const pendingReview = board.data?.previousReview;
  const openPlanningPeriod = planning?.openPeriod;
  const rolloverAction = pendingReview && pendingReview.open_items > 0 && openPlanningPeriod
    ? <TerasActionField
        label="Previous PI"
        emphasis="secondary"
        size="table-compact"
        title={`Review unfinished work from ${pendingReview.pi} in PI Planning`}
        onClick={() => openPlanningPeriod(pendingReview.pi)}
      >
        Review unfinished work ({pendingReview.open_items})
      </TerasActionField>
    : null;

  const related = inspection.related;
  const moveDestinations = [...new Set(selectedCard?.items.flatMap(item => item.move ? [item.move.to_pi ?? "Unscheduled"] : []) ?? [])];
  const selectedSupplement = selectedId ? <>
    {selectedCard?.progress.moved ? <p>{selectedCard.progress.moved} work {selectedCard.progress.moved === 1 ? "item" : "items"} moved out of this PI.</p> : null}
    {moveDestinations.length ? <p>Recorded destinations · {moveDestinations.join(", ")}</p> : null}
    {inspection.relatedError ? <TerasActionButton emphasis="secondary" onClick={retryInspection}>Retry PI history</TerasActionButton>
      : related === null && pi ? <TerasLoadingState label="Loading PI history…" />
      : related?.length ? related.map(period => {
        const visiblePeriod = periodChoices.find(choice => choice.value === period.pi);
        return <TerasContentTray key={period.pi} fit="content"
          title={visiblePeriod?.name ?? period.pi}
          description={`${period.assigned_item_count} of ${period.recorded_item_count} work items still assigned here`}
          actions={visiblePeriod && period.pi !== pi
            ? <TerasActionButton emphasis="secondary" size="table-compact" onClick={() => showPI(period.pi, selectedId)}>Open PI</TerasActionButton>
            : undefined} />;
      }) : <p>No PI assignments are recorded for this package in the selected view.</p>}
  </> : undefined;

  const boardModel = useMemo(() => inspection.model ?? { ...model, packages: [], selected_packages: [] }, [inspection.model, model]);
  return <DeliveryExecutionBoard {...boardProps}
    model={boardModel}
    focusPackageId={focusPackageId === selectedId ? focusPackageId : null}
    overviewFallback={overviewFallback}
    onCanonicalChanged={async () => {
      retry();
      await onCanonicalChanged?.();
    }}
    scopedOverview={{
      title: selectedPI?.name ?? "Planning Increment",
      description: `${selectedPI?.detail ?? "Choose a planning increment."} · Select a package to open its Work Board and Work Tree.`,
      scopeActions: <>{rolloverAction}{selector}</>, cards, familyGroups: [...familyGroups.values()], selectedId, onSelect: choosePackage,
      selectedSupplement,
      selectionFallback: selectedId ? inspection.error ? <TerasContentTray
        role="alert" title="The original package couldn’t load"
        actions={<TerasActionButton onClick={retryInspection}>Retry loading</TerasActionButton>} />
        : <TerasLoadingState fill label="Loading original package…" /> : undefined,
    }}
  />;
}
