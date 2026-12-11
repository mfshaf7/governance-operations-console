"use client";

import { useEffect, useState } from "react";
import type { DeliveryPackagePosture, DeliveryReadModel } from "../read-model/index.ts";

export type ExecutionPIItem = {
  id: number;
  type: string;
  status: string;
  target_pi: string | null;
  move: { from_pi: string; to_pi: string | null } | null;
};

export type ExecutionPICard = {
  id: number;
  source_ref: string;
  title: string;
  status: string;
  family: string | null;
  posture: DeliveryPackagePosture;
  progress: { completed: number; retired: number; open: number; moved: number; total: number };
  items: ExecutionPIItem[];
};

type RelatedPI = { pi: string; recorded_item_count: number; assigned_item_count: number };
type PreviousReview = { pi: string; open_items: number };
type SourcePage = { packages: ExecutionPICard[]; total: number; next_after: number | null; related_pis: RelatedPI[]; previous_review: PreviousReview | null };
type OwnerResult<T> = { key: string; data: T | null; error: boolean };
const postures = new Set(["New", "Ready", "In Progress", "Blocked", "Closeout Pending", "Deferred", "Done", "Retired"]);

async function readPI(pi: string, search: { after?: string; epic_id?: string; review_pi?: string }, signal: AbortSignal): Promise<SourcePage> {
  const params = new URLSearchParams({ view: "execution-pi", pi, ...search });
  const response = await fetch(`/api/delivery/workspace?${params}`, {
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(45_000)]),
  });
  const body = await response.json();
  const page = body.projection;
  if (!response.ok || body.mode !== "live" || body.status !== "current" ||
      page?.workflow_id !== "delivery-execution-pi" || page.pi !== pi || page.epic_id !== (search.epic_id ? Number(search.epic_id) : null) ||
      page.after !== Number(search.after ?? "0") || !Array.isArray(page.packages) || !Array.isArray(page.related_pis) ||
      !Number.isSafeInteger(page.total) || page.total < 0 || page.packages.some((row: ExecutionPICard) =>
        !postures.has(row?.posture) || !row.progress || !Array.isArray(row.items))) {
    throw new Error("The PI board could not be verified.");
  }
  return page;
}

async function readExecutionPIBoard(pi: string, previousPI: string | undefined, signal: AbortSignal) {
  const first = await readPI(pi, previousPI ? { review_pi: previousPI } : {}, signal);
  const packages = [...first.packages];
  let next = first.next_after;
  let after = 0;

  // Read bounded owner batches, then show the entire PI as one board.
  while (next !== null && packages.length < first.total) {
    signal.throwIfAborted();
    if (next <= after || next !== packages.at(-1)?.id) {
      throw new Error("The PI board continuation could not be verified.");
    }
    after = next;
    const batch = await readPI(pi, { after: String(after) }, signal);
    if (batch.total !== first.total || batch.packages.length === 0) {
      throw new Error("The PI board changed while loading.");
    }
    packages.push(...batch.packages);
    next = batch.next_after;
  }
  if (next !== null || packages.length !== first.total) {
    throw new Error("The PI board is incomplete.");
  }
  return { packages, total: first.total, previousReview: first.previous_review };
}

export function useExecutionPIBoard(pi: string | null, revision: number, previousPI?: string) {
  const key = JSON.stringify([pi, revision, previousPI]);
  const [result, setResult] = useState<OwnerResult<Awaited<ReturnType<typeof readExecutionPIBoard>>> | null>(null);
  useEffect(() => {
    if (!pi) return;
    const controller = new AbortController();
    void readExecutionPIBoard(pi, previousPI, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ key, data, error: false });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ key, data: null, error: true });
    });
    return () => controller.abort();
  }, [key, pi, previousPI]);

  const visible = result?.key === key ? result : null;
  return {
    data: visible?.data ?? null,
    error: Boolean(visible?.error), loading: Boolean(pi && !visible),
  };
}

export function useExecutionPIInspection(pi: string | null, id: string, enabled: boolean, revision: number) {
  const epic = /^delivery-([1-9][0-9]*)$/u.exec(id)?.[1];
  const key = JSON.stringify([pi, id, revision]);
  const [original, setOriginal] = useState<OwnerResult<DeliveryReadModel> | null>(null);
  const [history, setHistory] = useState<OwnerResult<{ related: RelatedPI[]; card: ExecutionPICard | null }> | null>(null);
  useEffect(() => {
    if (!epic || !enabled) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(45_000)]);
    const query = new URLSearchParams({ view: "register", surface: "execution", id, scope: "all" });
    void fetch(`/api/delivery/workspace?${query}`, { cache: "no-store", signal }).then(async response => {
      const body = await response.json();
      const model: DeliveryReadModel | undefined = body.projection;
      const row = model?.packages?.[0];
      if (!response.ok || body.mode !== "live" || body.status !== "current" || model?.source_truth !== "OpenProject-backed OOS" ||
          model.packages.length !== 1 || row?.delivery_package_id !== id || row.source_ref !== `openproject://work_packages/${epic}`) {
        throw new Error("The original package could not be verified.");
      }
      if (!controller.signal.aborted) setOriginal({ key, data: model, error: false });
    }).catch(() => {
      if (!controller.signal.aborted) setOriginal({ key, data: null, error: true });
    });
    if (pi) void readPI(pi, { epic_id: epic }, signal).then(page => {
      if (!controller.signal.aborted) setHistory({ key, data: { related: page.related_pis, card: page.packages[0] ?? null }, error: false });
    }).catch(() => {
      if (!controller.signal.aborted) setHistory({ key, data: null, error: true });
    });
    return () => controller.abort();
  }, [enabled, epic, id, key, pi]);
  const piHistory = history?.key === key ? history : null;
  return {
    model: original?.key === key ? original.data : null,
    error: original?.key === key && original.error,
    related: piHistory?.data?.related ?? null,
    card: piHistory?.data?.card ?? null,
    relatedError: Boolean(piHistory?.error),
  };
}
