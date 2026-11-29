import { authorizeConsoleMutation } from "@/console-integration/identity/server/console-session-authorization";
import { deliveryProjectRuntimeRoute } from "@/domain-workspaces/delivery/server";

export const dynamic = "force-dynamic";
export async function GET(request: Request, { params }: { params: Promise<{ workItemId: string }> }) {
  return authorizeConsoleMutation(request, async () => deliveryProjectRuntimeRoute(request, (await params).workItemId, "overview"));
}
