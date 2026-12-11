import { readCatalogProjectionRoute } from "../../../../../domain-workspaces/delivery/server/refinement-catalog-api-routes.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return readCatalogProjectionRoute(request.signal);
}
