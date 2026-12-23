"use client";
import { proposalDescriptionValid, proposalTitleValid } from "../../work-model/proposal-text-limits.ts";
import { useWorkspaceViewState } from "../../../../console-integration/registers/workspace-view-state.ts";
import { useRegisterSummary } from "../../../../console-integration/registers/use-register-summary.ts";
import { proposalRegisterStatuses } from "../../domain/proposal-types.ts";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import type { ConsoleSurfaceEntryIntent } from "../../../../console-architecture.ts";
import {
  proposalWorkspaceReadModel,
  type ProposalWorkspaceScenario,
} from "../../read-model/proposal-workspace-read-model.ts";
import { proposalPreviewHistoryReceipts } from "../../local-runtime/proposal-preview-history.ts";
import {
  createProposalCaptureRequestId,
  getProposalRuntimeCapabilities,
  getProposalRuntimeProjectionSnapshot,
  proposalLocalTimestamp,
  submitProposalCaptureCommand,
  subscribeProposalRuntimeProjection,
} from "../../local-runtime/proposal-runtime.ts";
import {
  projectProposalEffectiveProjection,
  proposalEffectiveRepositoryGateResolution,
} from "../../local-runtime/proposal-effective-projection.ts";
import { proposalWorkflowDraftsFromReceipts } from "../../local-runtime/proposal-workflow-receipt-projection.ts";
import {
  projectProposalCanonicalDrafts,
  projectProposalLiveRecords,
  projectPreparedProposalHandoff,
  proposalLiveWorkspaceStatus,
} from "../../live-runtime/proposal-live-projection.ts";
import { useProposalCaptureRecovery } from "../../local-runtime/use-proposal-capture-recovery.ts";
import type { ConfirmedProposalHandoff } from "../../live-runtime/proposal-live-types.ts";
import { useProposalLiveRuntime } from "../../live-runtime/use-proposal-live-runtime.ts";
import { proposalHandoffDraftFromProposal } from "../../work-model/proposal-handoff-model.ts";
import type { ProposalWorkflowApplyPayload } from "../../work-model/proposal-workflow-command-model.ts";
import type { ProposalWorkflowSourceSnapshot } from "../../work-model/proposal-source-projection-model.ts";
import {
  proposalFilterRegisterRows,
  proposalWorkspaceSummaryMetrics,
  proposalSummaryMetricsFromCounts,
  proposalMatchCount,
  type ProposalIngressFilter,
  type ProposalStatusFilter,
} from "../shared/proposal-display-model.ts";
import { proposalHubProjection } from "../hub/proposal-hub-view-model.ts";
import { useProposalWorkflowDrafts } from "../workflows/session/use-proposal-workflow-drafts.ts";
import {
  getProposalRepositoryGateResolutions,
  subscribeProposalRepositoryRequestPacketProjections,
} from "../../../operation-integrations/proposal-repository-request-projection.ts";
import {
  getProposalPrototypeEntryPacketProjections,
  subscribeProposalPrototypeEntryPacketProjections,
} from "../../../operation-integrations/proposal-prototype-entry-projection.ts";
import {
  getProposalDeliveryEntryPacketProjections,
  subscribeProposalDeliveryEntryPacketProjections,
} from "../../../operation-integrations/proposal-delivery-entry-projection.ts";
import { submitProposalWorkflowIntegrationCommand } from "../../../operation-integrations/proposal-workflow-integration-runtime.ts";
import type { ProposalControlController } from "./proposal-control-types.ts";

export function useProposalControlController({
  entryIntent = null,
  returningHandoffNotes,
}: {
  entryIntent?: ConsoleSurfaceEntryIntent | null;
  returningHandoffNotes?: string;
} = {}): ProposalControlController {
  const [selectedProposalId, setSelectedProposalId] = useWorkspaceViewState('proposal:selectedProposalId',
    proposalWorkspaceReadModel.proposals[1]?.id ??
      proposalWorkspaceReadModel.proposals[0]?.id ??
      "",
  );
  const [proposalIngressFilter, setProposalIngressFilter] =
    useWorkspaceViewState<ProposalIngressFilter>('proposal:proposalIngressFilter', "all");
  const [proposalSearch, setProposalSearch] = useWorkspaceViewState('proposal:proposalSearch', "");
  const [proposalStatusFilter, setProposalStatusFilter] =
    useWorkspaceViewState<ProposalStatusFilter>('proposal:proposalStatusFilter', "all");
  const [hubProposalId, setHubProposalId] = useState<string | null>(null);
  const [hubInitialStep, setHubInitialStep] = useState<"hub" | "history" | "handoff">("hub");
  const [inspectedProposalId, setInspectedProposalId] = useState<string | null>(
    null,
  );
  const linkedProposalId = entryIntent?.subjectRef === selectedProposalId ? selectedProposalId : null;
  const proposalLiveRuntime = useProposalLiveRuntime(
    { query: proposalSearch, status: proposalStatusFilter, ingress: proposalIngressFilter },
    selectedProposalId,
    hubProposalId ?? inspectedProposalId ?? linkedProposalId,
    hubProposalId !== null || inspectedProposalId !== null,
  );
  const { snapshot: liveSnapshot, sourceSnapshot } = proposalLiveRuntime;
  const previewMode = sourceSnapshot?.mode === "disconnected-preview";
  // On later search pages the visible cursor no longer starts at the first
  // record. Keep the completed search totals until a refresh or a write.
  const laterSearch = proposalLiveRuntime.combined && proposalLiveRuntime.hasPrevious;
  const separateCounts = useRegisterSummary((!proposalLiveRuntime.combined || laterSearch) && proposalLiveRuntime.summaryReady && !previewMode && !proposalLiveRuntime.sourceAccessDenied
    ? `/api/proposals?${new URLSearchParams({view:"summary",query:proposalSearch.trim(),ingress:proposalIngressFilter})}`
    : null, proposalRegisterStatuses, proposalLiveRuntime.summaryRevision, proposalLiveRuntime.denySummary,
    laterSearch && proposalLiveRuntime.searchCounts ? 60_000 : 0,
    proposalLiveRuntime.combined ? undefined : proposalLiveRuntime.openingSummary);
  const summaryCounts = proposalLiveRuntime.combined && (!laterSearch || separateCounts === undefined)
    ? proposalLiveRuntime.searchCounts : separateCounts;
  const confirmedEnd = proposalLiveRuntime.combined && summaryCounts && liveSnapshot?.page &&
    proposalLiveRuntime.pageOffset + liveSnapshot.records.filter(row => !row.selectedOnly).length ===
      proposalMatchCount(summaryCounts,proposalStatusFilter);
  const runtimeCapabilities = getProposalRuntimeCapabilities();
  const proposalRuntimeProjection = useSyncExternalStore(
    subscribeProposalRuntimeProjection,
    getProposalRuntimeProjectionSnapshot,
    getProposalRuntimeProjectionSnapshot,
  );
  const repositoryGateResolutions = useSyncExternalStore(
    subscribeProposalRepositoryRequestPacketProjections,
    getProposalRepositoryGateResolutions,
    getProposalRepositoryGateResolutions,
  );
  const prototypeEntryPackets = useSyncExternalStore(
    subscribeProposalPrototypeEntryPacketProjections,
    getProposalPrototypeEntryPacketProjections,
    getProposalPrototypeEntryPacketProjections,
  );
  const deliveryEntryPackets = useSyncExternalStore(
    subscribeProposalDeliveryEntryPacketProjections,
    getProposalDeliveryEntryPacketProjections,
    getProposalDeliveryEntryPacketProjections,
  );
  const handoffPacketProjections = useMemo(
    () => [...prototypeEntryPackets, ...deliveryEntryPackets],
    [deliveryEntryPackets, prototypeEntryPackets],
  );
  const effectiveProjection = useMemo(
    () =>
      projectProposalEffectiveProjection({
        handoffPacketProjections,
        repositoryGateResolutions,
        runtimeProjection: proposalRuntimeProjection,
        sourceRecords: proposalWorkspaceReadModel.proposals,
      }),
    [
      handoffPacketProjections,
      proposalRuntimeProjection,
      repositoryGateResolutions,
    ],
  );
  const canonicalProjection = useMemo(
    () => projectProposalCanonicalDrafts(liveSnapshot?.records ?? []),
    [liveSnapshot?.records],
  );
  const liveProposals = useMemo(
    () => projectProposalLiveRecords(liveSnapshot?.records ?? []),
    [liveSnapshot?.records],
  );
  const proposals = previewMode ? effectiveProjection.records : liveProposals;
  const effectiveWorkflowReceipts = useMemo(
    () => previewMode
      ? { ...effectiveProjection.workflowReceiptsByProposal, ...proposalPreviewHistoryReceipts }
      : canonicalProjection.workflowReceipts,
    [previewMode, effectiveProjection.workflowReceiptsByProposal, canonicalProjection.workflowReceipts],
  );
  const effectiveRepositoryGateResolutions = useMemo(
    () =>
      previewMode
        ? Object.fromEntries(
            proposals.flatMap((proposal) => {
              const resolution = proposalEffectiveRepositoryGateResolution(
                proposal,
                repositoryGateResolutions[proposal.id] ?? null,
              );

              return resolution ? [[proposal.id, resolution]] : [];
            }),
          )
        : canonicalProjection.repositoryGateResolutions,
    [
      canonicalProjection.repositoryGateResolutions,
      previewMode,
      proposals,
      repositoryGateResolutions,
    ],
  );
  const [captureContext, setCaptureContext] = useState("");
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureStep, setCaptureStep] = useState<"save" | "check" | null>(null);
  const capturePending = captureStep !== null;
  const [captureCanRetry, setCaptureCanRetry] = useState(false);
  const [captureOutcomeUnknown, setCaptureOutcomeUnknown] = useState(false);
  const [captureResult, setCaptureResult] = useState<{ id: string; title: string } | null>(null);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [captureRequestId, setCaptureRequestId] = useState(
    createProposalCaptureRequestId,
  );
  const [captureTitle, setCaptureTitle] = useState("");
  const captureRunning = useRef(false);
  const {initialRequest, ready: captureRecoveryReady, failure: captureRecoveryFailure, retain, clear} =
    useProposalCaptureRecovery(liveSnapshot?.mode === "live");

  useEffect(() => {
    if (!initialRequest) return;
    setCaptureRequestId(initialRequest.requestId);
    setCaptureTitle(initialRequest.title);
    setCaptureContext(initialRequest.body);
    setCaptureOutcomeUnknown(true);
    setCaptureOpen(true);
  }, [initialRequest]);


  const {
    applyDispositionDraft: applyDispositionDraftReceipt,
    applyHandoffDraft: applyHandoffDraftReceipt,
    applyTriageDraft: applyTriageDraftReceipt,
    decisionDrafts: localDecisionDrafts,
    handoffDrafts: localHandoffDrafts,
    routeSelectionDrafts: localRouteSelectionDrafts,
    saveDecisionDraft,
    saveHandoffDraft,
    saveRouteSelectionDraft,
    saveTriageDraft,
    triageDrafts: localTriageDrafts,
  } = useProposalWorkflowDrafts({
    now: proposalLocalTimestamp,
    recordWorkflowReceipt: async (input) => {
      const proposal = proposals.find(
        (candidate) => candidate.id === input.proposalId,
      );

      if (!proposal) {
        throw new Error(
          `Proposal workflow source "${input.proposalId}" is unavailable.`,
        );
      }

      if (previewMode) {
        const { receipt } = await submitProposalWorkflowIntegrationCommand({
          ...input,
          proposal,
        });

        return {
          receiptId: receipt.receipt.receiptId,
          recordedAt: receipt.receipt.recordedAt,
        };
      }

      const liveRecord = liveSnapshot?.records.find(
        (record) => record.projection.proposal_id === input.proposalId,
      );
      if (!liveRecord || liveRecord.summaryOnly || liveSnapshot?.status !== "current") {
        throw new Error("Canonical Proposal state is unavailable for this command.");
      }
      const appliesToDelivery =
        input.payload.step === "handoff" &&
        liveRecord.projection.route?.target === "delivery" &&
        (input.payload.result === "ready" ||
          liveRecord.projection.handoff.state === "blocked" ||
          liveRecord.projection.handoff.state === "ready" ||
          liveRecord.projection.handoff.state === "waiting-on-target");
      const appliesToPrototype =
        input.payload.step === "handoff" &&
        liveRecord.projection.route?.target === "prototype" &&
        input.payload.result === "ready";
      if (
        appliesToDelivery &&
        liveRecord.projection.handoff.state !== "not-requested"
      ) {
        return applyLiveDeliveryHandoff(
          proposalLiveRuntime,
          liveRecord.projection,input.previous,
        );
      }
      if (
        appliesToPrototype &&
        liveRecord.projection.handoff.state !== "not-requested"
      ) {
        return applyLivePrototypeHandoff(
          proposalLiveRuntime,
          liveRecord.projection,
        );
      }
      const result = await proposalLiveRuntime.command({
        commandId: proposalLiveCommandId(input),
        payload: input.payload,
        proposalId: input.proposalId,
        source: {
          projectionState: liveRecord.projection.projection_state,
          recordRef: liveRecord.projection.record_ref,
          recordVersion: liveRecord.projection.record_version,
          status: liveRecord.projection.status,
        },
      });
      if (appliesToDelivery) {
        return applyLiveDeliveryHandoff(
          proposalLiveRuntime,
          result.projection,input.previous,
        );
      }
      if (appliesToPrototype) {
        return applyLivePrototypeHandoff(proposalLiveRuntime, result.projection);
      }
      return {
        receiptId: result.receipt.receipt_ref,
        recordedAt: result.receipt.recorded_at,
      };
    },
  });
  const { decisionDrafts, handoffDrafts, routeSelectionDrafts, triageDrafts } =
    useMemo(() => {
      if (previewMode) {
        return proposalWorkflowDraftsFromReceipts({
          decisionDrafts: localDecisionDrafts,
          handoffDrafts: localHandoffDrafts,
          receiptsByProposal: effectiveWorkflowReceipts,
          routeSelectionDrafts: localRouteSelectionDrafts,
          triageDrafts: localTriageDrafts,
        });
      }

      return {
        decisionDrafts: mergeCurrentProposalDrafts(
          canonicalProjection.decisionDrafts,
          localDecisionDrafts,
          proposals,
        ),
        handoffDrafts: mergeCurrentProposalDrafts(
          canonicalProjection.handoffDrafts,
          localHandoffDrafts,
          proposals,
        ),
        routeSelectionDrafts: mergeCurrentProposalDrafts(
          canonicalProjection.routeSelectionDrafts,
          localRouteSelectionDrafts,
          proposals,
        ),
        triageDrafts: mergeCurrentProposalDrafts(
          canonicalProjection.triageDrafts,
          localTriageDrafts,
          proposals,
        ),
      };
    }, [
      canonicalProjection.decisionDrafts,
      canonicalProjection.handoffDrafts,
      canonicalProjection.routeSelectionDrafts,
      canonicalProjection.triageDrafts,
      effectiveWorkflowReceipts,
      localDecisionDrafts,
      localHandoffDrafts,
      localRouteSelectionDrafts,
      localTriageDrafts,
      previewMode,
      proposals,
    ]);
  const filteredProposals = useMemo(
    () =>
      !previewMode && liveSnapshot?.page ? proposals.filter(proposal=>liveSnapshot.records.some(record=>!record.selectedOnly && record.projection.proposal_id===proposal.id)) : proposalFilterRegisterRows({
        ingressFilter: proposalIngressFilter,
        proposals,
        search: proposalSearch,
        statusFilter: proposalStatusFilter,
      }),
    [proposalIngressFilter, proposalSearch, proposalStatusFilter, proposals, previewMode, liveSnapshot],
  );
  const selectedProposal = useMemo(() => {
    const candidates = liveSnapshot === null && !previewMode && sourceSnapshot?.status === "current"
      ? projectProposalLiveRecords(sourceSnapshot.records)
      : proposals;
    return candidates.find((proposal) => proposal.id === selectedProposalId) ??
      (entryIntent?.subjectRef === selectedProposalId ? null : candidates[0] ?? null);
  }, [entryIntent, liveSnapshot, previewMode, proposals, selectedProposalId, sourceSnapshot]);
  const proposalStatusOptions: {label: string; value: ProposalStatusFilter}[] = [
    {label:"All states",value:"all"}, {label:"All except retired",value:"non-retired"},
    {label:"Review",value:"review"}, {label:"Waiting",value:"waiting"},
    {label:"Parked",value:"parked"}, {label:"Done",value:"done"},
    {label:"Captured",value:"captured"}, {label:"Triaged",value:"triaged"},
    {label:"Handoff review",value:"ready-to-route"}, {label:"Waiting on repository",value:"waiting-on-repository"},
    {label:"Needs source",value:"waiting-on-source"}, {label:"Delivery retired",value:"retired"},
  ];
  const summary = useMemo(
    () => previewMode
      ? proposalWorkspaceSummaryMetrics(proposalFilterRegisterRows({
        ingressFilter: proposalIngressFilter, proposals, search: proposalSearch, statusFilter: "all",
      }))
      : proposalSummaryMetricsFromCounts(summaryCounts ?? undefined),
    [proposals, previewMode, proposalIngressFilter, proposalSearch, summaryCounts],
  );
  const inspectedProposal = useMemo(
    () =>
      inspectedProposalId
        ? (proposals.find((proposal) => proposal.id === inspectedProposalId) ??
          null)
        : null,
    [inspectedProposalId, proposals],
  );
  const hubProposal = useMemo(
    () =>
      hubProposalId
        ? (proposals.find((proposal) => proposal.id === hubProposalId) ?? null)
        : null,
    [hubProposalId, proposals],
  );
  const currentHandoffRecord = liveSnapshot?.status === "current" ? liveSnapshot.records.find(record =>
    !record.summaryOnly && record.projection.proposal_id === hubProposalId &&
    record.projection.projection_state === "current") : undefined;
  const currentHandoff = currentHandoffRecord?.projection;
  const handoff = currentHandoff?.handoff;
  const preparedHandoff = currentHandoffRecord ? projectPreparedProposalHandoff(currentHandoffRecord) : null;
  const confirmedHandoff: ConfirmedProposalHandoff | null = currentHandoff?.route &&
    handoff?.state === "applied" && handoff.target_record_ref && handoff.target_receipt_ref && handoff.packet_ref
    ? { target: currentHandoff.route.target, recordRef: handoff.target_record_ref,
        receiptRef: handoff.target_receipt_ref, packetRef: handoff.packet_ref }
    : null;
  const canSubmitCapture =
    (previewMode
      ? runtimeCapabilities.canSubmit
      : liveSnapshot?.status === "current" && captureRecoveryReady) &&
    (captureOutcomeUnknown && !captureCanRetry
      ? Boolean(captureTitle.trim() && captureContext.trim())
      : proposalTitleValid(captureTitle) && proposalDescriptionValid(captureContext));
  const selectedProposalHubProjection = selectedProposal
    ? proposalHubProjection(
        selectedProposal,
        triageDrafts[selectedProposal.id] ?? null,
        decisionDrafts[selectedProposal.id] ?? null,
        routeSelectionDrafts[selectedProposal.id] ?? null,
        handoffDrafts[selectedProposal.id] ?? null,
        effectiveRepositoryGateResolutions[selectedProposal.id] ?? null,
      )
    : null;

  useEffect(() => {
    if (!entryIntent) {
      return;
    }

    // A required move can refer to an older page. Read its exact source independently.
    setProposalIngressFilter("all");
    setProposalSearch("");
    setProposalStatusFilter("all");
    setSelectedProposalId(entryIntent.subjectRef);
    if (entryIntent.requiredMoveRef === "proposal.return-to-handoff") {
      setHubInitialStep("handoff");
      setHubProposalId(entryIntent.subjectRef);
    }
  }, [entryIntent]);

  const restoredHandoff = useRef<ConsoleSurfaceEntryIntent | null>(null);
  useEffect(() => {
    if (!entryIntent || entryIntent.requiredMoveRef !== "proposal.return-to-handoff" ||
      restoredHandoff.current === entryIntent || returningHandoffNotes === undefined ||
      !hubProposal || hubProposal.id !== entryIntent.subjectRef) return;
    const route = routeSelectionDrafts[hubProposal.id];
    const resolution = effectiveRepositoryGateResolutions[hubProposal.id];
    const existing = handoffDrafts[hubProposal.id];
    if (hubProposal.projectionState !== "current" || route?.repoMode !== "new" || !resolution || existing?.appliedAt) return;
    restoredHandoff.current = entryIntent;
    saveHandoffDraft({
      ...proposalHandoffDraftFromProposal(hubProposal, route, null, resolution),
      notes: returningHandoffNotes,
    }, hubProposal);
  }, [entryIntent, returningHandoffNotes, hubProposal, routeSelectionDrafts,
    effectiveRepositoryGateResolutions, handoffDrafts, saveHandoffDraft]);

  async function submitCapturedProposal() {
    if (!canSubmitCapture || captureRunning.current) return;

    const request = { body: captureContext.trim(), requestId: captureRequestId, title: captureTitle.trim() };
    captureRunning.current = true;
    setCaptureStep(captureOutcomeUnknown && !captureCanRetry ? "check" : "save");
    setCaptureError(null);
    try {
      let recoveredCaptureId: string | null = null;
      if (captureOutcomeUnknown && !captureCanRetry) {
        const result = await proposalLiveRuntime.checkCapture(request);
        recoveredCaptureId = result.proposalId;
        if (result.status === "not-found") {
          if (!proposalTitleValid(request.title) || !proposalDescriptionValid(request.body)) {
            // Older interrupted attempts are still looked up with the exact
            // original details. Only a confirmed miss can become a new draft.
            clear(request.requestId);
            setCaptureOutcomeUnknown(false);
            setCaptureRequestId(createProposalCaptureRequestId());
            setCaptureError("No saved proposal was found. Shorten the highlighted text before creating a new proposal.");
            return;
          }
          setCaptureCanRetry(true);
          setCaptureError("No saved proposal was found for this capture. You can retry with the same details.");
          return;
        }
      }
      setCaptureCanRetry(false);
      let capturedProposalId = recoveredCaptureId;
      if (!capturedProposalId) {
        if (!previewMode) retain(request);
        capturedProposalId = previewMode
          ? (await submitProposalCaptureCommand({
              bodyPreview: request.body, captureRequestId: request.requestId, title: request.title,
            })).record.id
          : await proposalLiveRuntime.capture(request, () => setCaptureStep("check"));
      }
      if (!previewMode) clear(request.requestId);
      setCaptureOutcomeUnknown(false);
      setCaptureResult({ id: capturedProposalId, title: request.title });
      setProposalIngressFilter("all");
      setProposalStatusFilter("all");
      setProposalSearch("");
      setSelectedProposalId(capturedProposalId);
      setCaptureContext("");
      setCaptureRequestId(createProposalCaptureRequestId());
      setCaptureTitle("");
      setCaptureOpen(false);
    } catch (error) {
      const interrupted = Boolean(error && typeof error === "object" && "outcomeUnknown" in error && error.outcomeUnknown);
      if (!previewMode && !captureOutcomeUnknown && !interrupted && captureRecoveryReady) clear(request.requestId);
      setCaptureOutcomeUnknown(captureOutcomeUnknown || interrupted);
      setCaptureError(error instanceof Error ? error.message : "Proposal capture was not confirmed. Your draft is retained.");
    } finally {
      captureRunning.current = false;
      setCaptureStep(null);
    }
  }

  function inspectProposal(proposal: ProposalWorkspaceScenario) {
    setSelectedProposalId(proposal.id);
    setInspectedProposalId(proposal.id);
  }

  function retryDetails() {
    if (liveSnapshot?.status === "current") void proposalLiveRuntime.refreshSelected();
    else void proposalLiveRuntime.refresh();
  }

  const inspectedRecord = liveSnapshot?.records.find(row => row.projection.proposal_id === inspectedProposalId);
  const draftState = capturePending ? "pending" : (
    (!captureOutcomeUnknown && (captureTitle.trim() || captureContext.trim())) ||
    Object.values(localTriageDrafts).some(draft => !draft.appliedAt && draft.summary.trim()) ||
    Object.values(localDecisionDrafts).some(draft => !draft.appliedAt && draft.savedAt) ||
    Object.values(localRouteSelectionDrafts).some(draft => !draft.appliedAt && draft.savedAt) ||
    Object.values(localHandoffDrafts).some(draft => !draft.appliedAt && draft.notes.trim())
  ) ? "edited" : "clean";

  return {
    draftState,
    capture: {
      previewMode,
      pending: capturePending,
      checking: captureStep === "check",
      outcomeUnknown: captureOutcomeUnknown,
      canRetry: captureCanRetry,
      error: captureError ?? captureRecoveryFailure,
      available: previewMode || sourceSnapshot?.status === "current",
      canSubmit: canSubmitCapture,
      close: () => { if (!capturePending) setCaptureOpen(false); },
      context: captureContext,
      onContextChange: value => {if(!captureOutcomeUnknown)setCaptureContext(value);},
      onTitleChange: value => {if(!captureOutcomeUnknown)setCaptureTitle(value);},
      open: captureOpen,
      openModal: () => setCaptureOpen(true),
      submit: submitCapturedProposal,
      title: captureTitle,
      result: captureResult,
      dismissResult: () => setCaptureResult(null),
      openResultHub: () => {
        if (!captureResult) return;
        setHubInitialStep("hub");
        setHubProposalId(captureResult.id);
        setCaptureResult(null);
      },
    },
    source: { loading: liveSnapshot === null, hasRead: sourceSnapshot !== null, accessDenied: proposalLiveRuntime.sourceAccessDenied, error: liveSnapshot?.error ?? null,
      page: confirmedEnd && liveSnapshot?.page ? {...liveSnapshot.page,next_cursor:null} : liveSnapshot?.page ?? null, pagePending: proposalLiveRuntime.pagePending, pageError: proposalLiveRuntime.pageError,
      pageRecovery: proposalLiveRuntime.pageRecovery,
      hasPrevious:proposalLiveRuntime.hasPrevious,onNext:proposalLiveRuntime.loadMore,onPrevious:proposalLiveRuntime.previousPage,
      pageOffset:proposalLiveRuntime.pageOffset,pageNumber:proposalLiveRuntime.pageNumber,
      onRefresh:resetPage=>void proposalLiveRuntime.retryRegister(resetPage) },
    details: {
      close: () => setInspectedProposalId(null),
      inspect: inspectProposal,
      proposal: inspectedProposal,
      open: inspectedProposalId !== null,
      loading: !previewMode && inspectedProposalId !== null && (!inspectedRecord || inspectedRecord.summaryOnly === true),
      error: inspectedProposalId === null ? null : proposalLiveRuntime.detailError ?? liveSnapshot?.error ?? null,
      onRetry: retryDetails,
    },
    filters: {
      ingress: proposalIngressFilter,
      onIngressChange: setProposalIngressFilter,
      onSearchChange: setProposalSearch,
      onStatusChange: setProposalStatusFilter,
      search: proposalSearch,
      status: proposalStatusFilter,
      statusOptions: proposalStatusOptions,
    },
    hub: {
      initialStep: hubInitialStep,
      confirmedHandoff,
      preparedHandoff,
      previewMode,
      sourceLoading: Boolean(hubProposalId && !previewMode &&
        (!hubProposal || liveSnapshot?.records.find(record => record.projection.proposal_id === hubProposalId)?.summaryOnly)),
      sourceError: hubProposalId ? proposalLiveRuntime.detailError ?? liveSnapshot?.error ?? null : null,
      onRetrySource: retryDetails,
      sourceHistory:liveSnapshot?.records.find(record=>record.projection.proposal_id===hubProposalId)?.history ?? null,
      historyPending:proposalLiveRuntime.historyPending,historyError:proposalLiveRuntime.historyError,onLoadHistory:proposalLiveRuntime.loadHistory,
      close: () => setHubProposalId(null),
      decisionDraft: hubProposal
        ? (decisionDrafts[hubProposal.id] ?? null)
        : null,
      handoffDraft: hubProposal
        ? (handoffDrafts[hubProposal.id] ?? null)
        : null,
      onApplyDispositionDraft: (drafts) =>
        hubProposal
          ? applyDispositionDraftReceipt({
              ...drafts,
              source: hubProposal,
            }).then(() => undefined)
          : Promise.resolve(),
      onApplyHandoffDraft: (draft,previous) =>
        hubProposal
          ? applyHandoffDraftReceipt(draft, hubProposal,previous).then((receipt) => ({
              intakeRequest: receipt.intakeRequest,
              complete: receipt.complete !== false,
            }))
          : Promise.resolve({ complete: false }),
      onCancelTargetApplication: () =>
        hubProposal
          ? proposalLiveRuntime
              .cancelTargetApplication(hubProposal.id)
              .then(() => undefined)
          : Promise.resolve(),
      onApplyTriageDraft: (draft) =>
        hubProposal
          ? applyTriageDraftReceipt(draft, hubProposal).then(() => undefined)
          : Promise.resolve(),
      onChangeDecisionDraft: (draft) =>
        hubProposal && saveDecisionDraft(draft, hubProposal),
      onChangeHandoffDraft: (draft) =>
        hubProposal && saveHandoffDraft(draft, hubProposal),
      onChangeRouteSelectionDraft: (draft) =>
        hubProposal && saveRouteSelectionDraft(draft, hubProposal),
      onChangeTriageDraft: (draft) =>
        hubProposal && saveTriageDraft(draft, hubProposal),
      openSelected: (step = "hub") => {
        if (selectedProposal) {
          setHubInitialStep(step);
          setHubProposalId(selectedProposal.id);
        }
      },
      proposal: hubProposal,
      repositoryGateResolution: hubProposal
        ? (effectiveRepositoryGateResolutions[hubProposal.id] ?? null)
        : null,
      routeSelectionDraft: hubProposal
        ? (routeSelectionDrafts[hubProposal.id] ?? null)
        : null,
      triageDraft: hubProposal ? (triageDrafts[hubProposal.id] ?? null) : null,
      targetApplication: proposalLiveRuntime.targetApplication,
      targetCheck: proposalLiveRuntime.targetCheck,
      targetApplicationError: hubProposal
        ? (proposalLiveRuntime.targetApplicationErrors[hubProposal.id] ?? null)
        : null,
      targetApplicationPending: hubProposal
        ? (proposalLiveRuntime.targetApplicationPending[hubProposal.id] ?? false)
        : false,
      workflowReceipts: hubProposal
        ? (effectiveWorkflowReceipts[hubProposal.id] ?? [])
        : [],
    },
    proposals: {
      all: proposals,
      filtered: filteredProposals,
    },
    register: {
      inspect: inspectProposal,
      select: (proposal) => setSelectedProposalId(proposal.id),
    },
    selectedProposal,
    selectedProposalHubProjection,
    summary,
    summaryLoading: !previewMode && !proposalLiveRuntime.sourceAccessDenied && summaryCounts === undefined,
    workspaceStatus: proposalLiveWorkspaceStatus(sourceSnapshot),
  };
}

async function applyLivePrototypeHandoff(
  runtime: Pick<
    ReturnType<typeof useProposalLiveRuntime>,
    | "continueTargetApplication"
    | "startTargetApplication"
    | "verifyTargetApplication"
  >,
  projection: NonNullable<
    ReturnType<typeof useProposalLiveRuntime>["snapshot"]
  >["records"][number]["projection"],
) {
  if (
    projection.status !== "accepted" ||
    projection.route?.target !== "prototype" ||
    projection.route.source_custody.repository_gate_state !== "resolved" ||
    projection.handoff.state !== "ready" ||
    !projection.handoff.packet_ref
  ) {
    throw new Error(
      "Canonical Proposal state is not ready for Prototype target application.",
    );
  }
  const current = await runtime.verifyTargetApplication(projection);
  const result = current
    ? await runtime.continueTargetApplication(projection.proposal_id)
    : await runtime.startTargetApplication({
        proposalId: projection.proposal_id,
        source: {
          handoffPacketRef: projection.handoff.packet_ref,
          recordRef: projection.record_ref,
          recordVersion: projection.record_version,
          status: projection.status,
        },
      });
  if (
    result.status !== "succeeded" ||
    !result.target_result ||
    !result.proposal_acknowledgement
  ) {
    const recordedAt = result.history.at(-1)?.at ?? new Date().toISOString();
    return {
      complete: false,
      receiptId: result.application_id,
      recordedAt,
    };
  }
  return {
    complete: true,
    receiptId: result.target_result.receipt.receipt_ref,
    recordedAt: result.target_result.receipt.recorded_at,
  };
}

async function applyLiveDeliveryHandoff(
  runtime: Pick<
    ReturnType<typeof useProposalLiveRuntime>,
    "applyDeliveryHandoff"
  >,
  projection: NonNullable<
    ReturnType<typeof useProposalLiveRuntime>["snapshot"]
  >["records"][number]["projection"],
  previous?:string,
) {
  if (
    projection.status !== "accepted" ||
    projection.route?.target !== "delivery" ||
    !projection.handoff.packet_ref
  ) {
    throw new Error(
      "Canonical Proposal state is not ready for Delivery application.",
    );
  }
  const result = await runtime.applyDeliveryHandoff({
    previous,
    proposalId: projection.proposal_id,
    source: {
      handoffPacketRef: projection.handoff.packet_ref,
      recordRef: projection.record_ref,
      recordVersion: projection.record_version,
      status: projection.status,
    },
  });
  return {
    complete: false, intakeRequest: result,
    receiptId: result.id, recordedAt:result.sent_at,
  };
}

function mergeCurrentProposalDrafts<TDraft extends { sourceRecordVersion?: string }>(
  canonicalDrafts: Record<string, TDraft>,
  localDrafts: Record<string, TDraft>,
  proposals: ProposalWorkspaceScenario[],
) {
  const currentVersions = new Map(
    proposals.map((proposal) => [proposal.id, proposal.recordVersion]),
  );
  return {
    ...canonicalDrafts,
    ...Object.fromEntries(
      Object.entries(localDrafts).filter(
        ([proposalId, draft]) =>
          draft.sourceRecordVersion === currentVersions.get(proposalId),
      ),
    ),
  };
}

function proposalLiveCommandId(input: {
  payload: ProposalWorkflowApplyPayload;
  proposalId: string;
  source: ProposalWorkflowSourceSnapshot;
}) {
  const value = JSON.stringify(input);
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `proposal-command:${input.proposalId}:${input.payload.step}:${(hash >>> 0).toString(16)}`;
}
