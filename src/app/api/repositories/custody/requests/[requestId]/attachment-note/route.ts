import type { NextRequest } from "next/server";
import { authorizeConsoleMutation } from "@/console-integration/identity/server/console-session-authorization";
import { readRepositoryAttachmentNoteRoute } from "@/domain-workspaces/repository/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ requestId: string }> }) {
  return authorizeConsoleMutation(request, async () => readRepositoryAttachmentNoteRoute(request, (await context.params).requestId));
}
