import { useState, type ReactNode } from "react";

import {
  TerasActionButton,
  TerasContentTray,
  TerasDetailGrid,
  TerasDialogMetadata,
  TerasContentRegion,
  TerasMetadataList,
  TerasPanel,
  TerasPanelHeader,
  TerasTechnicalDetails,
  TerasTrayStack,
} from "@/teras";

import { repositoryWorkspaceName } from "../../../domain/repository-workspace-reference.ts";
import type { RepositoryWorkspaceRecord } from "../../../read-model/repository-workspace-read-model.ts";
import {
  repositoryRuntimeLaneStatusLabel,
  repositorySecurityBindingStatusLabel,
} from "../../shared/repository-display-model.ts";
import { RepositoryRecordsDialog } from "./repository-records-dialog.tsx";

// Both Review and Inspect retain their own action eligibility and owner routes.
// This composition displays the same record without adding a status authority.
export function RepositoryReviewContent({ repository, actions, onCheckGitHub }: {
  repository: RepositoryWorkspaceRecord;
  actions: ReactNode;
  onCheckGitHub?: () => void;
}) {
  const [recordsOpen, setRecordsOpen] = useState(false);
  const hasRecords = repository.admissionPosture.length > 0;
  const sourceUrl = repositoryReviewSourceUrl(repository.githubUrl);
  const provider = repository.admissionPosture.find(group => group.id === "provider-state");
  const registrationUnknown = repository.blockers.some(blocker => blocker.id === "current-inventory-unavailable");
  const registration = registrationUnknown ? "Unknown"
    : repository.admissionState === "admitted" ? "Registered"
    : repository.admissionState === "retired" ? "Retired"
    : repository.admissionState === "blocked" ? "Needs attention" : "Not registered";
  const registrationDetail = registrationUnknown ? "Current workspace registration could not be verified."
    : repository.admissionState === "admitted" ? "Included in the managed workspace."
    : repository.admissionState === "retired" ? "The workspace record is retired. This does not establish whether GitHub is archived."
    : repository.admissionState === "blocked" ? "Review the recorded issues below before continuing."
    : "Not listed as an active workspace repository. Review registration if this source should join the workspace.";

  return <TerasTrayStack spacing="loose" data-repository-review-content="true">
    <TerasPanel frame="padded" fit="content" treatment="neutral" data-repository-identity-panel="true">
      <TerasPanelHeader kicker="Repository" title={repository.name} description={repository.purpose} />
      <TerasTrayStack topOffset="section">
        <TerasMetadataList items={[
          { label: "GitHub repository", tone: sourceUrl ? undefined : "muted", value: sourceUrl
            ? <a href={sourceUrl} target="_blank" rel="noopener noreferrer" title="Open repository in a new browser tab">
                {sourceUrl.replace("https://github.com/", "")} ↗
              </a>
            : "GitHub link unavailable" },
          { label: "Workspace repository", value: repositoryWorkspaceName(repository.owner) ?? repository.owner },
        ]} />
      </TerasTrayStack>
    </TerasPanel>
    <TerasDetailGrid variant="balanced" scrollGutter>
      <TerasTrayStack spacing="loose" align="start">
        <TerasPanel frame="padded" fit="content" treatment="neutral">
          <TerasPanelHeader kicker="Current status" title="Workspace and GitHub" description="See the workspace registration and the latest available GitHub status." />
          <TerasTrayStack spacing="normal" topOffset="section">
            <TerasMetadataList shape="list" items={[
              { label: "Workspace registration", value: registration, detail: registrationDetail,
                tone: registrationUnknown ? "warn" : repository.admissionState === "admitted" ? "ok" : repository.tone },
              { label: "GitHub status", value: provider?.statusLabel ?? "Not checked", tone: provider?.tone ?? "info",
                detail: provider?.description ?? "Open History to check GitHub. Workspace registration does not confirm GitHub availability." },
            ]} />
            {repository.blockers.length > 0 ? <TerasMetadataList shape="list" items={repository.blockers.map(blocker => ({
              label: blocker.label,
              value: blocker.severity === "blocked" ? "Blocked" : "Review needed",
              detail: `${blocker.detail} Next: ${blocker.action}`,
              tone: blocker.severity === "blocked" ? "danger" : "warn",
            }))} /> : null}
          </TerasTrayStack>
        </TerasPanel>
      </TerasTrayStack>
      <TerasPanel frame="padded" fit="content" treatment="neutral">
        <TerasPanelHeader kicker="Repository actions" title="Manage repository" description="Review the actions available for this repository." />
        <TerasTrayStack spacing="loose" topOffset="section">
          {actions}
          {hasRecords ? <TerasContentTray kicker="Repository records" actionsLayout="inline"
            description="Review setup evidence, workspace registration, and GitHub status."
            actions={<TerasActionButton emphasis="secondary" onClick={() => setRecordsOpen(true)}>View records</TerasActionButton>} />
            : null}
        </TerasTrayStack>
      </TerasPanel>
    </TerasDetailGrid>
    <TerasTechnicalDetails items={[]}>
      <TerasContentRegion scroll>
        <TerasDialogMetadata ariaLabel="Repository technical details" items={[
      { label: "Repository type", value: repository.repoClass },
      { label: "Workspace lifecycle", value: repository.lifecycle },
      { label: "Runtime information", value: repositoryRuntimeLaneStatusLabel(repository.runtimeLane.status), detail: repository.runtimeLane.detail },
      { label: "Security information", value: repositorySecurityBindingStatusLabel(repository.securityBinding.status), detail: repository.securityBinding.detail },
      { label: "Workspace record ID", value: repository.id },
      { label: "Workspace repository reference", value: repository.owner },
      { label: "Recorded GitHub URL", value: repository.githubUrl },
      { label: "Recorded validation", value: repository.lastValidation },
      { label: "Source", value: repository.routeSource },
      ...repository.blockers.map(blocker => ({ label: `${blocker.label} source`, value: blocker.sourceRef, detail: blocker.owner })),
    ]} />
      </TerasContentRegion>
    </TerasTechnicalDetails>
    <RepositoryRecordsDialog repository={repository} open={recordsOpen && hasRecords}
      onClose={() => setRecordsOpen(false)} onCheckGitHub={onCheckGitHub} />
  </TerasTrayStack>;
}

function repositoryReviewSourceUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "github.com" && !url.port &&
      !url.username && !url.password && !url.search && !url.hash &&
      /^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(url.pathname) ? url.href : null;
  } catch { return null; }
}
