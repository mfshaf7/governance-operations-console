import { TerasDialogMetadata, TerasPanel, TerasPanelHeader, TerasTechnicalDetails, TerasTrayStack } from "@/teras";
import { RepositoryReference } from "../../../../operation-integrations/repository-reference.tsx";
import type { RepositoryCustodyClientError } from "../../../live-runtime/use-repository-custody-live-runtime.ts";
import type { RepositoryCustodyWorkflowResult } from "../../../live-runtime/repository-custody-live-types.ts";
import { repositoryProvisioningResultMetadata, repositoryProvisioningResultProjection, repositoryResultDetails } from "./repository-request-view-model.ts";

export function RepositoryRequestResult({ result, error, onboarding = false, fromHistory = false, proposal }: {
  proposal?: string;
  fromHistory?: boolean;
  onboarding?: boolean;
  result?: RepositoryCustodyWorkflowResult;
  error?: RepositoryCustodyClientError;
}) {
  const projection = repositoryProvisioningResultProjection(result, error);
  const completed = result?.status === "succeeded";
  const linked = result?.request.action === "link-existing";
  const repositoryUrl = result?.provider_readback?.canonical_url;
  return <TerasPanel frame="padded" treatment="rail" tone={projection.tone} fit="content">
    <TerasPanelHeader kicker="Recorded result" title={completed ? linked ? "Repository linked" : "Repository created" : projection.title}
      description={!completed ? projection.description : onboarding && !fromHistory
        ? "Continue onboarding in Workspace Registry before using this repository for managed work."
        : "Workspace Registry shows whether this repository is ready for managed work."}
      statusLabel={completed ? "Verified" : projection.statusLabel} statusTone={projection.tone} />
    {result ? <TerasTrayStack topOffset="section" spacing="loose">
      <TerasDialogMetadata ariaLabel={linked ? "Linked repository details" : "Recorded creation result"} items={[
        {
          label: repositoryUrl ? "GitHub repository" : "Repository",
          value: repositoryUrl ? <RepositoryReference reference={repositoryUrl} /> : `${result.request.target.owner}/${result.request.target.name}`,
        },
        ...repositoryResultDetails(result, fromHistory, proposal),
      ]} />
      <TerasTechnicalDetails summary="Request and receipt references" items={repositoryProvisioningResultMetadata(result)} />
    </TerasTrayStack> : null}
  </TerasPanel>;
}
