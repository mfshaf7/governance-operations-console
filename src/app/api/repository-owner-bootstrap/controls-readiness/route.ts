import type { NextRequest } from "next/server";
import { authorizeConsoleMutation } from "@/console-integration/identity/server/console-session-authorization";
import { repositoryBootstrapWriteRoute } from "@/domain-workspaces/repository/server";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return authorizeConsoleMutation(request, () => repositoryBootstrapWriteRoute(request, "check-controls"));
}
