import type { TerasMetadataItem } from "@/teras";

import { modelOperationsSummaryFromProfiles, modelProfileAvailability } from "../../read-model/selectors/model-profile-selectors.ts";
import type {
  ModelProfileAvailability,
  ModelProfileLifecycle,
  ModelProfileRecord,
} from "../../read-model/types/model-operations-types.ts";
import {
  modelProfileTitle,
  modelProfilePurpose,
  modelProfileAvailabilityLabel,
  modelProfileLifecycleLabel,
  modelProfileResolutionLabel,
} from "../shared/model-profile-display-model.ts";

export type ModelProfileLifecycleFilter = ModelProfileLifecycle | "all";
export type ModelProfileAccessFilter = ModelProfileAvailability | "all";

export function modelProfileSelectedMetadata(
  profile: ModelProfileRecord,
): TerasMetadataItem[] {
  return [
    { label: "Calling integrations", value: String(profile.consumers.length) },
    { label: "Lifecycle", value: modelProfileLifecycleLabel(profile.policy.lifecycle) },
    ...(profile.evidenceScope === "policy-summary" ? [] : [{ label: "Model selection", value: modelProfileResolutionLabel(profile) }]),
  ];
}

export function modelSelectedProfileAction(
  profile: ModelProfileRecord,
  availability: ModelProfileAvailability,
) {
  if (availability === "blocked" || availability === "suspended") {
    const reason = profile.accessPlane.reason.trim();
    const policyReason = reason === `Platform lifecycle is ${profile.policy.lifecycle}.` ? "" : reason;

    return {
      kicker: "Needs attention",
      title: availability === "suspended" ? "Review the suspension" : "Review blocked permissions",
      description: availability === "blocked" && profile.accessPlane.activationAllowed
        ? "No workflow is currently permitted to use this profile."
        : policyReason || (availability === "suspended"
          ? "This profile is suspended."
          : "Activation is blocked. Open the dashboard to inspect its checks."),
    };
  }

  return {
    kicker: "Profile details",
    title: "Inspect this profile",
    description: "Review its permissions and calling integrations.",
  };
}

export function modelProfileLifecycleOptions(profiles: ModelProfileRecord[]) {
  return [
    { label: "All lifecycle", value: "all" as const },
    ...Array.from(
      new Set(profiles.map((profile) => profile.policy.lifecycle)),
    ).map((lifecycle) => ({
      label: modelProfileLifecycleLabel(lifecycle),
      value: lifecycle,
    })),
  ];
}

export function modelProfileAccessOptions(profiles: ModelProfileRecord[]) {
  return [
    { label: "All access", value: "all" as const },
    ...modelOperationsSummaryFromProfiles(profiles).map(metric => metric.id).map(
      (availability) => ({
        label: modelProfileAvailabilityLabel(availability),
        value: availability,
      }),
    ),
  ];
}

export function filterModelProfiles({
  access,
  lifecycle,
  profiles,
  search,
}: {
  access: ModelProfileAccessFilter;
  lifecycle: ModelProfileLifecycleFilter;
  profiles: ModelProfileRecord[];
  search: string;
}) {
  const query = search.trim().toLowerCase();

  return profiles.filter((profile) => {
    const availability = modelProfileAvailability(profile);
    const matchesAccess = access === "all" || availability === access;
    const matchesLifecycle =
      lifecycle === "all" || profile.policy.lifecycle === lifecycle;
    const matchesSearch = query
      ? [
          modelProfileTitle(profile),
          modelProfilePurpose(profile),
          profile.policy.profileId,
          profile.policy.purpose,
          ...profile.consumers.flatMap(row=>[row.callerRepo, row.callerWorkflow.replace(/[-_]/g," ")]),
          ...profile.policy.allowedCallers,
        ]
          .join(" ")
          .toLowerCase()
          .includes(query)
      : true;

    return (
      matchesAccess && matchesLifecycle && matchesSearch
    );
  });
}
