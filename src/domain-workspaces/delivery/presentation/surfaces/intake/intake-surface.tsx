"use client";
import { useWorkspaceViewState } from "../../../../../console-integration/registers/workspace-view-state.ts";
import {useRegisterPageSize} from '../../../../../console-integration/registers/use-register-page-size.ts';


import { useEffect, useRef, useState } from "react";

import type {
  DeliveryIntakeSource,
  DeliveryIntakeSourceStatus,
  DeliveryReadModel,
} from "../../../read-model/index.ts";
import { getDeliveryIntakeSources } from "../../../read-model/index.ts";

import {
  TerasEmptyState,
  TerasContentTray,
  TerasTechnicalDetails,
  TerasRegisterPagination,
  TerasFilterBar,
  TerasRecordControlLayout,
  TerasRegisterPanel,
  TerasDialogMetadata,
} from "@/teras";
import {
  intakeOwnerFilterOptions, intakeIssueFacts,
  intakeEvidenceIssuesForView,
  intakeStatusFilterOptions,
} from "./intake-view-model.ts";
import {
  DeliveryIntakeConsumeModal,
  DeliveryIntakeConsumedSummaryModal,
} from "./intake-modals.tsx";
import { DeliveryIntakeRegisterTable } from "./intake-register-table.tsx";
import { DeliveryIntakeSelectedSource } from "./intake-selected-source.tsx";
import type { DeliverySurfaceConfig } from "../../workspace/workspace-types.ts";

export function DeliveryIntakeSurface({
  focusSourceId,
  focusToken,
  model,
  onCloseFocusedSource,
  onConsumeSource,
  surface,
}: {
  focusSourceId?: string | null;
  focusToken?: number | null;
  model: DeliveryReadModel;
  onCloseFocusedSource?: () => void;
  onConsumeSource: (source: DeliveryIntakeSource) => void;
  surface: DeliverySurfaceConfig;
}) {
  const {pageSize}=useRegisterPageSize('Delivery Intake register');
  const [selectedSourceId, setSelectedSourceId] = useWorkspaceViewState<string | null>('delivery-intake:selectedSourceId', null);

  const [consumeSourceId, setConsumeSourceId] = useState<string | null>(null);
  const [consumedSummarySourceId, setConsumedSummarySourceId] = useState<
    string | null
  >(null);
  const [
    returnToFocusedSourceAfterConsume,
    setReturnToFocusedSourceAfterConsume,
  ] = useState(false);
  const [
    returnToFocusedSourceAfterConsumedSummary,
    setReturnToFocusedSourceAfterConsumedSummary,
  ] = useState(false);
  const handledFocusTokenRef = useRef<number | null>(null);
  const [ownerFilter, setOwnerFilter] = useWorkspaceViewState('delivery-intake:ownerFilter', "all");
  const [search, setSearch] = useWorkspaceViewState('delivery-intake:search', "");
  const [statusFilter, setStatusFilter] = useWorkspaceViewState<
    DeliveryIntakeSourceStatus | "all"
  >('delivery-intake:statusFilter', "all");
  const [localPosition,setLocalPosition]=useState({key:"",offset:0});
  const localKey=JSON.stringify([search,ownerFilter,statusFilter,pageSize]);
  if(localPosition.key!==localKey)setLocalPosition({key:localKey,offset:0});
  const offset=localPosition.key===localKey?localPosition.offset:0;
  const sources = getDeliveryIntakeSources(model);
  const ownerOptions = [...new Set(["all",ownerFilter,...intakeOwnerFilterOptions([...getDeliveryIntakeSources(model),...sources]),...model.packages.map(row=>row.source_custody?.owner).filter((owner):owner is string=>Boolean(owner))])];
  const normalizedSearch = search.trim().toLowerCase();
  const filteredSources = sources.filter((source) => {
    const matchesOwner = ownerFilter === "all" || source.owner === ownerFilter;
    const matchesStatus =
      statusFilter === "all" || source.intake_status === statusFilter;
    const matchesSearch = normalizedSearch
      ? [
          source.accepted_source_id,
          source.delivery_package_id ?? "",
          source.gate_summary,
          source.owner,
          source.source_ref,
          source.status_label,
          source.summary,
          source.title,
          source.work_design_session_ref ?? "",
          ...source.evidence_refs,
        ]
          .join(" ")
          .toLowerCase()
          .includes(normalizedSearch)
      : true;

    return matchesOwner && matchesStatus && matchesSearch;
  });
  const visibleSources=filteredSources.slice(offset,offset+pageSize);
  const evidenceIssues = intakeEvidenceIssuesForView(model, search, ownerFilter, statusFilter);
  const visibleCount = visibleSources.length;
  const selectedSource =
    visibleSources.find((source) => source.accepted_source_id === selectedSourceId) ??
    visibleSources[0] ??
    null;
  const consumeSource =
    sources.find((source) => source.accepted_source_id === consumeSourceId) ??
    null;
  const consumedSummarySource =
    sources.find(
      (source) => source.accepted_source_id === consumedSummarySourceId,
    ) ?? null;

  useEffect(() => {
    if (
      !focusSourceId ||
      !focusToken ||
      handledFocusTokenRef.current === focusToken
    ) {
      return;
    }

    const focusedSource = sources.find(
      (source) => source.accepted_source_id === focusSourceId,
    );

    if (!focusedSource) {
      return;
    }

    handledFocusTokenRef.current = focusToken;
    setOwnerFilter("all");
    setSearch("");
    setStatusFilter("all");
    setSelectedSourceId(focusedSource.accepted_source_id);

    if (focusedSource.intake_status === "consumed") {
      setConsumeSourceId(null);
      setReturnToFocusedSourceAfterConsume(false);
      setReturnToFocusedSourceAfterConsumedSummary(true);
      setConsumedSummarySourceId(focusedSource.accepted_source_id);
      return;
    }

    setConsumedSummarySourceId(null);
    setReturnToFocusedSourceAfterConsumedSummary(false);
    setReturnToFocusedSourceAfterConsume(true);
    if (model.history_scope !== "history") setConsumeSourceId(focusedSource.accepted_source_id);
  }, [focusSourceId, focusToken, model.history_scope, model.source_truth, sources]);

  function openSourceAction(source: DeliveryIntakeSource) {
    setSelectedSourceId(source.accepted_source_id);
    setReturnToFocusedSourceAfterConsume(false);
    setReturnToFocusedSourceAfterConsumedSummary(false);

    if (source.intake_status === "consumed") {
      setConsumedSummarySourceId(source.accepted_source_id);
      return;
    }

    if (model.history_scope !== "history") setConsumeSourceId(source.accepted_source_id);
  }

  function closeConsumeModal() {
    setConsumeSourceId(null);
    if (returnToFocusedSourceAfterConsume) {
      onCloseFocusedSource?.();
    }
    setReturnToFocusedSourceAfterConsume(false);
  }

  function closeConsumedSummaryModal() {
    setConsumedSummarySourceId(null);
    if (returnToFocusedSourceAfterConsumedSummary) {
      onCloseFocusedSource?.();
    }
    setReturnToFocusedSourceAfterConsumedSummary(false);
  }

  const searchControl = {
    ariaLabel: "Search intake accepted sources",
    onValueChange: setSearch,
    placeholder: "Search accepted source or Epic number",
    value: search,
  };
  const ownerControl = {
    label: "Filter source workspace",
    onValueChange: setOwnerFilter,
    options: ownerOptions
      .map(owner => ({ label: owner === "all" ? "All workspaces" : owner, value: owner })),
    value: ownerFilter,
  };

  return (
    <>

      <TerasRecordControlLayout
        composition="fullscreen-register"
        data-delivery-surface-register="intake"
        mode="register-selected"
        register={
          <TerasRegisterPanel
            description="Try a handoff with sample data. Changes stay in this preview."
            filterBar={<TerasFilterBar search={searchControl} filters={[ownerControl, {
                label: "Filter intake status", onValueChange: setStatusFilter, options: intakeStatusFilterOptions, value: statusFilter,
              }]} />}
            footer={visibleCount ? <TerasRegisterPagination density="compact" label="Delivery Intake register" offset={offset}
              count={visibleCount} page={Math.floor(offset/pageSize)+1} total={filteredSources.length} hasPrevious={offset>0}
              hasNext={offset+visibleSources.length<filteredSources.length}
              onPrevious={()=>setLocalPosition({key:localKey,offset:Math.max(0,offset-pageSize)})}
              onNext={()=>setLocalPosition({key:localKey,offset:offset+visibleSources.length})} nextLabel="Next"/> : undefined}
            kicker={surface.title}
            statusLabel={model.history_scope==="history"&&model.evidence_coverage?.intake.complete===false?"Loading original evidence":`${filteredSources.length}/${sources.length} shown`}
            statusTone="warn"
            title="Accepted Source Register"
          >
            {evidenceIssues.length ? <TerasContentTray kicker="Some source history is unavailable"
              description={`Transfer history could not be verified for ${evidenceIssues.length} ${evidenceIssues.length === 1 ? "item" : "items"}. Review the affected records below.`}>
              <TerasTechnicalDetails summary="Inspect affected items">
                <TerasDialogMetadata ariaLabel="Affected items" items={intakeIssueFacts(model, evidenceIssues)} />
              </TerasTechnicalDetails>
            </TerasContentTray> : null}
            {visibleSources.length > 0 ? (
              <DeliveryIntakeRegisterTable
                onAction={openSourceAction}
                onSelect={(source) =>
                  setSelectedSourceId(source.accepted_source_id)
                }
                selectedSourceId={selectedSource?.accepted_source_id ?? null}
                sources={visibleSources}
                rowOffset={offset}
              />
            ) : (
              <TerasEmptyState fill>
                No sources match these filters.
              </TerasEmptyState>
            )}
          </TerasRegisterPanel>
        }
        selected={
          <DeliveryIntakeSelectedSource
            onOpenAction={openSourceAction}
            source={selectedSource}
          />
        }
      />

      {consumeSource && model.history_scope !== "history" ? (
        <DeliveryIntakeConsumeModal
          onClose={closeConsumeModal}
          onConsume={() => {
            onConsumeSource(consumeSource);
            setConsumeSourceId(null);
            setReturnToFocusedSourceAfterConsume(false);
          }}
          source={consumeSource}
        />
      ) : null}

      {consumedSummarySource ? (
        <DeliveryIntakeConsumedSummaryModal
          onClose={closeConsumedSummaryModal}
          source={consumedSummarySource}
        />
      ) : null}
    </>
  );
}
