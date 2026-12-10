import { proposalWorkflowTextLabel, proposalWorkflowTextLength, proposalWorkflowTextLimit } from "../../../../work-model/proposal-text-limits.ts";
import {
  TerasActionButton,
  TerasChoiceGroup,
  TerasFieldGrid,
  TerasEmptyState,
  TerasContentRegion,
  TerasContentTray,
  TerasNoteField,
  TerasLoadingState,
  TerasPanel,
  TerasPanelHeader,
  TerasReadoutField,
  TerasSelectField,
  TerasTextField,
} from "@/teras";

import type {
  ProposalDecisionDraft,
  ProposalRouteSelectionDraft,
  ProposalRepositoryChoice,
  ProposalRouteSelectionTarget,
} from "../../../../work-model/proposal-disposition-model.ts";
import { proposalUsesPrototypeStudio, prototypeStudioRepositoryRef } from "../../../../work-model/proposal-disposition-model.ts";
import {
  proposalDispositionRepoModeChoiceOptions,
  proposalDispositionRouteChoiceOptions,
  proposalDispositionRoutePanelProjection,
  proposalRegisteredRepoSelectOptions,
  type ProposalRegisteredRepoOption,
} from "./proposal-disposition-step-view-model.ts";

export function ProposalDispositionRoutePanel({
  accepting,
  decisionDraft,
  dispositionCompleted,
  onRegisteredRepoSelect,
  onRepoModeSelect,
  onRouteDraftPatch,
  onRouteTargetSelect,
  historicalRouteMissing = false,
  routeHasRepositoryGate,
  routeSelectionDraft,
  routeSupportsRepository,
  selectedRepo, registeredRepositories, repositorySearch, repositoriesCurrent = true, repositoriesLoading = false, onRefreshRepositories,
  selectedRepositoryReady = false, selectedRepositoryLoading = false, selectedRepositoryError = null,
}: {
  accepting: boolean;
  decisionDraft: ProposalDecisionDraft;
  dispositionCompleted: boolean;
  onRegisteredRepoSelect: (repoRef: string) => void;
  onRepoModeSelect: (repoMode: ProposalRepositoryChoice) => void;
  onRouteDraftPatch: (patch: Partial<ProposalRouteSelectionDraft>) => void;
  onRouteTargetSelect: (routeTarget: ProposalRouteSelectionTarget) => void;
  historicalRouteMissing?: boolean;
  routeHasRepositoryGate: boolean;
  routeSelectionDraft: ProposalRouteSelectionDraft;
  routeSupportsRepository: boolean;
  selectedRepo: ProposalRegisteredRepoOption | null;
  registeredRepositories?: ProposalRegisteredRepoOption[];
  repositorySearch?: {query: string; onQueryChange: (value: string) => void; more: boolean; empty: boolean; error: string | null};
  repositoriesCurrent?: boolean;
  repositoriesLoading?: boolean;
  selectedRepositoryReady?: boolean;
  selectedRepositoryLoading?: boolean;
  selectedRepositoryError?: string | null;
  onRefreshRepositories?: () => void;
}) {
  const routePanelProjection =
    proposalDispositionRoutePanelProjection(accepting);
  const studio = proposalUsesPrototypeStudio(routeSelectionDraft);

  return (
    <TerasPanel spacing="normal"
      frame="padded"
      treatment="state"
      layout="header-body"
      overflow="hidden"
      tone="info"
    >
      <TerasPanelHeader
        description={historicalRouteMissing ? "The completed source has no retained route details."
          : dispositionCompleted ? "Review the destination and source recorded with this decision."
          : accepting && routeSelectionDraft.routeTarget === "Prototype"
            ? "Choose where to incubate this idea. Prototype Studio holds experimental source without a separate project repository."
            : routePanelProjection.description}
        kicker="Disposition Route"
        title={historicalRouteMissing ? "Historical route" : routePanelProjection.title}
      />
      <TerasContentRegion gap="normal" scroll>
        {historicalRouteMissing ? (
          <TerasEmptyState>
            No route details were recorded for this completed proposal. No new route is required.
          </TerasEmptyState>
        ) : accepting ? (
          <>
            <TerasFieldGrid columns={2} spacing="loose">
              <TerasChoiceGroup
                ariaLabel="Proposal route target"
                frame="tray"
                label="Route target"
                onSelect={onRouteTargetSelect}
                options={proposalDispositionRouteChoiceOptions({
                  dispositionCompleted,
                  routeSelectionDraft,
                })}
                readOnly={dispositionCompleted}
                selectedId={routeSelectionDraft.routeTarget}
              />
              <TerasChoiceGroup
                ariaLabel="Proposal repository requirement"
                frame="tray"
                label={routeSelectionDraft.routeTarget === "Prototype" ? "Incubation source home" : "Main repository"}
                onSelect={onRepoModeSelect}
                options={proposalDispositionRepoModeChoiceOptions({
                  dispositionCompleted,
                  routeSelectionDraft,
                })}
                readOnly={dispositionCompleted || !routeSupportsRepository}
                selectedId={
                  routeSupportsRepository
                    ? studio ? "studio" : routeSelectionDraft.repoMode
                    : "not-required"
                }
              />
            </TerasFieldGrid>

            {studio && selectedRepositoryLoading && !dispositionCompleted ? <TerasLoadingState inline label="Checking repository list…" /> : studio ? <TerasContentTray actionsLayout="inline"
              kicker={dispositionCompleted || selectedRepositoryReady ? "Incubate in Prototype Studio" : "Prototype Studio repository unavailable"}
              description={dispositionCompleted ? "The recorded source home is Prototype Studio. This choice did not request a separate project repository."
                : selectedRepositoryReady ? "Explore in Studio's existing repository. A dedicated product repository can wait until the idea progresses. Studio's repository visibility applies to the source stored there."
                : selectedRepositoryError ?? "Prototype Studio is not available in the current repository list. Refresh the list before recording this choice; no repository is created automatically."}
              actions={!dispositionCompleted && !selectedRepositoryReady && onRefreshRepositories
                ? <TerasActionButton emphasis="secondary" onClick={onRefreshRepositories}>Refresh repository list</TerasActionButton> : undefined} /> : routeHasRepositoryGate &&
            routeSelectionDraft.repoMode === "existing" ? (
              dispositionCompleted ? <TerasReadoutField label={routeSelectionDraft.routeTarget === "Prototype" ? "Incubation repository" : "Main implementation repository"} value={routeSelectionDraft.repoRef} /> : <>
              {repositorySearch ? <TerasTextField label="Search onboarded repositories" value={repositorySearch.query} onValueChange={repositorySearch.onQueryChange} placeholder="Search by repository name" /> : null}
              {repositoriesLoading ? <TerasLoadingState inline label="Searching registered repositories…" /> : null}
              {selectedRepositoryLoading ? <TerasLoadingState inline label="Checking the selected repository…" /> : null}
              {selectedRepositoryError ? <TerasContentTray kicker="Selected repository could not be verified" description={selectedRepositoryError} /> : null}
              {repositorySearch?.error ? <TerasContentTray kicker="Repository search unavailable" description={repositorySearch.error} /> : null}
              {!repositoriesLoading && repositorySearch?.empty ? <TerasContentTray
                kicker={repositorySearch.query ? "No repositories match this search" : "No registered repositories available"}
                description={repositorySearch.query ? "Try another repository name." : undefined} /> : null}
              {repositorySearch?.more ? <TerasContentTray kicker="More repositories available" description="Narrow the search to find the repository you want. Only the current result page is shown." /> : null}
              <TerasSelectField
                disabled={!repositoriesCurrent}
                helper={
                  selectedRepo
                    ? routeSelectionDraft.routeTarget === "Prototype"
                      ? "Use this repository as the incubation source home. A later Delivery handoff reviews the implementation source home."
                      : "Use this as the initiative's main repository. Delivery planning can assign another onboarded repository to individual work items."
                    : repositoriesLoading ? "Wait for the current search results."
                      : repositoriesCurrent ? "Choose an onboarded repository." : "Registered repositories are unavailable. Retry the search."
                }
                label={routeSelectionDraft.routeTarget === "Prototype" ? "Incubation repository" : "Main implementation repository"}
                onValueChange={onRegisteredRepoSelect}
                options={proposalRegisteredRepoSelectOptions(registeredRepositories?.filter(repo =>
                  routeSelectionDraft.routeTarget !== "Prototype" || repo.value !== prototypeStudioRepositoryRef))}
                value={routeSelectionDraft.repoRef}
              />
              {!repositoriesLoading && (!repositoriesCurrent || selectedRepositoryError) && onRefreshRepositories ? <TerasActionButton emphasis="secondary" onClick={onRefreshRepositories}>Retry repository check</TerasActionButton> : null}
              </>
            ) : routeHasRepositoryGate &&
              routeSelectionDraft.repoMode === "new" ? (
              <TerasContentTray kicker="New repository request"
                description="Accepting this Proposal creates a request in Repositories. Create it there or attach one already created for that request, then confirm its result before handoff." />
            ) : (
              <TerasContentTray
                description={routeSelectionDraft.routeTarget === "Prototype"
                  ? "Choose Prototype Studio or another repository before handoff. The recorded no-repository choice does not identify an incubation source home."
                  : "This work does not require a repository before handoff review."}
                kicker="Repository Requirement"
              />
            )}

            <TerasNoteField
              fill
              aria-label="Route rationale"
            aria-invalid={proposalWorkflowTextLength(routeSelectionDraft.rationale) > proposalWorkflowTextLimit}
            label={proposalWorkflowTextLabel("Route rationale", routeSelectionDraft.rationale)}
              onValueChange={(rationale) => onRouteDraftPatch({ rationale })}
              placeholder="Why is this the right destination, and what repository arrangement does it need?"
              readOnly={dispositionCompleted}
              value={routeSelectionDraft.rationale}
            />
          </>
        ) : (
          <TerasContentTray
            description={
              decisionDraft.outcome === "parked"
                ? "Parking keeps this proposal in the proposal backlog until the operator reopens it."
                : "Rejecting closes this proposal path and keeps handoff locked."
            }
            kicker="Routing Closed"
          />
        )}
      </TerasContentRegion>
    </TerasPanel>
  );
}
