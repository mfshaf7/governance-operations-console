"use client";

import { useMemo, useState } from "react";
import {
  TerasActionButton, TerasActionRow, TerasContentTray, TerasDraftCloseGuardDialog, TerasFieldGrid, TerasFieldStack,
  TerasLoadingState, TerasModalShell, TerasNoteField, TerasRecordMetaText, TerasSelectField,
} from "@/teras";
import type { DeliveryCatalogValue } from "../../../read-model/index.ts";
import { assertDeliveryChangeResult } from "../../../live-runtime/delivery-change-live-contract.ts";
import type { DeliveryChangeOperation, DeliveryChangeResult } from "../../../live-runtime/delivery-change-live-types.ts";
import { DeliveryCommandUnconfirmed, useDeliveryCommandRecovery } from "../../../live-runtime/delivery-command-outcome.ts";
import { applyPIPlanningEpic, readPIPlanningEpic } from "../../../live-runtime/pi-planning-change.ts";
import { datedIterationIndex, calendarDateRange } from "../../../work-model/catalog/planning-calendar.ts";
import { planningWindowForTargetPi, targetPiCatalogId } from "../../../work-model/catalog/catalog-selectors.ts";

export type PICarryoverWork = {
  id: number;
  epicId: number;
  type: string;
  title: string;
  status: string;
  hasOpenChildren: boolean;
};
type Choice = "leave" | "carry_forward" | "return_to_backlog";
type Approved = { epicId: number; request: string };
type Outcome = { id: string; confirmed: boolean; target: string | null };

const leave: Choice = "leave";
const mandatoryPI = new Set(["Task", "Milestone", "PI Objective"]);

function outcomeRows(result: DeliveryChangeResult): Outcome[] {
  const data = result.event.effect.outcomes;
  if (!Array.isArray(data)) return [];
  return data.flatMap(item => item && typeof item.work_item_id === "string" &&
    /^work-item-[1-9]\d*$/u.test(item.work_item_id) && typeof item.confirmed === "boolean" ? [{
      id: item.work_item_id, confirmed: item.confirmed, target: typeof item.target_pi === "string" ? item.target_pi : null,
    }] : []);
}

export function PIPlanningCarryoverDialog({ pi, values, work, onClose, onChanged }: {
  pi: string;
  values: DeliveryCatalogValue[];
  work: PICarryoverWork[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const sourceWindow = planningWindowForTargetPi(values, pi);
  const destinations = useMemo(() => values.filter(value =>
    value.catalog_item_id === targetPiCatalogId && ["active", "admitted"].includes(value.lifecycle_state) &&
    /^PI-\d{4}-\d{2}$/u.test(value.value_key))
    .map(value => ({ ...value, ...planningWindowForTargetPi(values, value.value_key) }))
    .filter(value => value.startDate && value.endDate && sourceWindow.endDate && value.startDate > sourceWindow.endDate)
    .sort((left, right) => left.startDate.localeCompare(right.startDate)), [values, sourceWindow.endDate]);
  const [destination, setDestination] = useState(destinations[0]?.value_key ?? "");
  const [iteration, setIteration] = useState("");
  const [choices, setChoices] = useState<Record<number, Choice>>({});
  const [reason, setReason] = useState("");
  const [review, setReview] = useState<Approved[]>([]);
  const [busy, setBusy] = useState<"reviewing" | "saving" | "checking" | null>(null);
  const [finished, setFinished] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [error, setError] = useState("");
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const reviewScope = `pi-carryover:${pi}`;
  const recovery = useDeliveryCommandRecovery(reviewScope, Boolean(busy), raw => {
    const result = assertDeliveryChangeResult(raw);
    if (result.event.operation_type !== "carry_over_pi") return false;
    setOutcomes(previous => [...previous, ...outcomeRows(result)]);
    setFinished(true);
    if (result.status !== "applied") setError("The original request only confirmed the items shown. Review the plan before changing the rest.");
    void onChanged();
    return result.status === "applied";
  });
  const pending = busy !== null || recovery === "checking";
  const iterations = [...datedIterationIndex(values).entries()].filter(([, scope]) => scope.pi === destination);
  const chosen = work.filter(item => (choices[item.id] ?? leave) !== leave);
  const needsPlacement = chosen.some(item => choices[item.id] === "carry_forward");
  const selectedWindow = iterations.find(([key]) => key === iteration)?.[1].window;
  const ready = chosen.length > 0 && Boolean(reason.trim()) && (!needsPlacement || Boolean(destination && selectedWindow));

  function close() {
    if (pending) return;
    if (!finished && (chosen.length > 0 || reason.trim())) setDiscardOpen(true);
    else onClose();
  }

  async function prepare() {
    if (!ready || pending) return;
    setBusy("reviewing");
    setError("");
    try {
      const group = new Map<number, PICarryoverWork[]>();
      for (const item of chosen) {
        const items = group.get(item.epicId) ?? [];
        items.push(item);
        group.set(item.epicId, items);
      }
      const prepared: Approved[] = [];
      for (const [epicId, items] of group) {
        const source = await readPIPlanningEpic(epicId);
        if (items.length > 50) throw Error(`Review up to 50 items at a time in Epic #${epicId}.`);
        const operation: DeliveryChangeOperation = {
          type: "carry_over_pi",
          payload: {
            from_pi: pi, to_pi: needsPlacement ? destination : null, reason: reason.trim(),
            decisions: items.map(item => ({
              work_item_id: `work-item-${item.id}`,
              ...(choices[item.id] === "carry_forward" && selectedWindow
                ? { action: "carry_forward" as const, iteration, start_date: selectedWindow.start_date, end_date: selectedWindow.end_date }
                : { action: "return_to_backlog" as const }),
            })),
          },
        };
        prepared.push({ epicId, request: JSON.stringify({
          commandId: `delivery-change-command:console-carry_over_pi-${crypto.randomUUID()}`,
          expectedSourceRevision: source.source_revision, acceptedAt: new Date().toISOString(),
          acceptanceNote: "Record the reviewed PI rollover decisions.", operation,
        }) });
      }
      setReview(prepared);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The reviewed work could not be checked.");
    } finally { setBusy(null); }
  }

  async function record() {
    if (!review.length || pending || finished) return;
    setBusy("saving");
    setError("");
    try {
      for (const { epicId, request } of review) {
        const result = await applyPIPlanningEpic(epicId, request, pi, () => setBusy("checking"), reviewScope);
        setOutcomes(previous => [...previous, ...outcomeRows(result)]);
        if (result.status !== "applied") {
          const problem = result.event.effect.error;
          const message = problem && typeof problem === "object" && "message" in problem && typeof problem.message === "string"
            ? problem.message : "Read back the current assignments before changing the remaining work.";
          throw Error(message);
        }
      }
      setFinished(true);
      await onChanged();
    } catch (failure) {
      if (!(failure instanceof DeliveryCommandUnconfirmed)) {
        setFinished(true);
        void onChanged();
      }
      setError(failure instanceof Error ? failure.message : "The carryover result is unavailable.");
    } finally { setBusy(null); }
  }

  return <>
    <TerasModalShell surfaceId="delivery-pi-carryover" kicker="PI Planning" title="Review unfinished work"
      description={`Choose what should happen to work still assigned to ${pi}.`} onClose={close}
      width="large" height="content" bodyLayout="scroll"
      footer={<TerasActionRow spacing="compact">
        <TerasActionButton emphasis="secondary" onClick={close} disabled={pending}>{finished ? "Return to PI Planning" : "Cancel"}</TerasActionButton>
        {!finished && review.length ? <TerasActionButton emphasis="secondary" disabled={pending} onClick={() => setReview([])}>Back to decisions</TerasActionButton> : null}
        {!finished ? <TerasActionButton disabled={pending || !ready} onClick={() => void (review.length ? record() : prepare())}>
          {review.length ? "Record decisions" : "Review decisions"}
        </TerasActionButton> : null}
      </TerasActionRow>}>
      <TerasFieldStack spacing="normal">
        {busy || recovery === "checking" ? <TerasLoadingState inline label={busy === "reviewing" ? "Checking the original work…" : busy === "saving" ? "Recording carryover…" : "Checking the original result…"} /> : null}
        {error ? <TerasContentTray role="alert" title="Carryover needs attention" description={error} /> : null}
        {finished ? <TerasContentTray title="Recorded outcomes" description="Review the confirmed destination of each item.">
          <TerasFieldStack spacing="compact">{outcomes.map(row => <TerasRecordMetaText key={row.id}>
            {row.id.replace("work-item-", "Work item #")} · {row.confirmed ? row.target ?? "Returned to backlog" : "Unconfirmed"}
          </TerasRecordMetaText>)}</TerasFieldStack>
        </TerasContentTray> : review.length ? <TerasContentTray title="Confirm carryover"
          description={`Review ${chosen.length} work items from ${pi}.`}>
          <TerasFieldStack spacing="compact">
            {chosen.map(item => <TerasRecordMetaText key={item.id}>
              {item.type} #{item.id} · {item.title} · {choices[item.id] === "carry_forward" ? iteration : "Return to backlog"}
            </TerasRecordMetaText>)}
            <TerasRecordMetaText>{reason}</TerasRecordMetaText>
          </TerasFieldStack>
        </TerasContentTray> : <>
          <TerasContentTray title="Destination" description="Choose a saved PI and iteration for work you carry forward.">
            <TerasFieldGrid columns={2}>
              <TerasSelectField label="Destination PI" value={destination} disabled={pending} onValueChange={value => {
                setDestination(value);
                setIteration("");
              }} options={destinations.map(period => ({ value: period.value_key, label: `${period.label} · ${calendarDateRange(period.startDate, period.endDate)}` }))} />
              <TerasSelectField label="Destination iteration" value={iteration} disabled={pending || !iterations.length} onValueChange={setIteration}
                options={iterations.map(([key, entry]) => ({ value: key, label: `Iteration ${entry.window.sequence} · ${calendarDateRange(entry.window.start_date, entry.window.end_date)}` }))} />
            </TerasFieldGrid>
          </TerasContentTray>
          {work.map(item => <TerasContentTray key={item.id} kicker={`Epic #${item.epicId}`}
            title={`${item.type} #${item.id} · ${item.title}`} description={item.status.replaceAll("-", " ")}
            actions={<TerasSelectField label="Decision" ariaLabel={`Decision for work item ${item.id}`}
              value={choices[item.id] ?? leave} disabled={pending} onValueChange={value => setChoices(previous => ({ ...previous, [item.id]: value }))}
              options={[
                { value: "leave", label: "Decide later" },
                { value: "carry_forward", label: "Carry forward" },
                ...(!mandatoryPI.has(item.type) && !item.hasOpenChildren ? [{ value: "return_to_backlog" as const, label: "Return to backlog" }] : []),
              ]} />} />)}
          <TerasNoteField label="Reason for the decisions" value={reason} onValueChange={setReason} disabled={pending} maxLength={2000} required />
        </>}
      </TerasFieldStack>
    </TerasModalShell>
    <TerasDraftCloseGuardDialog open={discardOpen} kicker="PI Planning" title="Leave carryover review?"
      description="The carryover decisions in this review have not been recorded."
      leaveLabel="Discard decisions" keepEditingLabel="Keep reviewing" onLeave={onClose} onKeepEditing={() => setDiscardOpen(false)} />
  </>;
}
