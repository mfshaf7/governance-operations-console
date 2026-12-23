"use client";
import { useCallback, useEffect, useState } from "react";
import { useRegisterPageSize } from "../../../console-integration/registers/use-register-page-size.ts";
import { reviewCount, verifyRequestPage, type RequestPage } from "../../operation-contracts/delivery-request.ts";

export type IntakeView = "pending" | "decided" | "links";

export function useIntakeRequests(enabled: boolean, focused: boolean) {
  const [chosen, choose] = useState<IntakeView>("pending");
  const view = focused ? "links" : chosen;
  const [search, setSearch] = useState("");
  const { pageSize } = useRegisterPageSize("Delivery requests");
  const [page, setPage] = useState(0);
  const [attempt, retry] = useState(0);
  const [snapshot, setSnapshot] = useState<{
    key: string;
    data?: RequestPage;
    error?: string;
    denied?: boolean;
  }>();
  const [selection, select] = useState<string>();
  const refresh = useCallback(() => retry((n) => n + 1), []);
  const selectView = (next: IntakeView) => {
    choose(next);
    setPage(0);
    select(undefined);
    setSearch("");
  };
  const key = new URLSearchParams({
    view,
    q: search.trim(),
    offset: String(page * pageSize),
    limit: String(pageSize),
  }).toString();
  const active = enabled && view !== "links";
  useEffect(() => {
    if (!active) {
      setSnapshot(undefined);
      return;
    }
    const controller = new AbortController();
    let busy = false;
    async function read() {
      if (busy || controller.signal.aborted || document.hidden) return;
      busy = true;
      try {
        const response = await fetch("/api/delivery/intake/requests?" + key, {
          cache: "no-store",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(16000)]),
        });
        if (controller.signal.aborted) return;
        if (!response.ok) {
          setSnapshot({
            key,
            error: "Couldn’t load requests. Retry to check the latest decisions.",
            denied: [401, 403].includes(response.status),
          });
          return;
        }
        const data = verifyRequestPage(await response.json(), new URLSearchParams(key));
        if (controller.signal.aborted) return;
        if (!data.rows.length && data.offset > 0) {
          setPage(0);
          return;
        }
        setSnapshot({ key, data });
      } catch {
        if (!controller.signal.aborted) setSnapshot({ key, error: "We couldn’t verify the latest requests." });
      } finally {
        busy = false;
      }
    }
    const start = setTimeout(read, search ? 200 : 0);
    document.addEventListener("visibilitychange", read);
    const timer = setInterval(read, 30000);
    return () => {
      controller.abort();
      clearTimeout(start);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", read);
    };
  }, [active, attempt, key, search]);
  const current = active && snapshot?.key === key ? snapshot : undefined;
  const data = current?.data;
  const selected = data?.rows.find((row) => row.id === selection) ?? data?.rows[0];
  return {
    view,
    selectView,
    data,
    selected,
    select,
    search,
    refresh,
    changeSearch: (value: string) => {
      setSearch(value.slice(0, 128));
      setPage(0);
      select(undefined);
    },
    loading: active && !current,
    error: current?.error,
    denied: current?.denied,
    again: () => {
      setSnapshot(undefined);
      refresh();
    },
    next: () => setPage(page + 1),
    previous: () => setPage(Math.max(0, page - 1)),
  };
}
export type IntakeRequests = ReturnType<typeof useIntakeRequests>;

// Home needs only the number awaiting a decision or reconciliation.
export function useIntakeReviewCount(enabled: boolean) {
  const [count, show] = useState<number>();
  useEffect(() => {
    show(undefined);
    if (!enabled) return;
    const controller = new AbortController();
    let busy = false;
    async function load() {
      if (document.hidden || busy || controller.signal.aborted) return;
      busy = true;
      try {
        const response = await fetch("/api/delivery/intake/requests?view=counts", {
          cache: "no-store",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
        });
        const n = response.ok ? reviewCount(await response.json()) : undefined;
        if (!controller.signal.aborted) show(n);
      } catch {
        if (!controller.signal.aborted) show(undefined);
      } finally {
        busy = false;
      }
    }
    void load();
    const timer = setInterval(load, 30000);
    document.addEventListener("visibilitychange", load);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [enabled]);
  return enabled ? count : undefined;
}
