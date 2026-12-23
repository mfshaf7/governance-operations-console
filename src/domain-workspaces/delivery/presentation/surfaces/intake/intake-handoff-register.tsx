import {IntakeTabs} from "./intake-requests.tsx";
import type {IntakeRequests} from "../../../live-runtime/use-intake-requests.ts";
import { useEffect, useRef, useState } from "react";
import {
  TerasActionButton, TerasDialogMetadata, TerasEmptyState, TerasFilterBar, TerasLoadingState,
  TerasRecordCellText, TerasRecordControlLayout, TerasWorkReference, TerasRecordTable,
  TerasRegisterPagination, registerReadRecovery, TerasRegisterPanel, TerasSelectedPanel, TerasStatusPill, TerasTechnicalDetails,
  type TerasRecordTableColumn,
} from "@/teras";
import { focusedHandoff, intakeSearchLimit, type IntakeRow } from "../../../live-runtime/intake-register-contract.ts";
import type { IntakeRegisterState } from "../../../live-runtime/use-delivery-intake-register-page.ts";
import { IntakeReceiptDialog } from "./intake-receipt-dialog.tsx";

import { epic, sourceName, label, tone, handoffFacts, handoffReferences } from "./intake-handoff-view-model.ts";

export function IntakeHandoffRegister({requests,register:r, focus, onCloseFocus, onClearFocus, onOpenProposal}: {
  onOpenProposal?: (id:string) => void;
  requests:IntakeRequests; register: IntakeRegisterState; focus: {sourceId:string;token:number} | null; onCloseFocus:()=>void; onClearFocus:()=>void;
}) {
  const {selected, select} = r;
  const notice = useRef<HTMLDivElement>(null);
  const [inspect, setInspect] = useState<string | null>(null);
  const handled = useRef<number | null>(null);
  const rows = r.data?.rows ?? [];
  // Never infer uniqueness from a single page of a longer source search.
  const focused = focus && !r.hasNext ? focusedHandoff(rows, focus.sourceId) : null;
  const row = focus ? focused : selected ? rows.find(item=>item.delivery_id===selected) : rows[0];
  const removed = Boolean(r.data && !r.stale && !row && (focus ? handled.current === focus.token : selected));
  const detail = rows.find(item=>item.delivery_id===inspect);
  const open = (item: IntakeRow) => {select(item.delivery_id); setInspect(item.delivery_id);};
  function close() {
    setInspect(null);
    if (focus && handled.current===focus.token) onCloseFocus();
  }
  useEffect(()=>{
    if (!focus || !focused || r.pending || r.stale || handled.current === focus.token) return;
    handled.current = focus.token;
    open(focused);
  }, [focus, focused, r.pending, r.stale]);
  useEffect(()=>{
    if (inspect && !detail && !r.pending) setInspect(null);
    if (!removed) return;
    const frame = requestAnimationFrame(()=>notice.current?.focus());
    return ()=>cancelAnimationFrame(frame);
  },[inspect,detail,r.pending,removed]);

  const columns: TerasRecordTableColumn<IntakeRow>[] = [
    {header:"No.",intent:"index",key:"index",render:(_,i)=>String(r.offset+i+1).padStart(2,"0")},
    {header:"Linked Epic",intent:"primary",key:"source",render:item=>
      <TerasRecordCellText title={item.title} description={<><TerasWorkReference>{epic(item)}</TerasWorkReference>
        {" · "}{[sourceName(item),item.owner].filter(Boolean).join(" · ")}</>}/>},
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
      hideControls={Boolean(focus)} pending={r.pending} showProgress unavailable={Boolean(r.recovery)} recovery={recovery.footer}
      hasPrevious={r.hasPrevious} hasNext={r.hasNext} onPrevious={r.previous} onNext={r.next} nextLabel="Next" /> : undefined;
  const owners = [...new Set(["all", ...(r.data?.owners ?? []), r.owner])];
  return <>
    <TerasRecordControlLayout composition="fullscreen-register" data-delivery-surface-register="intake" mode="register-selected"
      register={<TerasRegisterPanel kicker="Intake" title="Intake register" actions={focus?undefined:<IntakeTabs requests={requests}/>}
        description={focus ? "Only the requested Epic is shown." : (r.stale?"Last verified results · Read-only. ":r.data?r.data.total+" matching. ":"")+"A link alone does not confirm a transfer."}
        statusLabel={r.stale ? "Read-only" : r.data ? focus ? (focused ? "1 matching" : "No exact match") : r.data.total+" matching" : r.pending ? "Loading" : "Unavailable"}
        statusTone={r.stale ? "stale" : r.data?"info":r.pending?"muted":"danger"}
        filterBar={focus ? <TerasActionButton emphasis="secondary" onClick={onClearFocus}>Back to register</TerasActionButton> : <TerasFilterBar search={{ariaLabel:"Search intake accepted sources",maxLength:intakeSearchLimit,placeholder:"Search title, repository or exact Epic (e.g. #38)",value:r.search,onValueChange:r.setSearch}}
          filters={[
            {label:"Filter origin",value:r.origin,onValueChange:r.setOrigin,options:[
              {value:"all",label:"All origins"},{value:"proposal",label:"Proposals"},{value:"prototype",label:"Prototype Studio"}]},
            {label:"Filter source repository",value:r.owner,onValueChange:r.setOwner,
              options:owners.map(value=>({value,label:value==="all"?"All repositories":value}))},
            {label:"Filter Intake status",value:r.status,onValueChange:value=>{
              if (value==="all" || value==="consumed" || value==="unverified") r.setStatus(value);
            },options:[{value:"all",label:"All statuses"},{value:"consumed",label:"Recorded"},{value:"unverified",label:"Receipt unverified"}]},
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
        removed ? <TerasEmptyState fill>
          <div role="alert" tabIndex={-1} ref={notice}>
            The selected Epic is no longer in these results. {focus || !rows.length ? "Return to the register or change the filters." : "Select another Epic to inspect it."}
          </div>
        </TerasEmptyState> :
        !row ? <TerasEmptyState fill>{r.recovery ? "Handoff details will appear here after the register loads." : "Adjust the filters to select a handoff."}</TerasEmptyState> :
        <TerasSelectedPanel selected variant="rich" kicker="Selected Epic"
        title={<><TerasWorkReference>{epic(row)}</TerasWorkReference>{" - "}{row.title}</>} tone={tone(row)}
        status={{label:label(row),tone:tone(row)}}
        description={r.stale ? "Showing the last verified link. Refresh to inspect it." : row.receipt_ref ? "Delivery recorded the transfer from " + sourceName(row) + "." :
          row.linked_proposal_ref ? "Both records link to each other. There is no matching transfer receipt." : "The transfer could not be verified from the available records."}
        action={{kicker:"Receipt",title:"Inspect source",description:"Check the link and any original receipt for this Epic.",
          node:<TerasActionButton disabled={r.stale} emphasis="secondary" onClick={()=>open(row)}>Inspect</TerasActionButton>}}>
        <TerasDialogMetadata ariaLabel="Selected handoff" items={handoffFacts(row)} />
        {row.receipt_ref ? <TerasTechnicalDetails summary="Source and receipt evidence">
          <TerasDialogMetadata ariaLabel="Handoff references" items={handoffReferences(row)} />
        </TerasTechnicalDetails> : null}
      </TerasSelectedPanel>}/>
    {detail ? <IntakeReceiptDialog key={JSON.stringify([detail.delivery_id,detail.receipt_ref,detail.source_ref,detail.linked_proposal_ref,detail.source_id,detail.title,detail.owner,detail.source_kind])}
      row={detail} onOpenProposal={onOpenProposal} recovery={r.stale ? r.recovery : undefined} pending={r.pending} onClose={close} focused={Boolean(focus)} onDenied={r.deny}
      onRefresh={()=>{setInspect(null);handled.current=null;r.retry();}}/> : null}
  </>;
}
