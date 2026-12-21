"use client";

import {TerasDialogMetadata} from "@/teras";
import {RepositoryApprovalDialog} from "../../shared/repository-approval-dialog.tsx";
import {repositoryUseOptions} from "../../../domain/repository-use.ts";
import {repositoryWorkspaceName} from "../../../domain/repository-workspace-reference.ts";
import type {RepositoryRequestDraft} from "../../../work-model/request/repository-request-model.ts";
import {repositoryRequestBoundaryMetadata} from "./repository-request-view-model.ts";

export function RepositoryCreationReview({
  draft, correction, proposal, canReview, canSubmit, pending, busyLabel, preview, onNoteChange, onBack, onConfirm,
}: {
  draft: RepositoryRequestDraft;
  correction: boolean;
  proposal?: string | null;
  canReview: boolean;
  canSubmit: boolean;
  pending: boolean;
  busyLabel: string;
  preview: boolean;
  onNoteChange: (note: string) => void;
  onBack: () => void;
  onConfirm: () => void;
}) {
  const use = repositoryUseOptions.find(option => option.value === draft.custodyKind);
  const visibility = {private: "Private", public: "Public · Anyone can view this repository", internal: "Internal"}[draft.visibility];
  return <RepositoryApprovalDialog
    title={correction ? "Review correction" : "Review creation"}
    description={correction ? "Approve the settings for the existing repository. No new repository will be created."
      : "Creating this repository on GitHub confirms your approval of these settings."}
    backLabel={correction ? "Back to request" : "Edit details"}
    confirmLabel={correction ? "Apply reviewed correction" : "Create repository"}
    previewMessage={preview ? "You can review sample settings. Creating repositories is disabled." : undefined}
    unavailableMessage="Return to the request to check the account and permissions before continuing."
    placeholder={correction ? "Why are you approving this correction?" : "Why are you approving this repository?"}
    busyLabel={busyLabel} pending={pending} canReview={canReview} canSubmit={canSubmit}
    note={draft.approvalNote} onNoteChange={onNoteChange} onBack={onBack} onConfirm={onConfirm}>
      <TerasDialogMetadata ariaLabel="Repository to approve" items={[
        ...(proposal ? [{label: "Proposal", value: proposal}] : []),
        {label: "GitHub repository", value: `${draft.ownerDomain.trim()}/${draft.name.trim()}`},
        {label: "Visibility", value: visibility},
        {label: "Repository use", value: use?.label},
        {label: "Purpose", value: draft.purpose.trim()},
        {label: "Workspace identifier", value: repositoryWorkspaceName(draft.workspaceOwnerRef)},
      ]} />
      <TerasDialogMetadata ariaLabel="GitHub settings" items={repositoryRequestBoundaryMetadata(draft, correction)} />
  </RepositoryApprovalDialog>;
}
