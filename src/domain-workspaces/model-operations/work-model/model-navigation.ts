import type { ModelProfileRecord } from "../read-model/types/model-operations-types.ts";
import type { ModelRegistry } from "./model-runtime-contract.ts";

type ProfileKey = {profileId: string; capabilityId: string};
export type ProfileDestination = {view:"profiles"; profile?:ProfileKey; assignment?:string};
export type RoutingDestination = {
  view:"runtime";
  source?: ProfileKey & {name:string};
  assignment?: string;
  resumeAssignment?: string;
};
export type ModelDestination = ProfileDestination | RoutingDestination;

export function matchingProfile(records: readonly ModelProfileRecord[], key: ProfileKey) {
  return records.find(({policy}) => policy.profileId === key.profileId &&
    (policy.capabilityId ?? policy.profileId) === key.capabilityId) ?? null;
}

// Gateway task IDs use the base capability and task kind. A secondary
// permission profile shares those routes and must belong to that capability.
export function linkedTasks(registry: ModelRegistry, source: ProfileKey) {
  const capability = registry.capabilities?.find(row => row.capability_id === source.capabilityId);
  if (capability && !capability.profiles.some(row => row.profile_id === source.profileId)) return [];
  if (!capability && (registry.capabilities || source.capabilityId !== source.profileId)) return [];
  return registry.tasks.filter(id => {
    const [base, kind, extra] = id.split("/");
    return base === source.capabilityId && Boolean(kind) && extra === undefined;
  });
}
