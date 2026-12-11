"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DeliveryReadModel } from "../read-model/delivery-read-model.ts";
import { assertDeliveryIntakeSnapshot } from "./delivery-history-live-contract.ts";
import { projectDeliveryIntakeHistory } from "./delivery-history-projection.ts";

export function useDeliveryIntakeActivity(model: DeliveryReadModel, enabled = true) {
  const live = enabled && model.source_truth === "OpenProject-backed OOS";
  const [snapshot, setSnapshot] = useState<ReturnType<typeof assertDeliveryIntakeSnapshot> | null>(null);
  const [error, setError] = useState(false);
  const request = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (!live || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setError(false);
    try {
      const response = await fetch("/api/delivery/intake?page=1&scope=operating", {
        cache: "no-store",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(80_000)]),
      });
      if (!response.ok) throw Error("Intake activity could not be confirmed.");
      const body = await response.json();
      const projection = assertDeliveryIntakeSnapshot(body.projection);
      if (body.mode !== "live" || projection.page?.number !== 1 || !projection.inspected_target_refs) {
        throw Error("Intake returned a different activity view.");
      }
      if (!controller.signal.aborted) setSnapshot(projection);
    } catch {
      if (!controller.signal.aborted) {
        setSnapshot(null);
        setError(true);
      }
    } finally {
      if (request.current === controller) request.current = null;
    }
  }, [live]);

  useEffect(() => {
    if (!live) return;
    const initial = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 60_000);
    return () => {
      clearTimeout(initial);
      request.current?.abort();
      request.current = null;
      clearInterval(timer);
      setSnapshot(null);
      setError(false);
    };
  }, [live, refresh]);

  const ids = new Set(model.packages.map(item => item.delivery_package_id));
  const activity = snapshot ? projectDeliveryIntakeHistory(
    model, snapshot.sources.filter(row => ids.has(row.delivery_id)), snapshot.issues,
  ).audit_events : [];
  return {
    events: live ? activity : model.audit_events,
    loading: live && !snapshot && !error,
    error: live && error,
    receivedInCurrentWork: live && snapshot?.page?.has_more === false ? snapshot.sources.length : null,
    unverifiedInCurrentWork: live && snapshot?.page?.has_more === false ? snapshot.issues.length : null,
    partial: Boolean(snapshot?.page?.has_more || snapshot?.issues.length),
    refresh,
  };
}
