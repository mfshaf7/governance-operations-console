import { useEffect, useRef, useState } from "react";
import {
  TerasActionButton, TerasDialogMetadata, TerasEmptyState, TerasFilterBar, TerasLoadingState,
  TerasRecordCellText, TerasRecordControlLayout, TerasWorkReference, TerasRecordTable,
  TerasRegisterPagination, registerReadRecovery, TerasRegisterPanel, TerasSelectedPanel, TerasStatusPill, TerasTechnicalDetails,
  type TerasRecordTableColumn,
} from "@/teras";
import { focusedHandoff, type IntakeRow } from "../../../live-runtime/intake-register-contract.ts";
import type { IntakeRegisterState } from "../../../live-runtime/use-delivery-intake-register-page.ts";
import { IntakeReceiptDialog } from "./intake-receipt-dialog.tsx";

import { epic, source, label, tone, handoffFacts, handoffReferences } from "./intake-handoff-view-model.ts";

export function IntakeHandoffRegister({register:r, focus, onCloseFocus, onClearFocus}: {
  register: IntakeRegisterState; focus: {sourceId:string;token:number} | null; onCloseFocus:()=>void; onClearFocus:()=>void;
}) {
  const [selected, select] = useState<string | null>(null);
  const [inspect, setInspect] = useState<string | null>(null);
  const handled = useRef<number | null>(null);
  const rows = r.data?.rows ?? [];
  const focused = focus ? focusedHandoff(rows, focus.sourceId) : null;
  const row = focus ? focused : rows.find(item=>item.delivery_id===selected) ?? rows[0];
  const detail = rows.find(item=>item.delivery_id===inspect);
  const open = (item: IntakeRow) => {select(item.delivery_id); setInspect(item.delivery_id);};
  function close() {
    setInspect(null);
    if (focus && handled.current===focus.token) onCloseFocus();
  }
  useEffect(()=>{
    if (!focus || !focused || r.stale || handled.current === focus.token) return;
    handled.current = focus.token;
    open(focused);
  }, [focus, focused, r.stale]);
  useEffect(()=>{ if (inspect && !detail && !r.pending) setInspect(null); },[inspect,detail,r.pending]);

  const columns: TerasRecordTableColumn<IntakeRow>[] = [
    {header:"No.",intent:"index",key:"index",render:(_,i)=>String(r.offset+i+1).padStart(2,"0")},
    {header:"Handoff",intent:"primary",key:"source",render:item=>
      <TerasRecordCellText title={item.title} description={<><TerasWorkReference>{epic(item)}</TerasWorkReference>
        {" · "}{[source(item),item.owner].filter(Boolean).join(" · ")}</>}/>},
    {header:"Receipt status",intent:"status",key:"status",align:"center",render:item=>
      <TerasStatusPill wrap="nowrap" tone={tone(item)}>{label(item)}</TerasStatusPill>},
    {header:"Action",align:"center",intent:"action",key:"action",render:item=>
      <TerasActionButton disabled={r.stale} emphasis="secondary" onClick={event=>{event.stopPropagation();open(item);}}>Inspect</TerasActionButton>},
  ];
  const recovery = registerReadRecovery(focus ? Number(Boolean(focused)) : rows.length, r.recovery,
    { title: "Intake unavailable", denied: r.denied, pending: r.pending });
  const footer = !recovery.body && (recovery.footer || (!focus && r.data && rows.length)) ?
    <TerasRegisterPagination density="compact" label="Delivery Intake register"
      offset={r.offset} count={rows.length} page={r.page} total={r.data?.total}
      hideControls={Boolean(focus)} pending={r.pending} unavailable={Boolean(r.recovery)} recovery={recovery.footer}
      hasPrevious={r.hasPrevious} hasNext={r.hasNext} onPrevious={r.previous} onNext={r.next} nextLabel="Next" /> : undefined;
  const owners = [...new Set(["all", ...(r.data?.owners ?? []), r.owner])];
  return <>
    <TerasRecordControlLayout composition="fullscreen-register" data-delivery-surface-register="intake" mode="register-selected"
      register={<TerasRegisterPanel kicker="Intake" title="Intake register"
        description={focus ? "Only the requested handoff is shown." : "Successful handoffs appear here automatically. Resolve pending handoffs in Proposals or Prototype Studio."}
        statusLabel={r.stale ? "Read-only" : r.data ? focus ? (focused ? "1 matching" : "No exact match") : r.data.total+" matching" : r.pending ? "Loading" : "Unavailable"}
        statusTone={r.stale ? "stale" : r.data?"info":r.pending?"muted":"danger"}
        filterBar={focus ? <TerasActionButton emphasis="secondary" onClick={onClearFocus}>Back to register</TerasActionButton> : <TerasFilterBar search={{ariaLabel:"Search intake accepted sources",placeholder:"Search handoff, repository or Epic number",value:r.search,onValueChange:r.setSearch}}
          filters={[
            {label:"Filter origin",value:r.origin,onValueChange:r.setOrigin,options:[
              {value:"all",label:"All origins"},{value:"proposal",label:"Proposals"},{value:"prototype",label:"Prototype Studio"}]},
            {label:"Filter source repository",value:r.owner,onValueChange:r.setOwner,
              options:owners.map(value=>({value,label:value==="all"?"All repositories":value}))},
            {label:"Filter Intake status",value:r.status,onValueChange:value=>{
              if (value==="all" || value==="consumed" || value==="unverified") r.setStatus(value);
            },options:[{value:"all",label:"All statuses"},{value:"consumed",label:"Recorded"},{value:"unverified",label:"Unverified"}]},
          ]}/>}
        footer={footer}>
        {r.initial ? <TerasLoadingState fill label="Loading handoffs…" /> :
          recovery.body ? recovery.body :
          focus && !focused ? <TerasEmptyState fill>No matching handoff was found. Check the original Proposal or Prototype.</TerasEmptyState> :
          rows.length ? <TerasRecordTable profile="register" ariaLabel="Delivery intake" fill columns={columns} rows={focused ? [focused] : rows}
            getRowId={item=>item.delivery_id} onSelect={item=>select(item.delivery_id)} selectedRowId={row?.delivery_id ?? null}/> :
          <TerasEmptyState fill>No handoffs match these filters.</TerasEmptyState>}
      </TerasRegisterPanel>}
      selected={r.initial ? <TerasLoadingState fill label="Preparing handoff details…" skeleton="details" /> :
        !row ? <TerasEmptyState fill>{r.recovery ? "Handoff details will appear here after the register loads." : "Adjust the filters to select a handoff."}</TerasEmptyState> :
        <TerasSelectedPanel selected variant="rich" kicker="Selected handoff"
        title={<><TerasWorkReference>{epic(row)}</TerasWorkReference>{" - "}{row.title}</>} tone={tone(row)}
        status={{label:label(row),tone:tone(row)}}
        description={r.stale ? "Showing the last verified handoff. Refresh to inspect its receipt." : row.receipt_ref ? "Delivery received this handoff automatically." : "The Epic links to a source, but its receipt is unverified."}
        action={{kicker:"Receipt",title:"Review handoff",description:"Check where this work came from and inspect the original receipt.",
          node:<TerasActionButton disabled={r.stale} emphasis="secondary" onClick={()=>open(row)}>Inspect</TerasActionButton>}}>
        <TerasDialogMetadata ariaLabel="Selected handoff" items={handoffFacts(row)} />
        <TerasTechnicalDetails summary="Source and receipt evidence">
          <TerasDialogMetadata ariaLabel="Handoff references" items={handoffReferences(row)} />
        </TerasTechnicalDetails>
      </TerasSelectedPanel>}/>
    {detail ? <IntakeReceiptDialog key={JSON.stringify([detail.delivery_id,detail.receipt_ref,detail.source_ref,detail.source_id,detail.title,detail.owner])} row={detail} onClose={close} focused={Boolean(focus)} onDenied={r.deny}
      onRefresh={()=>{setInspect(null);handled.current=null;r.retry();}}/> : null}
  </>;
}
