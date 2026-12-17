"use client";

import { useEffect, useState } from "react";
import type { SystemStatus } from "../model/system-status";

export function projectionUnavailable(value: { mode: string }) {
  return value.mode === "unavailable";
}

export function useDiagnosticRead<T>(
  path: string,
  enabled: boolean,
  interval: number,
  isUnavailable?: (value: T) => boolean,
  retry = 0,
) {
  const [snapshot, setSnapshot] = useState<{ path: string; value: T | null; connectionLost: boolean } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const lifetime = new AbortController();
    let timer: number | undefined;
    let inFlight = false;

    async function refresh() {
      window.clearTimeout(timer);
      if (document.hidden || inFlight || lifetime.signal.aborted) return;
      inFlight = true;
      try {
        const response = await fetch(path, {
          cache: "no-store",
          signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(5_000)]),
        });
        if (response.status === 401 || response.status === 403) {
          if (!lifetime.signal.aborted) setSnapshot({path, value:null, connectionLost:true});
          return;
        }
        if (!response.ok) throw new Error();
        const value: T = await response.json();
        if (!lifetime.signal.aborted) {
          const unavailable = isUnavailable?.(value) ?? false;
          setSnapshot((prior) => ({
            path,
            value: unavailable && prior?.path === path && prior.value ? prior.value : value,
            connectionLost: unavailable,
          }));
        }
      } catch {
        if (!lifetime.signal.aborted) {
          setSnapshot((prior) => ({ path, value: prior?.path === path ? prior.value : null, connectionLost: true }));
        }
      } finally {
        inFlight = false;
        if (!lifetime.signal.aborted && !document.hidden) {
          timer = window.setTimeout(refresh, interval);
        }
      }
    }

    void refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      lifetime.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled, interval, isUnavailable, path, retry]);

  return snapshot?.path === path ? snapshot : null;
}

export function useSystemStatus(logOpen: boolean) {
  const result = useDiagnosticRead<SystemStatus>("/api/system-status", true, logOpen ? 2_000 : 15_000);
  return { status: result?.value ?? null, connectionLost: result?.connectionLost ?? false };
}
