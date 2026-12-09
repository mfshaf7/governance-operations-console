"use client";
import { useWorkspaceViewState } from "../../../../console-integration/registers/workspace-view-state.ts";

import { repositoryCreationForProposal, repositoryCreationProposalId } from "../../../operation-integrations/proposal-repository-custody.ts";
import { useProposalRepositoryGateRuntime, type ProposalCollectionRead } from "../../../operation-integrations/use-proposal-repository-gate-runtime.ts";
import { useRepositoryRegisterPage } from "../../live-runtime/use-repository-register-page.ts";
import { repositoryRequestState } from "../../../operation-integrations/proposal-repository-live-projection.ts";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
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
  repositoryRuntimeLaneStatusLabel,
  repositorySecurityBindingStatusLabel,
  repositoryStatusFilterOptions,
  type RepositoryStatusFilter,
} from "../shared/repository-display-model.ts";
import {
  repositoryCanOpenRepositoryReview,
  repositoryCanResolveProposalGate,
  repositorySummaryFromRecords,
} from "../shared/repository-control-projection.ts";
import { useWorkspaceContinuityRuntime } from "../../../../workspace-continuity/live-runtime/use-workspace-continuity-runtime.ts";
import { useRepositoryRegistrationStatus } from "../../../../workspace-registry/live-runtime/use-repository-registration-status.ts";
import { useRepositoryProviderObservations } from "../../live-runtime/use-repository-provider-observations.ts";
import { projectRepositoryProviderObservations } from "../../live-runtime/repository-provider-observation.ts";
import { projectRepositoryCurrentInventory } from "../../live-runtime/repository-inventory-live-projection.ts";
import { repositoryCustodyOutcomeUnconfirmed, useRepositoryCustodyLiveRuntime } from "../../live-runtime/use-repository-custody-live-runtime.ts";
import { repositoryIntakeCustody } from "../dialogs/admission/repository-intake-candidate.ts";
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
  const custodyRuntime = useRepositoryCustodyLiveRuntime();
  const registerPage=useRepositoryRegisterPage({query:search.trim().toLowerCase(),status:statusFilter,account:accountFilter},
    consoleRuntime.projection?.mode==="live" && view==="repositories");
  const repositoryRequests = useProposalRepositoryGateRuntime(proposalCollection);
  const continuityRuntime = useWorkspaceContinuityRuntime();
  useEffect(() => {
    if (consoleRuntime.projection?.mode !== "live" && consoleRuntime.projection?.mode !== "invalid") return;
    let pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      try { await continuityRuntime.load(); } catch { /* Owner error clears current inventory. */ }
      finally { pending = false; }
    };
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [consoleRuntime.projection?.mode, continuityRuntime.load]);
  const primaryRecordIsolation = resolveConsolePrimaryRecordIsolation({
    liveAuthorityAvailable: custodyRuntime.sourceStatus === "current",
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
  const canPrepareRepositoryLink = custodyRuntime.sourceStatus === "current" && consoleRuntimeCapabilityExecutable(consoleRuntime, "repository-custody", "source");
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
  const registrationNames = Object.values(custodyRuntime.provisioningResultsByRequestId).map(result => result.request.requested_custody.workspace_owner_ref)
    .concat(Object.values(custodyRuntime.resultsByRepositoryId).map(result => result.request.requested_custody.workspace_owner_ref))
    .filter((value): value is string => typeof value === "string" && value.startsWith("repo:")).map(value => value.slice(5));
  const registrationStatus = useRepositoryRegistrationStatus(registrationNames, !primaryRecordIsolation.fixtureAllowed && consoleRuntime.projection?.mode === "live");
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
      const inventoryRecords = primaryRecordIsolation.fixtureAllowed ? custodyRecords
        : projectRepositoryCurrentInventory(custodyRecords, continuityRuntime.projection, registrationStatus.value);
      return primaryRecordIsolation.fixtureAllowed ? inventoryRecords : projectRepositoryProviderObservations(inventoryRecords, providerObservations.snapshots);
    },
    [
      providerObservations.snapshots,
      custodyRuntime.registerResults,
      recordProjections,
      continuityRuntime.projection,
      registrationStatus.value,
      primaryRecordIsolation.fixtureAllowed,
    ],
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
  const filteredRecords = useMemo(
    () =>
      primaryRecordIsolation.fixtureAllowed ? records.filter((record) => {
        const matchesStatus =
          statusFilter === "all" || record.admissionState === statusFilter;
        const matchesSearch = normalizedSearch
          ? [
              record.admissionState,
              record.boundary,
              record.githubUrl,
              record.id,
              record.lastValidation,
              record.lifecycle,
              record.name,
              record.nextAction,
              record.owner,
              record.purpose,
              record.repoClass,
              record.role,
              record.routeSource,
              record.runtimeLane.decision,
              record.runtimeLane.profileRef,
              repositoryRuntimeLaneStatusLabel(record.runtimeLane.status),
              repositorySecurityBindingStatusLabel(
                record.securityBinding.status,
              ),
            ]
              .join(" ")
              .toLowerCase()
              .includes(normalizedSearch)
          : true;

        return matchesStatus && matchesSearch && (accountFilter === "all" || record.providerIdentity?.owner.toLowerCase() === accountFilter);
      }) : records,
    [normalizedSearch, records, statusFilter, accountFilter,primaryRecordIsolation.fixtureAllowed],
  );
  const selectedRepository = useMemo(
    () =>
      records.find((record) => record.id === selectedRepositoryId) ??
      records[0],
    [records, selectedRepositoryId],
  );
  useEffect(()=>{if(!primaryRecordIsolation.fixtureAllowed&&selectedRepository?.providerIdentity)void custodyRuntime.findByProvider(selectedRepository.providerIdentity.repositoryId).catch(()=>undefined);},[selectedRepository?.providerIdentity?.repositoryId,custodyRuntime.findByProvider,primaryRecordIsolation.fixtureAllowed]);
  const inspectedRepository = useMemo(
    () =>
      inspectedRepositoryId
        ? (records.find((record) => record.id === inspectedRepositoryId) ??
          null)
        : null,
    [inspectedRepositoryId, records],
  );
  const selectedRepositoryCustodyResult = allCustodyResults.find(result => repositoryIntakeCustody(selectedRepository, result));

  const historyRepository = useMemo(
    () =>
      historyRepositoryId
        ? (records.find((record) => record.id === historyRepositoryId) ?? null)
        : null,
    [historyRepositoryId, records],
  );
  useEffect(() => {
    if (consoleRuntime.projection?.mode !== "live") return;
    if (requestDialogOpen) void custodyRuntime.history.load({view: "requests", ...(requestProposalId ? {proposalId: requestProposalId} : {})});
    else if (canonicalGateOpen && canonicalGateSubject) void custodyRuntime.history.load({view: "requests", proposalId: canonicalGateSubject});
    else if (historyRepository?.providerIdentity) void custodyRuntime.history.load({view: "requests", providerRepositoryId: historyRepository.providerIdentity.repositoryId});
  }, [requestDialogOpen, requestProposalId, canonicalGateOpen, canonicalGateSubject, historyRepository?.providerIdentity?.repositoryId, consoleRuntime.projection?.mode, custodyRuntime.history.load]);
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
  const statusOptions = useMemo(
    () => repositoryStatusFilterOptions(records),
    [records],
  );
  const summary = useMemo(
    () => repositorySummaryFromRecords(overviewRecords),
    [overviewRecords],
  );
  const currentOwnersAvailable = custodyRuntime.sourceStatus === "current" && continuityRuntime.mode === "live";
  function workspaceRegistrationFor(record: RepositoryWorkspaceRecord | null | undefined) {
    const native = registrationStatus.value?.mode === "current" ? registrationStatus.value.records.find(row => row.record_id === record?.custody?.workspaceOwnerRef) : undefined;
    const required = !primaryRecordIsolation.fixtureAllowed && record?.admissionState === "ready";
    const custody = allCustodyResults.find((result) => repositoryIntakeCustody(record ?? null, result));
    const unavailableReason = !currentOwnersAvailable
      ? "Workspace registration needs current repository and workspace records. Refresh when the connection is available."
      : !canClassifyRepository
        ? "Workspace registration is unavailable with the current connection or permissions."
        : !custody
          ? "Workspace registration needs a successful custody receipt for this exact repository."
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
              detail: currentOwnersAvailable && !registrationStatus.error
                ? "The repository list and workspace registration status are up to date."
                : "Couldn’t verify all repository or registration records. Check the statuses below.",
              facts: [
                { label: "Repository records", value: custodyRuntime.sourceStatus === "current" ? "Current" : custodyRuntime.sourceStatus === "loading" ? "Loading" : "Unavailable" },
                { label: "Workspace Registry records", value: continuityRuntime.mode === "live" ? "Current" : continuityRuntime.mode === "loading" ? "Loading" : "Unavailable" },
                { label: "Workspace registration", value: registrationStatus.error ? "Unavailable" : registrationStatus.value?.mode === "current" ? "Current" : registrationStatus.value?.mode === "not-configured" ? "Not configured" : "Loading" },
              ],
              id: "source",
              label: "Repository data",
              state: custodyRuntime.sourceStatus === "loading" || continuityRuntime.mode === "loading" ? "syncing"
                : currentOwnersAvailable && !registrationStatus.error ? "current" : "offline",
              tone: currentOwnersAvailable && !registrationStatus.error ? "ok" : "warn",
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
          statusLabel: currentOwnersAvailable ? "Repository data available" : "Repository data unavailable",
          summary:
            "Check which repository and registration records are available.",
          title: "Repository control status",
          tone: currentOwnersAvailable ? "ok" : "danger",
        };
  const activeRequestResult = custodyRuntime.provisioningResultsByRequestId[requestId];
  const correctionSource = repositoryProvisioningCanCorrect(activeRequestResult)
    ? activeRequestResult
    : requestCorrectionOf ? custodyRuntime.provisioningResultsByRequestId[requestCorrectionOf] : undefined;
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
  const requestDraftCanSubmit =
    !previewRepositoryRequest &&
    canProvisionRepository &&
    (!requestProposalId || custodyRuntime.history.status === "current" && custodyRuntime.history.cursor === null && custodyRuntime.history.selection.proposalId === requestProposalId) &&
    Boolean(!connections.loading && !connections.error && connections.value?.connections.some(item => item.account.toLowerCase() === requestDraft.ownerDomain.toLowerCase() && item.capabilities.provisioning &&
      (item.account_type !== "personal" || requestDraft.visibility !== "internal")) || resumeApprovedRequest) &&
    !requestPending && !creationUnconfirmed &&
    (resumeApprovedRequest || repositoryRequestDraftComplete(requestDraft)) &&
    requestResult?.status !== "succeeded" &&
    (!requestResult ||
      requestResult.retryable ||
      requestResult.status === "applying" ||
      repositoryProvisioningCanCorrect(requestResult));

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
    const requirement = repositoryRequests.requests.find(request => request.proposalId === proposalId);
    if (!requirement || repositoryRequestState(requirement) !== "repository") return;
    const retained = Object.values(custodyRuntime.provisioningResultsByRequestId)
      .filter(result => repositoryCreationForProposal(result, proposalId))
      .sort((a, b) => a.request.requested_at.localeCompare(b.request.requested_at)).at(-1);
    if (!retained && (!canProvisionRepository || custodyRuntime.sourceStatus !== "current" || !requirement.sourceCurrent)) return;
    const target = retained?.request.request_id ?? `new-for:${proposalId}`;
    setRequestDialogOpen(true);
    if (requestDraftDirty && requestProposalId !== proposalId) {
      setRequestSwitchTo(target); setRequestCloseGuardOpen(true); return;
    }
    if (retained?.request.request_id !== requestId || requestProposalId !== proposalId) applyRetainedProvisioningRequest(target);
  }

  function openRepositoryRequestDraft() {
    if (!canOpenRepositoryRequest) return;
    if (!requestDraftDirty && !resumeApprovedRequest && !requestPending && !creationUnconfirmed) {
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
    if (correctionSource && !["approvalNote", "templateReviewed"].includes(field)) return;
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

  function selectRetainedProvisioningRequest(retainedId: string) {
    if (requestPending || creationUnconfirmed) return;
    if (requestDraftDirty) {
      setRequestSwitchTo(retainedId);
      setRequestCloseGuardOpen(true);
      return;
    }
    applyRetainedProvisioningRequest(retainedId);
  }

  function applyRetainedProvisioningRequest(retainedId: string, proposalId = requestProposalId) {
    setRequestCorrectionOf(null);
    setRequestSubmittedAt(null);
    if (retainedId === "new" || retainedId.startsWith("new-for:")) {
      setRequestProposalId(retainedId.startsWith("new-for:") ? retainedId.slice(8) : proposalId);
      const destination = requestConnections ? repositoryDefaultDestination(requestConnections) : null;
      setRequestDraft({...emptyRepositoryRequestDraft, ownerDomain: destination?.account ?? ""});
      setRequestId(createRepositoryProvisionRequestId());
      setRequestRequestedAt(new Date().toISOString());
      return;
    }
    const result = custodyRuntime.provisioningResultsByRequestId[retainedId];
    if (!result) return;
    setRequestProposalId(repositoryCreationProposalId(result));
    setRequestId(retainedId);
    setRequestRequestedAt(result.request.requested_at);
    setRequestDraft(repositoryRequestDraftFromResult(result));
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

    if (discard) {
      setRequestProposalId(null);
      setRequestDraft(emptyRepositoryRequestDraft);
      setRequestSubmittedAt(null);
      setRequestId(createRepositoryProvisionRequestId());
      setRequestCorrectionOf(null);
      setRequestRequestedAt(new Date().toISOString());
    }
  }

  async function submitRepositoryRequestDraft() {
    if (!requestDraftCanSubmit) {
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
      ownerRepo: selectedRepositoryCustodyResult?.request.requested_custody.workspace_owner_ref?.replace(/^repo:/, "") ?? "",
      custodyRequestId: selectedRepositoryCustodyResult?.request.request_id ?? "",
      available: Boolean(currentOwnersAvailable && selectedRepository?.admissionState === "admitted" && selectedRepositoryCustodyResult?.status === "succeeded" &&
        (continuityRuntime.projection?.inventory.some(record => record.kind === "repo" && record.posture === "active" &&
          record.record_id === selectedRepositoryCustodyResult.request.requested_custody.workspace_owner_ref) ||
          registrationStatus.value?.mode === "current" && registrationStatus.value.records.some(record => record.phase === "inventory" && record.status === "active" &&
            record.record_id === selectedRepositoryCustodyResult.request.requested_custody.workspace_owner_ref))),
    },
    intake: {
      canPrepare: selectedRegistration.available,
      required: selectedRegistration.required,
      unavailableReason: selectedRegistration.unavailableReason,
      open: () => { if (selectedRepository) openWorkspaceRegistration(selectedRepository); },
    },
    proposalGate: {
      custodyCurrent: custodyRuntime.sourceStatus === "current" && custodyRuntime.history.status === "current",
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
      accountOptions: [{label: "All accounts", value: "all"}, ...[...new Set([...(connections.value?.connections.map(item=>item.account.toLowerCase())??[]),...records.flatMap(record => record.providerIdentity ? [record.providerIdentity.owner.toLowerCase()] : [])])].sort().map(account => ({label: account, value: account}))],
      onSearchChange: setSearch,
      onStatusChange: (value:string)=>setStatusFilter(value as RepositoryStatusFilter),
      search,
      status: statusFilter,
      statusOptions: primaryRecordIsolation.fixtureAllowed ? statusOptions : [{label:"All statuses",value:"all"},{label:"Registered",value:"admitted"},{label:"Ready to register",value:"ready"},{label:"Needs attention",value:"blocked"},{label:"Retired",value:"retired"}],
    },
    history: {
      initialFocus: historyFocus,
      providerRead: historyRepository ? providerObservations.snapshots[historyRepository.id] : undefined,
      refreshing: historyReloading || Boolean(historyRepository && lifecycleRuntime.refreshingRepositoryIds.has(historyRepository.id)) || custodyRuntime.sourceStatus === "loading",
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
      custodySourceError: custodyRuntime.history.error,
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
    overview: {
      canOpenRepositoryRequest,
      creationUnavailableReason: !canOpenRepositoryRequest && consoleRuntime.status !== "loading"
        ? "Check that your GitHub connection allows repository creation." : null,
      linkUnavailableReason: !canPrepareRepositoryLink && !previewRepositoryRequest
        ? custodyRuntime.sourceStatus !== "current" ? "Connect to current repository records before linking an existing repository."
          : "The current connection does not allow linking repositories."
        : null,
      preview: previewRepositoryRequest,
      dataDiagnostic: custodyRuntime.sourceError ?? continuityRuntime.error?.message ?? registrationStatus.error,
      creationDiagnostic: consoleRuntime.projection?.capabilities.find(({ id }) => id === "repository-provisioning")?.mutation.reasonCode ?? consoleRuntime.error,
      retryData: async () => {
        registrationStatus.retry();
        await Promise.allSettled([custodyRuntime.refresh(), continuityRuntime.load()]);
      },
      partial: Boolean(custodyRuntime.catalog.cursor || registrationStatus.error),
      unavailable: !primaryRecordIsolation.fixtureAllowed && (custodyRuntime.sourceStatus !== "current" || continuityRuntime.mode !== "live"),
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
        else await Promise.allSettled([custodyRuntime.refresh(), registerPage.refresh()]);
      },
      retryable: custodyRuntime.sourceRetryable,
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
      canSubmit: requestDraftCanSubmit && (!requestProposalId || resumeApprovedRequest || Boolean(correctionSource) ||
        repositoryRequests.requests.some(request => request.proposalId === requestProposalId && request.sourceCurrent && repositoryRequestState(request) === "repository")),
      outcomeUnconfirmed: creationUnconfirmed,
      checkCreationStatus,
      proposalId: requestProposalId,
      proposalTitle: repositoryRequests.requests.find(request => request.proposalId === requestProposalId)?.title,
      openForProposal: openRepositoryRequestForProposal,
      creationAvailable: canProvisionRepository && custodyRuntime.sourceStatus === "current" && custodyRuntime.history.status === "current" && custodyRuntime.history.cursor === null,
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
      historyPage: custodyRuntime.history,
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
      retainedRequests: custodyRuntime.history.records.filter(result => result.request.action === "provision-new" && (!requestProposalId || repositoryCreationForProposal(result, requestProposalId))),
      selectedRequestId: activeRequestResult ? requestId : requestCorrectionOf ?? "new",
      onSelectRetained: selectRetainedProvisioningRequest,
    },
    lifecycle: {
      executionAvailable: consoleRuntimeCapabilityExecutable(consoleRuntime, "repository-lifecycle", "mutation"),
      close: () => setLifecycleRepositoryId(null),
      custodyResult: lifecycleRepository
        ? repositoryCustodyHistoryForRecord(lifecycleRepository, allCustodyResults)
          .filter(result => result.status === "succeeded" && result.request.requested_custody.workspace_owner_ref === lifecycleRepository.custody?.workspaceOwnerRef).at(-1)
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
