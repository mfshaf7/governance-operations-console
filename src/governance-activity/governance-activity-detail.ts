import { activityOwners } from "./governance-activity-types.ts";
import { GovernanceActivityValidationError, invalid } from "./governance-activity-validation.ts";
import { wgcfActivityDetail } from "./governance-activity-wgcf-client.ts";
import { listOosGovernanceActivity } from "./governance-activity-oos-client.ts";

export async function readActivityDetail(params: URLSearchParams, {
  env = process.env, fetchImpl = fetch, signal,
}: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch; signal?: AbortSignal } = {}) {
  const id = params.get("id"), owner = params.get("source");
  if (params.size !== 3 || params.get("view") !== "detail" || !id || id.length > 1024 ||
      !owner || !Object.values(activityOwners).some(name => name === owner) ||
      (owner === activityOwners.wgcf && !/^wgcf:wgh_[a-z0-9_-]+$/i.test(id))) {
    throw new GovernanceActivityValidationError("Invalid detail selection.", "governance_activity_query_invalid", 400);
  }
  const event = owner === activityOwners.wgcf
    ? await wgcfActivityDetail(id.slice(5), env, fetchImpl, signal)
    : (await listOosGovernanceActivity({ eventId: id, limit: 1, env, fetchImpl, signal })).events[0];
  if (!event || event.eventId !== id || event.source.owner !== owner) invalid("Unmatched activity detail.");
  const { receiptRef, correlationId, causationId, evidenceRefs } = event;
  return { id, owner, receiptRef, correlationId, causationId, evidenceRefs };
}
