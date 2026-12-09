"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type {
  DeliveryCatalogValue,
  DeliveryReadModel,
} from "../../../read-model/index.ts";
import {
  getDeliveryCatalogRuntimeCapabilities,
  submitCatalogMutationCommand,
} from "../../../local-runtime/commands/catalog-mutation-runtime.ts";
import { requestCatalogRepositoryReadiness, useCatalogLiveRuntime } from "../../../live-runtime/use-catalog-live-runtime.ts";
import {
  catalogRepositoryReadiness,
  catalogUnavailableReadModel,
} from "../../../live-runtime/catalog-live-contract.ts";
import type { CatalogDeliveryLinkTarget, CatalogRepositoryReadiness } from "../../../live-runtime/catalog-live-types.ts";
import { useDeliveryChangeLiveRuntime } from "../../../live-runtime/use-delivery-change-live-runtime.ts";
import type { DeliveryChangeResult } from "../../../live-runtime/delivery-change-live-types.ts";

import { repositoryOwnerRepoCatalogOptions } from "@/domain-workspaces/operation-integrations/repository-owner-repo-catalog-projection";
import { useRepositoryCatalogChoices } from "../../../../../workspace-registry/live-runtime/use-repository-catalog-choices.ts";
import { useRepositoryRegistrationStatus } from "../../../../../workspace-registry/live-runtime/use-repository-registration-status.ts";
import { repositoryCurrentCatalogOption } from "../../../../../workspace-registry/repository-catalog-choices.ts";
import {
  canDraftCatalogMutation,
  canDraftCatalogValueMutation,
  catalogValuesForItem,
  editableCatalogItems,
  isOwnerRepoCatalog,
  isTargetPiCatalog,
  planningFacetCatalogItems,
  planningFacetValueSummary,
  planningFacetValuesForTargetPi,
  targetPiCatalogId,
  type CatalogLocalDraftReceipt,
  type CatalogMutationDraft,
  type CatalogMutationSubmit,
} from "./catalog-view-model.ts";
export function useCatalogControlState(
  model: DeliveryReadModel,
  deliveryLinkTarget: CatalogDeliveryLinkTarget | null = null,
  repositoryFocusId: string | null = null,
) {
  const localRuntimeCapabilities = getDeliveryCatalogRuntimeCapabilities();
  const liveRuntime = useCatalogLiveRuntime();
  const deliveryChangeRuntime = useDeliveryChangeLiveRuntime(
    deliveryLinkTarget?.deliveryId ?? null,
  );
  const pendingAcceptanceRef = useRef<{
    acceptanceId: string;
    acceptedAt: string;
    draftKey: string;
  } | null>(null);
  const repositoryLinkReviewRef = useRef<{catalogRevision: string; deliveryRevision: string; valueId: string} | null>(null);
  const repositoryLinkAcceptanceRef = useRef<{
    readiness?: CatalogRepositoryReadiness;
    acceptanceId: string;
    acceptedAt: string;
    key: string;
  } | null>(null);
  const appliedRepositoryFocusRef = useRef<string | null>(null);
  const sourceCatalog = liveRuntime.loading
    ? catalogUnavailableReadModel()
    : liveRuntime.mode === "disconnected-preview"
      ? model.catalog
      : liveRuntime.readModel
        ? liveRuntime.readModel
        : catalogUnavailableReadModel();
  const canSubmit = !liveRuntime.loading && !liveRuntime.recoveryRequired && (
    liveRuntime.mode === "disconnected-preview"
      ? localRuntimeCapabilities.canSubmit
      : liveRuntime.projectionStatus === "current" &&
        liveRuntime.projection?.projection_status === "ready");
  const sourceKey = `${liveRuntime.mode}:${sourceCatalog.source_revision ?? sourceCatalog.generated_at}`;
  const [catalogValues, setCatalogValues] = useState(sourceCatalog.values);
  const catalogs = useMemo(
    () => editableCatalogItems(sourceCatalog.items),
    [sourceCatalog.items],
  );
  const [activeCatalogId, setActiveCatalogId] = useState("catalog-target-pi");
  const [search, setSearch] = useState("");
  const [selectedValueId, setSelectedValueId] = useState(
    "catalog-value-target-pi-2026-03",
  );
  const [mutationDraft, setMutationDraft] =
    useState<CatalogMutationDraft | null>(null);
  const [localDraftReceipt, setLocalDraftReceipt] =
    useState<CatalogLocalDraftReceipt | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const initializedLinkTarget = useRef<string | null>(null);
  const [repositoryLinkOpen, setRepositoryLinkOpen] = useState(false);
  const [repositoryLinkNote, setRepositoryLinkNote] = useState("");
  const [repositoryLinkError, setRepositoryLinkError] = useState<string | null>(
    null,
  );
  const [repositoryLinkPending, setRepositoryLinkPending] = useState(false);
  const [repositoryLinkResult, setRepositoryLinkResult] =
    useState<DeliveryChangeResult | null>(null);

  useEffect(() => {
    setCatalogValues(sourceCatalog.values);

    const nextCatalogs = editableCatalogItems(sourceCatalog.items);
    const nextActiveCatalog =
      nextCatalogs.find((catalog) => catalog.catalog_item_id === activeCatalogId) ??
      nextCatalogs[0] ??
      null;
    if (nextActiveCatalog) {
      setActiveCatalogId(nextActiveCatalog.catalog_item_id);
      const nextValue = sourceCatalog.values.find(
        (value) =>
          value.catalog_item_id === nextActiveCatalog.catalog_item_id,
      );
      setSelectedValueId(previous => sourceCatalog.values.some(value => value.catalog_value_id === previous && value.catalog_item_id === nextActiveCatalog.catalog_item_id) ? previous : nextValue?.catalog_value_id ?? "");
    }
  }, [sourceKey]);

  const activeCatalog =
    catalogs.find((catalog) => catalog.catalog_item_id === activeCatalogId) ??
    catalogs[0] ??
    null;
  const visibleValues = useMemo(
    () =>
      activeCatalog
        ? catalogValuesForItem(
            catalogValues,
            activeCatalog.catalog_item_id,
            search,
          )
        : [],
    [activeCatalog, catalogValues, search],
  );
  const targetPiValues = useMemo(
    () => catalogValuesForItem(catalogValues, targetPiCatalogId, ""),
    [catalogValues],
  );
  const planningFacetCatalogs = useMemo(
    () => planningFacetCatalogItems(sourceCatalog.items, activeCatalog),
    [activeCatalog, sourceCatalog.items],
  );
  const selectedValue =
    visibleValues.find((value) => value.catalog_value_id === selectedValueId) ??
    visibleValues[0] ??
    null;
  const repositories = useRepositoryCatalogChoices(liveRuntime.mode === "live" && (isOwnerRepoCatalog(activeCatalog) || Boolean(repositoryFocusId)),
    repositoryFocusId?.startsWith("repo:") ? repositoryFocusId.slice(5) : "");
  const selectedRegistration = useRepositoryRegistrationStatus(selectedValue ? [selectedValue.value_key] : [],
    liveRuntime.mode === "live" && isOwnerRepoCatalog(activeCatalog) && Boolean(selectedValue));
  const ownerRepoOptions = liveRuntime.loading ? [] : liveRuntime.mode === "disconnected-preview" ? repositoryOwnerRepoCatalogOptions() : repositories.result?.options ?? [];
  const focusRepository = ownerRepoOptions.find(option => option.id === repositoryFocusId);
  const focusCatalog = catalogs.find(isOwnerRepoCatalog);
  const focusValue = focusRepository && focusCatalog ? sourceCatalog.values.find(value =>
    value.catalog_item_id === focusCatalog.catalog_item_id && value.value_key === focusRepository.valueKey) : undefined;
  const focusLookupCurrent = repositories.query === repositoryFocusId?.slice(5);
  const focusNeedsReview = Boolean(repositoryFocusId && appliedRepositoryFocusRef.current !== repositoryFocusId);
  const repositoryFocusPending = focusNeedsReview && (liveRuntime.loading || liveRuntime.mode === "live" && (!focusLookupCurrent || repositories.loading));
  const repositoryFocusError = !focusNeedsReview || repositoryFocusPending ? null
    : liveRuntime.mode !== "live" || liveRuntime.projectionStatus !== "current" ? "Refresh Delivery Catalog to verify the requested repository."
      : repositories.error ?? (!focusRepository ? "This repository could not be verified as active in Workspace Registry. Check whether its registration is active in Workspace Registry."
        : !focusCatalog ? "The Implementation repository list is unavailable in Delivery Catalog."
          : !focusValue && (!canSubmit || !canDraftCatalogMutation(focusCatalog)) ? "The repository is registered. To make it selectable in Delivery, ask someone with Catalog edit access to add it." : null);
  const selectedOwnerRepository = liveRuntime.mode === "disconnected-preview"
    ? ownerRepoOptions.find(option => option.valueKey === selectedValue?.value_key) ?? null
    : repositoryCurrentCatalogOption(repositories.result?.snapshot ?? null, selectedValue?.value_key, selectedRegistration.value);
  const selectedOwnerRepositoryReadiness = catalogRepositoryReadiness(
    liveRuntime.projection?.values.find(
      (value) =>
        value.catalog_value_id === selectedValue?.catalog_value_id &&
        value.catalog_item_id === selectedValue?.catalog_item_id,
    ),
  );
  const repositoryLinkBlockedReason = !deliveryLinkTarget
    ? "Open Catalog from an Execution Board Implementation repository action to link a work item."
    : liveRuntime.mode !== "live" || liveRuntime.projectionStatus !== "current"
      ? "A live Catalog connection is required to link a repository. This preview only shows the form."
      : deliveryChangeRuntime.mode !== "live" ||
          deliveryChangeRuntime.projectionStatus !== "current"
        ? "The Delivery connection is unavailable. Restore it before linking a repository."
        : !isOwnerRepoCatalog(activeCatalog)
          ? "Select the Implementation repository Catalog."
          : !selectedValue
            ? "Select an Implementation repository value."
            : !selectedOwnerRepository
              ? "The Catalog value does not match an admitted Repository record."
              : null;
  const mutationValue = mutationDraft?.valueId
    ? (catalogValues.find(
        (value) => value.catalog_value_id === mutationDraft.valueId,
      ) ?? null)
    : null;
  const supportsIterationGeneration = liveRuntime.mode === "disconnected-preview"
    || Boolean(activeCatalog?.supports_iteration_generation);
  const canMutateActiveCatalog = canSubmit && canDraftCatalogMutation(activeCatalog)
    && (!isTargetPiCatalog(activeCatalog) || supportsIterationGeneration);
  const selectedDraftReceipt =
    selectedValue &&
    localDraftReceipt?.valueId === selectedValue.catalog_value_id
      ? localDraftReceipt
      : null;
  const canEditSelectedValue =
    canSubmit && canDraftCatalogValueMutation(activeCatalog, selectedValue, "edit");
  const canRetireSelectedValue =
    canSubmit && canDraftCatalogValueMutation(activeCatalog, selectedValue, "retire");
  const selectedTargetPiPlanningFacetSummary =
    selectedValue && planningFacetCatalogs.length > 0
      ? planningFacetCatalogs
          .map((catalog) => {
            const relatedValues = planningFacetValuesForTargetPi(
              catalogValues,
              catalog.catalog_item_id,
              selectedValue.value_key,
            );

            return `${catalog.label}: ${planningFacetValueSummary(relatedValues)}`;
          })
          .join(" · ")
      : null;
  const mutationPlanningFacetSummary =
    mutationValue && planningFacetCatalogs.length > 0
      ? planningFacetCatalogs
          .map((catalog) => {
            const relatedValues = planningFacetValuesForTargetPi(
              catalogValues,
              catalog.catalog_item_id,
              mutationValue.value_key,
            );

            return `${catalog.label}: ${planningFacetValueSummary(relatedValues)}`;
          })
          .join(" · ")
      : "PI Planning Date is managed as a Target PI facet through the platform/OpenProject workflow route.";
  const canEditCatalogValue = useCallback(
    (value: DeliveryCatalogValue) =>
      canSubmit && canDraftCatalogValueMutation(activeCatalog, value, "edit"),
    [activeCatalog, canSubmit],
  );
  const canRetireCatalogValue = useCallback(
    (value: DeliveryCatalogValue) =>
      canSubmit && canDraftCatalogValueMutation(activeCatalog, value, "retire"),
    [activeCatalog, canSubmit],
  );
  const openAddDraft = useCallback(
    () => {
      if (isOwnerRepoCatalog(activeCatalog)) repositories.refresh();
      setMutationError(null);
      setMutationDraft({ mode: "add", valueId: null });
    },
    [activeCatalog, repositories.refresh],
  );
  const openEditDraft = useCallback(
    (value: DeliveryCatalogValue) => {
      setMutationError(null);
      setMutationDraft({ mode: "edit", valueId: value.catalog_value_id });
    },
    [],
  );
  const openRetireDraft = useCallback(
    (value: DeliveryCatalogValue) => {
      setMutationError(null);
      setMutationDraft({ mode: "retire", valueId: value.catalog_value_id });
    },
    [],
  );

  useEffect(() => {
    if (!deliveryLinkTarget) { initializedLinkTarget.current = null; return; }
    const targetKey = JSON.stringify(deliveryLinkTarget);
    if (initializedLinkTarget.current === targetKey) return;
    const ownerRepoCatalog = catalogs.find(isOwnerRepoCatalog);
    if (!ownerRepoCatalog) return;
    initializedLinkTarget.current = targetKey;
    setActiveCatalogId(ownerRepoCatalog.catalog_item_id);
    const firstValue = sourceCatalog.values.find(
      (value) => value.catalog_item_id === ownerRepoCatalog.catalog_item_id,
    );
    setSelectedValueId(firstValue?.catalog_value_id ?? "");
    setSearch("");
    setRepositoryLinkOpen(false);
    setRepositoryLinkNote("");
    setRepositoryLinkError(null);
    setRepositoryLinkResult(null);
    repositoryLinkAcceptanceRef.current = null;
  }, [catalogs, deliveryLinkTarget, sourceKey]);

  useEffect(() => {
    if (
      liveRuntime.loading ||
      liveRuntime.mode !== "live" ||
      liveRuntime.projectionStatus !== "current" ||
      !focusLookupCurrent ||
      !repositoryFocusId ||
      appliedRepositoryFocusRef.current === repositoryFocusId
    ) {
      return;
    }
    const ownerRepository = focusRepository;
    const ownerRepoCatalog = focusCatalog;
    if (!ownerRepository || !ownerRepoCatalog || !focusValue && (!canSubmit || !canDraftCatalogMutation(ownerRepoCatalog))) return;
    appliedRepositoryFocusRef.current = repositoryFocusId;
    setActiveCatalogId(ownerRepoCatalog.catalog_item_id);
    setSearch("");
    if (focusValue) {
      setSelectedValueId(focusValue.catalog_value_id);
      setMutationDraft(null);
    } else {
      setSelectedValueId("");
      setMutationError(null);
      setMutationDraft({ mode: "add", valueId: null });
    }
  }, [
    canSubmit,
    focusCatalog,
    focusLookupCurrent,
    focusRepository,
    focusValue,
    liveRuntime.loading,
    liveRuntime.mode,
    liveRuntime.projectionStatus,
    repositoryFocusId,
  ]);

  function switchCatalog(catalogId: string) {
    setSearch("");
    setActiveCatalogId(catalogId);
    const firstValue = catalogValues.find(
      (value) => value.catalog_item_id === catalogId,
    );
    setSelectedValueId(firstValue?.catalog_value_id ?? "");
  }

  async function submitCatalogDraft({
    description,
    iterationCount,
    iterationLengthDays,
    label,
    linkedRepository,
    parentCatalogValueKey,
    planningWindowEndDate,
    planningWindowStartDate,
    valueKey,
  }: CatalogMutationSubmit) {
    if ((!canSubmit && !liveRuntime.recoveryRequired) || !activeCatalog || !mutationDraft) {
      return;
    }

    const draft = {
      description,
      iterationCount,
      iterationLengthDays,
      label,
      linkedRepository,
      parentCatalogValueKey,
      planningWindowEndDate,
      planningWindowStartDate,
      valueKey,
    };
    const draftKey = JSON.stringify({
      catalogItemId: activeCatalog.catalog_item_id,
      draft,
      mutationDraft,
      sourceRevision: sourceCatalog.source_revision,
    });
    if (!liveRuntime.recoveryRequired && pendingAcceptanceRef.current?.draftKey !== draftKey) {
      pendingAcceptanceRef.current = {
        acceptanceId: `catalog-acceptance:${crypto.randomUUID()}`,
        acceptedAt: new Date().toISOString(),
        draftKey,
      };
    }
    const acceptance = pendingAcceptanceRef.current;
    if (!acceptance) return;
    setMutationError(null);
    let result;
    try {
      result =
        liveRuntime.mode === "disconnected-preview"
          ? await submitCatalogMutationCommand({
              activeCatalog,
              catalogValues,
              draft,
              mutationDraft,
            })
          : await liveRuntime.mutate(activeCatalog.catalog_item_id, {
              expectedSourceRevision: sourceCatalog.source_revision ?? "",
              acceptanceId: acceptance.acceptanceId,
              acceptedAt: acceptance.acceptedAt,
              draft,
              mode: mutationDraft.mode,
              targetValueId: mutationDraft.valueId,
            });
    } catch (error) {
      setMutationError(
        error instanceof Error ? error.message : "Catalog mutation failed.",
      );
      return;
    }

    if (!result) {
      return;
    }

    setCatalogValues(result.catalogValues);
    setSelectedValueId(result.selectedValueId);
    setSearch(result.search);
    setLocalDraftReceipt(result.localDraftReceipt);
    setMutationDraft(null);
    pendingAcceptanceRef.current = null;
  }

  async function recoverCatalogChange() {
    setMutationError(null);
    try {
      const result = await liveRuntime.recover();
      if (!result) return;
      const value = result.catalogValues.find(value => value.catalog_value_id === result.selectedValueId);
      if (value) setActiveCatalogId(value.catalog_item_id);
      setCatalogValues(result.catalogValues); setSelectedValueId(result.selectedValueId);
      setSearch(result.search); setLocalDraftReceipt(result.localDraftReceipt);
      setMutationDraft(null); pendingAcceptanceRef.current = null;
    } catch (error) { setMutationError(error instanceof Error ? error.message : "The original change could not be recovered."); }
  }

  async function submitRepositoryLink() {
    if (
      repositoryLinkBlockedReason ||
      !deliveryLinkTarget ||
      !activeCatalog ||
      !selectedValue ||
      !selectedOwnerRepository ||
      !repositoryLinkNote.trim()
    ) {
      return;
    }

    setRepositoryLinkPending(true);
    setRepositoryLinkError(null);
    try {
      const review = repositoryLinkReviewRef.current;
      if (!review || review.catalogRevision !== sourceCatalog.source_revision || review.valueId !== selectedValue.catalog_value_id || review.deliveryRevision !== deliveryChangeRuntime.projection?.source_revision) {
        throw new Error("The repository or work item changed after review. Close this form and review the current link again.");
      }
      const acceptanceKey = JSON.stringify({
        catalogItemId: activeCatalog.catalog_item_id,
        note: repositoryLinkNote.trim(),
        reviewedCatalogRevision: review.catalogRevision,
        target: deliveryLinkTarget,
        valueId: selectedValue.catalog_value_id,
      });
      if (repositoryLinkAcceptanceRef.current?.key !== acceptanceKey) {
        repositoryLinkAcceptanceRef.current = {
          acceptanceId: `catalog-acceptance:${crypto.randomUUID()}`,
          acceptedAt: new Date().toISOString(),
          key: acceptanceKey,
        };
      }
      const acceptance = repositoryLinkAcceptanceRef.current;
      acceptance.readiness ??= await requestCatalogRepositoryReadiness(selectedOwnerRepository.valueKey);
      const result = await deliveryChangeRuntime.apply(
        {
          payload: {
            catalog_item_id: activeCatalog.catalog_item_id,
            catalog_request: {
              expectedSourceRevision: sourceCatalog.source_revision ?? "",
              acceptanceId: acceptance.acceptanceId,
              acceptedAt: acceptance.acceptedAt,
              draft: {
                description: selectedValue.description,
                label: selectedValue.label,
                linkedRepository: selectedOwnerRepository,
                parentCatalogValueKey:
                  selectedValue.parent_catalog_value_key ?? null,
                valueKey: selectedValue.value_key,
              },
              mode: "edit",
              repositoryReadiness: acceptance.readiness,
              targetValueId: selectedValue.catalog_value_id,
            },
            owner_repo: selectedValue.value_key,
            work_item_id: deliveryLinkTarget.workItemId,
          },
          type: "link_repository",
        },
        repositoryLinkNote.trim(),
        review.deliveryRevision,
      );
      if (!result) {
        throw new Error(
          "Repository linking requires the configured live Delivery path.",
        );
      }
      setRepositoryLinkResult(result);
      if (result.status === "applied") {
        repositoryLinkAcceptanceRef.current = null;
      }
      if (result.status !== "applied") {
        setRepositoryLinkError(
          `Repository link ${result.status.replace("_", " ")}. ${result.next_action.label}.`,
        );
      }
      await liveRuntime.refresh();
    } catch (error) {
      setRepositoryLinkError(
        error instanceof Error
          ? error.message
          : "Repository link command failed.",
      );
    } finally {
      setRepositoryLinkPending(false);
    }
  }

  return {
    activeCatalog,
    supportsIterationGeneration,
    canEditCatalogValue,
    canEditSelectedValue,
    canMutateActiveCatalog,
    canRetireCatalogValue,
    canRetireSelectedValue,
    catalogValues,
    catalogs,
    closeMutationDraft: () => {
      setMutationDraft(null);
      setMutationError(null);
    },
    mutationDraft,
    mutationPlanningFacetSummary,
    mutationError,
    mutationValue,
    openAddDraft,
    openEditDraft,
    openRetireDraft,
    ownerRepoOptions,
    preferredOwnerRepoId: repositoryFocusId,
    repositoryFocusError,
    repositoryFocusPending,
    retryRepositoryFocus: repositories.error ? repositories.refresh : liveRuntime.projectionStatus !== "current" ? liveRuntime.refresh : undefined,
    repositorySearch: liveRuntime.mode === "disconnected-preview" ? undefined : repositories,
    repositoryLink: {
      blockedReason: repositoryLinkBlockedReason,
      close: () => setRepositoryLinkOpen(false),
      error: repositoryLinkError,
      note: repositoryLinkNote,
      onNoteChange: setRepositoryLinkNote,
      onOpen: () => {
        repositoryLinkReviewRef.current = sourceCatalog.source_revision && deliveryChangeRuntime.projection?.source_revision && selectedValue
          ? {catalogRevision: sourceCatalog.source_revision, deliveryRevision: deliveryChangeRuntime.projection.source_revision, valueId: selectedValue.catalog_value_id} : null;
        setRepositoryLinkError(null);
        setRepositoryLinkResult(null);
        setRepositoryLinkOpen(true);
      },
      onSubmit: submitRepositoryLink,
      open: repositoryLinkOpen,
      pending: repositoryLinkPending,
      readiness: selectedOwnerRepositoryReadiness,
      repository: selectedOwnerRepository,
      result: repositoryLinkResult ?? deliveryChangeRuntime.lastResult,
      target: deliveryLinkTarget,
    },
    projectionError: liveRuntime.projectionError,
    runtimeMode: liveRuntime.mode,
    runtimeStatus: liveRuntime.loading ? "loading" as const : liveRuntime.projectionStatus === "offline" ? "offline" as const : liveRuntime.projection && liveRuntime.projection.projection_status !== "ready" ? "stale" as const : "current" as const,
    loading: liveRuntime.loading,
    refresh: liveRuntime.recoveryRequired ? recoverCatalogChange : liveRuntime.refresh,
    recoveryRequired: liveRuntime.recoveryRequired,
    search,
    selectedDraftReceipt,
    selectedTargetPiPlanningFacetSummary,
    selectedValue,
    selectValue: (value: DeliveryCatalogValue) =>
      setSelectedValueId(value.catalog_value_id),
    setSearch,
    submitCatalogDraft,
    switchCatalog,
    targetPiValues,
    visibleValues,
  };
}
