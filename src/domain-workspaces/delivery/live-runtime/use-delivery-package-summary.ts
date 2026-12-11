"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type DeliveryPackageStatusSummary = {
  counts: Record<string, number>;
  observedAt: string;
  status: "current" | "stale";
};

const countsByScope = {
  operating: ["blocked", "in-progress", "new", "parked", "ready"],
  retained: ["done", "retired"],
};
const maxStalenessMs = 120_000;

export function useDeliveryPackageSummary(scope: keyof typeof countsByScope, enabled: boolean) {
  const [snapshot, setSnapshot] = useState<DeliveryPackageStatusSummary | null>(null);
  const [status, setStatus] = useState<"loading" | "current" | "unavailable" | "denied">("loading");
  const request = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (!enabled || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await fetch(`/api/delivery/workspace?view=${scope}-summary`, {
        cache: "no-store",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(40_000)]),
      });
      if (controller.signal.aborted) return;
      if (response.status === 401 || response.status === 403) {
        setSnapshot(null);
        setStatus("denied");
        return;
      }
      const { mode, projection } = await response.json();
      const counts = projection?.counts;
      const observed = Date.parse(projection?.observed_at ?? "");
      if (!response.ok || mode !== "live" || projection?.status !== "current" || !Number.isFinite(observed) ||
          observed > Date.now() + 30_000 || Date.now() - observed >= maxStalenessMs ||
          !counts || Object.keys(counts).sort().join(",") !== countsByScope[scope].join(",") ||
          Object.values(counts).some(value => typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)) {
        throw Error("Delivery package counts could not be verified.");
      }
      if (controller.signal.aborted) return;
      setSnapshot({ counts, observedAt: projection.observed_at, status: "current" });
      setStatus("current");
    } catch {
      if (controller.signal.aborted) return;
      setSnapshot(previous => previous && Date.now() - Date.parse(previous.observedAt) < maxStalenessMs
        ? { ...previous, status: "stale" } : null);
      setStatus("unavailable");
    } finally {
      if (request.current === controller) request.current = null;
    }
  }, [enabled, scope]);

  useEffect(() => {
    if (!enabled) return;
    const initial = setTimeout(() => void refresh(), 0);
    const whenVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    const timer = setInterval(whenVisible, scope === "operating" ? 30_000 : 60_000);
    if (scope === "operating") document.addEventListener("visibilitychange", whenVisible);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", whenVisible);
      request.current?.abort();
      request.current = null;
      setSnapshot(null);
      setStatus("loading");
    };
  }, [enabled, refresh, scope]);

  useEffect(() => {
    if (!snapshot) return;
    const remaining = maxStalenessMs - (Date.now() - Date.parse(snapshot.observedAt));
    const timeout = setTimeout(() => {
      setSnapshot(null);
      setStatus("unavailable");
    }, Math.max(0, remaining));
    return () => clearTimeout(timeout);
  }, [snapshot, scope]);

  return { snapshot: enabled ? snapshot : null, status, refresh };
}
