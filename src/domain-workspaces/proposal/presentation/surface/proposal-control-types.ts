import type { IntakeRequest } from "../../../operation-contracts/delivery-request.ts";
import type { TargetCheck } from "../../live-runtime/use-proposal-target-read.ts";
import type {
  ProposalDecisionDraft,
  ProposalRouteSelectionDraft,
} from "../../work-model/proposal-disposition-model.ts";
import type { ProposalHandoffDraft } from "../../work-model/proposal-handoff-model.ts";
import type { ProposalTriageDraft } from "../../work-model/proposal-triage-model.ts";
import type {
  ProposalWorkspaceScenario,
  ProposalWorkspaceSummaryMetric,
} from "../../read-model/proposal-workspace-read-model.ts";
import type { ProposalRepositoryGateResolution } from "../../../operation-integrations/proposal-repository-request-projection.ts";
import type { ProposalHubProjection } from "../hub/proposal-hub-view-model.ts";
import type { ProposalWorkflowLocalReceipt } from "../../local-runtime/proposal-runtime.ts";
import {
  type ProposalIngressFilter,
  type ProposalStatusFilter,
} from "../shared/proposal-display-model.ts";
import type { OperationSurfaceStatusModel } from "../../../operation-contracts/surface-status.ts";
import type { ConfirmedProposalHandoff, PreparedProposalHandoff, ProposalTargetApplicationResult } from "../../live-runtime/proposal-live-types.ts";

export type ProposalControlController = {
  draftState: "clean" | "edited" | "pending";
  source: { loading:boolean;hasRead:boolean;accessDenied:boolean;error:string|null;page: import("../../live-runtime/proposal-live-types.ts").ProposalRegisterPage|null;
    pagePending:boolean;pageError:string|null;pageRecovery:"next"|"previous"|"refresh";hasPrevious:boolean;pageOffset:number;pageNumber:number;onNext:()=>Promise<void>;onPrevious:()=>Promise<void>;onRefresh:(resetPage?:boolean)=>void };
  capture: {
    pending: boolean;
    checking: boolean;
    outcomeUnknown: boolean;
    canRetry:boolean;
    error: string | null;
    previewMode: boolean;
    available: boolean;
    canSubmit: boolean;
    close: () => void;
    context: string;
    onContextChange: (value: string) => void;
    onTitleChange: (value: string) => void;
    open: boolean;
    openModal: () => void;
    submit: () => Promise<void>;
    title: string;
    result: { id: string; title: string } | null;
    dismissResult: () => void;
    openResultHub: () => void;
  };
  details: {
    close: () => void;
    inspect: (proposal: ProposalWorkspaceScenario) => void;
    proposal: ProposalWorkspaceScenario | null;
    open: boolean;
    loading: boolean;
    error: string | null;
    onRetry: () => void;
  };
  filters: {
    ingress: ProposalIngressFilter;
    onIngressChange: (value: ProposalIngressFilter) => void;
    onSearchChange: (value: string) => void;
    onStatusChange: (value: ProposalStatusFilter) => void;
    search: string;
    status: ProposalStatusFilter;
    statusOptions: { label: string; value: ProposalStatusFilter }[];
  };
  hub: {
    initialStep: "hub" | "history" | "handoff";
    confirmedHandoff: ConfirmedProposalHandoff | null;
    preparedHandoff: PreparedProposalHandoff | null;
    previewMode:boolean;sourceLoading:boolean;sourceError:string|null;onRetrySource:()=>void;
    sourceHistory:import("../../live-runtime/proposal-live-types.ts").ProposalOosHistory|null;
    historyPending:boolean;historyError:string|null;onLoadHistory:()=>Promise<void>;
    close: () => void;
    decisionDraft: ProposalDecisionDraft | null;
    handoffDraft: ProposalHandoffDraft | null;
    onApplyDispositionDraft: (drafts: {
      decisionDraft: ProposalDecisionDraft;
      routeSelectionDraft: ProposalRouteSelectionDraft | null;
    }) => Promise<void>;
    onApplyHandoffDraft: (
      draft: ProposalHandoffDraft, previous?:string,
    ) => Promise<{ complete: boolean; intakeRequest?: IntakeRequest }>;
    onCancelTargetApplication: () => Promise<void>;
    onApplyTriageDraft: (draft: ProposalTriageDraft) => Promise<void>;
    onChangeDecisionDraft: (draft: ProposalDecisionDraft) => void;
    onChangeHandoffDraft: (draft: ProposalHandoffDraft) => void;
    onChangeRouteSelectionDraft: (draft: ProposalRouteSelectionDraft) => void;
    onChangeTriageDraft: (draft: ProposalTriageDraft) => void;
    openSelected: (step?: "hub" | "history" | "handoff") => void;
    proposal: ProposalWorkspaceScenario | null;
    repositoryGateResolution: ProposalRepositoryGateResolution | null;
    routeSelectionDraft: ProposalRouteSelectionDraft | null;
    triageDraft: ProposalTriageDraft | null;
    targetApplication: ProposalTargetApplicationResult | null;
    targetCheck?: TargetCheck | null;
    targetApplicationError: string | null;
    targetApplicationPending: boolean;
    workflowReceipts: ProposalWorkflowLocalReceipt[];
  };
  proposals: {
    all: ProposalWorkspaceScenario[];
    filtered: ProposalWorkspaceScenario[];
  };
  register: {
    inspect: (proposal: ProposalWorkspaceScenario) => void;
    select: (proposal: ProposalWorkspaceScenario) => void;
  };
  selectedProposal: ProposalWorkspaceScenario | null;
  selectedProposalHubProjection: ProposalHubProjection | null;
  summary: ProposalWorkspaceSummaryMetric[];
  summaryLoading: boolean;
  workspaceStatus: OperationSurfaceStatusModel;
};
