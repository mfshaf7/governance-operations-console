import {readDeliveryRegister} from "../../../../domain-workspaces/delivery/server/delivery-register-query.ts";
import { readDeliveryExecutionParent, readDeliveryExecutionPI } from "../../../../domain-workspaces/delivery/server/delivery-execution-pi-query.ts";
import { NextResponse } from "next/server";
import { readCanonicalDeliveryInventory, readCanonicalDeliveryOperatingSummary } from "../../../../domain-workspaces/delivery/server/delivery-workspace-oos-client.ts";
import { deliveryOosConfigured, DeliveryOosError } from "../../../../domain-workspaces/delivery/server/delivery-oos-client.ts";
import { readCatalogProjection } from "../../../../domain-workspaces/delivery/server/refinement-catalog-oos-client.ts";
import { catalogReadModelFromProjection } from "../../../../domain-workspaces/delivery/live-runtime/catalog-live-contract.ts";
import { consoleCorrelationHeader, consoleCorrelationIdForRequest } from "../../../../console-integration/observability/console-operation-correlation.ts";
import { ownerQueryFetch } from "../../../../console-integration/server/owner-query-fetch.ts";
import { currentPlanningIncrement } from "../../../../domain-workspaces/delivery/work-model/catalog/planning-calendar.ts";
import { targetPiCatalogId } from "../../../../domain-workspaces/delivery/work-model/catalog/catalog-selectors.ts";

export const dynamic = "force-dynamic";

export async function GET(request:Request) {
  const reference = consoleCorrelationIdForRequest(request);
  const headers = { "Cache-Control": "no-store", [consoleCorrelationHeader]: reference };
  const query = new URL(request.url).searchParams;
  const view = query.get("view");
  const started = Date.now();
  let readStep = "inventory";
  const owner = ownerQueryFetch(request.signal, (url, init) => {
    const forwarded = new Headers(init?.headers);
    forwarded.set("x-correlation-id", reference);
    return fetch(url, { ...init, headers: forwarded });
  });
  if (!deliveryOosConfigured()) return NextResponse.json({ mode: "disconnected-preview", projection: null, error: null }, { headers });
  try {
    if (view === "register") {
      readStep = "register";
      return NextResponse.json(await readDeliveryRegister(query, request.signal), { headers });
    }
    if (view === "execution-pi") {
      readStep = "execution-board";
      const projection = await readDeliveryExecutionPI(query, request.signal);
      return NextResponse.json({ mode: "live", status: "current", projection, error: null }, { headers });
    }
    if (view === "execution-item") {
      readStep = "execution-item";
      const projection = await readDeliveryExecutionParent(query, request.signal);
      return NextResponse.json({ mode: "live", status: "current", projection, error: null }, { headers });
    }
    const summaryView = query.get("view");
    if ((summaryView === "operating-summary" || summaryView === "retained-summary") && query.size === 1) {
      readStep = "package-counts";
      const summaryScope = summaryView === "operating-summary" ? "operating" : "retained";
      return NextResponse.json({ mode: "live", projection: await readCanonicalDeliveryOperatingSummary({ summaryScope, fetchImpl: owner.fetchImpl }), error: null }, { headers });
    }
    if (query.get("view") === "planning") {
      const selectedPI = query.get("pi");
      const focus = query.get("focus");
      const fresh = query.get("fresh") === "1";
      if ([...query.keys()].some(key => !["view","pi","focus","fresh"].includes(key) || query.getAll(key).length !== 1) ||
          selectedPI !== null && (!/^PI-\d{4}-\d{2}$/.test(selectedPI) || focus !== null) ||
          focus !== null && !/^delivery-[1-9][0-9]*$/.test(focus) || query.has("fresh") && !fresh) {
        return NextResponse.json({ mode: "live", projection: null, error: "Select a valid PI Planning view." }, { headers, status: 400 });
      }
      readStep = "planning-calendar";
      const catalog = catalogReadModelFromProjection(await readCatalogProjection({ fetchImpl: owner.fetchImpl }));
      const increments = catalog.values.filter(value => value.catalog_item_id === targetPiCatalogId &&
        ["active", "admitted"].includes(value.lifecycle_state) && /^PI-\d{4}-\d{2}$/.test(value.value_key));
      const pi = increments.some(value => value.value_key === selectedPI) ? selectedPI
        : currentPlanningIncrement(catalog.values) ?? increments[0]?.value_key;
      readStep = focus ? "focused-planning" : "pi-planning";
      const inventory = await readCanonicalDeliveryInventory({
        planning: true, ...(focus ? { planningFocus: focus } : pi ? { planningPI: pi } : {}),
        refreshPlanning: fresh, fetchImpl: owner.fetchImpl,
      });
      return NextResponse.json({ mode: "live", projection: { ...inventory, catalog }, error: null }, { headers });
    }
    const attention = query.get("view") === "attention";
    const operating = attention || query.get("view") === "operating";
    if (query.size && (!operating || query.size !== 1)) {
      return NextResponse.json({ mode: "live", projection: null, error: "Select a valid Delivery workspace view." }, { headers, status: 400 });
    }
    const inventory = await readCanonicalDeliveryInventory({ overview: !operating, operating, fetchImpl: owner.fetchImpl });
    if (attention) {
      // The owner has already evaluated dependencies. Never transfer its child
      // graphs or selected-workspace details to the primary Console.
      const { schema_version, generated_at, source_truth, projection_state, packages, intake_sources } = inventory;
      return NextResponse.json({ mode: "live", error: null, projection: {
        schema_version, generated_at, source_truth, projection_state, intake_sources,
        packages: packages.filter(item => item.backend_status !== "parked"),
      } }, { headers });
    }
    return NextResponse.json({ mode: "live", projection: inventory, error: null }, { headers });
  } catch (error) {
    const status=error instanceof DeliveryOosError &&
      ([401,403].includes(error.status) || error.code === "delivery_execution_pi_invalid") ? error.status : 503;
    const ownerStatus = error instanceof DeliveryOosError ? error.status : null;
    if (!request.signal.aborted && status === 503) {
      console.warn("Delivery read failed", { reference, readStep, ownerStatus, elapsedMs: Date.now() - started });
    }
    return NextResponse.json({
      mode: "live", projection: null,
      error: status === 401 || status === 403 ? "This session could not access Delivery records."
        : status === 400 ? "Select a valid Delivery view." : "Delivery records are temporarily unavailable.",
    }, { headers, status });
  }
}
