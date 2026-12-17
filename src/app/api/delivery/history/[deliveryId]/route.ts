import { DeliveryOosError } from "../../../../../domain-workspaces/delivery/server/delivery-oos-client.ts";
import { consoleCorrelationHeader, consoleCorrelationIdForRequest } from "../../../../../console-integration/observability/console-operation-correlation.ts";
import { NextResponse } from "next/server";
import { readCanonicalDeliveryHistory } from "../../../../../domain-workspaces/delivery/server/delivery-workspace-oos-client.ts";
export const dynamic = "force-dynamic";
export async function GET(request: Request, context: {params:Promise<{deliveryId:string}>}) {
  const reference = consoleCorrelationIdForRequest(request);
  const headers = { "Cache-Control": "no-store", [consoleCorrelationHeader]: reference };
  const fetchImpl: typeof fetch = (url, init) => {
    const forwarded = new Headers(init?.headers);
    forwarded.set("x-correlation-id", reference);
    return fetch(url, { ...init, headers: forwarded });
  };
  const activityPage=Number(new URL(request.url).searchParams.get("activity_page")??1);
  if(!Number.isSafeInteger(activityPage)||activityPage<1||activityPage>100000)return NextResponse.json({error:"Activity page is invalid."},{headers,status:400});
  try { const {deliveryId}=await context.params;return NextResponse.json({mode:"live",status:"current",projection:await readCanonicalDeliveryHistory(deliveryId,{activityPage,fetchImpl}),error:null},{headers}); }
  catch (error) {
    const status = error instanceof DeliveryOosError && [401,403].includes(error.status) ? error.status : 503;
    return NextResponse.json({mode:"live",status:"offline",projection:null,error:status===503 ? "History is unavailable." : "Access denied."},{headers,status});
  }
}
