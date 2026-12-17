"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { GovernanceActivitySnapshot } from "./governance-activity-types.ts";
const refreshIntervalMs = 20000;
const loadingSnapshot: GovernanceActivitySnapshot = { error: null, events: [], mode: "live", observedAt: new Date(0).toISOString(), sources: [], status: "partial", truncated: false };
export function useGovernanceActivityRuntime() {
    const [snapshot, setSnapshot] = useState<GovernanceActivitySnapshot>(loadingSnapshot);
    const [accessDenied, setAccessDenied] = useState(false);
    const [retrying, setRetrying] = useState(false);
    const actions = useRef({ retry: () => {}, denyAccess: () => {} });
    useEffect(() => {
        let stopped = false, busy = false, timer: ReturnType<typeof setTimeout> | undefined;
        let previousPage: { digest: string; events: GovernanceActivitySnapshot["events"] } | null = null;
        let lastRead = 0;
        const lifetime = new AbortController();
        let generation = 0;
        function denyAccess() {
            generation++;
            previousPage = null;
            setAccessDenied(true);
            setSnapshot(invalidSnapshot("Activity access denied."));
        }
        actions.current = { retry: () => void refresh(true), denyAccess };
        async function refresh(manual = false) {
            if (stopped || busy || document.visibilityState === "hidden")
                return;
            if (!manual && Date.now() - lastRead < refreshIntervalMs) {
                if (timer) clearTimeout(timer);
                timer = setTimeout(refresh, refreshIntervalMs - (Date.now() - lastRead));
                return;
            }
            const request = generation;
            if (manual) setRetrying(true);
            busy = true;
            if (timer)
                clearTimeout(timer);
            try {
                const headers = new Headers({ Accept: "application/json" });
                if (previousPage) headers.set("X-Activity-Events", previousPage.digest);
                const response = await fetch("/api/governance-activity", { cache: "no-store", headers, signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(15000)]) });
                const body = await response.json().catch(() => null);
                if (stopped || request !== generation) return;
                if (response.status === 401 || response.status === 403) {
                    denyAccess();
                    return;
                }
                // Keep a verified page only on a temporary transport or service failure.
                if ([502, 503, 504].includes(response.status)) throw new Error("Activity temporarily unavailable");
                const digest = response.headers.get("X-Activity-Events");
                const reuse = response.ok && body?.mode === "live" && body.events === null && previousPage && previousPage.digest === digest;
                const next = parseRuntimeSnapshot(reuse && previousPage ? { ...body, events: previousPage.events } : body, response.ok);
                previousPage = next.mode === "live" && next.status !== "offline" && digest && /^[a-f0-9]{64}$/.test(digest)
                    ? { digest, events: next.events } : null;
                if (next.status !== "offline") setAccessDenied(false);
                setSnapshot(next);
            }
            catch {
                if (!stopped && request === generation)
                    setSnapshot(previous => ({ ...previous, error: "Governance Activity refresh is unavailable. Retained events are not a current observation.", status: "offline", sources: previous.sources.map(source => ({ ...source, state: "stale" })) }));
            }
            finally {
                if (manual && !stopped) setRetrying(false);
                busy = false;
                lastRead = Date.now();
                if (!stopped)
                    timer = setTimeout(refresh, refreshIntervalMs);
            }
        }
        const onVisibility = () => { if (document.visibilityState === "visible")
            void refresh(); };
        void refresh();
        document.addEventListener("visibilitychange", onVisibility);
        return () => { stopped = true; lifetime.abort(); if (timer)
            clearTimeout(timer); document.removeEventListener("visibilitychange", onVisibility); };
    }, []);
    return useMemo(() => ({ ...snapshot, accessDenied, retrying,
        retry: () => actions.current.retry(), denyAccess: () => actions.current.denyAccess(),
    }), [snapshot, accessDenied, retrying]);
}
function parseRuntimeSnapshot(value: unknown, responseOk: boolean): GovernanceActivitySnapshot {
    if (typeof value !== "object" || value === null || Array.isArray(value))
        return invalidSnapshot("Governance Activity returned an invalid response.");
    const result = value as Partial<GovernanceActivitySnapshot>;
    if (!["disconnected-preview", "live"].includes(String(result.mode)) || !["current", "partial", "offline"].includes(String(result.status)) || !Array.isArray(result.events) || result.events.length > 200 || !Array.isArray(result.sources) || typeof result.observedAt !== "string" || Number.isNaN(Date.parse(result.observedAt)) || typeof result.truncated !== "boolean")
        return invalidSnapshot("Governance Activity returned an invalid response.");
    if (!responseOk || result.status === "offline")
        return { error: typeof result.error === "string" ? result.error : "Governance Activity is unavailable.", events: [], mode: "live", observedAt: result.observedAt, sources: result.sources, status: "offline", truncated: result.truncated };
    return result as GovernanceActivitySnapshot;
}
function invalidSnapshot(error: string): GovernanceActivitySnapshot { return { ...loadingSnapshot, error, observedAt: new Date().toISOString(), status: "offline" }; }
