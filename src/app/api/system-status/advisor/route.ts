import type { NextRequest } from "next/server";

import { requestAdvisorDraftRoute } from "../../../../agent-console/server/advisor-draft-route.ts";
import { authorizeConsoleMutation } from "../../../../console-integration/identity/server/console-session-authorization.ts";
import { readSystemHealthAdvisorScope } from "../../../../runtime-readiness/server/system-health-advisor-scope.ts";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return authorizeConsoleMutation(request, () => requestAdvisorDraftRoute(request, readSystemHealthAdvisorScope));
}
