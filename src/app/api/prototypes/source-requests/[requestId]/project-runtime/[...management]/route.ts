import { authorizeConsoleMutation } from "@/console-integration/identity/server/console-session-authorization";
import { prototypeProjectRuntimeManagementRoute } from "@/domain-workspaces/prototype/server";

export const dynamic = "force-dynamic";
type Route = { params: Promise<{ requestId: string; management: string[] }> };

async function manage(request: Request, { params }: Route) {
  const { requestId, management } = await params;
  return authorizeConsoleMutation(request, () => prototypeProjectRuntimeManagementRoute(request, requestId, management));
}

export const GET = manage;
export const POST = manage;
