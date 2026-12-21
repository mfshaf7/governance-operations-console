"use client";
import {TerasFieldStack, TerasSelectField, TerasTechnicalDetails, TerasTextField} from "@/teras";
import {repositoryWorkspaceName, repositoryWorkspaceReferenceHelp} from "../../domain/repository-workspace-reference.ts";
import type {RepositoryCustodyKind} from "../../live-runtime/repository-custody-live-types.ts";
import {isRepositoryUse, repositoryUseOptions, type RepositoryUse} from "../../domain/repository-use.ts";

const descriptions: Record<RepositoryUse, string> = {
  "dedicated-owner-repo": "For one app, tool or documentation project with its own repository. Choose this for a typical new project.",
  "shared-owner-repo": "For several projects or components maintained together in one repository, usually in separate folders. This records intended use; it does not create folders or configure builds.",
};
export function RepositoryAssociationFields({kind, reference, onKindChange, onReferenceChange, disabled = false, useLabel = "Repository use"}: {
  kind: RepositoryCustodyKind; reference: string; onKindChange: (kind: RepositoryUse) => void;
  onReferenceChange: (value: string) => void; disabled?: boolean; useLabel?: string;
}) {
  const invalid = Boolean(reference.trim()) && !repositoryWorkspaceName(reference);
  return <TerasFieldStack spacing="normal">
    <TerasSelectField label="Repository use" ariaLabel={useLabel}
      value={isRepositoryUse(kind) ? kind : ""} disabled={disabled} onValueChange={value => { if (isRepositoryUse(value)) onKindChange(value); }}
      helper={isRepositoryUse(kind) ? descriptions[kind] : "Choose Dedicated or Shared for this new request. Earlier recorded classifications remain unchanged in history."}
      options={repositoryUseOptions} />
    <TerasTechnicalDetails summary="Workspace technical details">
      <TerasTextField
        label="Workspace identifier"
        value={reference}
        required
        disabled={disabled}
        aria-invalid={invalid}
        placeholder="Generated from the account and repository name"
        helper={invalid ? repositoryWorkspaceReferenceHelp : "Generated from the GitHub account and repository name. Keep this value unless you need a custom identifier. The repo: prefix is used only in this workspace."}
        onValueChange={onReferenceChange}
      />
    </TerasTechnicalDetails>
  </TerasFieldStack>;
}
