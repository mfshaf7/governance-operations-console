import { NextRequest, NextResponse } from "next/server";
import { authorizeConsoleMutation } from "@/console-integration/identity/server/console-session-authorization";
import {
  consoleCorrelationHeader,
  consoleCorrelationIdForRequest,
} from "../../../../../console-integration/observability/console-operation-correlation.ts";
import {
  deliveryOosRequest,
  resolveDeliveryOosConfig,
  DeliveryOosError,
} from "../../../../../domain-workspaces/delivery/server/delivery-oos-client.ts";
import {
  intakeId,
  requestResult,
  verifyIntakeRequest,
} from "../../../../../domain-workspaces/operation-contracts/delivery-request.ts";

export const dynamic = "force-dynamic";
const path = "/v1/delivery-intake/requests";
async function handle(request: NextRequest, write: boolean) {
  const ref = consoleCorrelationIdForRequest(request);
  const headers = { "Cache-Control": "no-store", [consoleCorrelationHeader]: ref };
  try {
    const config = resolveDeliveryOosConfig();
    if (!write) {
      const query = request.nextUrl.searchParams;
      const result = await deliveryOosRequest(
        config,
        path + "?" + query,
        { method: "GET", headers: { "x-correlation-id": ref } },
        fetch,
        12000,
        {
          authority: "operator-orchestration-service",
          sourceOwner: "operator-orchestration-service",
          recordRef: "oos://delivery-intake/requests",
        },
      );
      return NextResponse.json(requestResult(result, query), { headers });
    }
    const command = await request.json().catch(() => null);
    if (
      !intakeId(command?.id) ||
      !["accept", "decline", "withdraw"].includes(command.action) ||
      Object.keys(command).some((k) => !["id", "action", "reason"].includes(k)) ||
      (command.action === "decline"
        ? typeof command.reason !== "string" || !command.reason.trim() || command.reason.length > 500
        : command.reason !== undefined)
    ) {
      return NextResponse.json({ error: "Check the decision and reason." }, { status: 400, headers });
    }
    const result = verifyIntakeRequest(
      await deliveryOosRequest(
        config,
        "/v1/delivery-intake/decisions",
        { method: "POST", body: JSON.stringify(command) },
        fetch,
        75000,
      ),
    );
    if (
      result.id !== command.id ||
      result.status !==
        (command.action === "accept" ? "accepted" : command.action === "decline" ? "declined" : "withdrawn")
    )
      throw Error();
    return NextResponse.json(result, { headers });
  } catch (error) {
    const status =
      error instanceof DeliveryOosError && [400, 401, 403, 404, 409].includes(error.status) ? error.status : 503;
    const message =
      status === 403 || status === 401
        ? "Check your sign-in and access to Delivery."
        : status === 409
          ? "The source or decision changed, or a required check failed. Reload Intake and review the source."
          : write
            ? "The result could not be confirmed. Check Intake before trying again."
            : "Delivery requests could not be loaded.";
    return NextResponse.json({ error: message }, { status, headers });
  }
}
export function GET(request: NextRequest) {
  return authorizeConsoleMutation(request, () => handle(request, false));
}
export function POST(request: NextRequest) {
  return authorizeConsoleMutation(request, () => handle(request, true));
}
