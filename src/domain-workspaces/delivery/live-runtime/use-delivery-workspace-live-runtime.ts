"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DeliveryReadModel } from "../read-model/delivery-read-model.ts";

export type DeliveryOverviewReadFailure = {
  kind: "denied" | "unavailable";
  reference: string | null;
};

export function useDeliveryWorkspaceLiveRuntime(enabled: boolean, required: boolean) {
  const [model, setModel] = useState<DeliveryReadModel | null>(null);
  const [error, setError] = useState<DeliveryOverviewReadFailure | null>(null);
  const active = useRef<AbortController | null>(null);
  const pending = useRef<Promise<void> | null>(null);
  const lastRead = useRef(0);

  const refresh = useCallback(async () => {
    const controller = active.current;
    if (!controller || controller.signal.aborted) return;
    if (pending.current) return pending.current;
    setError(null);
    const operation = (async () => {
      let reference: string | null = null;
      try {
        const response = await fetch("/api/delivery/workspace?view=operating", {
          cache: "no-store",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(80_000)]),
        });
        if (controller.signal.aborted) return;
        reference = response.headers.get("x-console-correlation-id");
        if (response.status === 401 || response.status === 403) {
          setModel(null);
          setError({ kind: "denied", reference });
          return;
        }
        const value = await response.json();
        const next: DeliveryReadModel | undefined = value?.projection;
        const observed = Date.parse(next?.generated_at ?? "");
        if (!response.ok || value.mode !== "live" || next?.schema_version !== 1 ||
            next.source_truth !== "OpenProject-backed OOS" || !Array.isArray(next.packages) ||
            !Array.isArray(next.art_tree?.roots) || !Number.isFinite(observed) ||
            Date.now() - observed > 300_000 || observed - Date.now() > 30_000) {
          throw new Error("The current Delivery workspace could not be verified.");
        }
        if (controller.signal.aborted) return;
        lastRead.current = observed;
        setModel(next);
        setError(null);
      } catch {
        if (controller.signal.aborted) return;
        setModel(current => current ? {
          ...current,
          projection_state: {
            ...current.projection_state,
            status: "stale",
            detail: "Showing the last verified Delivery work. Open a record to check its current details.",
          },
        } : null);
        setError({ kind: "unavailable", reference });
      } finally {
        if (active.current === controller) pending.current = null;
      }
    })();
    pending.current = operation;
    return operation;
  }, []);

  useEffect(() => {
    if (!enabled) {
      setModel(null);
      setError(null);
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    return () => {
      active.current?.abort();
      active.current = null;
      pending.current = null;
      lastRead.current = 0;
    };
  }, [enabled, refresh]);

  useEffect(() => {
    if (!enabled || !required) return;
    if (Date.now() - lastRead.current >= 30_000) void refresh();
    const whenVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    const timer = setInterval(whenVisible, 30_000);
    document.addEventListener("visibilitychange", whenVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", whenVisible);
    };
  }, [enabled, required, refresh]);

  const invalidate = useCallback(() => {
    if (active.current) {
      active.current.abort();
      active.current = new AbortController();
      pending.current = null;
    }
    lastRead.current = 0;
    setModel(current => current ? { ...current, projection_state: { ...current.projection_state,
      status: "stale", detail: "A Delivery change was recorded. Refresh this overview before using its status." } } : null);
  }, []);
  return { error, model, refresh, invalidate };
}
