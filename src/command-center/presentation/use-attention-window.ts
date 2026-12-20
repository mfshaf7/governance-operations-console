"use client";
import { useEffect, useRef, useState, useMemo } from "react";
import type { CommandCenterAttentionSnapshot as Snapshot } from "../read-model/command-center-attention";
import { type AttentionFilter, type AttentionWindow, rankAttention, attentionPageSize } from "../read-model/attention-window";

type Ranked = Awaited<ReturnType<typeof rankAttention>>;
type Result = {snapshot:Snapshot; key:string; offset:number; value?:AttentionWindow; failed?:boolean};
export function useAttentionWindow(input:Snapshot | undefined, filter: AttentionFilter) {
  // Other sources update their age on a timer. A clock tick alone must not
  // restart a search or reread an unchanged page. Any row or access change
  // still invalidates the window. Only Proposal currently defers reviews.
  const owner = input?.sources.find(s => s.reviews||s.priorities);
  const identity = owner?.priorities?.identity??owner?.reviews?.identity;
  const revision = useMemo(() => input && JSON.stringify([input.candidates, input.issues,
    owner?.source.observedAt, owner?.source.freshness, owner?.registration.disposition]), [input,owner]);
  const snapshot = useMemo(() => input, [identity,revision]);
  const {query,urgency,decisions,queue} = filter;
  const key = JSON.stringify([query,urgency,decisions,queue]);
  const [attempt,retry] = useState(0);
  const saved = useRef<{snapshot:Snapshot; key:string; read:Ranked} | null>(null);
  const [page,setPage] = useState<{key:string;offset:number}>();
  const [result,setResult] = useState<Result>();
  const offset = page?.key === key ? page.offset : 0;
  useEffect(()=>{
    if (!snapshot) {saved.current=null;setResult(undefined);return;}
    const ranked = saved.current;
    if (ranked?.snapshot !== snapshot || ranked.key !== key) saved.current=null;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(80_000)]);
    const run = async () => {
      try {
        const read = ranked?.snapshot === snapshot && ranked.key === key ? ranked.read
          : await rankAttention(snapshot,{query,urgency,decisions,queue},signal);
        const value = await read(offset,signal);
        if (controller.signal.aborted) return;
        if (offset && !value.rows.length) {setPage(undefined);return;}
        setResult({snapshot,key,offset,value});
        saved.current = {snapshot,key,read};
      } catch {
        if (!controller.signal.aborted) setResult({snapshot,key,offset,failed:true});
      }
    };
    const timer = window.setTimeout(run,query && ranked?.key !== key ? 260 : 0);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[snapshot,key,query,urgency,decisions,queue,attempt,offset]);
  const current = result?.snapshot === snapshot && result?.key === key && result.offset === offset ? result : undefined;
  // Retry and page buttons disappear while reading. Keep focus on the stable
  // section, without moving it again when the request finishes.
  const panel = useRef<HTMLElement>(null);
  function moveTo(next: number) {
    panel.current?.focus({ preventScroll: true });
    setPage({ key, offset: next });
  }
  return {
    panel,
    value: current?.value,
    failed: current?.failed,
    retry: () => {
      panel.current?.focus({ preventScroll: true });
      setResult(undefined);
      retry(n => n + 1);
    },
    previous: () => moveTo(Math.max(0, offset - attentionPageSize)),
    next: () => moveTo(offset + attentionPageSize),
  };
}
