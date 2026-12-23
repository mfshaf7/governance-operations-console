import { useRef, useState } from "react";
import {
  TerasActionButton,
  TerasActionRow,
  TerasDialog,
  TerasDialogMetadata,
  TerasNoteField,
  TerasFieldStack,
  TerasReadoutField,
  TerasReadFailure,
} from "@/teras";
import { textLimitHint } from "../../../../../teras/text-limits.ts";
import { formatTimelineTimestamp } from "../../../../../teras/timeline-timestamp.ts";
import {
  requestStatusLabels as statusText,
  verifyIntakeRequest,
  type IntakeAction,
  type IntakeRequest,
} from "../../../../operation-contracts/delivery-request.ts";

export const origin = (row: IntakeRequest) =>
  row.kind === "proposal" ? "Proposal #" + row.source_id.slice(5) : "Prototype Studio · " + row.source_id;
export const requestFacts = (row: IntakeRequest) => [
  { label: "From", value: origin(row) },
  { label: "Repository", value: row.owner ?? "None selected" },
  { label: "Sent by", value: row.sender },
  { label: "Sent", value: formatTimelineTimestamp(row.sent_at) },
  ...(row.reviewer && row.decided_at
    ? [
        { label: row.status === "withdrawn" ? "Withdrawn by" : "Reviewed by", value: row.reviewer },
        { label: "Decision", value: formatTimelineTimestamp(row.decided_at) },
      ]
    : []),
  ...(row.target_ref ? [{ label: "Linked work", value: "Epic #" + row.target_ref.split("/").at(-1) }] : []),
];
export function IntakeDecisionDialog({
  row,
  close,
  refresh,
  accepted,
  openDesign,
}: {
  row: IntakeRequest;
  close: () => void;
  refresh: () => void;
  accepted: () => void;
  openDesign: (id: string) => void;
}) {
  const [choice, choose] = useState<IntakeAction | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<IntakeAction>();
  const [error, setError] = useState("");
  const [result, setResult] = useState<IntakeRequest>();
  const active = useRef(false);
  const item = result ?? row;
  const target = item.target_ref?.split("/").at(-1);
  const pending = !result && row.status === "pending";
  const recover = !result && row.status === "applying" && row.can_resume;
  async function decide(action: IntakeAction) {
    if (active.current) return;
    active.current = true;
    setBusy(action);
    try {
      const response = await fetch("/api/delivery/intake/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: row.id, action, ...(action === "decline" ? { reason: reason.trim() } : {}) }),
        signal: AbortSignal.timeout(80000),
      });
      const body = await response.json();
      if (!response.ok) {
        setError(
          response.status === 409
            ? "The source or decision changed, or a required check failed. Reload Intake before deciding."
            : [401, 403].includes(response.status)
              ? "Check your access. Only the sender can withdraw a handoff."
              : "Check the request in Intake before trying again.",
        );
        return;
      }
      const updated = verifyIntakeRequest(body, row.kind + ":" + row.source_id, row.source_version);
      if (
        updated.id !== row.id ||
        updated.status !== { accept: "accepted", decline: "declined", withdraw: "withdrawn" }[action]
      )
        throw Error();
      setResult(updated);
      refresh();
      if (updated.status === "accepted") accepted();
    } catch {
      setError("The result is uncertain. Reload Intake to check the original request.");
    } finally {
      active.current = false;
      setBusy(undefined);
    }
  }
  return (
    <TerasDialog
      open
      width="standard"
      height="content"
      contentOverflow="auto"
      kicker="Delivery Intake"
      title={
        error
          ? "Check this handoff"
          : result
            ? statusText[item.status]
            : recover
              ? "Finish acceptance"
              : pending
                ? "Review handoff"
                : "Decision details"
      }
      description={
        error
          ? undefined
          : result
            ? target
              ? "Epic #" + target + " is linked to this handoff."
              : "The request is closed. The source is unchanged."
            : recover
              ? "An acceptance was started. Check for an existing Epic before completing the same request."
              : item.status === "applying"
                ? "The original reviewer must finish this acceptance."
                : pending
                  ? "Accept to create or link an Epic for Work Design. Close this review to decide later."
                  : statusText[item.status]
      }
      busy={Boolean(busy)}
      busyLabel={
        busy === "accept"
          ? "Checking the source and linking the Epic…"
          : busy === "withdraw"
            ? "Withdrawing request…"
            : "Recording decision…"
      }
      onClose={busy ? undefined : close}
      closeDisabled={Boolean(busy)}
      actions={
        error ? undefined : (
          <TerasActionRow>
            <TerasActionButton
              disabled={!!busy}
              emphasis="secondary"
              onClick={choice && !result ? () => choose(null) : close}
            >
              {choice && !result ? "Back" : "Close"}
            </TerasActionButton>
            {target ? (
              <TerasActionButton
                onClick={() => {
                  close();
                  openDesign("delivery-" + target);
                }}
              >
                Open Work Design
              </TerasActionButton>
            ) : null}
            {pending && !choice && row.can_withdraw ? (
              <TerasActionButton disabled={!!busy} emphasis="secondary" onClick={() => choose("withdraw")}>
                Withdraw
              </TerasActionButton>
            ) : null}
            {pending && !choice ? (
              <TerasActionButton disabled={!!busy} emphasis="secondary" onClick={() => choose("decline")}>
                Decline
              </TerasActionButton>
            ) : null}
            {pending && choice ? (
              <TerasActionButton
                disabled={!!busy || (choice === "decline" && !reason.trim())}
                tone="danger"
                onClick={() => void decide(choice)}
              >
                {choice === "decline" ? "Confirm decline" : "Confirm withdrawal"}
              </TerasActionButton>
            ) : null}
            {recover || (pending && !choice) ? (
              <TerasActionButton disabled={!!busy} onClick={() => void decide("accept")}>
                {recover ? "Resume acceptance" : "Accept for Work Design"}
              </TerasActionButton>
            ) : null}
          </TerasActionRow>
        )
      }
    >
      {error ? (
        <TerasReadFailure
          label="Decision unconfirmed"
          detail={error}
          action={
            <TerasActionButton
              onClick={() => {
                refresh();
                close();
              }}
            >
              Reload Intake
            </TerasActionButton>
          }
        />
      ) : (
        <TerasFieldStack>
          <TerasReadoutField label="Handoff" value={item.title} />
          {!result && item.summary ? <TerasReadoutField label="Handoff details" value={item.summary} /> : null}
          <TerasDialogMetadata ariaLabel="Handoff details" items={requestFacts(item)} />
          {item.reason ? <TerasReadoutField label="Reason for declining" value={item.reason} /> : null}
          {!result && choice === "decline" ? (
            <TerasNoteField
              label="Why are you declining?"
              maxLength={500}
              disabled={!!busy}
              helper={<span role="status">{textLimitHint(reason, 500, "utf16")}</span>}
              minimumHeight="short"
              value={reason}
              onValueChange={setReason}
            />
          ) : null}
          {!result && choice === "withdraw" ? (
            <TerasReadoutField
              label="Withdraw this request?"
              value="The original work stays in its workspace. You can send a new request later."
            />
          ) : null}
        </TerasFieldStack>
      )}
    </TerasDialog>
  );
}
