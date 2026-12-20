import type { LifecycleTransitionProjection } from "../read-model/lifecycle-transition-projection-types.ts";

export type LifecycleTransitionLiveMode = "disconnected-preview" | "live";

export type LifecycleTransitionLiveSnapshot = Readonly<{
  proposalPages?: import("../../console-integration/native-lifecycle-outcome.ts").NativeProposalPages;
  journalVersion?:string;
  sourceScope?: "owner-readbacks-and-journal";
  error: string | null;
  mode: LifecycleTransitionLiveMode;
  observedAt: string;
  status: "current" | "offline";
  transitions: readonly LifecycleTransitionProjection[];
  truncated: boolean;
}>;

export type LifecycleTransitionRuntimePosture = Pick<
  LifecycleTransitionLiveSnapshot,
  "error" | "mode" | "observedAt" | "status" | "truncated" | "sourceScope" | "proposalPages" | "journalVersion"
>;

export type LifecycleTransitionLiveApiError = Readonly<{
  code: string;
  error: string;
  mode: "live";
  status: "offline";
}>;
