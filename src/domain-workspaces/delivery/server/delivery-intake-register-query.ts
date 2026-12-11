import {ownerQueryFetch} from "../../../console-integration/server/owner-query-fetch.ts";
import {scanRegisterPage} from "../../../console-integration/server/scan-register-page.ts";
import {projectDeliveryIntakeRecord} from "../live-runtime/delivery-history-projection.ts";
import type {DeliveryIntakeRecord} from "../live-runtime/delivery-history-live-contract.ts";
import {readCanonicalDeliveryIntake} from "./delivery-workspace-oos-client.ts";
import {DeliveryOosError} from "./delivery-oos-client.ts";

export async function readDeliveryIntakeRegister(query:URLSearchParams,signal?:AbortSignal,options:{env?:NodeJS.ProcessEnv;fetchImpl?:typeof fetch}={}) {
  const selection={query:(query.get("q")??"").trim().toLowerCase(),owner:query.get("owner")??"all",status:query.get("status")??"all"};
  if([...query.keys()].some(key=>!["view","q","owner","status","cursor"].includes(key)||query.getAll(key).length!==1)||selection.query.length>128||selection.owner.length>256||!["all","consumed","unverified","needs_consume","consume_failed"].includes(selection.status))throw new DeliveryOosError("Select a valid Intake search and page.","delivery_intake_page_invalid",400);
  const owner=ownerQueryFetch(signal,options.fetchImpl);
  type Entry = { kind: "receipt"; receipt: DeliveryIntakeRecord } | { kind: "issue"; issue: { target_ref: string; detail: string } };
  const epicId = /^(?:delivery-|epic\s+#?|#)([1-9][0-9]*)$/i.exec(selection.query)?.[1];
  const page=await scanRegisterPage<Entry>({signal:owner.signal,selection,cursor:query.get("cursor"),
    identity:entry=>entry.kind==="receipt"?`receipt:${entry.receipt.source_id}`:`issue:${entry.issue.target_ref}`,
    readPage:async cursor=>{
      if(cursor!==null&&!/^[1-9][0-9]{0,4}$/.test(cursor))throw new DeliveryOosError("Refresh the first Intake page.","delivery_intake_page_invalid",400);
      const number=Number(cursor??1);
      const deliveryId = epicId ? `delivery-${epicId}` : undefined;
      const value = await readCanonicalDeliveryIntake({...options,fetchImpl:owner.fetchImpl,page:number,deliveryId}).catch(error => {
        if (deliveryId && error instanceof DeliveryOosError && error.status === 404 && error.code === "delivery_not_found") return null;
        throw error;
      });
      if (!value) return { records: [], next_cursor: null };
      if(value.page?.number!==number||typeof value.page.has_more!=="boolean")throw new DeliveryOosError("The Intake owner could not confirm continuation.","delivery_intake_page_unavailable",503);
      if (deliveryId && (value.page.has_more || value.sources.some(row => row.delivery_id !== deliveryId))) {
        throw new DeliveryOosError("The Intake owner returned a different package.","delivery_intake_page_invalid",502);
      }
      const records: Entry[] = [
        ...value.sources.map(receipt => ({ kind: "receipt" as const, receipt })),
        ...value.issues.map(issue => ({ kind: "issue" as const, issue })),
      ];
      return {records,next_cursor:value.page.has_more?String(number+1):null};
    },matches:entry=>{
      if (entry.kind === "issue") {
        return ["all", "unverified"].includes(selection.status) && selection.owner === "all" &&
          (!selection.query || entry.issue.target_ref.endsWith(`/${epicId}`));
      }
      const row=projectDeliveryIntakeRecord(entry.receipt);
      return (selection.owner==="all"||row.owner===selection.owner)&&(selection.status==="all"||selection.status===row.intake_status)&&(!selection.query||Boolean(epicId)||[row.accepted_source_id,row.delivery_package_id,row.gate_summary,row.owner,row.source_ref,row.status_label,row.summary,row.title,...row.evidence_refs].join(" ").toLowerCase().includes(selection.query));
    }});
  const sources = page.records.flatMap(entry => entry.kind === "receipt" ? [projectDeliveryIntakeRecord(entry.receipt)] : []);
  const issues = page.records.flatMap(entry => entry.kind === "issue" ? [entry.issue] : []);
  return {mode:"live",status:"current",sources,issues,page:{selection,next_cursor:page.next_cursor,total:null},error:null};
}
