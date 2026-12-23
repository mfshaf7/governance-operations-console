import { useEffect, useState } from "react";
import {
  TerasActionButton, TerasActionRow, TerasReadNotice, TerasReadFailure, TerasDetailGrid, TerasLoadingState, TerasDialogMetadata,
  TerasDialog, TerasPanel, TerasPanelHeader, TerasTechnicalDetails, TerasTrayStack,
} from "@/teras";
import { assertDeliveryIntakeSnapshot, type DeliveryIntakeRecord } from "../../../live-runtime/delivery-history-live-contract.ts";
import type { IntakeRegisterState } from "../../../live-runtime/use-delivery-intake-register-page.ts";
import type { IntakeRow } from "../../../live-runtime/intake-register-contract.ts";

import { requestFacts, sourceFacts, originalReferences, receiptFacts, receiptReferences, originalProposal, sourceName } from "./intake-handoff-view-model.ts";

type Evidence = { receipt: DeliveryIntakeRecord | null; state:"recorded" | "link-only" | "conflict" | "unverified" | "changed" | "failed" };
export function IntakeReceiptDialog({row, onClose, onDenied, onRefresh, focused, onOpenProposal, recovery, pending}: {
  recovery: IntakeRegisterState["recovery"]; pending:boolean; onOpenProposal?: (id:string) => void;
  row: IntakeRow; focused: boolean; onClose:()=>void; onDenied:(reference:string|null)=>void; onRefresh:()=>void;
}) {
  const [result, setResult] = useState<Evidence | null>(null);
  const [reference, setReference] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const {delivery_id:id, source_id:source, receipt_ref:receipt, source_kind:kind, source_ref:ref} = row;
  const proposal = originalProposal(row);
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
        const issue = value.issues[0];
        if (issue?.reason === "conflict") setResult({state:"conflict",receipt:null});
        else if (item ? item.source_kind !== kind || item.source_id !== source || item.receipt_ref !== receipt ||
            item.source_ref !== ref || item.title !== row.title || item.owner_repo !== row.owner : receipt !== null || issue.linked_proposal_ref !== row.linked_proposal_ref) setResult({state:"changed",receipt:null});
        else setResult(item ? {state:"recorded",receipt:item} : {state:issue.reason === "link-only" ? "link-only" : "unverified",receipt:null});
      } catch {
        if (!controller.signal.aborted) setResult({state:"failed",receipt:null});
      }
    }
    const start = window.setTimeout(load, 0);
    return () => { window.clearTimeout(start); controller.abort(); };
  },[attempt,id,kind,source,receipt,ref,target,onDenied,row.title,row.owner,row.linked_proposal_ref]);
  const data = result?.receipt;
  const linked = result?.state === "link-only";
  const conflict = result?.state === "conflict";
  const problem=result?.state==="failed"||result?.state==="changed";
  return <TerasDialog open contentOverflow="auto" height="content" width={problem?"compact":"medium"} kicker="Intake"
    description="Check the source of this Epic and whether a transfer was recorded."
    title="Handoff summary" onClose={onClose}
    actions={<TerasActionRow>
      <TerasActionButton emphasis="secondary" onClick={onClose}>{focused ? "Back to Home" : "Back to Intake"}</TerasActionButton>
      {onOpenProposal && proposal && !recovery && (data || linked) ?
        <TerasActionButton onClick={()=>onOpenProposal(proposal)}>Open {sourceName(row)}</TerasActionButton> : null}
    </TerasActionRow>}>
    {recovery ? <TerasReadNotice title="The register could not be refreshed" reason={recovery.message}
      label={recovery.label} onRetry={recovery.onRetry} busy={pending} tone="warn"/> : null}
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
              <TerasDialogMetadata ariaLabel="Handoff details" items={sourceFacts(conflict ? {...row,source_ref:null,linked_proposal_ref:undefined} : row,data??null)} />
            </TerasTrayStack>
          </TerasPanel>
          <TerasPanel frame="padded" treatment="rail" tone={data ? "ok" : linked ? "info" : "warn"}>
            <TerasPanelHeader kicker="Receipt" title={data ? "Received by Delivery" : linked ? "Linked without a receipt" : conflict ? "Records disagree" : "Receipt unverified"}
              description={data ? "The original receipt confirms this transfer." :
                linked ? "Open the original Proposal to review the decision behind this work." :
                conflict ? "The source and Epic refer to different work. Check both records before taking action." :
                "There is not enough evidence to confirm the transfer. A missing receipt alone does not mean it failed."} />
            <TerasTrayStack spacing="loose" topOffset="section">
              {data ? <>
                <TerasDialogMetadata ariaLabel="Receipt details" items={receiptFacts(data)} />
                <TerasTechnicalDetails summary="Original evidence" items={[...originalReferences(data),...receiptReferences(data)]}/>
              </> : linked ? <TerasDialogMetadata ariaLabel="Link details" items={[
                {label:"Source link",value:"Confirmed in both records"}, {label:"Transfer",value:"No receipt on file"},
              ]}/> : null}
            </TerasTrayStack>
          </TerasPanel>
        </TerasDetailGrid>}
  </TerasDialog>;
}
