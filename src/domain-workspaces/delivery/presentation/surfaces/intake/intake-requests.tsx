import { useEffect, useState } from "react";
import {
  TerasActionButton,
  TerasDialogMetadata,
  TerasEmptyState,
  TerasFilterBar,
  TerasLoadingState,
  TerasRecordCellText,
  TerasRecordControlLayout,
  TerasRecordTable,
  TerasRegisterPagination,
  TerasRegisterPanel,
  TerasSegmentedControl,
  TerasSelectedPanel,
  TerasStatusPill,
  registerReadRecovery,
  type TerasRecordTableColumn,
  type TerasSurfaceStatusItem,
} from "@/teras";
import { requestStatusLabels as statusText, type IntakeRequest } from "../../../../operation-contracts/delivery-request.ts";
import type { IntakeRequests } from "../../../live-runtime/use-intake-requests.ts";
import { formatTimelineTimestamp } from "../../../../../teras/timeline-timestamp.ts";
import { IntakeDecisionDialog, origin, requestFacts } from "./intake-decision-dialog.tsx";

const tone = (row: IntakeRequest) =>
  row.status === "accepted" ? "ok" : row.status === "declined" || row.status === "withdrawn" ? "muted" : "warn";
export function intakeRequestStatus(r: IntakeRequests): TerasSurfaceStatusItem {
  const stateLabel = r.error ? (r.denied ? "Access denied" : "Unavailable") : r.loading ? "Checking" : "Current";
  return {
    id: "intake-requests",
    label: "Intake",
    signalLabel: "Intake",
    stateLabel,
    tone: r.error ? "danger" : r.loading ? "muted" : "ok",
    detailTitle: "Delivery requests",
    detail:
      r.error ??
      "Only accepted handoffs can create or link an Epic. Older links are available under Linked Epics.",
    facts: [
      { label: "Status", value: stateLabel },
      { label: "Scope", value: "Requests sent for Delivery review" },
    ],
    technicalFacts: [],
  };
}
export function intakeRequestCounts(r: IntakeRequests) {
  const counts = r.data?.counts;
  return [
    {
      id: "pending",
      label: "Awaiting review",
      value: counts ? String(counts.pending ?? 0) : "—",
      tone: counts?.pending ? "warn" : "muted",
    },
    {
      id: "applying",
      label: "To confirm",
      value: counts ? String(counts.applying ?? 0) : "—",
      tone: counts?.applying ? "warn" : "muted",
    },
    {
      id: "decided",
      label: "Decisions",
      value: counts ? String((counts.accepted ?? 0) + (counts.declined ?? 0) + (counts.withdrawn ?? 0)) : "—",
      tone: "info",
    },
  ] as const;
}
export function IntakeTabs({ requests: r }: { requests: IntakeRequests }) {
  return (
    <TerasSegmentedControl
      size="compact"
      ariaLabel="Intake view"
      value={r.view}
      options={[
        { label: "For review", value: "pending" },
        { label: "Decisions", value: "decided" },
        { label: "Linked Epics", value: "links" },
      ]}
      onValueChange={r.selectView}
    />
  );
}
export function IntakeRequestsPanel({
  requests: r,
  accepted,
  openDesign,
}: {
  requests: IntakeRequests;
  accepted: () => void;
  openDesign: (id: string) => void;
}) {
  const [dialog, inspect] = useState<IntakeRequest>();
  useEffect(() => {
    if (r.denied) inspect(undefined);
  }, [r.denied]);
  const closed = r.view === "decided";
  const rows = r.data?.rows ?? [],
    row = r.selected;
  const open = (item: IntakeRequest) => {
    r.select(item.id);
    inspect(item);
  };
  const action = (item: IntakeRequest) => (
    <TerasActionButton
      emphasis="secondary"
      onClick={(event) => {
        event.stopPropagation();
        open(item);
      }}
    >
      {closed ? "Inspect" : item.status === "applying" ? "Check" : "Review"}
    </TerasActionButton>
  );
  const columns: TerasRecordTableColumn<IntakeRequest>[] = [
    {
      header: "No.",
      intent: "index",
      key: "index",
      render: (_, i) => String((r.data?.offset ?? 0) + i + 1).padStart(2, "0"),
    },
    {
      header: "Handoff",
      intent: "primary",
      key: "source",
      render: (item) => <TerasRecordCellText title={item.title} description={origin(item)} />,
    },
    {
      header: closed ? "Decided" : "Sent",
      key: "date",
      render: (item) => formatTimelineTimestamp(closed ? (item.decided_at ?? item.sent_at) : item.sent_at),
    },
    {
      header: "Status",
      intent: "status",
      key: "status",
      align: "center",
      render: (item) => (
        <TerasStatusPill wrap="nowrap" tone={tone(item)}>
          {statusText[item.status]}
        </TerasStatusPill>
      ),
    },
    { header: "Action", intent: "action", key: "action", align: "center", render: action },
  ];
  const recovery = registerReadRecovery(
    rows.length,
    r.error ? { message: r.error, label: "Retry", onRetry: r.again } : undefined,
    { title: "Delivery requests unavailable", denied: r.denied, pending: r.loading },
  );
  return (
    <>
      <TerasRecordControlLayout
        composition="fullscreen-register"
        data-delivery-surface-register="intake"
        mode="register-selected"
        register={
          <TerasRegisterPanel
            kicker="Intake"
            title={closed ? "Decision history" : "Incoming handoffs"}
            description={
              closed
                ? "Review who accepted, declined or withdrew a request."
                : "Review new work from Proposals and Prototype Studio before it enters Work Design."
            }
            actions={<IntakeTabs requests={r} />}
            filterBar={
              <TerasFilterBar
                search={{
                  ariaLabel: "Search Delivery requests",
                  value: r.search,
                  onValueChange: r.changeSearch,
                  placeholder: "Search title, source or repository",
                  maxLength: 128,
                }}
              />
            }
            footer={
              r.data && rows.length ? (
                <TerasRegisterPagination
                  density="compact"
                  label="Delivery requests"
                  offset={r.data.offset}
                  count={rows.length}
                  page={1 + r.data.offset / r.data.limit}
                  total={r.data.total}
                  hasPrevious={r.data.offset > 0}
                  hasNext={r.data.offset + rows.length < r.data.total}
                  onNext={r.next}
                  onPrevious={r.previous}
                  nextLabel="Next"
                />
              ) : undefined
            }
          >
            {r.loading ? (
              <TerasLoadingState fill label="Loading requests…" />
            ) : (
              (recovery.body ??
              (rows.length ? (
                <TerasRecordTable
                  profile="register"
                  ariaLabel="Delivery requests"
                  fill
                  rows={rows}
                  columns={columns}
                  getRowId={(item) => item.id}
                  selectedRowId={row?.id ?? null}
                  onSelect={(item) => r.select(item.id)}
                />
              ) : (
                <TerasEmptyState fill>
                  {r.search
                    ? "No requests match this search."
                    : closed
                      ? "No decisions yet."
                      : "No handoffs are waiting for review."}
                </TerasEmptyState>
              )))
            )}
          </TerasRegisterPanel>
        }
        selected={
          r.loading ? (
            <TerasLoadingState fill label="Preparing handoff details…" skeleton="details" />
          ) : !row ? (
            <TerasEmptyState fill>
              {r.error
                ? "Details will appear when the register is available."
                : "Select a handoff to see its details."}
            </TerasEmptyState>
          ) : (
            <TerasSelectedPanel
              selected
              variant="rich"
              kicker="Selected handoff"
              title={row.title}
              tone={tone(row)}
              description={
                row.summary.length > 240 ? row.summary.slice(0, 236).trimEnd() + "…" : row.summary || origin(row)
              }
              status={{ label: statusText[row.status], tone: tone(row) }}
              action={{
                kicker: closed ? "History" : "Review",
                title: closed
                  ? "Recorded decision"
                  : row.status === "applying"
                    ? "Check acceptance"
                    : "Review this handoff",
                description: closed
                  ? (row.reason ?? "Inspect the decision and its source.")
                  : row.status === "applying"
                    ? row.can_resume
                      ? "Check the Epic before continuing the original handoff."
                      : "Only the original reviewer can resume this acceptance."
                    : "Accept for Work Design, decline with a reason or leave it here to decide later.",
                node: action(row),
              }}
            >
              <TerasDialogMetadata ariaLabel="Selected request" items={requestFacts(row)} />
            </TerasSelectedPanel>
          )
        }
      />
      {dialog && !r.denied ? (
        <IntakeDecisionDialog
          key={dialog.id}
          row={dialog}
          close={() => inspect(undefined)}
          refresh={r.again}
          accepted={accepted}
          openDesign={openDesign}
        />
      ) : null}
    </>
  );
}
