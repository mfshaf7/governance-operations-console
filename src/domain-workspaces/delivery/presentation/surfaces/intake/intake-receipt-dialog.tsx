import { useEffect, useState } from "react";
import {
  TerasActionButton, TerasContentTray, TerasReadFailure, TerasDetailGrid, TerasLoadingState, TerasDialogMetadata,
  TerasDialog, TerasPanel, TerasPanelHeader, TerasTechnicalDetails, TerasTrayStack,
} from "@/teras";
import { assertDeliveryIntakeSnapshot, type DeliveryIntakeRecord } from "../../../live-runtime/delivery-history-live-contract.ts";
import type { IntakeRow } from "../../../live-runtime/intake-register-contract.ts";

import { requestFacts, sourceFacts, handoffReferences, originalReferences, receiptFacts, receiptReferences, source as sourceLabel } from "./intake-handoff-view-model.ts";

type Evidence = { receipt: DeliveryIntakeRecord | null; state:"recorded" | "unverified" | "changed" | "failed" };
export function IntakeReceiptDialog({row, onClose, onDenied, onRefresh, focused}: {
  row: IntakeRow; focused: boolean; onClose:()=>void; onDenied:(reference:string|null)=>void; onRefresh:()=>void;
}) {
  const [result, setResult] = useState<Evidence | null>(null);
  const [reference, setReference] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const {delivery_id:id, source_id:source, receipt_ref:receipt, source_kind:kind, source_ref:ref} = row;
  const target = "openproject://work_packages/" + id.slice(9);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/delivery/intake?delivery_id=" + id, {
          cache:"no-store", signal:AbortSignal.any([controller.signal, AbortSignal.timeout(80000)]),
        });
        if (controller.signal.aborted) return;
        if (response.status === 403 || response.status === 401) { onDenied(response.headers.get("x-console-correlation-id")); return; }
        setReference(response.headers.get("x-console-correlation-id"));
        if (!response.ok) throw Error();
        const body = await response.json();
        const value = assertDeliveryIntakeSnapshot(body.projection);
        const item = value.sources[0];
        if (body.mode !== "live" || value.page?.number !== 1 || value.page.has_more ||
            value.inspected_target_refs?.length !== 1 || value.inspected_target_refs[0] !== target ||
            value.sources.length + value.issues.length !== 1 ||
            (item ? item.delivery_id !== id : value.issues[0].target_ref !== target)) throw Error();
        if (controller.signal.aborted) return;
        if (item ? item.source_kind !== kind || item.source_id !== source || item.receipt_ref !== receipt ||
            item.source_ref !== ref || item.title !== row.title || item.owner_repo !== row.owner : receipt !== null) setResult({state:"changed",receipt:null});
        else setResult(item ? {state:"recorded",receipt:item} : {state:"unverified",receipt:null});
      } catch {
        if (!controller.signal.aborted) setResult({state:"failed",receipt:null});
      }
    }
    const start = window.setTimeout(load, 0);
    return () => { window.clearTimeout(start); controller.abort(); };
  },[attempt,id,kind,source,receipt,ref,target,onDenied,row.title,row.owner]);
  const data = result?.receipt;
  const problem=result?.state==="failed"||result?.state==="changed";
  return <TerasDialog open contentOverflow="auto" height="content" width={problem?"compact":"medium"} kicker="Intake"
    description="Review the source and its original Intake receipt."
    title="Handoff summary" onClose={onClose}
    actions={<TerasActionButton emphasis="secondary" onClick={onClose}>{focused ? "Back to Home" : "Back to Intake"}</TerasActionButton>}>
    {!result ? <TerasLoadingState skeleton="details" label="Checking the original receipt…" /> :
      problem ? <TerasReadFailure label={result.state === "changed" ? "The handoff changed" : "Receipt unavailable"}
          detail={result.state === "changed" ? "Refresh the register to check this handoff again." : "We couldn’t check the original evidence."}
          retryLabel={result.state === "changed" ? "Refresh register" : "Retry"}
          onRetry={result.state === "changed" ? onRefresh : ()=>{setResult(null); setReference(null); setAttempt(a=>a+1);}}>
          {reference ? <TerasTechnicalDetails items={requestFacts(reference)}/> : null}
        </TerasReadFailure> :
        <TerasDetailGrid variant="paired">
          <TerasPanel frame="padded" treatment="neutral">
            <TerasPanelHeader kicker="Source" title={row.title}
              description="Where the work came from and which Delivery item it links to." />
            <TerasTrayStack topOffset="section">
              <TerasDialogMetadata ariaLabel="Handoff details" items={sourceFacts(row,data??null)} />
            </TerasTrayStack>
          </TerasPanel>
          <TerasPanel frame="padded" treatment="rail" tone={data ? "ok" : "warn"}>
            <TerasPanelHeader kicker="Receipt" title={data ? "Received by Delivery" : "Receipt unverified"}
              description={data ? "See the receipt date, who recorded it and the original evidence." :
                "The original receipt could not be verified. This does not prove the transfer failed."} />
            <TerasTrayStack spacing="loose" topOffset="section">
              {data ? <TerasDialogMetadata ariaLabel="Receipt details" items={receiptFacts(data)} /> :
                <TerasContentTray kicker="Where to check" title={sourceLabel(row)}
                description="Check the original handoff before attempting another transfer." />}
              <TerasTechnicalDetails summary="Original evidence" items={data ? [...originalReferences(data),...receiptReferences(data)] : handoffReferences(row)}/>
            </TerasTrayStack>
          </TerasPanel>
        </TerasDetailGrid>}
  </TerasDialog>;
}
