import type {
  DeliveryProjectionState,
  DeliverySourceTruth,
} from "../domain/delivery-common.ts";
import type { DeliveryAuditEvent } from "../domain/delivery-audit.ts";
import type { DeliveryCatalogReadModel } from "../domain/delivery-catalog.ts";
import type {
  DeliveryApplyIntent,
  DeliveryArtNode,
  DeliveryBoardSummary,
  DeliveryFamilyMapGroup,
  DeliverySelectedPackage,
} from "../domain/delivery-execution.ts";
import type { DeliveryIntakeSource } from "../domain/delivery-intake.ts";
import type { DeliveryPackageSummary } from "../domain/delivery-package.ts";

export type DeliveryReadModel = {
  preview_pi_plans?: Record<string, import("../local-runtime/projections/pi-planning-preview.ts").PreviewPIPlan>;
  history_scope?: "current" | "history";
  completed_planning_prerequisite_ids?: number[];
  planning_scope?: { target_pi: string; indexed_at: string };
  planning_focus?: string;
  planning_external_dependencies?: Array<{
    id: number;
    epic_id: number | null;
    title: string;
    status: string;
    target_pi: string | null;
    iteration: string | null;
    requires: number[];
  }>;
  deferred_history_tree_refs?: string[];
  evidence_coverage?: {
    intake: { state: "current" | "partial" | "unavailable"; detail: string; issue_count: number; complete?: boolean; issues?: Array<{target_ref:string;detail:string}> };
    activity: { state: "current" | "partial" | "unavailable"; detail: string };
  };
  apply_intents: DeliveryApplyIntent[];
  family_map: {
    groups: DeliveryFamilyMapGroup[];
  };
  art_tree: {
    roots: DeliveryArtNode[];
  };
  audit_events: DeliveryAuditEvent[];
  board_summary: DeliveryBoardSummary;
  catalog: DeliveryCatalogReadModel;
  generated_at: string;
  /** All handoffs when supplied by the overview, independent of the Intake register filters. */
  handoff_total?: number;
  intake_sources: DeliveryIntakeSource[];
  packages: DeliveryPackageSummary[];
  projection_state: DeliveryProjectionState;
  schema_version: 1;
  selected_delivery_package_id: string;
  selected_packages: DeliverySelectedPackage[];
  source_truth: DeliverySourceTruth;
};
