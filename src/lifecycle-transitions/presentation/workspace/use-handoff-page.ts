"use client";
import { useState, useEffect } from "react";
import type { LifecycleTransitionRuntimePosture as Posture } from "../../live-runtime/lifecycle-transition-live-types";
import type { LifecycleTransitionProjection } from "../../read-model/lifecycle-transition-projection-types";
import { lifecycleTransitionRoute } from "../../model/lifecycle-transition-routes";
import { projectNativeTransition } from "../../read-model/native-transition-composition";
import {
  buildLifecycleTransitionOverviewItem,
  type LifecycleTransitionOverviewItem as Item,
  type LifecycleTransitionRouteOverview as Route,
} from "../lifecycle-transition-overview-view-model";

function usePage<T>(key: string | null, read: (signal: AbortSignal) => Promise<T>, delay = 0) {
  const [result, set] = useState<{ key: string; value?: T; failed?: boolean }>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!key) {
      set(undefined);
      return;
    }
    const controller = new AbortController();
    const active = controller.signal;
    const timer = setTimeout(() => {
      read(active).then(
        (value) => {
          if (!active.aborted) set({ key, value });
        },
        () => {
          if (!active.aborted) set({ key, failed: true });
        },
      );
    }, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, attempt]);
  const current = result?.key === key ? result : undefined;
  return {
    loading: Boolean(key && !current),
    failed: Boolean(current?.failed),
    value: current?.value,
    retry: () => {
      set(undefined);
      retry((n) => n + 1);
    },
  };
}

export function useHandoffCounts(
  posture: Posture | null,
  transitions: readonly LifecycleTransitionProjection[],
) {
  const pages = posture?.proposalPages;
  const journal = posture?.journalVersion;
  const overlap = transitions.some(
    (item) => item.route.routeId.startsWith("proposal-to-") && item.application.receiptRef,
  );
  const key = pages && overlap ? JSON.stringify([pages.revision, journal]) : null;
  const state = usePage(key, async (signal) => {
    if (!journal) throw Error("Missing journal revision.");
    return (
      await pages!.read({ query: "", home: "", target: "delivery", limit: 1, offset: 0, journal }, signal)
    ).counts;
  });
  return { ...state, value: key ? state.value : pages?.counts };
}

export function useHandoffPage(
  posture: Posture | null,
  route: Route,
  state: string,
  query: string,
  items: readonly Item[],
  offset: number,
  limit: number,
) {
  const pages = posture?.proposalPages;
  const target =
    route.routeId === "proposal-to-delivery"
      ? "delivery"
      : route.routeId === "proposal-to-prototype"
        ? "prototype"
        : null;
  const search = query.trim().toLowerCase();
  const enabled = pages && target && pages.counts[target] && (state === "all" || state === "applied");
  const journal = route.items.length ? posture?.journalVersion : undefined;
  const key = enabled
    ? JSON.stringify([
        pages.revision,
        journal,
        target,
        search,
        offset,
        limit,
        items.map((item) => [item.transitionId, item.updatedAt]),
      ])
    : null;
  const result = usePage(
    key,
    async (signal) => {
      // At most the bounded journal can precede this window. Never fetch all
      // earlier native handoffs to merge an arbitrary page.
      const start = Math.max(0, offset - items.length);
      const merged = [...items];
      let total = 0;
      for (let cursor = start; cursor < offset + limit;) {
        const remote = await pages!.read(
          {
            target: target!,
            home: lifecycleTransitionRoute(route.routeId).target.homeRef,
            query: search,
            offset: cursor,
            limit: Math.min(100, offset + limit - cursor),
            journal,
          },
          signal,
        );
        total = remote.total;
        merged.push(
          ...remote.rows.map((r) => buildLifecycleTransitionOverviewItem(projectNativeTransition(r))),
        );
        cursor += remote.rows.length;
        if (cursor >= total || !remote.rows.length) break;
      }
      merged.sort(
        (a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.transitionId.localeCompare(b.transitionId),
      );
      return { total: total + items.length, items: merged.slice(offset - start, offset - start + limit) };
    },
    search ? 260 : 0,
  );
  return {
    ...result,
    total: key ? (result.value?.total ?? 0) : items.length,
    items: key ? (result.value?.items ?? []) : items.slice(offset, offset + limit),
  };
}
