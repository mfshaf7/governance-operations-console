import { ownerQueryFetch } from "../../../console-integration/server/owner-query-fetch.ts";
import { DeliveryOosError, deliveryOosRequest, resolveDeliveryOosConfig } from "./delivery-oos-client.ts";
import type { DeliveryEvent } from "../live-runtime/use-delivery-intake-activity.ts";

const targets = new Map([["Intake","intake"], ["Work Design","work-design"], ["Refinement","refinement"],
  ["PI Planning","pi-planning"], ["Execution","execution-board"], ["Work items","execution-board"]]);
const revision = /^sha256:[0-9a-f]{64}$/;
const text = (v:unknown,n:number) => typeof v === "string" && v.trim().length > 0 && v.length <= n && !/[\u0000-\u001f]/.test(v);
function validate(query: URLSearchParams) {
  const {view,page,limit,area,q,person,revision:version} = Object.fromEntries(query);
  const recent = view === "recent";
  const allowed = recent ? ["view","limit"] : ["view","limit","area","q","person","page","revision"];
  if ([...query.keys()].some(key => !allowed.includes(key) || query.getAll(key).length !== 1) ||
    (recent ? limit !== "8" : view !== "history" || limit !== "20" || !/^(0|[1-9]\d{0,4})$/.test(page) ||
      (area !== "all" && !targets.has(area)) || !["all","mine"].includes(person) || typeof q !== "string" ||
      q.length > 128 || (page === "0" ? version !== undefined : !revision.test(version)))) {
    throw new DeliveryOosError("Choose valid activity filters.", "delivery_activity_invalid", 400);
  }
  return {offset:recent ? 0 : Number(page)*20, limit:Number(limit), area, person, q:q?.trim().toLowerCase(), version};
}

type Activity = {schema_version:number;workflow_id:string;mutation_authority:string;projected_at:string;revision:string;
  events:DeliveryEvent[];offset:number;limit:number;partial:boolean;more:boolean;handoff_total:number|null};

export async function readDeliveryActivity(query:URLSearchParams, signal?:AbortSignal,
  options:{env?:NodeJS.ProcessEnv;fetchImpl?:typeof fetch} = {}) {
  const scope = validate(query);
  const config = resolveDeliveryOosConfig(options.env);
  const page = await deliveryOosRequest(config,"/v1/delivery-activity?"+query,
    {method:"GET",headers:{"x-oos-operator-id":config.operatorId}},ownerQueryFetch(signal,options.fetchImpl).fetchImpl,14000,
    {authority:"operator-orchestration-service",sourceOwner:"workspace-delivery-art",
      recordRef:"openproject://projects/workspace-delivery-art/activity"}) as Activity;
  const invalid = () => new DeliveryOosError("Activity did not match this request.","delivery_activity_invalid",502);
  if (page?.schema_version !== 1 || page.workflow_id !== "delivery-activity" || page.mutation_authority !== "none" ||
      !revision.test(page.revision) || (scope.version && page.revision !== scope.version) ||
      !Number.isFinite(Date.parse(page.projected_at)) || page.limit !== scope.limit || page.offset !== scope.offset ||
      typeof page.more !== "boolean" || typeof page.partial !== "boolean" || !Array.isArray(page.events) ||
      (page.partial ? page.handoff_total !== null : !Number.isSafeInteger(page.handoff_total) || Number(page.handoff_total)<0) ||
      page.events.length > scope.limit || (page.more && page.events.length !== scope.limit) ||
      new Set(page.events.map(e=>e?.id)).size !== page.events.length) throw invalid();
  const events = page.events.map((event,i) => {
    const {id,area,title,subject,actor,time,evidence,mine,outcome,target} = event;
    const match = /^Epic #([1-9]\d*) - .+/.exec(subject);
    const item = "delivery-"+match?.[1];
    const prior = page.events[i-1];
    if (!match || !text(subject,560) || !text(title,120) || !text(actor,256) || !text(evidence,1024) ||
        !/^activity-[a-f0-9]{64}$/.test(id) || !Number.isFinite(Date.parse(time)) || new Date(time).toISOString() !== time ||
        (prior && (time > prior.time || (time === prior.time && id <= prior.id))) ||
        typeof mine !== "boolean" || !["Recorded","Needs review"].includes(outcome) ||
        !targets.has(area) || target?.surfaceId !== targets.get(area) ||
        (area === "Intake" ? target.sourceId !== item : target.packageId !== item) ||
        (target.planningIncrement !== undefined && !text(target.planningIncrement,128)) ||
        (scope.area && scope.area !== "all" && area !== scope.area) || (scope.person === "mine" && !mine) ||
        (scope.q && !(subject+" "+title).toLowerCase().includes(scope.q))) throw invalid();
    const bound = area === "Intake" ? {surfaceId:"intake",sourceId:item} :
      {surfaceId:target.surfaceId,packageId:item,planningIncrement:target.planningIncrement};
    return {id,area,title,subject,actor,time,evidence,mine,outcome,target:bound};
  });
  return {events,partial:page.partial,more:page.more,revision:page.revision,handoff_total:page.handoff_total};
}
