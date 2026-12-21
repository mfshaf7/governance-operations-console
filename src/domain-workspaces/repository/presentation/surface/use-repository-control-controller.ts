"use client";
import { useWorkspaceViewState } from "../../../../console-integration/registers/workspace-view-state.ts";
import { repositoryMatchesSelection } from "../../read-model/repository-register-selection.ts";

import { repositoryCreationForProposal, repositoryCreationProposalId } from "../../../operation-integrations/proposal-repository-custody.ts";
import { useProposalRepositoryGateRuntime, type ProposalCollectionRead } from "../../../operation-integrations/use-proposal-repository-gate-runtime.ts";
import { useRepositoryRegisterPage } from "../../live-runtime/use-repository-register-page.ts";
import { repositoryRequestState } from "../../../operation-integrations/proposal-repository-live-projection.ts";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRepositoryConnections } from "../../live-runtime/use-repository-connections.ts";
import { repositoryDefaultDestination } from "../../live-runtime/repository-connections.ts";
import type { ConsoleSurfaceEntryIntent } from "../../../../console-architecture.ts";
import type { OperationSurfaceStatusModel } from "../../../operation-contracts/surface-status.ts";
import {
  consoleRuntimeCapabilityExecutable,
  useConsoleRuntimeCapabilities,
} from "../../../../console-integration/configuration/use-console-runtime-capabilities.ts";
import {
  resolveConsolePrimaryRecordIsolation,
  selectConsoleAuthorityProjection,
} from "../../../../console-integration/fixture-isolation/console-fixture-isolation.ts";

import {
  getProposalRepositoryRequestRecords,
  subscribeProposalRepositoryRequestRecords,
} from "../../local-runtime/ingress/repository-ingress-runtime.ts";
import {
  getRepositoryRuntimeProjectionSnapshot,
  getRepositoryRuntimeCapabilities,
  subscribeRepositoryRuntimeProjection,
} from "../../local-runtime/repository-runtime.ts";
import {
  emptyRepositoryRequestDraft,
  repositoryDefaultWorkspaceReference,
  type RepositoryRequestDraft,
} from "../../work-model/request/repository-request-model.ts";
import { projectRepositoryEffectiveRecordProjections } from "../../local-runtime/repository-effective-projection.ts";
import {
  repositoryWorkspaceReadModel,
  repositoryConnectionsFixture,
  repositoryLinkPreviewFixture,
  type RepositoryWorkspaceRecord,
} from "../../read-model/repository-workspace-read-model.ts";
import {
  type RepositoryStatusFilter,
} from "../shared/repository-display-model.ts";
import {
  repositoryCanOpenRepositoryReview,
  repositoryCanResolveProposalGate,
  repositorySummaryFromRecords,
  repositorySummaryFromCounts,
} from "../shared/repository-control-projection.ts";
import { useRepositoryProviderObservations } from "../../live-runtime/use-repository-provider-observations.ts";
import { projectRepositoryProviderObservations } from "../../live-runtime/repository-provider-observation.ts";
import { repositoryCustodyOutcomeUnconfirmed, useRepositoryCustodyLiveRuntime } from "../../live-runtime/use-repository-custody-live-runtime.ts";
import {
  projectRepositoryCustodyResults,
  projectRepositoryProvisioningResults,
  repositoryProvisionedRecordId,
  repositoryCustodyHistoryForRecord,
} from "../../live-runtime/repository-custody-live-projection.ts";
import type { RepositoryCustodyLinkIntent, RepositoryCustodyWorkflowResult } from "../../live-runtime/repository-custody-live-types.ts";
import type { RepositoryLifecycleCommandIntent } from "../../live-runtime/repository-lifecycle-live-types.ts";
import { useRepositoryLifecycleLiveRuntime } from "../../live-runtime/use-repository-lifecycle-live-runtime.ts";
import {
  repositoryDetailsComplete,
  repositoryRequestDraftComplete,
  repositoryRequestDraftDirty,
  repositoryProvisionIntentFromDraft,
  repositoryProvisioningCanCorrect,
  repositoryRequestDraftFromResult,
} from "../dialogs/request/repository-request-view-model.ts";

const defaultRepositoryId =
  repositoryWorkspaceReadModel.records.find(
    (record) => record.admissionState === "ready",
  )?.id ??
  repositoryWorkspaceReadModel.records[0]?.id ??
  "";

export function useRepositoryControlController({
  entryIntent = null,
  onOpenDeliveryCatalog,
  onOpenWorkspaceRegistration,
  onOpenWorkspaceLifecycle,
  proposalCollection,
}: {
  entryIntent?: ConsoleSurfaceEntryIntent | null;
  onOpenDeliveryCatalog?: (repositoryId: string) => void;
  onOpenWorkspaceRegistration?: (providerId: string) => void;
  onOpenWorkspaceLifecycle?: (recordId: string, action: "retire" | "restore") => void;
  proposalCollection: ProposalCollectionRead;
}) {
  const runtimeCapabilities = getRepositoryRuntimeCapabilities();
  const consoleRuntime = useConsoleRuntimeCapabilities();
  const [statusFilter, setStatusFilter] =
    useWorkspaceViewState<RepositoryStatusFilter>('repository:statusFilter', "all");
  const [search, setSearch] = useWorkspaceViewState('repository:search', "");
  const [accountFilter, setAccountFilter] = useWorkspaceViewState('repository:accountFilter', "all");
  const [view, setView] = useWorkspaceViewState<"requests" | "repositories">('repository:view', "repositories");
  const custodyRuntime = useRepositoryCustodyLiveRuntime(view === "requests");
  const registerPage=useRepositoryRegisterPage({query:search.trim(),status:statusFilter,account:accountFilter},
    consoleRuntime.projection?.mode==="live" && view==="repositories");
  const repositoryRequests = useProposalRepositoryGateRuntime(proposalCollection);
  const sourceStatus = view === "requests" ? custodyRuntime.sourceStatus :
    registerPage.error || consoleRuntime.projection?.mode !== "live" ? "offline" : registerPage.loading ? "loading" : "current";
  const primaryRecordIsolation = resolveConsolePrimaryRecordIsolation({
    liveAuthorityAvailable: sourceStatus === "current",
    runtimeMode: consoleRuntime.projection?.mode ?? null,
    runtimeStatus: consoleRuntime.status,
  });
  const sourceRecords = useMemo(
    () =>
      selectConsoleAuthorityProjection({
        decision: primaryRecordIsolation,
        fixture: primaryRecordIsolation.fixtureAllowed
          ? repositoryWorkspaceReadModel.records
          : [],
        live: null,
      }) ?? [],
    [
      primaryRecordIsolation.fixtureAllowed,
      primaryRecordIsolation.liveAuthorityAllowed,
    ],
  );
  const canProvisionRepository = consoleRuntimeCapabilityExecutable(
    consoleRuntime,
    "repository-provisioning",
    "mutation",
  );
  const canClassifyRepository = consoleRuntimeCapabilityExecutable(consoleRuntime, "workspace-intake", "mutation");
  const canPrepareRepositoryLink = sourceStatus === "current" && consoleRuntimeCapabilityExecutable(consoleRuntime, "repository-custody", "source");
  const canLinkRepository = consoleRuntimeCapabilityExecutable(consoleRuntime, "repository-custody", "mutation");
  const lifecycleRuntime = useRepositoryLifecycleLiveRuntime();
  const providerObservations = useRepositoryProviderObservations();
  const connections = useRepositoryConnections(consoleRuntime.projection?.mode === "live");
  const previewRepositoryRequest = primaryRecordIsolation.fixtureAllowed;
  const requestConnections = previewRepositoryRequest ? repositoryConnectionsFixture : connections.value;
  const canOpenRepositoryRequest = canProvisionRepository || previewRepositoryRequest;
  const proposalRequestRecords = useSyncExternalStore(
    subscribeProposalRepositoryRequestRecords,
    getProposalRepositoryRequestRecords,
    getProposalRepositoryRequestRecords,
  );
  const repositoryRuntimeProjection = useSyncExternalStore(
    subscribeRepositoryRuntimeProjection,
    getRepositoryRuntimeProjectionSnapshot,
    getRepositoryRuntimeProjectionSnapshot,
  );
  const recordProjections = useMemo(
    () =>
      primaryRecordIsolation.fixtureAllowed
        ? projectRepositoryEffectiveRecordProjections({
            proposalRequestRecords,
            runtimeProjection: repositoryRuntimeProjection,
            sourceRecords,
          })
        : [],
    [
      primaryRecordIsolation.fixtureAllowed,
      proposalRequestRecords,
      repositoryRuntimeProjection,
      sourceRecords,
    ],
  );
  const overviewRecords = useMemo(
    () => {
      const provisionedRecords = projectRepositoryProvisioningResults(
        recordProjections.map((projection) => projection.record),
        Object.fromEntries(custodyRuntime.registerResults.map(result => [result.request.request_id, result])),
      );
      const custodyRecords = projectRepositoryCustodyResults(
        provisionedRecords,
        Object.fromEntries(custodyRuntime.registerResults.map(result => [repositoryProvisionedRecordId(result)!, result])),
      );
      return custodyRecords;
    }, [custodyRuntime.registerResults, recordProjections],
  );
  const records = useMemo(()=>primaryRecordIsolation.fixtureAllowed ? overviewRecords : projectRepositoryProviderObservations(registerPage.records,providerObservations.snapshots),[primaryRecordIsolation.fixtureAllowed,overviewRecords,registerPage.records,providerObservations.snapshots]);
  const recordProjectionById = useMemo(
    () =>
      new Map(
        recordProjections.map((projection) => [
          projection.record.id,
          projection,
        ]),
      ),
    [recordProjections],
  );
  const [inspectedRepositoryId, setInspectedRepositoryId] = useState<
    string | null
  >(null);
  const [historyRepositoryId, setHistoryRepositoryId] = useState<string | null>(
    null,
  );
  const [canonicalGateOpen, setCanonicalGateOpen] = useState(false);
  const [standaloneLinkOpen, setStandaloneLinkOpen] = useState(false);
  const [historyReloading, setHistoryReloading] = useState(false);
  const [historyFocus, setHistoryFocus] = useState<"github">();
  const [canonicalGateSubject, setCanonicalGateSubject] = useState<string | undefined>();
  useEffect(() => {
    if (entryIntent?.requiredMoveRef === "repository.resolve-proposal-gate" && entryIntent.subjectRef) {
      setView("requests"); setCanonicalGateSubject(entryIntent.subjectRef); setCanonicalGateOpen(true);
    }
  }, [entryIntent]);
  const [verificationOpen, setVerificationOpen] = useState(false);

  const allCustodyResults = [...Object.values(custodyRuntime.resultsByRepositoryId),
    ...Object.values(custodyRuntime.provisioningResultsByRequestId), ...custodyRuntime.retainedResults];
  const [requestCloseGuardOpen, setRequestCloseGuardOpen] = useState(false);
  const [requestSwitchTo, setRequestSwitchTo] = useState<string | null>(null);
  const [creationHistoryOpen, setCreationHistoryOpen] = useState(false);
  const creationHistoryChanged = useRef(false);
  const [creationHistoryRevision, setCreationHistoryRevision] = useState(0);
  const [requestSnapshot, setRequestSnapshot] = useState<RepositoryCustodyWorkflowResult | null>(null);
  const [requestDialogOpen, setRequestDialogOpen] = useState(false);
  const [requestProposalId, setRequestProposalId] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(createRepositoryProvisionRequestId);
  const [unconfirmedCreationId, setUnconfirmedCreationId] = useState<string | null>(null);
  const [requestCorrectionOf, setRequestCorrectionOf] = useState<string | null>(null);
  const [requestRequestedAt, setRequestRequestedAt] = useState(() =>
    new Date().toISOString(),
  );
  const [requestDraft, setRequestDraft] = useState<RepositoryRequestDraft>(
    emptyRepositoryRequestDraft,
  );
  const [requestSubmittedAt, setRequestSubmittedAt] = useState<string | null>(
    null,
  );

  const [selectedRepositoryId, setSelectedRepositoryId] =
    useWorkspaceViewState('repository:selectedRepositoryId', defaultRepositoryId);
  const [admissionRepositoryId, setAdmissionRepositoryId] = useState<
    string | null
  >(null);

  const [lifecycleRepositoryId, setLifecycleRepositoryId] = useState<
    string | null
  >(null);
  const normalizedSearch = search.trim().toLowerCase();
  const summaryCounts = registerPage.counts;
  const filteredRecords = useMemo(
    () =>
      primaryRecordIsolation.fixtureAllowed ? records.filter(record =>
        repositoryMatchesSelection(record,{query:normalizedSearch,status:statusFilter,account:accountFilter})) : records,
    [normalizedSearch, records, statusFilter, accountFilter,primaryRecordIsolation.fixtureAllowed],
  );
  const selectedRepository = useMemo(
    () =>
      filteredRecords.find((record) => record.id === selectedRepositoryId) ??
      filteredRecords[0],
    [filteredRecords, selectedRepositoryId],
  );
  const inspectedRepository = useMemo(
    () =>
      inspectedRepositoryId
        ? (records.find((record) => record.id === inspectedRepositoryId) ??
          null)
        : null,
    [inspectedRepositoryId, records],
  );

  const historyRepository = useMemo(
    () =>
      historyRepositoryId
        ? (records.find((record) => record.id === historyRepositoryId) ?? null)
        : null,
    [historyRepositoryId, records],
  );
  useEffect(() => {
    if (consoleRuntime.projection?.mode !== "live") return;
    if (requestDialogOpen && requestProposalId && (!creationHistoryOpen || requestSnapshot?.status !== "succeeded"))
      void custodyRuntime.history.load({view: "requests", proposalId: requestProposalId});
    else if (canonicalGateOpen && canonicalGateSubject) void custodyRuntime.history.load({view: "requests", proposalId: canonicalGateSubject});
    else if (historyRepository?.providerIdentity) void custodyRuntime.history.load({view: "requests", providerRepositoryId: historyRepository.providerIdentity.repositoryId});
  }, [requestDialogOpen, requestProposalId, creationHistoryOpen, requestSnapshot?.status, canonicalGateOpen, canonicalGateSubject, historyRepository?.providerIdentity?.repositoryId, consoleRuntime.projection?.mode, custodyRuntime.history.load]);
  const admissionRepository = useMemo(
    () =>
      admissionRepositoryId
        ? (records.find((record) => record.id === admissionRepositoryId) ??
          null)
        : null,
    [admissionRepositoryId, records],
  );

  const lifecycleRepository = useMemo(
    () =>
      lifecycleRepositoryId
        ? (records.find(
            (record) => record.id === lifecycleRepositoryId,
          ) ?? null)
        : null,
    [lifecycleRepositoryId, records],
  );
  const summary = useMemo(
    () => primaryRecordIsolation.fixtureAllowed ? repositorySummaryFromRecords(overviewRecords.filter(record =>
      repositoryMatchesSelection(record,{query:normalizedSearch,status:"all",account:accountFilter})))
      : repositorySummaryFromCounts(summaryCounts ?? undefined),
    [overviewRecords, primaryRecordIsolation.fixtureAllowed, normalizedSearch, accountFilter, summaryCounts],
  );
  // An ambiguous association blocks that repository. Other rows have their own checks.
  const registrationVerified = (record: RepositoryWorkspaceRecord) =>
    !record.blockers.some(blocker => blocker.id === "current-inventory-unavailable");
  const currentOwnersAvailable = sourceStatus === "current" && records.every(registrationVerified);
  function workspaceRegistrationFor(record: RepositoryWorkspaceRecord | null | undefined) {
    const required = !primaryRecordIsolation.fixtureAllowed && record?.admissionState === "ready";
    const unavailableReason = sourceStatus !== "current" || !record || !registrationVerified(record)
      ? "Workspace registration needs current repository and workspace records. Refresh when the connection is available."
      : !canClassifyRepository
        ? "Workspace registration is unavailable with the current connection or permissions."
        : !record?.custody?.verifiedRequestId
          ? "Check the original creation or link in History before starting registration."
          : null;
    return { required, available: required && !unavailableReason, unavailableReason };
  }
  const selectedRegistration = workspaceRegistrationFor(selectedRepository);
  const admissionRegistration = workspaceRegistrationFor(admissionRepository);
  const workspaceStatus: OperationSurfaceStatusModel =
    primaryRecordIsolation.fixtureAllowed
      ? repositoryWorkspaceReadModel.workspaceStatus
      : {
          ariaLabel: "Repository control status",
          items: [
            {
              detail: currentOwnersAvailable && !registerPage.conflict
                ? "The repository list and workspace registration status are up to date."
                : "Couldn’t verify all repository or registration records. Check the statuses below.",
              facts: [
                { label: "Repository records", value: sourceStatus === "current" ? "Current" : sourceStatus === "loading" ? "Loading" : "Unavailable" },
                { label: "Workspace registration", value: view === "requests" ? "Checked per request" :
                  currentOwnersAvailable ? "Current" : sourceStatus === "loading" ? "Loading" : "Unavailable" },
              ],
              id: "source",
              label: "Repository data",
              state: sourceStatus === "loading" ? "syncing"
                : currentOwnersAvailable && !registerPage.conflict ? "current" : "offline",
              tone: currentOwnersAvailable && !registerPage.conflict ? "ok" : "warn",
            },
            {
              detail: canProvisionRepository
                ? "You can open Create repository and review the GitHub accounts available to you."
                : "Repository creation needs an active connection with permission to create repositories. Check the connection or ask whoever manages access to review the permissions.",
              facts: [{ label: "Repository creation", value: canProvisionRepository ? "Available" : "Unavailable" }],
              id: "write-path",
              label: "Creation",
              state: canProvisionRepository ? "online" : "offline",
              tone: canProvisionRepository ? "ok" : "warn",
            },
          ],
          kicker: "Repository Status",
          statusLabel: currentOwnersAvailable && !registerPage.conflict ? "Repository data available" : "Repository data unavailable",
          summary:
            "Check which repository and registration records are available.",
          title: "Repository control status",
          tone: currentOwnersAvailable && !registerPage.conflict ? "ok" : "danger",
        };
  // A history selection can be outside the register page. Keep the exact result
  // being inspected until its own response arrives or the operator leaves.
  const activeRequestResult = requestSnapshot?.request.request_id === requestId
    ? requestSnapshot : custodyRuntime.provisioningResultsByRequestId[requestId];
  const correctionSource = repositoryProvisioningCanCorrect(activeRequestResult)
    ? activeRequestResult
    : requestCorrectionOf && requestSnapshot?.request.request_id === requestCorrectionOf
      ? requestSnapshot : requestCorrectionOf ? custodyRuntime.provisioningResultsByRequestId[requestCorrectionOf] : undefined;
  const requestResult = activeRequestResult ?? correctionSource;
  const defaultDestination = requestConnections ? repositoryDefaultDestination(requestConnections) : null;
  const requestDraftDirty = requestResult?.status !== "succeeded" && repositoryRequestDraftDirty(
    requestDraft, requestResult ? repositoryRequestDraftFromResult(requestResult) : {...emptyRepositoryRequestDraft, ownerDomain: requestDraft.ownerDomain ? defaultDestination?.account ?? "" : ""},
  );
  const requestError = custodyRuntime.provisioningErrorsByRequestId[requestId];
  const requestPending = custodyRuntime.pendingProvisioningRequestId === requestId;
  const creationUnconfirmed = unconfirmedCreationId === requestId && activeRequestResult?.status !== "succeeded";
  const resumeApprovedRequest = Boolean(activeRequestResult?.retryable || activeRequestResult?.status === "applying");
  useEffect(() => {
    if (requestDialogOpen && !requestResult && !requestDraft.ownerDomain && defaultDestination) {
      setRequestDraft(current => current.ownerDomain ? current : {...current, ownerDomain: defaultDestination.account});
    }
  }, [requestDialogOpen, requestResult, requestDraft.ownerDomain, defaultDestination]);
  const proposalHistoryCurrent = !custodyRuntime.history.restartRequired && custodyRuntime.history.status === "current" &&
    custodyRuntime.history.cursor === null && custodyRuntime.history.selection.proposalId === requestProposalId;
  const canReplaceProposalRequest = requestProposalId && requestResult && !creationHistoryOpen &&
    !requestPending && !creationUnconfirmed && canProvisionRepository && proposalHistoryCurrent &&
    repositoryRequests.requests.some(request => request.proposalId === requestProposalId && request.sourceCurrent && repositoryRequestState(request) === "repository") &&
    ![requestResult, ...allCustodyResults].some(item => repositoryCreationForProposal(item, requestProposalId) &&
      (item.status === "succeeded" || item.status === "applying" || item.retryable || item.provider_operation.provider_repository_id));
  const destinationAvailable = !connections.loading && !connections.error && requestConnections?.connections.some(item =>
    item.account.toLowerCase() === requestDraft.ownerDomain.toLowerCase() && item.capabilities.provisioning &&
    (item.account_type !== "personal" || requestDraft.visibility !== "internal"));
  const proposalAllowsCreation = !requestProposalId || (proposalHistoryCurrent &&
    (resumeApprovedRequest || Boolean(correctionSource) || repositoryRequests.requests.some(request =>
      request.proposalId === requestProposalId && request.sourceCurrent && repositoryRequestState(request) === "repository")));
  const requestAvailable = !requestPending && !creationUnconfirmed && proposalAllowsCreation;
  const requestCanReview = requestAvailable && (canProvisionRepository || previewRepositoryRequest) &&
    Boolean(destinationAvailable) && repositoryDetailsComplete(requestDraft) &&
    (!requestResult || repositoryProvisioningCanCorrect(requestResult));
  const requestDraftCanSubmit = !previewRepositoryRequest && canProvisionRepository && requestAvailable &&
    (resumeApprovedRequest || (requestCanReview && repositoryRequestDraftComplete(requestDraft)));

  useEffect(() => {
    if (!entryIntent) {
      return;
    }

    const focusedRecord = records.find(
      (record) =>
        record.id === entryIntent.subjectRef ||
        record.proposalGate?.proposalId === entryIntent.subjectRef,
    );

    if (!focusedRecord) {
      return;
    }

    setStatusFilter("all");
    setSearch("");
    setSelectedRepositoryId(focusedRecord.id);
  }, [entryIntent, records]);

  function openRepositoryRequestForProposal(proposalId: string) {
    if (requestPending || creationUnconfirmed) {
      setRequestDialogOpen(true);
      return;
    }
    const requirement = repositoryRequests.requests.find(request => request.proposalId === proposalId);
    if (!requirement || repositoryRequestState(requirement) !== "repository") return;
    const retained = Object.values(custodyRuntime.provisioningResultsByRequestId)
      .filter(result => repositoryCreationForProposal(result, proposalId))
      .sort((a, b) => a.request.requested_at.localeCompare(b.request.requested_at)).at(-1);
    if (!retained && (!canProvisionRepository || sourceStatus !== "current" || !requirement.sourceCurrent)) return;
    const target = retained?.request.request_id ?? `new-for:${proposalId}`;
    setRequestDialogOpen(true);
    if (requestDraftDirty && requestProposalId !== proposalId) {
      setRequestSwitchTo(target); setRequestCloseGuardOpen(true); return;
    }
    applyRetainedProvisioningRequest(target);
  }

  function openRepositoryRequestDraft() {
    if (!canOpenRepositoryRequest) return;
    if (!requestDraftDirty && !requestPending && !creationUnconfirmed) {
      applyRetainedProvisioningRequest("new", null);
    }
    setRequestDialogOpen(true);
    setRequestCloseGuardOpen(false);
    setRequestSubmittedAt(null);
  }

  function updateRepositoryRequestDraft(
    field: keyof RepositoryRequestDraft,
    value: RepositoryRequestDraft[keyof RepositoryRequestDraft],
  ) {
    if (requestPending || resumeApprovedRequest || creationUnconfirmed) return;
    if (correctionSource && field !== "approvalNote") return;
    if (requestResult && !correctionSource) {
      setRequestId(createRepositoryProvisionRequestId());
      setRequestRequestedAt(new Date().toISOString());
    }
    setRequestDraft((current) => {
      const next = { ...current, [field]: value } as RepositoryRequestDraft;
      if (
        (field === "name" || field === "ownerDomain") &&
        typeof value === "string" &&
        (!current.workspaceOwnerRef ||
          current.workspaceOwnerRef === `repo:${current.name}` ||
          current.workspaceOwnerRef === repositoryDefaultWorkspaceReference(current.ownerDomain, current.name))
      ) {
        next.workspaceOwnerRef = repositoryDefaultWorkspaceReference(next.ownerDomain, next.name);
      }
      return next;
    });
    setRequestSubmittedAt(null);
  }

  function inspectCreation(result: RepositoryCustodyWorkflowResult) {
    if (requestPending || creationUnconfirmed || result.request.action !== "provision-new") return;
    setRequestDialogOpen(true);
    setRequestCloseGuardOpen(false);
    setRequestCorrectionOf(null);
    setRequestSubmittedAt(null);
    setRequestSnapshot(result);
    setRequestProposalId(repositoryCreationProposalId(result));
    setRequestId(result.request.request_id);
    setRequestRequestedAt(result.request.requested_at);
    setRequestDraft(repositoryRequestDraftFromResult(result));
  }

  function applyRetainedProvisioningRequest(retainedId: string, proposalId = requestProposalId) {
    setRequestCorrectionOf(null);
    setRequestSubmittedAt(null);
    if (retainedId === "new" || retainedId.startsWith("new-for:")) {
      setRequestSnapshot(null);
      setRequestProposalId(retainedId.startsWith("new-for:") ? retainedId.slice(8) : proposalId);
      const destination = requestConnections ? repositoryDefaultDestination(requestConnections) : null;
      setRequestDraft({...emptyRepositoryRequestDraft, ownerDomain: destination?.account ?? ""});
      setRequestId(createRepositoryProvisionRequestId());
      setRequestRequestedAt(new Date().toISOString());
      return;
    }
    const result = custodyRuntime.provisioningResultsByRequestId[retainedId];
    if (result) inspectCreation(result);
  }

  function requestRepositoryDraftClose() {
    setRequestSwitchTo(null);
    if (requestResult?.status === "succeeded") {
      closeRepositoryRequestDraft({ discard: true });
      return;
    }
    if (creationUnconfirmed) {
      closeRepositoryRequestDraft({ discard: false });
      return;
    }
    if (requestDraftDirty) {
      setRequestCloseGuardOpen(true);
      return;
    }

    closeRepositoryRequestDraft({ discard: false });
  }

  function closeRepositoryRequestDraft({ discard }: { discard: boolean }) {
    setRequestCloseGuardOpen(false);
    setRequestSwitchTo(null);
    setRequestDialogOpen(false);
    // Refresh only on return. Remounting a native dialog while its child
    // is open would put history above the result in the browser's top layer.
    if (creationHistoryChanged.current) {
      creationHistoryChanged.current = false;
      setCreationHistoryRevision(current => current + 1);
    }

    if (discard || (creationHistoryOpen && !creationUnconfirmed && !requestPending)) {
      setRequestSnapshot(null);
      setRequestProposalId(null);
      setRequestDraft(emptyRepositoryRequestDraft);
      setRequestSubmittedAt(null);
      setRequestId(createRepositoryProvisionRequestId());
      setRequestCorrectionOf(null);
      setRequestRequestedAt(new Date().toISOString());
    }
  }

  async function submitRepositoryRequestDraft(action: "approve" | "resume") {
    if (!requestDraftCanSubmit || (action === "resume") !== resumeApprovedRequest) {
      return;
    }

    const correcting = repositoryProvisioningCanCorrect(activeRequestResult);
    const nextRequestId = correcting ? createRepositoryProvisionRequestId() : requestId;
    const nextRequestedAt = correcting ? new Date().toISOString() : requestRequestedAt;
    const correctionOfRequestId = correcting ? activeRequestResult!.request.request_id : requestCorrectionOf;
    if (correcting) {
      setRequestId(nextRequestId);
      setRequestRequestedAt(nextRequestedAt);
      setRequestCorrectionOf(correctionOfRequestId);
    }
    try {
      const result = resumeApprovedRequest
        ? await custodyRuntime.provision({ requestId, resume: true })
        : await custodyRuntime.provision(
            repositoryProvisionIntentFromDraft(requestDraft, {
              templateReviewed: true,
              requestedAt: nextRequestedAt,
              requestId: nextRequestId,
              ...(correctionOfRequestId ? { correctionOfRequestId } : {}),
              ...(requestProposalId ? { proposalId: requestProposalId } : {}),
            }),
          );
      if (result.status === "applying" || result.retryable) setUnconfirmedCreationId(nextRequestId);
      recordCompletedCreation(result);
    } catch (failure) {
      if (repositoryCustodyOutcomeUnconfirmed(failure)) setUnconfirmedCreationId(nextRequestId);
      throw failure;
    }
  }

  async function checkCreationStatus() {
    if (!creationUnconfirmed || requestPending) return;
    const result = await custodyRuntime.readProvisioning(requestId);
    if (result.status !== "applying") setUnconfirmedCreationId(null);
    recordCompletedCreation(result);
  }

  function recordCompletedCreation(result: RepositoryCustodyWorkflowResult) {
    setRequestSnapshot(result);
    if (creationHistoryOpen) creationHistoryChanged.current = true;
    if (result.status === "succeeded") {
      setUnconfirmedCreationId(null);
      const recordId = repositoryProvisionedRecordId(result);
      if (recordId) setSelectedRepositoryId(recordId);
      setRequestSubmittedAt(result.receipt?.completed_at ?? new Date().toISOString());
      setRequestCloseGuardOpen(false);
      void registerPage.refresh();
    }
  }

  function inspectRepository(record: RepositoryWorkspaceRecord) {
    setSelectedRepositoryId(record.id);

    if (repositoryCanResolveProposalGate(record)) {
      openRepositoryGateResolution(record);
      return;
    }

    if (repositoryCanOpenRepositoryReview(record)) {
      setAdmissionRepositoryId(record.id);
      return;
    }

    setInspectedRepositoryId(record.id);
  }

  function openWorkspaceRegistration(record: RepositoryWorkspaceRecord) {
    if (!workspaceRegistrationFor(record).available) return;
    if (onOpenWorkspaceRegistration && record.providerIdentity) onOpenWorkspaceRegistration(record.providerIdentity.repositoryId);
  }

  function openRepositoryLifecycle(record: RepositoryWorkspaceRecord) {
    if (!record.providerIdentity) return;
    setAdmissionRepositoryId(null);
    setInspectedRepositoryId(null);
    setLifecycleRepositoryId(record.id);
    if (consoleRuntime.projection?.mode === "live") void custodyRuntime.findByProvider(record.providerIdentity.repositoryId).catch(() => undefined);
    if (consoleRuntime.projection?.mode === "live") void providerObservations.refresh(record);
    void lifecycleRuntime
      .refresh({
        provider: record.providerIdentity.provider,
        providerRepositoryId: record.providerIdentity.repositoryId,
        repositoryId: record.id,
      })
      .catch(() => undefined);
  }

  function openRegistryLifecycle(record: RepositoryWorkspaceRecord, action: "retire" | "restore") {
    const posture = action === "retire" ? "active" : "retired";
    const registration = record.workspaceRegistration;
    if (!registration || registration.posture !== posture || registerPage.retained || registerPage.error) return;
    setLifecycleRepositoryId(null);
    setInspectedRepositoryId(null);
    onOpenWorkspaceLifecycle?.(registration.id, action);
  }

  const catalogRegistration = admissionRepository?.workspaceRegistration;
  const catalogUnavailableReason = !onOpenDeliveryCatalog || !catalogRegistration || catalogRegistration.posture !== "active" || registerPage.retained || registerPage.error
    ? "Refresh Repositories and confirm this repository is active in Workspace Registry before opening Delivery Catalog."
    : null;

  function openRepositoryGateResolution(record: RepositoryWorkspaceRecord) {
    const proposalId = record.proposalGate?.proposalId;
    if (!proposalId) return;
    setInspectedRepositoryId(null);
    setView("requests");
    setCanonicalGateSubject(proposalId);
    setCanonicalGateOpen(true);
  }

  function openRepositoryHistory(record: RepositoryWorkspaceRecord, focus?: "github") {
    setHistoryFocus(focus);
    setAdmissionRepositoryId(null);
    setInspectedRepositoryId(null);
    setLifecycleRepositoryId(null);
    setHistoryRepositoryId(record.id);
    if (consoleRuntime.projection?.mode === "live") void providerObservations.refresh(record);
    if (record.providerIdentity) {
      void lifecycleRuntime
        .refresh({
          provider: record.providerIdentity.provider,
          providerRepositoryId: record.providerIdentity.repositoryId,
          repositoryId: record.id,
        })
        .catch(() => undefined);
    }
  }

  async function executeRepositoryLifecycle(
    intent: RepositoryLifecycleCommandIntent,
  ) {
    const result = await lifecycleRuntime.execute(intent);
    if (result.status === "succeeded" && lifecycleRepository?.id === intent.repositoryId) void providerObservations.refresh(lifecycleRepository);
  }

  async function readOriginalLifecycle(intent: RepositoryLifecycleCommandIntent) {
    const result = await lifecycleRuntime.read(intent);
    if (result.status === "succeeded" && lifecycleRepository?.id === intent.repositoryId) void providerObservations.refresh(lifecycleRepository);
    return result;
  }

  return {
    navigation: { view, setView },
    repositoryRequests,
    canonicalGate: {
      available: consoleRuntime.projection?.mode === "live",
      open: canonicalGateOpen,
      openDialog: (subjectRef?: string) => { setCanonicalGateSubject(subjectRef); setCanonicalGateOpen(true); },
      close: () => setCanonicalGateOpen(false),
      subjectRef: canonicalGateSubject,
    },
    verification: {
      open: verificationOpen,
      show: () => setVerificationOpen(true),
      close: () => setVerificationOpen(false),
      ownerRepo: selectedRepository?.custody?.workspaceOwnerRef.replace(/^repo:/, "") ?? "",
      custodyRequestId: selectedRepository?.custody?.verifiedRequestId ?? "",
      available: Boolean(sourceStatus === "current" && selectedRepository?.admissionState === "admitted" && registrationVerified(selectedRepository) &&
        selectedRepository.custody?.verifiedRequestId && selectedRepository.workspaceRegistration?.posture === "active" &&
        selectedRepository.workspaceRegistration.id === selectedRepository.custody.workspaceOwnerRef),
    },
    intake: {
      canPrepare: selectedRegistration.available,
      required: selectedRegistration.required,
      unavailableReason: selectedRegistration.unavailableReason,
      open: () => { if (selectedRepository) openWorkspaceRegistration(selectedRepository); },
    },
    proposalGate: {
      custodyCurrent: sourceStatus === "current" && custodyRuntime.history.status === "current",
      findByProvider: custodyRuntime.findByProvider,
      historyPage: custodyRuntime.history,
      attachmentAvailable: consoleRuntimeCapabilityExecutable(consoleRuntime,"repository-custody","mutation"),
      attach: custodyRuntime.link,
      readAttachment: custodyRuntime.read,
      openOnboarding: onOpenWorkspaceRegistration,
      custodyResults: [...new Map([...custodyRuntime.retainedResults,
        ...Object.values(custodyRuntime.resultsByRepositoryId),
        ...Object.values(custodyRuntime.provisioningResultsByRequestId),
      ].map(result => [result.request.request_id,result])).values()],
    },
    standaloneLink: {
      continueOnboarding: onOpenWorkspaceRegistration ? (result: RepositoryCustodyWorkflowResult) => { const id = result.provider_readback?.repository_identity.provider_repository_id; if (result.status === "succeeded" && id) onOpenWorkspaceRegistration(id); } : undefined,
      open: standaloneLinkOpen,
      enabled: canPrepareRepositoryLink || primaryRecordIsolation.fixtureAllowed,
      preview: primaryRecordIsolation.fixtureAllowed,
      previewLookup: primaryRecordIsolation.fixtureAllowed ? repositoryLinkPreviewFixture : undefined,
      executionAvailable: canLinkRepository,
      show: () => setStandaloneLinkOpen(true),
      close: () => setStandaloneLinkOpen(false),
      results: allCustodyResults,
      findByProvider: custodyRuntime.findByProvider,
      link: custodyRuntime.link,
      readResult: custodyRuntime.read,
      openRepository: (result: RepositoryCustodyWorkflowResult) => {
        const id = repositoryProvisionedRecordId(result);
        if (!id) return;
        if (result.provider_readback) setSearch(`${result.provider_readback.canonical_owner}/${result.provider_readback.canonical_name}`);
        setStatusFilter("all");
        setAccountFilter("all");
        setSelectedRepositoryId(id);
        setView("repositories");
        setStandaloneLinkOpen(false);
        void registerPage.refresh();
      },
    },
    admission: {
      registration: admissionRegistration,
      catalogUnavailableReason,
      onOpenRegistration: openWorkspaceRegistration,
      close: () => setAdmissionRepositoryId(null),
      onOpenDeliveryCatalog: (record: RepositoryWorkspaceRecord) => {
        if (catalogUnavailableReason || !record.workspaceRegistration) return;
        setAdmissionRepositoryId(null);
        onOpenDeliveryCatalog?.(record.workspaceRegistration.id);
      },
      onOpenHistory: openRepositoryHistory,
      onOpenLifecycle: openRepositoryLifecycle,
      repository: admissionRepository,
    },
    details: {
      close: () => setInspectedRepositoryId(null),
      onOpenHistory: openRepositoryHistory,
      onOpenLifecycle: openRepositoryLifecycle,
      onResolveProposalGate: openRepositoryGateResolution,
      repository: inspectedRepository,
    },
    filters: {
      account: accountFilter,
      onAccountChange: setAccountFilter,
      accountOptions: [{label: "All accounts", value: "all"}, ...[...new Set([...(connections.value?.connections.map(item=>item.account.toLowerCase())??[]),...records.flatMap(record => record.providerIdentity ? [record.providerIdentity.owner.toLowerCase()] : []),
        ...(accountFilter === "all" ? [] : [accountFilter])])].sort().map(account => ({label: account, value: account}))],
      onSearchChange: setSearch,
      onStatusChange: (value:string)=>setStatusFilter(value as RepositoryStatusFilter),
      search,
      status: statusFilter,
      statusOptions: [{label:"All statuses",value:"all"},{label:"Registered",value:"admitted"},{label:"Onboarding",value:"ready"},{label:"Needs attention",value:"blocked"},{label:"Retired",value:"retired"}],
    },
    history: {
      initialFocus: historyFocus,
      providerRead: historyRepository ? providerObservations.snapshots[historyRepository.id] : undefined,
      refreshing: historyReloading || Boolean(historyRepository && lifecycleRuntime.refreshingRepositoryIds.has(historyRepository.id)),
      retryProvider: () => { if (historyRepository && consoleRuntime.projection?.mode === "live") void providerObservations.refresh(historyRepository); },
      retry: async () => {
        if (!historyRepository) return;
        const pending: Promise<unknown>[] = [];
        setHistoryReloading(true);
        if (custodyRuntime.history.status === "offline" && custodyRuntime.history.retryable) pending.push(custodyRuntime.history.refresh());
        if (historyRepository.providerIdentity && lifecycleRuntime.errorsByRepositoryId[historyRepository.id]?.retryable) {
          pending.push(lifecycleRuntime.refresh({
            repositoryId: historyRepository.id,
            provider: historyRepository.providerIdentity.provider,
            providerRepositoryId: historyRepository.providerIdentity.repositoryId,
          }));
        }
        try { await Promise.allSettled(pending); } finally { setHistoryReloading(false); }
      },
      custodyResults: repositoryCustodyHistoryForRecord(historyRepository, allCustodyResults),
      page: custodyRuntime.history,
      custodySourceStatus: custodyRuntime.history.status,
      custodyRetryable: custodyRuntime.history.retryable,
      liveMode: consoleRuntime.projection?.mode === "live",
      lifecycleSnapshot: historyRepository ? lifecycleRuntime.snapshotsByRepositoryId[historyRepository.id] : undefined,
      lifecycleError: historyRepository ? lifecycleRuntime.errorsByRepositoryId[historyRepository.id]?.message : undefined,
      lifecycleFailure: historyRepository ? lifecycleRuntime.errorsByRepositoryId[historyRepository.id] : undefined,
      lifecycleAudit: historyRepository
        ? lifecycleRuntime.snapshotsByRepositoryId[historyRepository.id]?.audit ??
          lifecycleRuntime.resultsByRepositoryId[historyRepository.id]?.audit ??
          null
        : null,
      close: () => setHistoryRepositoryId(null),
      receipts: historyRepository
        ? (repositoryRuntimeProjection.receiptsByRecord[historyRepository.id] ??
          [])
        : [],
      repository: historyRepository,
    },
    creationHistory: {
      open: creationHistoryOpen,
      live: consoleRuntime.projection?.mode === "live",
      revision: creationHistoryRevision,
      close: () => setCreationHistoryOpen(false),
      selectedId: requestDialogOpen ? requestId : undefined,
      select: inspectCreation,
      recover: creationUnconfirmed ? () => setRequestDialogOpen(true) : undefined,
    },
    overview: {
      onOpenCreationHistory: () => setCreationHistoryOpen(true),
      canOpenRepositoryRequest,
      creationUnavailableReason: !canOpenRepositoryRequest && consoleRuntime.status !== "loading"
        ? "Creation is unavailable. Check your GitHub connection." : null,
      linkUnavailableReason: canPrepareRepositoryLink || previewRepositoryRequest ||
        consoleRuntime.status === "loading" || sourceStatus === "loading" ? null
        : view === "repositories" && registerPage.accessDenied
          ? "Linking is unavailable until repository access is restored."
          : sourceStatus !== "current"
            ? "Linking is unavailable until the repository list reloads."
            : "This connection does not allow linking repositories.",
      preview: previewRepositoryRequest,
      dataDiagnostic: view === "requests" ? custodyRuntime.sourceError : registerPage.error ??
        (registerPage.conflict ? "The repository list changed while totals were loading. Refresh to check again." :
          sourceStatus === "current" && !currentOwnersAvailable ? "Some registrations could not be verified." : null),
      creationDiagnostic: consoleRuntime.projection?.capabilities.find(({ id }) => id === "repository-provisioning")?.mutation.reasonCode ?? consoleRuntime.error,
      retryData: async () => {
        if (view === "requests") await custodyRuntime.refresh();
        else await registerPage.refresh();
      },
      summaryConflict: registerPage.conflict,
      summaryLoading: !primaryRecordIsolation.fixtureAllowed && summaryCounts === undefined && consoleRuntime.projection?.mode === "live",
      onOpenRepositoryRequestDraft: openRepositoryRequestDraft,
      requestSubmittedAt,
      summary,
      workspaceStatus,
    },
    records: {
      all: records,
      filtered: filteredRecords,
    },
    sourceAvailability: {
      loading: consoleRuntime.status === "loading" || !primaryRecordIsolation.fixtureAllowed && registerPage.loading,
      error: primaryRecordIsolation.fixtureAllowed ? null : registerPage.error ??
        (consoleRuntime.projection?.mode !== "live" ? consoleRuntime.error : null),
      retained: !primaryRecordIsolation.fixtureAllowed && registerPage.retained,
      retry: async () => {
        if (registerPage.error) registerPage.retry();
        else await registerPage.refresh();
      },
      retryable: true,
      reasonCode: primaryRecordIsolation.reasonCode,
      unavailable: !primaryRecordIsolation.fixtureAllowed && records.length === 0,
    },
    register: {
      live: !primaryRecordIsolation.fixtureAllowed,
      queryPage: registerPage,
      inspect: inspectRepository,
      select: (record: RepositoryWorkspaceRecord) =>
        setSelectedRepositoryId(record.id),
    },
    request: {
      continueOnboarding: onOpenWorkspaceRegistration && activeRequestResult?.status === "succeeded" && activeRequestResult.provider_readback ? () => onOpenWorkspaceRegistration(activeRequestResult.provider_readback!.repository_identity.provider_repository_id) : undefined,
      canReview: requestCanReview,
      canSubmit: requestDraftCanSubmit,
      outcomeUnconfirmed: creationUnconfirmed,
      checkCreationStatus,
      proposalId: requestProposalId,
      proposalTitle: repositoryRequests.requests.find(request => request.proposalId === requestProposalId)?.title,
      openForProposal: openRepositoryRequestForProposal,
      creationAvailable: canProvisionRepository && sourceStatus === "current" && custodyRuntime.history.status === "current" && !custodyRuntime.history.restartRequired && custodyRuntime.history.cursor === null,
      close: requestRepositoryDraftClose,
      closeGuardOpen: requestCloseGuardOpen,
      guardTitle: requestSwitchTo !== null ? "Switch repository request?" : "Close repository draft?",
      guardDescription: "Your unsaved changes to this request will be lost.",
      discard: () => {
        if (requestSwitchTo !== null) {
          const next = requestSwitchTo;
          setRequestSwitchTo(null);
          setRequestCloseGuardOpen(false);
          applyRetainedProvisioningRequest(next);
        } else closeRepositoryRequestDraft({ discard: true });
      },
      draft: requestDraft,
      historyPage: requestProposalId && requestResult?.status !== "succeeded" ? custodyRuntime.history : undefined,
      preview: previewRepositoryRequest,
      connections: requestConnections,
      connectionsLoading: connections.loading,
      connectionsError: connections.error,
      onRetryConnections: connections.retryable ? connections.retry : undefined,
      error: requestError,
      keepEditing: () => { setRequestCloseGuardOpen(false); setRequestSwitchTo(null); },
      onSubmit: submitRepositoryRequestDraft,
      onUpdateDraft: updateRepositoryRequestDraft,
      open: requestDialogOpen,
      pending: requestPending,
      result: requestResult,
      correction: Boolean(correctionSource),
      resume: resumeApprovedRequest,
      startNew: canReplaceProposalRequest ? () => applyRetainedProvisioningRequest("new") : undefined,
    },
    lifecycle: {
      executionAvailable: consoleRuntimeCapabilityExecutable(consoleRuntime, "repository-lifecycle", "mutation") &&
        Boolean(lifecycleRepository?.providerIdentity && connections.value?.connections.some(connection =>
          connection.account.toLowerCase() === lifecycleRepository.providerIdentity?.owner.toLowerCase() &&
          connection.capabilities.lifecycle && connection.lifecycle_repository_id === lifecycleRepository.providerIdentity.repositoryId)),
      checkingAccess: connections.loading,
      close: () => setLifecycleRepositoryId(null),
      custodyResult: lifecycleRepository
        ? repositoryCustodyHistoryForRecord(lifecycleRepository, allCustodyResults)
          .filter(result => result.status === "succeeded" && result.request.request_id === lifecycleRepository.custody?.verifiedRequestId && result.request.requested_custody.workspace_owner_ref === lifecycleRepository.custody.workspaceOwnerRef).at(-1)
        : undefined,
      error: lifecycleRepository
        ? lifecycleRuntime.errorsByRepositoryId[lifecycleRepository.id]
        : undefined,
      onExecute: executeRepositoryLifecycle,
      onOpenHistory: openRepositoryHistory,
      onOpenRegistryLifecycle: onOpenWorkspaceLifecycle ? openRegistryLifecycle : undefined,
      onReadOriginal: readOriginalLifecycle,
      originalRequest: lifecycleRepository ? lifecycleRuntime.originalRequests[lifecycleRepository.id] : undefined,
      originalChecked: Boolean(lifecycleRepository && lifecycleRuntime.checkedRequests.has(lifecycleRepository.id)),
      providerRead: lifecycleRepository ? providerObservations.snapshots[lifecycleRepository.id] : undefined,
      readingState: Boolean(lifecycleRepository && lifecycleRuntime.refreshingRepositoryIds.has(lifecycleRepository.id)),
      workspaceStateCurrent: !registerPage.retained && !registerPage.error,
      pending:
        lifecycleRuntime.pendingRepositoryId === lifecycleRepository?.id,
      repository: lifecycleRepository,
      result: lifecycleRepository
        ? lifecycleRuntime.resultsByRepositoryId[lifecycleRepository.id]
        : undefined,
      snapshot: lifecycleRepository
        ? lifecycleRuntime.snapshotsByRepositoryId[lifecycleRepository.id]
        : undefined,
    },
    selectedRepository,
    selectedRepositoryAction: {
      open: () => {
        if (selectedRepository) inspectRepository(selectedRepository);
      },
    },
  };
}

export type RepositoryControlController = ReturnType<
  typeof useRepositoryControlController
>;

function createRepositoryProvisionRequestId() {
  return `repository-custody-request:console-${crypto.randomUUID()}`;
}
