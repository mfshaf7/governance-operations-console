"use client";
import {readRegisterWindow, RegisterWindowPositionError} from '../../../console-integration/registers/read-register-window.ts';
import {useRegisterPageSize} from '../../../console-integration/registers/use-register-page-size.ts';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { assertProposalLiveSnapshot, assertProposalOosHistory, assertProposalOosProjection, isProposalLiveApiError } from "./proposal-live-contract.ts";
import type { ProposalLiveRecord, ProposalLiveSnapshot, ProposalRegisterSelection } from "./proposal-live-types.ts";

const proposalPollIntervalMs = 15_000;
const previewSourceSelection: ProposalRegisterSelection = { query: "", status: "all", ingress: "all" };
type PageRecovery = "next" | "previous" | "refresh";

function message(value: unknown) { return isProposalLiveApiError(value) ? value.error : value instanceof Error ? value.message : "Proposal source is unavailable."; }
function eventIdentity(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(eventIdentity).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([key,item])=>`${JSON.stringify(key)}:${eventIdentity(item)}`).join(",")}}`;
  return JSON.stringify(value) ?? "undefined";
}
function denied(error: unknown) { return [401,403].includes(Number((error as {status?:number})?.status)); }
function mergeHistory(previous: ProposalLiveRecord, next: ProposalLiveRecord) {
  if (previous.projection.record_version !== next.projection.record_version) return next;
  const events = new Map(previous.history.events.map(event => [event.event_id, event]));
  if (next.history.events.every(event => eventIdentity(events.get(event.event_id)) === eventIdentity(event))) return {...next, history:previous.history};
  return next;
}
export function useProposalSourceRead(selection: ProposalRegisterSelection, selectedId: string, pinnedId: string | null) {
  const {pageSize}=useRegisterPageSize("Proposal");
  const [sourceSnapshot, setSnapshot] = useState<ProposalLiveSnapshot | null>(null);
  const [settledPageKey, setSettledPageKey] = useState<string | null>(null);
  const [sourceMode, setSourceMode] = useState<ProposalLiveSnapshot["mode"] | null>(null);
  const [summaryRevision, setSummaryRevision] = useState(0);
  const [sourceAccessDenied, setSourceAccessDenied] = useState(false);
  const [details, setDetails] = useState<ProposalLiveRecord | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const pageBusyRef = useRef(false), historyBusyRef = useRef(false);
  const cursorRef = useRef<string | null>(null);
  const [previousPages, setPreviousPages] = useState<{cursor:string|null;offset:number}[]>([]);
  const [pageOffset, setPageOffset] = useState(0);
  const [pagePending, setPagePending] = useState(false);
  const [retryPending, setRetryPending] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pageRecovery, setPageRecovery] = useState<PageRecovery>("refresh");
  const [historyPending, setHistoryPending] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const sourceSelection = sourceMode === "disconnected-preview" ? previewSourceSelection : selection;
  const filterKey=JSON.stringify(sourceSelection),key=JSON.stringify([filterKey,pageSize]), keyRef = useRef(key), selectionRef = useRef(sourceSelection), sequence = useRef(0), detailSequence = useRef(0);
  // Connected pages are scoped to a selection. Disconnected preview filters local records.
  const snapshot = settledPageKey === key || sourceSnapshot?.mode === "disconnected-preview" ? sourceSnapshot : null;
  const snapshotRef = useRef(snapshot), detailsRef = useRef(details), mounted = useRef(true);
  const lastDetailRequest = useRef<string | null>(null);
  const pinnedRef = useRef(pinnedId);
  pinnedRef.current = pinnedId;
  const reading = useRef<{key:string;promise:Promise<ProposalLiveSnapshot>} | null>(null);
  const pageRead = useRef<AbortController | null>(null);
  const deniedKey = useRef<string | null>(null);
  const pageErrorRef = useRef(pageError);
  keyRef.current = key; selectionRef.current = sourceSelection; snapshotRef.current = snapshot; detailsRef.current = details;
  pageErrorRef.current = pageError;

  // Denial on any read invalidates in-flight work as well as visible data.
  const clearDeniedSource = useCallback((error: unknown) => {
    if (!denied(error)) return;
    sequence.current++;
    detailSequence.current++;
    reading.current = null;
    lastDetailRequest.current = null;
    setDetails(null);
    setDetailLoading(false);
    setDetailError(null);
    setHistoryError(null);
    setPageError(null);
    deniedKey.current = keyRef.current;
    setSourceAccessDenied(true);
    setSettledPageKey(keyRef.current);
    setSnapshot({mode:"live",status:"offline",records:[],observedAt:new Date().toISOString(),error:message(error)});
  }, []);
  const denySummary = useCallback(() => clearDeniedSource(
    Object.assign(new Error("Proposal access could not be verified. Check your access and retry."), {status:403}),
  ), [clearDeniedSource]);

  const readPage = useCallback(async (cursor: string | null = null) => {
    const q=selectionRef.current;let metadata:ProposalLiveSnapshot|null=null;
    const signal = pageRead.current?.signal;
    const window=await readRegisterWindow({cursor,pageSize,scope:JSON.stringify(q),signal,skipEmptyPages:true,identity:(row:ProposalLiveRecord)=>row.projection.proposal_id,readPage:async nativeCursor=>{
    const params = new URLSearchParams();
    if (q.query) params.set("query", q.query);
    if (q.status !== "all") params.set("status", q.status);
    if (q.ingress !== "all") params.set("ingress", q.ingress);
    if (nativeCursor) params.set("cursor", nativeCursor);
    const response = await fetch(`/api/proposals${params.size ? `?${params}` : ""}`, {cache:"no-store", signal});
    const body:unknown = await response.json().catch(()=>null);
    if (!response.ok) {
      if (isProposalLiveApiError(body) && (body.code === "proposal_register_changed" ||
        (nativeCursor && body.code === "proposal_register_query_invalid"))) {
        throw new RegisterWindowPositionError(message(body));
      }
      throw Object.assign(new Error(message(body)),{status:response.status});
    }
    const next = assertProposalLiveSnapshot(body);
    if (next.page && (next.page.selector.query !== q.query.trim().toLowerCase() || next.page.selector.status !== q.status || next.page.selector.ingress !== q.ingress)) throw new Error("Proposal search response belongs to another selection.");
      metadata=next;return {rows:next.records,nextCursor:next.page?.next_cursor??null};
    }});
    const next=metadata!;
    return {...next,records:window.rows,page:{selector:{...q,query:q.query.trim().toLowerCase()},source_total:next.page?.source_total??next.records.length,next_cursor:window.nextCursor}};
  }, [pageSize]);

  const readRegister = useCallback(async (resetPage = false, force = false): Promise<ProposalLiveSnapshot> => {
    const boundKey = keyRef.current;
    if(pageBusyRef.current && snapshotRef.current)return snapshotRef.current;
    if (reading.current?.key === boundKey) {
      if (!force) return reading.current.promise;
      const pending = await reading.current.promise;
      if (!mounted.current || boundKey !== keyRef.current || deniedKey.current === boundKey) return pending;
    }
    const token = ++sequence.current;
    const operation = (async () => {
      try {
        const next = await readPage(resetPage ? null : cursorRef.current);
        if (mounted.current && token === sequence.current && boundKey === keyRef.current) {
          if(resetPage){cursorRef.current=null;setPreviousPages([]);setPageOffset(0);}
          setSourceMode(next.mode);
          deniedKey.current = null;
          setSourceAccessDenied(false);
          setSnapshot(next); setSettledPageKey(boundKey); setPageError(null);
        }
        return next;
      } catch(error) {
        const offline:ProposalLiveSnapshot = {mode:"live",status:"offline",observedAt:new Date().toISOString(),records:[],error:message(error)};
        if (mounted.current && token === sequence.current && boundKey === keyRef.current) {
          if (denied(error)) {
            clearDeniedSource(error);
            return offline;
          }
          if (error instanceof RegisterWindowPositionError) {
            setPageRecovery("refresh");
            setPageError(message(error));
          }
          const previous = snapshotRef.current;
          setSnapshot(previous?.mode === "live" ? {...offline,
            page:previous.page,observedAt:previous.observedAt,records:previous.records.map(row=>({...row,projection:{...row.projection,projection_state:"stale"}}))} : offline);
          setSettledPageKey(boundKey);
        }
        return offline;
      }
    })();
    reading.current = {key:boundKey,promise:operation};
    try { return await operation; } finally { if (reading.current?.promise === operation) reading.current = null; }
  }, [readPage, clearDeniedSource]);

  // Explicit refresh follows a write or a retry. Routine polling reads only the visible page.
  const refresh = useCallback(async (resetPage = false) => {
    const next = await readRegister(resetPage, true);
    if (mounted.current) setSummaryRevision(current => current + 1);
    return next;
  }, [readRegister]);

  const retryRegister = useCallback(async (resetPage = false) => {
    setRetryPending(true);
    try { await refresh(resetPage); }
    finally { if (mounted.current) setRetryPending(false); }
  }, [refresh]);

  const lastFilter=useRef(filterKey);
  useEffect(() => {
    const controller = new AbortController();
    pageRead.current = controller;
    mounted.current = true;
    cursorRef.current = null;
    setPreviousPages([]);
    setPageOffset(0);
    setSettledPageKey(null);
    if (lastFilter.current !== filterKey) setDetails(null);
    lastFilter.current = filterKey;
    setDetailError(null);
    setPageError(null);
    let timer: number;
    let due = Date.now() + (sourceSelection.query ? 350 : 0);
    function schedule() {
      window.clearTimeout(timer);
      if (document.visibilityState === "visible" && !controller.signal.aborted) {
        timer = window.setTimeout(poll, Math.max(0, due - Date.now()));
      }
    }
    async function poll() {
      if (document.visibilityState !== "visible" || controller.signal.aborted) return;
      if (deniedKey.current !== key && !pageErrorRef.current && snapshotRef.current?.mode !== "disconnected-preview") await readRegister();
      due = Date.now() + proposalPollIntervalMs;
      schedule();
    }
    document.addEventListener("visibilitychange", schedule);
    schedule();
    return () => {
      document.removeEventListener("visibilitychange", schedule);
      controller.abort();
      window.clearTimeout(timer);
      sequence.current++;
      detailSequence.current++;
    };
  }, [key,readRegister]);
  useEffect(()=>()=>{mounted.current=false;},[]);

  const selected = snapshot?.records.find(row=>row.projection.proposal_id === selectedId) ?? snapshot?.records[0];
  const currentId = pinnedId ?? (/^idea-[1-9][0-9]*$/.test(selectedId) ? selectedId : selected?.projection.proposal_id) ?? null;
  const pinnedRecord = snapshot?.records.find(row => row.projection.proposal_id === pinnedId);
  const pinnedVersion = pinnedRecord?.projection.record_version;
  const pinnedRepositoryPending = pinnedRecord?.projection.repository_resolution_history_pending;
  const detailSourceReady = snapshot?.mode === "live" && snapshot.status === "current";
  const refreshSelected = useCallback(async () => {
    const id = pinnedId ?? (/^idea-[1-9][0-9]*$/.test(selectedId) ? selectedId : snapshotRef.current?.records[0]?.projection.proposal_id);
    const row = snapshotRef.current?.records.find(item=>item.projection.proposal_id === id) ?? (detailsRef.current?.projection.proposal_id===id ? detailsRef.current : null);
    if (!id || (row && row.summaryOnly !== true && !snapshotRef.current?.page) || snapshotRef.current?.mode !== "live" || snapshotRef.current.status !== "current") return;
    const token = ++detailSequence.current, boundKey = keyRef.current;
    setDetailLoading(true);setDetailError(null);
    try {
      const response = await fetch(`/api/proposals/${encodeURIComponent(id)}`,{cache:"no-store"});
      const body:unknown = await response.json().catch(()=>null);
      if (!response.ok) throw Object.assign(new Error(message(body)),{status:response.status});
      const next = body as ProposalLiveRecord;
      assertProposalOosProjection(next.projection);assertProposalOosHistory(next.history);
      if (next.projection.proposal_id !== id || next.history.proposal_id !== id || next.history.record_version !== next.projection.record_version || next.summaryOnly !== false) throw new Error("Proposal details could not be matched to the selected record.");
      if (mounted.current && token === detailSequence.current && boundKey === keyRef.current && pinnedRef.current === pinnedId) {
        const ref = next.projection.delivery_ref;
        const deliveryLink = !ref ? undefined : row?.deliveryLink?.recordRef === ref ? row.deliveryLink : {
          recordRef: ref, status: null, sourceState: "unavailable" as const, observedAt: next.projection.updated_at,
        };
        const exact = {
          ...next,
          createdAt: next.creationKnown ? next.createdAt : row?.createdAt ?? next.createdAt,
          creationKnown: Boolean(next.creationKnown || row?.creationKnown),
          deliveryLink,
        };
        if (pinnedId === id && row && !row.selectedOnly) {
          lastDetailRequest.current = JSON.stringify([id, next.projection.record_version, next.projection.repository_resolution_history_pending]);
        }
        setSnapshot(current => current ? {...current, records:current.records.map(item =>
          item.projection.proposal_id === id ? {...item, projection:next.projection, deliveryLink} : item)} : current);
        setDetails(previous => previous?.projection.proposal_id === id ? mergeHistory(previous, exact) : exact);
        setHistoryError(null);
      }
    } catch (error) {
      if (mounted.current && token === detailSequence.current && boundKey === keyRef.current && pinnedRef.current === pinnedId) {
        clearDeniedSource(error);
        setDetailError(denied(error) ? "Check your sign-in or permissions." : message(error));
      }
    }
    finally {if(mounted.current && token === detailSequence.current)setDetailLoading(false);}
  }, [selectedId,pinnedId,clearDeniedSource]);
  useEffect(() => {
    if (!pinnedId) {
      if (lastDetailRequest.current) {
        detailSequence.current++;
        setDetailLoading(false);
      }
      lastDetailRequest.current = null;
      return;
    }
    if (!detailSourceReady) {
      lastDetailRequest.current = null;
      return;
    }
    const signature = JSON.stringify([pinnedId, pinnedVersion, pinnedRepositoryPending]);
    if (lastDetailRequest.current === signature) return;
    lastDetailRequest.current = signature;
    void refreshSelected();
  }, [pinnedId, pinnedVersion, pinnedRepositoryPending, detailSourceReady, refreshSelected]);

  const loadMore = useCallback(async () => {
    const cursor = snapshotRef.current?.page?.next_cursor, boundKey = keyRef.current;
    if (!cursor || pageBusyRef.current) return;
    pageBusyRef.current=true;const token=++sequence.current;
    setPagePending(true);setPageError(null);
    try {
      const next = await readPage(cursor);
      if (mounted.current && boundKey === keyRef.current && token===sequence.current) {
        const previousCursor=cursorRef.current;
        const visibleCount = snapshotRef.current?.records.length ?? 0;
        if (visibleCount > 0) setPreviousPages(previous=>[...previous,{cursor:previousCursor,offset:pageOffset}]);
        setPageOffset(pageOffset+visibleCount);cursorRef.current=cursor;setSnapshot(next);
      }
    } catch(error) {if(mounted.current && boundKey===keyRef.current && token===sequence.current){clearDeniedSource(error);setPageRecovery(denied(error) || error instanceof RegisterWindowPositionError ? "refresh" : "next");setPageError(message(error));}}
    finally {pageBusyRef.current=false;if(mounted.current)setPagePending(false);}
  }, [readPage,clearDeniedSource,pageOffset]);

  const previousPage = useCallback(async()=>{
    if(!previousPages.length || pageBusyRef.current)return;
    pageBusyRef.current=true;const token=++sequence.current;
    const target=previousPages.at(-1)!,boundKey=keyRef.current;
    setPagePending(true);setPageError(null);
    try{const next=await readPage(target.cursor);if(mounted.current && boundKey===keyRef.current && token===sequence.current){cursorRef.current=target.cursor;setPageOffset(target.offset);setPreviousPages(values=>values.slice(0,-1));setSnapshot(next);}}
    catch(error){if(mounted.current && boundKey===keyRef.current && token===sequence.current){clearDeniedSource(error);setPageRecovery(denied(error) || error instanceof RegisterWindowPositionError ? "refresh" : "previous");setPageError(message(error));}}finally{pageBusyRef.current=false;if(mounted.current)setPagePending(false);}
  },[previousPages,readPage,clearDeniedSource]);

  const loadHistory = useCallback(async () => {
    const previous = detailsRef.current, cursor = previous?.history.next_cursor;
    if (!previous || !cursor || historyBusyRef.current) return;
    historyBusyRef.current=true;
    const id = previous.projection.proposal_id, version=previous.projection.record_version;
    setHistoryPending(true);setHistoryError(null);
    try {
      const response=await fetch(`/api/proposals/${id}/history?cursor=${encodeURIComponent(cursor)}`,{cache:"no-store",signal:AbortSignal.timeout(15000)});
      const value:unknown=await response.json().catch(()=>null);
      if(!response.ok)throw Object.assign(new Error(message(value)),{status:response.status});
      const next=assertProposalOosHistory(value);
      if(next.next_cursor && Number(next.next_cursor.split(":")[1])<=Number(cursor.split(":")[1]))
        throw new Error("History did not advance. Refresh the proposal before continuing.");
      if(next.proposal_id!==id || next.record_version!==version)throw new Error("This proposal changed. Refresh its details before loading more history.");
      const latest=detailsRef.current;
      if(!latest || latest.projection.proposal_id!==id || latest.projection.record_version!==version || latest.history.next_cursor!==cursor)return;
      const seen=new Map(latest.history.events.map(event=>[event.event_id,event]));
      for(const event of next.events){if(seen.has(event.event_id) && eventIdentity(seen.get(event.event_id))!==eventIdentity(event))throw new Error("An original event changed; history was not combined.");seen.set(event.event_id,event);}
      const merged={...latest,history:{...next,events:[...seen.values()].sort((a,b)=>a.occurred_at.localeCompare(b.occurred_at)||a.event_id.localeCompare(b.event_id))}};
      setDetails(current=>current===latest?merged:current);
    }catch(error){if(mounted.current && detailsRef.current?.projection.proposal_id===id){clearDeniedSource(error);setHistoryError(message(error));}}finally{historyBusyRef.current=false;if(mounted.current)setHistoryPending(false);}
  }, [clearDeniedSource]);

  const effectiveSnapshot = useMemo(()=>{
    if(!snapshot || !details)return snapshot;
    if (snapshot.status !== "current") {
      if (currentId !== details.projection.proposal_id || !snapshot.records.length) return snapshot;
      const stale = {...details, projection:{...details.projection, projection_state:"stale" as const}};
      const present = snapshot.records.some(row => row.projection.proposal_id === currentId);
      return {...snapshot, records:present
        ? snapshot.records.map(row => row.projection.proposal_id === currentId ? stale : row)
        : [...snapshot.records, {...stale, selectedOnly:true}]};
    }
    const row=snapshot.records.find(item=>item.projection.proposal_id===details.projection.proposal_id);
    if(row && row.projection.record_version===details.projection.record_version &&
      row.projection.repository_resolution_history_pending===details.projection.repository_resolution_history_pending &&
      row.projection.delivery_ref===details.projection.delivery_ref)return {...snapshot,records:snapshot.records.map(item=>item===row?{...details,createdAt:details.createdAt,deliveryLink:row.deliveryLink}:item)};
    if(!row && currentId===details.projection.proposal_id)return {...snapshot,records:[...snapshot.records,{...details,selectedOnly:true}]};
    return snapshot;
  },[snapshot,details,currentId]);
  return {snapshot:effectiveSnapshot,sourceSnapshot,sourceMode,sourceAccessDenied,denySummary,summaryRevision,refresh,refreshSelected,detailLoading,detailError,loadMore,previousPage,hasPrevious:previousPages.length>0,pageOffset,pageNumber:previousPages.length+1,pagePending:pagePending || retryPending,retryRegister,pageError,pageRecovery,loadHistory,historyPending,historyError};
}
