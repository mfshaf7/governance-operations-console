"use client";
import { useState } from "react";

import type { DeliveryReadModel } from "../../../read-model/index.ts";
import type { CatalogDeliveryLinkTarget } from "../../../live-runtime/catalog-live-types.ts";

import { TerasSelectorValueInspectorLayout } from "@/teras";

import { CatalogInspectorPanel } from "./catalog-inspector-panel.tsx";
import { CatalogMutationDialog } from "./catalog-mutation-dialog.tsx";
import { CatalogRepositoryLinkDialog } from "./catalog-repository-link-dialog.tsx";
import { CatalogSelectorPanel } from "./catalog-selector-panel.tsx";
import { CatalogValuesPanel } from "./catalog-values-panel.tsx";
import { useCatalogControlState } from "./use-catalog-control-state.ts";
import { CatalogMembershipDialog } from "./catalog-membership-dialog.tsx";

export function DeliveryCatalogSurface({
  deliveryLinkTarget = null,
  model,
  repositoryFocusId = null,
}: {
  deliveryLinkTarget?: CatalogDeliveryLinkTarget | null;
  model: DeliveryReadModel;
  repositoryFocusId?: string | null;
}) {
  const [membersOpen, setMembersOpen] = useState(false);
  const catalogState = useCatalogControlState(
    model,
    deliveryLinkTarget,
    repositoryFocusId,
  );

  return (
    <TerasSelectorValueInspectorLayout
      data-delivery-catalog="catalog"
      selector={
        <CatalogSelectorPanel
          activeCatalog={catalogState.activeCatalog}
          catalogValues={catalogState.catalogValues}
          catalogs={catalogState.catalogs}
          onSwitchCatalog={catalogState.switchCatalog}
          runtimeMode={catalogState.runtimeMode}
          runtimeStatus={catalogState.runtimeStatus}
        />
      }
      values={
        <CatalogValuesPanel
          activeCatalog={catalogState.activeCatalog}
          canEdit={catalogState.canEditCatalogValue}
          canMutate={catalogState.canMutateActiveCatalog}
          canRetire={catalogState.canRetireCatalogValue}
          catalogValues={catalogState.catalogValues}
          emptyMessage={catalogState.projectionError ?? (catalogState.runtimeStatus === "stale" ? "Catalog values need a fresh read before changes can be made." : undefined)}
          loading={catalogState.loading}
          recoveryRequired={catalogState.recoveryRequired}
          onRetry={catalogState.refresh}
          onAdd={catalogState.openAddDraft}
          onManageMembers={() => setMembersOpen(true)}
          onEdit={catalogState.openEditDraft}
          onRetire={catalogState.openRetireDraft}
          onSearchChange={catalogState.setSearch}
          onSelect={catalogState.selectValue}
          search={catalogState.search}
          selectedValue={catalogState.selectedValue}
          visibleValues={catalogState.visibleValues}
        />
      }
      inspector={
        <CatalogInspectorPanel
          catalogValues={catalogState.catalogValues}
          preview={catalogState.runtimeMode === "disconnected-preview"}
          activeCatalog={catalogState.activeCatalog}
          canEditSelectedValue={catalogState.canEditSelectedValue}
          canRetireSelectedValue={catalogState.canRetireSelectedValue}
          deliveryLinkTarget={catalogState.repositoryLink.target}
          linkBlockedReason={catalogState.repositoryLink.blockedReason}
          repositoryFocusError={catalogState.repositoryFocusError}
          repositoryFocusPending={catalogState.repositoryFocusPending}
          retryRepositoryFocus={catalogState.retryRepositoryFocus}
          onEdit={catalogState.openEditDraft}
          onLinkToDelivery={catalogState.repositoryLink.onOpen}
          onRetire={catalogState.openRetireDraft}
          selectedDraftReceipt={catalogState.selectedDraftReceipt}
          selectedTargetPiPlanningFacetSummary={
            catalogState.selectedTargetPiPlanningFacetSummary
          }
          selectedValue={catalogState.selectedValue}
        />
      }
    >
      <CatalogMembershipDialog open={membersOpen} preview={catalogState.runtimeMode === "disconnected-preview"} onClose={() => setMembersOpen(false)} onApplied={catalogState.refresh}/>
      <CatalogMutationDialog
        catalog={catalogState.activeCatalog}
        catalogValues={catalogState.catalogValues}
        mode={catalogState.mutationDraft?.mode ?? null}
        mutationError={catalogState.mutationError}
        recoveryRequired={catalogState.recoveryRequired}
        onClose={catalogState.closeMutationDraft}
        onSubmit={catalogState.submitCatalogDraft}
        open={Boolean(catalogState.mutationDraft)}
        ownerRepoOptions={catalogState.ownerRepoOptions}
        repositorySearch={catalogState.repositorySearch}
        preferredOwnerRepoId={catalogState.preferredOwnerRepoId}
        planningFacetSummary={catalogState.mutationPlanningFacetSummary}
        supportsIterationGeneration={catalogState.supportsIterationGeneration}
        targetPiValues={catalogState.targetPiValues}
        value={catalogState.mutationValue}
      />
      <CatalogRepositoryLinkDialog
        blockedReason={catalogState.repositoryLink.blockedReason}
        error={catalogState.repositoryLink.error}
        note={catalogState.repositoryLink.note}
        onClose={catalogState.repositoryLink.close}
        onNoteChange={catalogState.repositoryLink.onNoteChange}
        onSubmit={catalogState.repositoryLink.onSubmit}
        open={catalogState.repositoryLink.open}
        pending={catalogState.repositoryLink.pending}
        readiness={catalogState.repositoryLink.readiness}
        repository={catalogState.repositoryLink.repository}
        result={catalogState.repositoryLink.result}
        target={catalogState.repositoryLink.target}
        value={catalogState.selectedValue}
      />
    </TerasSelectorValueInspectorLayout>
  );
}
