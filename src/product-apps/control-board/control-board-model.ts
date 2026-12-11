import type { TerasTone } from "@/teras";

export type ControlBoardViewMode = "art-tree" | "control-board" | "family-map";

export type ControlBoardPackagePosture =
  | "New"
  | "Ready"
  | "In Progress"
  | "Blocked"
  | "Closeout Pending"
  | "Deferred"
  | "Done"
  | "Retired";

export type ControlBoardPostureTerm = {
  description: string;
  label: string;
};

export type ControlBoardPostureTerms = Record<
  ControlBoardPackagePosture,
  ControlBoardPostureTerm
>;

export type ControlBoardPackageProgress = {
  completedChildCount: number;
  retiredChildCount?: number;
  progressPercent: number;
  totalChildCount: number;
};

export type ControlBoardPackage = {
  displayName: string;
  openChildCount: number | null;
  packageId: string;
  posture: ControlBoardPackagePosture;
  progress: ControlBoardPackageProgress | null;
  sourceRef: string;
  sourceLabel?: string;
  supplementalStatus?: string;
  tone: TerasTone;
};

export type ControlBoardTreeNode = {
  workItemId?: number;
  status?: string;
  sourceLabel?: string;
  children: ControlBoardTreeNode[];
  componentType: string;
  description: string;
  id: string;
  title: string;
  totalChildCount: number;
};

export type ControlBoardPackageTreeById = Record<
  ControlBoardPackage["packageId"],
  ControlBoardTreeNode | null
>;

export type ControlBoardFamilyGroup = {
  id: string;
  label: string;
  packageIds: Array<ControlBoardPackage["packageId"]>;
};
