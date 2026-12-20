"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  assertLifecycleTransitionLiveSnapshot,
  isLifecycleTransitionLiveApiError,
} from "./lifecycle-transition-live-contract.ts";
import type {
  LifecycleTransitionLiveSnapshot,
} from "./lifecycle-transition-live-types.ts";

const pollIntervalMs = 15_000;

export function useLifecycleTransitionLiveRuntime() {
  const [snapshot, setSnapshot] =
    useState<LifecycleTransitionLiveSnapshot | null>(null);
  const last = useRef<{ version: string; snapshot: LifecycleTransitionLiveSnapshot } | null>(null);
  const active = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const prior = last.current;
    let next: LifecycleTransitionLiveSnapshot;
    let version: string | null = null;
    try {
      const response = await fetch("/api/lifecycle-transitions", {
        cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(40_000)]),
        headers: prior ? { "X-Transition-Version": prior.version } : {},
      });
      version = response.headers.get("X-Transition-Version");
      if (response.status === 204 && prior && version === prior.version) {
        next = { ...prior.snapshot, observedAt: new Date().toISOString() };
      } else {
        const body: unknown = await response.json().catch(() => null);
        next = response.ok ? assertLifecycleTransitionLiveSnapshot(body) : lifecycleTransitionOfflineSnapshot(body);
      }
    } catch (error) {
      next = lifecycleTransitionOfflineSnapshot(error);
    }
    if (controller === active.current) {
      active.current = null;
      last.current = version && next.mode === "live" && next.status === "current" ? { version, snapshot: next } : null;
      setSnapshot(version && next.status==="current"?{...next,journalVersion:version}:next);
    }
    return next;
  }, []);

  useEffect(() => {
    function poll() {
      if (!document.hidden && !active.current) void refresh();
    }
    poll();
    document.addEventListener("visibilitychange", poll);
    const timer = window.setInterval(poll, pollIntervalMs);
    return () => {
      active.current?.abort();
      active.current = null;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [refresh]);

  return { refresh, snapshot };
}

function lifecycleTransitionOfflineSnapshot(
  value: unknown,
): LifecycleTransitionLiveSnapshot {
  const error = isLifecycleTransitionLiveApiError(value)
    ? value.error
    : value instanceof Error
      ? value.message
      : "OOS could not provide canonical Lifecycle Transition state.";
  return {
    error,
    mode: "live",
    observedAt: new Date().toISOString(),
    status: "offline",
    transitions: [],
    truncated: false,
  };
}
