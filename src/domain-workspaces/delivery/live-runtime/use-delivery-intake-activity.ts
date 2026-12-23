"use client";

import {useCallback, useEffect, useRef, useState} from "react";
import type {DeliveryReadModel} from "../read-model/delivery-read-model.ts";
import type {DeliveryAttentionTarget} from "../read-model/selectors/delivery-attention-selector.ts";

export type DeliveryEvent = {
  id:string; area:string; time:string; title:string; subject:string; actor:string;
  mine:boolean; evidence:string; outcome:string; target:DeliveryAttentionTarget;
};
type Page = {
  revision?: string;
  handoff_total?: number | null;
  events: DeliveryEvent[];
  more: boolean;
  partial: boolean;
};
export type ActivityReturn = {
  id:string; search:string; area:string; person:string; page:number; revision?:string;
};
type Result = {
  scope: string;
  page?: Page;
  next: number;
  dropped: number;
  error?: "denied" | "failed" | "changed";
};

export const historySize = 20;
const retainedEvents = 200;

export function useActivityPage(enabled: boolean, scope: string, position?: ActivityReturn) {
  const [result, update] = useState<Result>();
  const [loading, setLoading] = useState(false);
  const active = useRef<AbortController | null>(null);
  const current = enabled && result?.scope === scope ? result : null;
  const invalidate = useCallback(() => {
    active.current?.abort();
    active.current = null;
    setLoading(false);
    update({scope, next: 0, dropped: 0, error: "denied"});
  }, [scope]);

  const read = useCallback(async (previous?: Result, resume?: ActivityReturn) => {
    if (!enabled || active.current || (previous && (previous.scope !== scope || !previous.page?.more))) return;
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    const query = new URLSearchParams(scope);
    const history = query.get("view") === "history";
    const offset = previous?.next ?? resume?.page ?? 0;
    const initial = {scope, next: 0, dropped: 0};
    if (history) {
      query.set("page", String(offset));
      query.set("limit", String(historySize));
      const revision = previous?.page?.revision ?? resume?.revision;
      if (offset && revision) query.set("revision", revision);
    }
    try {
      const response = await fetch("/api/delivery/activity?" + query, {
        cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      });
      if (controller.signal.aborted) return;
      if (response.status === 403 || response.status === 401) { invalidate(); return; }
      if (response.status === 409) { update({...initial, error:"changed"}); return; }
      if (!response.ok) throw Error();
      const page: Page = await response.json();
      if (controller.signal.aborted) return;
      if (!Array.isArray(page.events) || typeof page.partial !== "boolean" || typeof page.more !== "boolean" ||
          page.events.length > (history ? historySize : 8) ||
          (history && page.more && (page.events.length !== historySize || !page.revision)) ||
          new Set(page.events.map(event => event.id)).size !== page.events.length ||
          !page.events.every(event => event.id && event.area && event.subject && event.title && event.actor && event.outcome &&
            Number.isFinite(Date.parse(event.time)) && typeof event.mine === "boolean" && event.target?.surfaceId)) throw Error();
      if (resume && offset && page.revision !== resume.revision) {
        update({...initial, error:"changed"});
        return;
      }
      const prior = previous?.page;
      const last = prior?.events.at(-1), first = page.events[0];
      if (prior && (page.revision !== prior.revision || !last || !first ||
          first.time > last.time || (first.time === last.time && first.id <= last.id) ||
          page.events.some(event => prior.events.some(item => event.id === item.id)))) {
        update({...initial, error:"changed"});
        return;
      }
      const events = prior ? [...prior.events, ...page.events] : page.events;
      update({scope, next: offset + 1, dropped: (previous?.dropped ?? offset * historySize) + Math.max(0, events.length - retainedEvents),
        page: {...page, events: events.slice(-retainedEvents), partial: page.partial || Boolean(prior?.partial)}});
    } catch {
      if (!controller.signal.aborted) update(old => ({...(old?.scope === scope ? old : initial), error:"failed"}));
    } finally {
      if (active.current === controller) { active.current = null; setLoading(false); }
    }
  }, [enabled, scope, invalidate]);

  const refresh = useCallback(() => { void read(); }, [read]);
  useEffect(() => {
    update(undefined);
    if (enabled) void read(undefined, position);
    else setLoading(false);
    return () => { active.current?.abort(); active.current = null; };
  }, [enabled, read, position]);
  return {
    page: current?.page, error: current?.error, loading: enabled && (loading || !current), refresh, invalidate,
    cursor: current?.page?.more ? String(current.next) : null,
    dropped: current?.dropped ?? 0,
    loadMore: () => { if (current?.page?.more) void read(current); },
  };
}
export function useDeliveryIntakeActivity(model:DeliveryReadModel,enabled=true) {
  const active=enabled&&model.source_truth==="OpenProject-backed OOS";
  const activity=useActivityPage(active,"view=recent&limit=8");
  useEffect(()=>{
    if(!active||activity.error)return;
    const timer=window.setInterval(()=>{if(!document.hidden)activity.refresh()},60000);
    return ()=>window.clearInterval(timer);
  },[active,activity.refresh,activity.error]);
  return activity;
}
