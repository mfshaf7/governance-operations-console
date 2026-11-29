import { authorizeConsoleMutation } from "@/console-integration/identity/server/console-session-authorization";
import { deliveryProjectRuntimeRoute } from "@/domain-workspaces/delivery/server";

export const dynamic = "force-dynamic";
type Route = { params: Promise<{ workItemId: string; commandId: string }> };

async function command(request: Request, { params }: Route) {
  const { workItemId, commandId } = await params;
  return authorizeConsoleMutation(request, () => deliveryProjectRuntimeRoute(request, workItemId, "command", commandId));
}

export const GET = command;
export const POST = command;
