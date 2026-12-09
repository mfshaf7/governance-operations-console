import type { NextRequest } from "next/server";
import { authorizeConsoleMutation } from "@/console-integration/identity/server/console-session-authorization";
import { resolveProposalRepositoryGateRoute } from "@/domain-workspaces/proposal/server";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, context: { params: Promise<{ proposalId: string }> }) {
  return authorizeConsoleMutation(request, async () => resolveProposalRepositoryGateRoute(request, (await context.params).proposalId, true));
}
