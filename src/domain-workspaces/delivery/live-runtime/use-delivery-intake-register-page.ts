"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRegisterPageSize } from "../../../console-integration/registers/use-register-page-size.ts";
import { useWorkspaceViewState } from "../../../console-integration/registers/workspace-view-state.ts";
import { assertIntakeRegister, intakeFocusRef, type IntakeRegister, type IntakeSelection } from "./intake-register-contract.ts";

type View = { base: string; data: IntakeRegister; cursors: string[] };
type Problem = "denied" | "changed" | "failed";
type Observation = { key: string; view: View | null; problem: Problem | null; reference: string | null };

function message(problem: Problem, view: View | null) {
  if (problem === "denied") return "Access denied. Check your sign-in or permissions.";
  const reason = problem === "changed" ? "The list changed. Start again from the first page." : "Couldn’t load handoffs.";
  if (!view) return reason;
  const time = new Date(view.data.projected_at).toLocaleString();
  return reason + " Showing page " + (view.cursors.length + 1) + " from " + time + " (read-only).";
}

export function useDeliveryIntakeRegisterPage(enabled: boolean, focus: { sourceId: string; token: number } | null) {
  const { pageSize } = useRegisterPageSize("Delivery Intake register");
  const [savedSearch, setSearch] = useWorkspaceViewState("delivery-intake:search", "");
  const [savedOrigin,setOrigin] = useWorkspaceViewState("delivery-intake:origin","all");
  const origin=focus?"all":savedOrigin;
  const [savedOwner, setOwner] = useWorkspaceViewState("delivery-intake:ownerFilter", "all");
  const [savedStatus, setStatus] = useWorkspaceViewState<IntakeSelection["status"]>("delivery-intake:receiptStatus", "all");
  const search = focus ? intakeFocusRef(focus.sourceId) : savedSearch;
  const owner = focus ? "all" : savedOwner;
  const status = focus ? "all" : savedStatus;
  const params = new URLSearchParams({view:"register", q:search.trim().toLowerCase(), owner, status, limit:String(pageSize)});
  if(origin!=="all")params.set("origin",origin);
  const base = params.toString();
  const [position, setPosition] = useState({base, cursors:[] as string[]});
  const [result, setResult] = useState<Observation | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [reading, setReading] = useState(false);
  const inFlight = useRef<AbortController | null>(null);
  if (position.base !== base) {
    setPosition({base, cursors:[]});
    setResult(null);
  }
  const cursor = position.base === base ? position.cursors.at(-1) : undefined;
  if (cursor) params.set("cursor", cursor);
  const key = params.toString();
  const deny = useCallback((reference: string | null = null) => {
    inFlight.current?.abort();
    setReading(false);
    setResult({key, view:null, problem:"denied", reference});
  }, [key]);
  const retry = useCallback(() => {
    setReading(true);
    setAttempt(value => value + 1);
  }, []);

  useEffect(() => {
    if (!enabled) {
      setResult(null);
      setReading(false);
      return;
    }
    const controller = new AbortController();
    inFlight.current = controller;
    let active = false;
    let halted = false;
    let reference: string | null = null;
    function failed(problem: Problem) {
      halted = true;
      setResult(previous => ({key, problem, reference, view: previous?.view?.base === base ? previous.view : null}));
    }
    async function load() {
      if (active || halted || document.hidden || controller.signal.aborted) return;
      active = true;
      reference = null;
      setReading(true);
      try {
        const response = await fetch("/api/delivery/intake?" + key, {
          cache:"no-store", signal:AbortSignal.any([controller.signal, AbortSignal.timeout(80000)]),
        });
        if (controller.signal.aborted) return;
        reference = response.headers.get("x-console-correlation-id");
        if (response.status === 401 || response.status === 403) return deny(reference);
        if (response.status === 409) return failed("changed");
        if (!response.ok) return failed("failed");
        const body = await response.json();
        if (controller.signal.aborted) return;
        if (body.mode !== "live" || body.status !== "current") return failed("failed");
        const data = assertIntakeRegister(body.projection, new URLSearchParams(key));
        setResult({key, view:{base, data, cursors:position.cursors}, problem:null, reference});
      } catch {
        if (!controller.signal.aborted) failed("failed");
      } finally {
        active = false;
        if (!controller.signal.aborted) setReading(false);
      }
    }
    const start = window.setTimeout(load, search && !focus && !cursor ? 200 : 0);
    const timer = window.setInterval(load, 30000);
    document.addEventListener("visibilitychange", load);
    return () => {
      controller.abort();
      window.clearTimeout(start);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [enabled, base, key, attempt, deny, focus, search, cursor, position]);

  const view = enabled && result?.view?.base === base ? result.view : null;
  const current = enabled && result?.key === key ? result : null;
  const problem = current?.problem;
  const data = view?.data ?? null;
  const cursors = view?.cursors ?? [];
  const pending = enabled && (!current || reading);
  const next = data?.next_cursor;
  const restart = () => {
    setPosition({base, cursors:[]});
    retry();
  };
  const recovery = problem ? {
    label: problem === "denied" ? "Check access again" : problem === "changed" ? "Refresh first page" : "Retry",
    message: !view && problem === "failed"
      ? "Couldn’t load handoffs. Retry keeps your search and filters."
      : message(problem, view),
    onRetry: problem === "changed" ? restart : retry,
  } : undefined;
  return {
    data, pending, initial: pending && !data, reference:current?.reference, recovery, denied:problem === "denied", stale:Boolean(data && problem),
    retry, deny, search, setSearch, owner, setOwner, origin, setOrigin, status, setStatus,
    page:cursors.length + 1, offset:data?.offset ?? 0, hasNext:Boolean(next), hasPrevious:cursors.length > 0,
    previous:() => setPosition({base, cursors:cursors.slice(0,-1)}),
    next:() => { if (next) setPosition({base, cursors:[...cursors,next]}); },
  };
}
export type IntakeRegisterState = ReturnType<typeof useDeliveryIntakeRegisterPage>;
