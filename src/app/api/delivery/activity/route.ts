import { consoleCorrelationHeader, consoleCorrelationIdForRequest } from "../../../../console-integration/observability/console-operation-correlation.ts";
import { NextRequest, NextResponse } from "next/server";
import { readDeliveryActivity } from "../../../../domain-workspaces/delivery/server/delivery-activity-query.ts";
import { DeliveryOosError } from "../../../../domain-workspaces/delivery/server/delivery-oos-client.ts";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  const reference = consoleCorrelationIdForRequest(request);
  const headers = { "Cache-Control": "no-store", [consoleCorrelationHeader]: reference };
  const fetchImpl: typeof fetch = (url, init) => {
    const forwarded = new Headers(init?.headers);
    forwarded.set("x-correlation-id", reference);
    return fetch(url, { ...init, headers: forwarded });
  };
  try {
    return NextResponse.json(await readDeliveryActivity(request.nextUrl.searchParams, request.signal, {fetchImpl}), {headers});
  } catch (error) {
    const status = error instanceof DeliveryOosError && [400,401,403,409].includes(error.status) ? error.status : 503;
    return NextResponse.json({error:"Delivery activity could not be verified."}, {status,headers});
  }
}
