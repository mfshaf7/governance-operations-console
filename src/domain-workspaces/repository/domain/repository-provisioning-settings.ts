import type {RepositoryProvisionIntent, RepositoryProvisioningSettings} from "../live-runtime/repository-custody-live-types.ts";

// Both the confirmation and the server derive the settings from the same policy.
// Only the server constructs the GitHub request.
export const minimumRepositoryApprovalLength = 12;

export function repositoryProvisioningSettings(
  intent: Pick<RepositoryProvisionIntent, "repositoryDescription" | "visibility">,
): RepositoryProvisioningSettings {
  return {
    description: intent.repositoryDescription.trim(),
    visibility: intent.visibility,
    initialize_with_readme: true,
    features: {
      issues: true,
      projects: false,
      wiki: false,
      discussions: false,
    },
    merge_policy: {
      allow_squash_merge: true,
      allow_merge_commit: false,
      allow_rebase_merge: false,
      delete_branch_on_merge: true,
    },
  };
}
