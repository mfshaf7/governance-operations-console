import { ownerQueryFetch } from "../../../console-integration/server/owner-query-fetch.ts";
import { assertIntakeRegister, intakeSelection } from "../live-runtime/intake-register-contract.ts";
import { DeliveryOosError, deliveryOosRequest, resolveDeliveryOosConfig } from "./delivery-oos-client.ts";

export async function readDeliveryIntakeRegister(query: URLSearchParams, signal?: AbortSignal,
  options: {env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch} = {}) {
  try { intakeSelection(query); }
  catch { throw new DeliveryOosError("Choose valid Intake filters.", "delivery_intake_page_invalid", 400); }
  const params = new URLSearchParams(query);
  params.delete("view");
  const result = await deliveryOosRequest(resolveDeliveryOosConfig(options.env),
    "/v1/delivery-intake/register?" + params, { method: "GET" },
    ownerQueryFetch(signal, options.fetchImpl).fetchImpl, 75000, {
      authority: "operator-orchestration-service", sourceOwner: "workspace-delivery-art",
      recordRef: "openproject://projects/workspace-delivery-art/intake",
    });
  return { mode: "live", status: "current", projection: assertIntakeRegister(result, query) };
}
