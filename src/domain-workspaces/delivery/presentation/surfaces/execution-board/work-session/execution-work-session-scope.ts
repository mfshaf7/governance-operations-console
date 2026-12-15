import { useEffect, useState } from "react";
import type { DeliveryWorkSessionProjection } from "../../../../live-runtime/delivery-work-session-live-types.ts";
import { useArchitecturePacketLiveRuntime } from "../../../../live-runtime/use-architecture-packet-live-runtime.ts";

type PlanRead = { status: "checking" | "approved" | "available" | "unavailable"; work: string[] | null };

export function useApprovedWorkGroup(deliveryId: string | null, selected: string | null, revision: string | undefined) {
  const { inspectCurrent } = useArchitecturePacketLiveRuntime();
  const [attempt, setAttempt] = useState(0);
  const [recorded, setRecorded] = useState<{ key: string; result: PlanRead } | null>(null);
  const key = JSON.stringify([deliveryId, selected, revision, attempt]);
  useEffect(() => {
    if (!deliveryId || !selected) return;
    let active = true;
    void inspectCurrent(deliveryId).then(({ result }) => {
      if (!active) return;
      if (result?.workflow_id !== "delivery-art-architecture-packet-current" || result.artifact.delivery_id !== deliveryId) {
        setRecorded({ key, result: { status: "unavailable", work: null } });
        return;
      }
      const artifact = result.artifact;
      const approved = result.contract_posture === "current" && artifact.custody.state === "durable" &&
        artifact.decision.status === "architecture-ready" && artifact.covered_work_item_ids.includes(selected);
      const groups = artifact.architecture.landing_units;
      const matching = approved && Array.isArray(groups) ? groups.flatMap(group => {
        if (group?.source_backed !== true) return [];
        const items = workIds(group.covered_work_item_ids);
        return items?.includes(selected) ? [items] : [];
      }) : [];
      setRecorded({ key, result: {
        status: approved ? "approved" : "available", work: matching.length === 1 ? matching[0] : null,
      } });
    }).catch(error => {
      if (active) setRecorded({ key, result: {
        status: error?.code === "delivery_art_reference_missing" ? "available" : "unavailable", work: null,
      } });
    });
    return () => { active = false; };
  }, [deliveryId, selected, key, inspectCurrent]);
  const result: PlanRead = recorded?.key === key ? recorded.result : {
    status: deliveryId && selected ? "checking" : "available", work: null,
  };
  return { ...result, retry: () => setAttempt(value => value + 1) };
}

export function workIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.length || !value.every(id => typeof id === "string" && /^work-item-[1-9][0-9]*$/.test(id)) ||
      new Set(value).size !== value.length) return null;
  return value;
}

export function workSessionCoverage(projection: DeliveryWorkSessionProjection | null, approved: string[] | null, selected: string[] | undefined) {
  if (!projection) return null;
  const finalized = workIds(projection.closed_review?.covered_work_item_ids);
  const closeout = workIds(projection.closeout?.covered_work_item_ids);
  if (finalized) return { label: projection.cleanup_history
    ? projection.closed_review_unavailable || projection.closed_review_archived_count ? "Available reviews" : "Final reviews"
    : "Final review", work: finalized };
  if (projection.session_id || projection.state === "closed" || projection.cleanup_receipt) {
    const work = closeout ?? workIds(projection.covered_work_item_ids);
    return work ? { label: "Recorded session", work } : null;
  }
  const approvedWork = approved ?? (projection.decision_draft?.architecture.artifact_location &&
    "recorded_artifact_digest" in projection.decision_draft.architecture.artifact_location
    ? workIds(projection.decision_draft.covered_work_item_ids) : null);
  if (approvedWork) return { label: "Approved plan", work: approvedWork };
  const proposed = workIds(selected ?? projection.decision_draft?.covered_work_item_ids);
  return proposed ? { label: "Proposed scope", work: proposed } : null;
}
