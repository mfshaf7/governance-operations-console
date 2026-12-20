"use client";
import {proposalPageReader, searchesWithCounts} from "./proposal-register-page.ts";
import {RegisterWindowPositionError} from '../../../console-integration/registers/read-register-window.ts';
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
export function useProposalSourceRead(selection: ProposalRegisterSelection, selectedId: string, pinnedId: string | null, covered = false) {
  const {pageSize}=useRegisterPageSize("Proposal");
  const [sourceSnapshot, setSnapshot] = useState<ProposalLiveSnapshot | null>(null);
  const [settledPageKey, setSettledPageKey] = useState<string | null>(null);
  const [sourceMode, setSourceMode] = useState<ProposalLiveSnapshot["mode"] | null>(null);
  const [summaryRevision, setSummaryRevision] = useState(0);
  const [openingSummary, setOpeningSummary] = useState<ProposalLiveSnapshot["openingSummary"]>();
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
  const coveredRef = useRef(covered);
  const resume = useRef<(() => void) | null>(null);
  useEffect(() => {
    coveredRef.current = covered;
    resume.current?.();
  }, [covered]);
  const pinnedRef = useRef(pinnedId);
  pinnedRef.current = pinnedId;
  const reading = useRef<{key:string;promise:Promise<ProposalLiveSnapshot>} | null>(null);
  const pageRead = useRef<AbortController | null>(null);
  const reader = useRef(proposalPageReader());
  const [searchCounts,setSearchCounts] = useState<{key:string;value:Record<string,number>|null} | null>(null);
  const combined = searchesWithCounts(sourceSelection);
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
    reader.current.clear();
    setOpeningSummary(undefined);
    setSearchCounts(null);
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

  // The default list and status filters share one count scope, irrespective of
  // display size. Only opening, writes and retries request a fresh first window.
  const summaryStarted = useRef(false);
  const readPage = useCallback(async (cursor: string | null = null, force = false, includeCounts = false) => {
    const scope = keyRef.current;
    return reader.current.read(selectionRef.current,pageSize,cursor,pageRead.current!.signal,force,
      value => { if (scope === keyRef.current && mounted.current) setSearchCounts({key:scope,value}); },
      denySummary, fetch, includeCounts);
  }, [pageSize,denySummary]);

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
        const cursor = resetPage ? null : cursorRef.current;
        const current = selectionRef.current;
        const includeCounts = !cursor && !searchesWithCounts(current) && current.status === "all" &&
          (force || !summaryStarted.current);
        const next = await readPage(cursor, force, includeCounts);
        if (mounted.current && token === sequence.current && boundKey === keyRef.current) {
          if(resetPage){cursorRef.current=null;setPreviousPages([]);setPageOffset(0);}
          if (includeCounts || force) setOpeningSummary(includeCounts ? next.openingSummary : undefined);
          if (!searchesWithCounts(current)) summaryStarted.current = true;
          setSourceMode(next.mode);
          deniedKey.current = null;
          setSourceAccessDenied(false);
          setSnapshot(next); setSettledPageKey(boundKey); setPageError(null);
        }
        return next;
      } catch(error) {
        const offline:ProposalLiveSnapshot = {mode:"live",status:"offline",observedAt:new Date().toISOString(),records:[],error:message(error)};
        if (mounted.current && token === sequence.current && boundKey === keyRef.current) {
          if (force) setOpeningSummary(undefined);
          if (denied(error)) {
            clearDeniedSource(error);
            return offline;
          }
          if (error instanceof RegisterWindowPositionError) {
            setPageRecovery("refresh");
            setPageError(message(error));
          }
          // Later pages have their own totals check. A changed row boundary
          // should not cancel and restart that independent check.
          if (!cursorRef.current && searchesWithCounts(selectionRef.current)) setSearchCounts({key:boundKey,value:null});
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
    const boundKey = keyRef.current;
    const next = await readRegister(resetPage, true);
    if (mounted.current && boundKey === keyRef.current) {
      if (cursorRef.current && searchesWithCounts(selectionRef.current)) setSearchCounts(null);
      setSummaryRevision(current => current + 1);
    }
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
    reader.current = proposalPageReader();
    if (searchesWithCounts(sourceSelection)) {
      summaryStarted.current = false;
      setOpeningSummary(undefined);
    }
    setSearchCounts(null);
    reading.current = null;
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
    let started = false;
    let polling = false;
    const delay = searchesWithCounts(sourceSelection) || sourceSelection.status !== "all" ? 60_000 : proposalPollIntervalMs;
    const canPoll = () => document.visibilityState === "visible" && !controller.signal.aborted &&
      !polling && (!started || !coveredRef.current);
    let due = Date.now() + (sourceSelection.query ? 350 : 0);
    function schedule() {
      window.clearTimeout(timer);
      if (canPoll()) {
        timer = window.setTimeout(poll, Math.max(0, due - Date.now()));
      }
    }
    async function poll() {
      if (!canPoll()) return;
      started = true;
      polling = true;
      if (deniedKey.current !== key && !pageErrorRef.current && snapshotRef.current?.mode !== "disconnected-preview") await readRegister();
      polling = false;
      due = Date.now() + delay;
      schedule();
    }
    resume.current = schedule;
    document.addEventListener("visibilitychange", schedule);
    schedule();
    return () => {
      resume.current = null;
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
        setDetails(exact);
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
    const readToken = detailSequence.current;
    if (!previous || !cursor || historyBusyRef.current) return;
    historyBusyRef.current=true;
    const id = previous.projection.proposal_id, version=previous.projection.record_version;
    setHistoryPending(true);setHistoryError(null);
    try {
      const response=await fetch(`/api/proposals/${id}/history?cursor=${encodeURIComponent(cursor)}`,{cache:"no-store",signal:AbortSignal.timeout(15000)});
      const value:unknown=await response.json().catch(()=>null);
      if (readToken !== detailSequence.current || !mounted.current) return;
      if (response.status === 409) { await refreshSelected(); return; }
      if(!response.ok)throw Object.assign(new Error(message(value)),{status:response.status});
      const next=assertProposalOosHistory(value);
      if(next.events.length > 100 || next.next_cursor && (
        Number(next.next_cursor.split(":")[1]) !== Number(cursor.split(":")[1])+1 ||
        next.next_cursor.split(":")[2] !== cursor.split(":")[2]))
        throw new Error("History did not advance. Refresh the proposal before continuing.");
      if (next.proposal_id !== id) throw new Error("The returned history belongs to another proposal.");
      if (next.record_version !== version) { await refreshSelected(); return; }
      const latest=detailsRef.current;
      if(!latest || latest.projection.proposal_id!==id || latest.projection.record_version!==version || latest.history.next_cursor!==cursor)return;
      const seen=new Map(latest.history.events.map(event=>[event.event_id,event]));
      for(const event of next.events){if(seen.has(event.event_id) && eventIdentity(seen.get(event.event_id))!==eventIdentity(event))throw new Error("An original event changed; history was not combined.");seen.set(event.event_id,event);}
      const merged={...latest,history:{...next,events:[...seen.values()].sort((a,b)=>a.occurred_at.localeCompare(b.occurred_at)||a.event_id.localeCompare(b.event_id))}};
      setDetails(current=>current===latest?merged:current);
    }catch(error){if(mounted.current && readToken === detailSequence.current && detailsRef.current?.projection.proposal_id===id){clearDeniedSource(error);setHistoryError(message(error));}}finally{historyBusyRef.current=false;if(mounted.current)setHistoryPending(false);}
  }, [clearDeniedSource, refreshSelected]);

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
  return {combined,searchCounts:searchCounts?.key===key ? searchCounts.value : undefined,openingSummary,summaryReady:summaryStarted.current || Boolean(snapshot),snapshot:effectiveSnapshot,sourceSnapshot,sourceMode,sourceAccessDenied,denySummary,summaryRevision,refresh,refreshSelected,detailLoading,detailError,loadMore,previousPage,hasPrevious:previousPages.length>0,pageOffset,pageNumber:previousPages.length+1,pagePending:pagePending || retryPending,retryRegister,pageError,pageRecovery,loadHistory,historyPending,historyError};
}
