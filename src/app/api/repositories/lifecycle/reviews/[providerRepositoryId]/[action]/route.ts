import { readRepositoryLifecycleReviewRoute } from "../../../../../../../domain-workspaces/repository/server/repository-lifecycle-api-routes.ts";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: {
  params: Promise<{providerRepositoryId: string; action: string}>;
}) {
  const {providerRepositoryId, action} = await context.params;
  return readRepositoryLifecycleReviewRoute(providerRepositoryId, action);
}
