import { authorizeConsoleMutation } from "@/console-integration/identity/server/console-session-authorization";
import { deliveryProjectRuntimeManagementRoute } from "@/domain-workspaces/delivery/server";

export const dynamic = "force-dynamic";
type Route = { params: Promise<{ workItemId: string; management: string[] }> };

async function manage(request: Request, { params }: Route) {
  const { workItemId, management } = await params;
  return authorizeConsoleMutation(request, () => deliveryProjectRuntimeManagementRoute(request, workItemId, management));
}

export const GET = manage;
export const POST = manage;
