import { consoleCorrelationHeader, consoleCorrelationIdForRequest } from "../../../../console-integration/observability/console-operation-correlation.ts";
import { NextRequest, NextResponse } from "next/server";
import { readCanonicalDeliveryIntake } from "../../../../domain-workspaces/delivery/server/delivery-workspace-oos-client.ts";
import { deliveryOosConfigured } from "../../../../domain-workspaces/delivery/server/delivery-oos-client.ts";
import { DeliveryOosError } from "../../../../domain-workspaces/delivery/server/delivery-oos-client.ts";
import {readDeliveryIntakeRegister} from "../../../../domain-workspaces/delivery/server/delivery-intake-register-query.ts";
import { ownerQueryFetch } from "../../../../console-integration/server/owner-query-fetch.ts";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  const reference = consoleCorrelationIdForRequest(request);
  const headers = { "Cache-Control": "no-store", [consoleCorrelationHeader]: reference };
  const fetchImpl: typeof fetch = (url, init) => {
    const forwarded = new Headers(init?.headers);
    forwarded.set("x-correlation-id", reference);
    return fetch(url, { ...init, headers: forwarded });
  };
  if (!deliveryOosConfigured()) return NextResponse.json({ mode: "disconnected-preview", projection: null }, { headers });
  try {
    const query=request.nextUrl.searchParams;
    if(query.get("view")==="register")return NextResponse.json(await readDeliveryIntakeRegister(query,request.signal,{fetchImpl}),{headers});
    const page=Number(query.get("page")??1),deliveryId=query.get("delivery_id")??undefined,search=query.get("search")??"";
    const scope=query.get("scope"), owner=ownerQueryFetch(request.signal,fetchImpl);
    if(!Number.isSafeInteger(page)||page<1||page>100000||search.length>200||(deliveryId!==undefined&&!/^delivery-[1-9][0-9]*$/.test(deliveryId))||
        (scope!==null && (scope!=="operating" || deliveryId !== undefined || search !== "")))return NextResponse.json({error:"Invalid bounded Intake read."},{headers,status:400});
    return NextResponse.json({ mode: "live", projection: await readCanonicalDeliveryIntake({page,deliveryId,search,fetchImpl:owner.fetchImpl,
      ...(scope==="operating"?{intakeScope:scope}:{})}), error: null }, { headers });
  }
  catch (error) { return NextResponse.json({ mode: "live", projection: null, error: "Original Intake evidence is unavailable; no empty-source claim is made." }, { headers, status: error instanceof DeliveryOosError && [400,401,403,409].includes(error.status) ? error.status : 503 }); }
}
