export {
  ProposalWorkspace,
  getProposalOperationWorkbenchContract,
} from "./presentation/workspace/index.ts";
export type { ProposalWorkspaceProps } from "./presentation/workspace/index.ts";
export { proposalActivitySource } from "./read-model/activity-source.ts";
export { proposalAttentionSource, projectProposalOwnerAttention, projectProposalLifecycleOutcomes, proposalHandoffPages } from "./read-model/attention-source.ts";
export { readProposalCollection, proposalCollectionComplete } from "./live-runtime/proposal-collection-read.ts";
export { useProposalCollectionRead, type ProposalCollectionRead } from "./live-runtime/use-proposal-collection-read.ts";
export type { ConfirmedProposalHandoff } from "./live-runtime/proposal-live-types.ts";
