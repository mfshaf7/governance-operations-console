"use client";

import { useEffect, useRef, useState } from "react";
import { useRepositoryRequestPage } from "../../live-runtime/use-repository-request-page.ts";
import {
  TerasActionButton, TerasActionRow, TerasContentTray, TerasEmptyState, TerasFieldStack, TerasFilterBar, TerasLoadingState,
  TerasRecordCellText, TerasRecordControlLayout, TerasRecordTable, TerasRegisterPanel, TerasRegisterPagination, registerReadRecovery, useRegisterPage,
  TerasSelectedPanel, TerasStatusPill, TerasWorkReference, type TerasRecordTableColumn,
} from "@/teras";
import type { ProposalRepositoryGateRequest } from "../../../operation-contracts/proposal-repository-live.ts";
import { repositoryRequestState, repositoryRequestStateLabel } from "../../../operation-integrations/proposal-repository-live-projection.ts";
import { RepositoryReference } from "../../../operation-integrations/repository-reference.tsx";
import type { RepositoryControlController } from "./use-repository-control-controller.ts";

export function RepositoryRequestsSurface({ controller, onOpenProposal }: {
  controller: RepositoryControlController;
  onOpenProposal?: (proposalId: string) => void;
}) {
  const runtime = controller.repositoryRequests;
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("attention");
  const [selectedId, setSelectedId] = useState<string | null>(controller.canonicalGate.subjectRef ?? null);
  const [retainedSelection, setRetainedSelection] = useState<ProposalRepositoryGateRequest | null>(null);
  const matches = runtime.requests.filter(request => {
    const state = repositoryRequestState(request);
    return (filter === "all" || (filter === "attention" ? state !== "resolved" : state === filter)) &&
      `${request.title} ${request.proposalId}`.toLowerCase().includes(search.toLowerCase().trim());
  });
  const localPage = useRegisterPage(matches, JSON.stringify([search.trim().toLowerCase(), filter]), 'Repository requests');
  const live = controller.canonicalGate.available;
  const native = useRepositoryRequestPage({query: search.trim(), status: filter}, live);
  useEffect(()=>{
    if (native.accessDenied) setRetainedSelection(null);
  },[native.accessDenied]);
  const lastAcknowledgement = useRef(runtime.acknowledgementRevision);
  useEffect(()=>{
    if (!live || lastAcknowledgement.current === runtime.acknowledgementRevision) return;
    lastAcknowledgement.current = runtime.acknowledgementRevision;
    void native.refresh();
  },[live,runtime.acknowledgementRevision,native.refresh]);
  const page = live ? { ...native, page: native.pageNumber, hasNext: Boolean(native.nextCursor) } : localPage;
  const records = live ? native.records : localPage.rows;
  const selected = live && native.accessDenied ? undefined : records.find(request => request.proposalId === selectedId) ??
    (retainedSelection?.proposalId === selectedId ? { ...retainedSelection, sourceCurrent: false } : records[0]);
  const loading = live ? native.loading : runtime.status === "loading";
  const countUnavailable = runtime.status !== "loading" && runtime.attentionCount === null;
  const uncertain = !loading && !records.length && !search.trim() && filter === "attention" &&
    (countUnavailable || (runtime.attentionCount ?? 0) > 0);
  const pageError = (live ? native.error : runtime.error) ?? (uncertain
    ? "The request source is unavailable or incomplete. Refresh to check for current requests." : null);
  const recovery = registerReadRecovery(records.length, pageError ? {
    label: live ? native.retryLabel : "Retry",
    message: records.length > 0 && (!live || native.retained) ? `Showing the last verified requests. ${pageError}` : pageError,
    onRetry: () => { if (live) native.retry(); if (!live || uncertain || countUnavailable) void runtime.refresh(); },
  } : undefined, { title: "Repository requests", denied: live && native.accessDenied, pending: loading });
  const repositoryReference = selected?.resolution?.resolved_repo_ref ?? selected?.resolvedRepositoryRef;
  const incompleteCoverage = !live && runtime.coverage?.complete === false;
  const totalsUnavailable = !live && runtime.status !== "current";
  const inspect = (request: ProposalRepositoryGateRequest) => {
    setSelectedId(request.proposalId); setRetainedSelection(request); controller.canonicalGate.openDialog(request.proposalId);
  };
  const columns: TerasRecordTableColumn<ProposalRepositoryGateRequest>[] = [
    { key: "index", header: "No.", intent: "index", render: (_, index) => String(page.offset + index + 1).padStart(2, "0") },
    { key: "proposal-id", header: "Proposal ID", intent: "index", render: request =>
      <TerasWorkReference>{request.proposalId.replace(/^idea-(\d+)$/, "#$1")}</TerasWorkReference> },
    { key: "proposal", header: "Request", intent: "primary", render: request =>
      <TerasRecordCellText title={request.title} /> },
    { key: "state", header: "Status", intent: "status", render: request =>
      <TerasStatusPill tone={!request.sourceCurrent ? "muted" : repositoryRequestState(request) === "resolved" ? "ok" : "warn"}>
        {request.sourceCurrent ? repositoryRequestStateLabel(request) : "Read-only"}
      </TerasStatusPill> },
    { key: "action", header: "Action", intent: "action", render: request =>
      <TerasActionButton emphasis="secondary" size="table-compact" onClick={event => {
        event.stopPropagation(); inspect(request);
      }}>Inspect</TerasActionButton> },
  ];
  const empty = loading ? <TerasLoadingState fill label="Loading repository requests…" /> :
    runtime.status === "loading" && !search.trim() && filter === "attention" ? <TerasLoadingState fill label="Checking requests…" /> :
    <TerasEmptyState fill>{totalsUnavailable ? "Couldn’t load repository requests." :
      page.hasNext ? "More results may be available. Select Next to continue searching." :
      incompleteCoverage ? "No matching requests are visible in the proposals checked so far." :
      search.trim() ? "No requests match your search." : filter === "attention" ?
      "No repository requests need attention. Resolved requests remain available in history." :
      "No requests match this status."}</TerasEmptyState>;
  return <TerasRecordControlLayout composition="compact-control" mode="register-selected"
    data-repository-requests-surface="true"
    register={<TerasRegisterPanel footer={recovery.body ? null : <TerasRegisterPagination density="compact" label="Repository requests"
      offset={page.offset} count={records.length} total={live || incompleteCoverage ? undefined : matches.length}
      page={page.page} pending={loading} showProgress={records.length > 0} unavailable={Boolean(pageError)} recovery={recovery.footer}
      hasPrevious={page.hasPrevious} hasNext={page.hasNext} onPrevious={page.previous} onNext={page.next} nextLabel="Next" />}
      title="Repository requests" kicker="Requests" density="compact-control"
      description="Repository requirements raised by Proposals. Review each request before confirming its repository."
      filterBar={<TerasFilterBar search={{ariaLabel: "Search repository requests", maxLength: 128, value: search,
        placeholder: "Search proposal…", onValueChange: setSearch}}
        filters={[{label: "Filter request status", value: filter, onValueChange: setFilter, options: [
          {label: "Needs attention", value: "attention"}, {label: "Needs repository", value: "repository"},
          {label: "Awaiting confirmation", value: "confirmation"}, {label: "Resolved requests", value: "resolved"},
          {label: "All requests", value: "all"},
        ]}]} />}>
      <TerasFieldStack fill="last">
      {!loading && !pageError && countUnavailable ? <TerasContentTray role="status" kicker="Request count unavailable" description="Some requests may still need attention." /> : null}
      {!live && runtime.coverage && !runtime.coverage.complete ? runtime.reading ? <TerasLoadingState inline label="Checking remaining Proposal pages…" /> :
        <TerasContentTray kicker="Some Proposals haven’t been checked" description={runtime.coverage.detail ?? "Some proposals have not been checked. The total needing attention is unavailable."} /> : null}
      {recovery.body ?? (records.length ? <TerasRecordTable ariaLabel="Repository requests" columns={columns} rows={records} fill getRowId={request => request.proposalId}
        selectedRowId={selected?.proposalId ?? null} onSelect={request => {setSelectedId(request.proposalId);setRetainedSelection(request);}} /> : empty)}
      </TerasFieldStack>
    </TerasRegisterPanel>}
    selected={selected ? <TerasSelectedPanel selected variant="compact" kicker="Request context" title={selected.title}
      tone={selected.sourceCurrent && repositoryRequestState(selected) === "resolved" ? "ok" : "warn"}
      description={repositoryRequestState(selected) === "resolved"
        ? "Review the repository recorded for this Proposal."
        : "Confirm the repository for this Proposal before returning to Handoff."}
      status={{label: selected.sourceCurrent ? repositoryRequestStateLabel(selected) : "Read-only"}}
      meta={repositoryReference ? [{ label: "Repository", value: <RepositoryReference reference={repositoryReference} /> }] : undefined}
      action={{kicker: repositoryRequestState(selected) === "resolved" ? "Available actions" : "Next action",
        title: !selected.sourceCurrent ? "Refresh before making changes" : repositoryRequestStateLabel(selected),
        description: !selected.sourceCurrent ? "Showing the last verified request. Refresh before confirming." :
          selected.recovery ? "The repository was saved. Continue the original confirmation with its saved notes." :
          repositoryRequestState(selected) === "resolved" ? "The Proposal’s repository requirement is resolved. Open the recorded decision for details." :
          "Create or attach a repository for this request, then confirm it. To reuse another project’s repository, change the repository choice in the Proposal.",
        node: <TerasActionRow><TerasActionButton onClick={() => inspect(selected)}>
          {repositoryRequestState(selected) === "resolved" ? selected.resolution ? "View confirmation" : "View recorded decision" : "Review request"}</TerasActionButton>
          {onOpenProposal ? <TerasActionButton emphasis="secondary" onClick={() => onOpenProposal(selected.proposalId)}>Open Proposal</TerasActionButton> : null}
        </TerasActionRow>,
      }} /> : loading ? <TerasLoadingState fill placeholderOnly label="Preparing request details…" skeleton="details" /> :
      <TerasEmptyState fill>Select a request to review its repository requirement.</TerasEmptyState>} />;
}
