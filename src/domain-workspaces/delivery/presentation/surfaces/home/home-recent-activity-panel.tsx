"use client";
import {useEffect,useState,useId,useRef} from "react";
import {TerasActionButton,TerasActionRow,TerasDialog,TerasDialogMetadata,TerasEmptyState,formatTimelineTimestamp,useTimelineContinuation,TerasLoadingIndicator,TerasFilterBar,TerasLoadingState,
 TerasPanel,TerasPanelHeader,TerasSegmentedControl,TerasTimeline,TerasTimelineItem,TerasTechnicalDetails,renderTerasWorkReferences} from "@/teras";
import type {DeliveryHomeTarget} from "./home-view-model.ts";
import {historySize, useActivityPage, type ActivityReturn} from "../../../live-runtime/use-delivery-intake-activity.ts";
import { TerasContentFrame, TerasContentRegion, TerasDetailGrid, TerasReadFailure, TerasRecordMetaText, TerasTrayStack } from "@/teras";

type Activity=ReturnType<typeof useActivityPage>;
type Open=(target:DeliveryHomeTarget,key:string,origin?:ActivityReturn)=>void;
const options=["All Delivery areas","Intake","Work Design","Refinement","PI Planning","Execution","Work items"].map((label,index)=>({label,value:index?label:"all"}));

function Events({read,selected,onSelect,inspector}:{read:Activity;inspector?:string;selected?:string;onSelect:(id:string)=>void}) {
  const denied=read.error==="denied";
  const {timeline,fallback,resume}=useTimelineContinuation({
    cursor:inspector?read.cursor:null, count:read.page?.events.length??0, offset:read.dropped,
    load:inspector&&!read.loading&&!read.error?read.loadMore:undefined,
  });
  if(read.error==="changed")return <TerasReadFailure label="Activity changed" detail="Start from the latest events."
    onRetry={read.refresh} retryLabel="Refresh first page"/>;
  if(read.loading&&!read.page)return <TerasLoadingState fill label="Loading Delivery activity…"/>;
  if(read.error&&!read.page)return <TerasReadFailure label={denied?"Activity access required":"Activity unavailable"}
    detail={denied?"Check your sign-in or permissions.":"Delivery activity couldn’t load."}
    onRetry={read.refresh} retryLabel={denied?"Check access again":"Retry"}/>;
  return <TerasContentFrame variant="standard">
    <div>{read.error?<TerasActionRow layout="split" end={<TerasActionButton busy={read.loading} onClick={inspector?read.loadMore:read.refresh}>Retry</TerasActionButton>}><div role="alert"><TerasRecordMetaText tone="danger">{inspector?"More events could not be loaded. Your current events are still shown.":"Refresh failed. Showing the last verified events."}</TerasRecordMetaText></div></TerasActionRow>:
      read.page?.partial?<TerasEmptyState>Some records couldn’t be verified. Available activity is shown below.</TerasEmptyState>:null}</div>
    {read.page?.events.length?<TerasContentRegion fill>
      <TerasTimeline ariaLabel="Delivery activity" frame="contained" {...timeline}>{read.page.events.map(event=>
        <TerasTimelineItem key={event.id} timestamp={event.time} label={event.title}
          detail={renderTerasWorkReferences(event.subject)} status={event.area} tone={event.outcome==="Needs review"?"warn":"info"}
          selection={{controls:inspector,label:event.title+" · "+event.subject,selected:selected===event.id,onSelect:()=>onSelect(event.id)}}/>)}</TerasTimeline>
      {fallback?<TerasActionRow spacing="compact"><TerasActionButton emphasis="secondary" size="table-compact" onClick={resume}>Continue history</TerasActionButton></TerasActionRow>:null}
    </TerasContentRegion>:<TerasEmptyState fill>No recorded activity matches this view.</TerasEmptyState>}
  </TerasContentFrame>;
}

function History({initial,onOpen,close,onDenied,origin}:{initial:string;onOpen:Open;close:()=>void;onDenied:()=>void;origin?:ActivityReturn}) {
  const [search,setSearch]=useState(origin?.search ?? "");
  const [query,commit]=useState(search.trim());
  const [area,setArea]=useState(origin?.area ?? "all");
  const [person,setPerson]=useState(origin?.person ?? "all");
  const [resume,setResume]=useState(origin);
  const restore=useRef(Boolean(origin));
  const inspector=useId();
  const [id,select]=useState(initial);
  useEffect(()=>{
    if (query === search.trim()) return;
    const timer = setTimeout(()=>{ resetPosition(); commit(search.trim()); },180);
    return ()=>clearTimeout(timer);
  },[search,query]);
  const read=useActivityPage(true,new URLSearchParams({view:"history",q:query,area,person}).toString(),resume);
  function resetPosition() { restore.current=false; setResume(undefined); select(""); }
  useEffect(()=>{if(read.error==="denied")onDenied()},[read.error,onDenied]);
  const match=read.page?.events.find(e=>e.id===id);
  const missing=Boolean(resume && id && read.page && !match);
  const event=missing ? undefined : match ?? read.page?.events[0];
  useEffect(()=>{
    if (!restore.current || !read.page) return;
    restore.current=false;
    const target=document.querySelector<HTMLButtonElement>('button[aria-controls="'+inspector+'"][aria-pressed="true"]');
    if(target) {target.focus({preventScroll:true});target.scrollIntoView({block:"nearest"});}
    else document.getElementById(inspector)?.focus();
  },[read.page,inspector]);
  const count=read.page?.events.length;
  const range=read.dropped ? "Events "+(read.dropped+1)+"–"+(read.dropped+(count??0)) :
    count!==undefined ? count+(count===1?" event":" events") : undefined;
  const hint=read.page&&read.loading?<><TerasLoadingIndicator /> Loading older events…</>:
    read.cursor&&!read.error?"Scroll down for older events.":"Select an event to view the exact record.";
  return <TerasDialog kicker="Delivery Home" open width="large" height="fill" title="Delivery activity history"
    description="Browse recorded changes by area or find your own work." contentOverflow="hidden" onClose={close}>
    <TerasDetailGrid variant="main-aside">
      <TerasPanel treatment="state" tone="info" frame="padded" layout="header-body" overflow="hidden">
        <TerasPanelHeader kicker="History" title="Activity timeline" description={<span aria-live="polite">{hint}</span>}
          statusLabel={range?<span role="status">{range}</span>:undefined} statusTone="info" />
        <TerasContentFrame variant="standard" gap="none">
          <TerasFilterBar search={{ariaLabel:"Search activity",placeholder:"Search by work item or action…",value:search,maxLength:128,onValueChange:setSearch}}
            filters={[{label:"Delivery area",value:area,options,onValueChange:value=>{resetPosition();setArea(value)}}]}
            action={<TerasSegmentedControl size="compact" ariaLabel="Activity scope" value={person}
              options={[{value:"all",label:"All activity"},{value:"mine",label:"My activity"}]} onValueChange={value=>{resetPosition();setPerson(value)}}/>}/>
          <Events read={read} inspector={inspector} selected={event?.id} onSelect={select}/>
        </TerasContentFrame>
      </TerasPanel>
      <TerasPanel id={inspector} tabIndex={-1} role="region" aria-label="Event details" treatment="rail" tone="info" frame="padded" spacing="normal" overflow="auto">
        {event?<div key={event.id}><TerasPanelHeader kicker="Selected event" title={event.title} description={event.subject}/>
          <TerasDialogMetadata ariaLabel="Selected event" items={[{label:"Area",value:event.area},{label:"Work item",value:event.subject},
            {label:"Recorded",value:formatTimelineTimestamp(event.time)},{label:"Recorded by",value:event.actor==="governance-operations-console"?"Console service":event.mine?"You":event.actor},{label:"Outcome",value:event.outcome}]}/>
          <TerasTrayStack topOffset="section"><TerasTechnicalDetails summary="Original evidence" items={[{label:"Event",value:event.id},{label:"Source",value:event.evidence}]}/></TerasTrayStack>
          <TerasActionRow spacing="normal"><TerasActionButton disabled={Boolean(read.error)} onClick={()=>{
            const position=read.dropped+(read.page?.events.indexOf(event) ?? 0);
            close();
            onOpen(event.target,event.id,event.target.surfaceId==="intake" ? {
              id:event.id,search:query,area,person,page:Math.floor(position/historySize),revision:read.page?.revision,
            } : undefined);
          }}>Open work item</TerasActionButton></TerasActionRow>
        </div>:<TerasEmptyState fill>{read.error?"Event details unavailable.":missing?<span role="status">The previous event is no longer in this list. Select another event.</span>:"Select a recorded event."}</TerasEmptyState>}
      </TerasPanel>
    </TerasDetailGrid>
  </TerasDialog>;
}

export function DeliveryHomeRecentActivityPanel({activity,onOpen,origin}:{activity:Activity;onOpen:Open;origin?:ActivityReturn}) {
  const [returnTo,reset]=useState(origin);
  const [selected,select]=useState<string|null>(origin?.id ?? null);
  const denied=activity.error==="denied";
  useEffect(()=>{if(denied){select(null);reset(undefined)}},[denied]);
  return <TerasPanel fit="fill" frame="padded" treatment="neutral" layout="header-body" overflow="hidden" spacing="normal">
    <TerasPanelHeader kicker="Delivery activity" title="Recent activity" description="See what changed across Delivery and return to related work."
      actionsLayout="inline" actions={<TerasActionButton emphasis="secondary" disabled={denied} onClick={()=>select("")}>See full history</TerasActionButton>}/>
    <Events read={activity} onSelect={select}/>
    {!denied&&selected!==null?<History initial={selected} origin={returnTo} onOpen={onOpen} close={()=>{select(null);reset(undefined)}} onDenied={activity.invalidate}/>:null}
  </TerasPanel>;
}
