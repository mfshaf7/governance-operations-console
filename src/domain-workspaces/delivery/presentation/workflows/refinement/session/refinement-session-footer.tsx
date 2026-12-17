"use client";

import { TerasActionButton } from "@/teras";

import type { DeliveryRefinementModalStep } from "../model/refinement-model.ts";

type RefinementSessionFooterProps = {
  applyInFlight: boolean;
  readOnly?: boolean;
  returnLabel?: string;
  activeStep: DeliveryRefinementModalStep;
  blocked: boolean;
  canApply: boolean;
  preparationOnly: boolean;
  onPlanWork?: () => void;
  onApplyRefinement: () => void;
  onRequestClose: () => void;
  onReturnToRegister: () => void;
  onSelectStep: (step: DeliveryRefinementModalStep) => void;
};

export function RefinementSessionFooter({
  applyInFlight,
  readOnly = false,
  returnLabel = "Back to Register",
  activeStep,
  blocked,
  canApply,
  preparationOnly,
  onPlanWork,
  onApplyRefinement,
  onRequestClose,
  onReturnToRegister,
  onSelectStep,
}: RefinementSessionFooterProps) {
  const showReviewApplyPlanFooterAction =
    activeStep !== "readiness_review" &&
    activeStep !== "apply_refinement" &&
    activeStep !== "receipt";

  return (
    <>
      <TerasActionButton
        disabled={applyInFlight}
        data-refinement-action={
          activeStep === "hub" ? "return-to-register" : "return-to-hub"
        }
        onClick={
          activeStep === "hub" ? onReturnToRegister : () => onSelectStep("hub")
        }
        emphasis="secondary"
      >
        {activeStep === "hub" ? returnLabel : "Back to Hub"}
      </TerasActionButton>
      {activeStep === "hub" ? null : activeStep === "metadata_draft" ? (
        <TerasActionButton
          data-refinement-action="review-readiness"
          disabled={!readOnly && blocked}
          onClick={() => onSelectStep("readiness_review")}
        >
          Review Readiness
        </TerasActionButton>
      ) : showReviewApplyPlanFooterAction ? (
        <TerasActionButton
          data-refinement-action="review-apply-plan"
          disabled={!readOnly && (blocked || !canApply)}
          onClick={() => onSelectStep("apply_refinement")}
        >
          {preparationOnly ? "Review preparation" : "Review Apply Plan"}
        </TerasActionButton>
      ) : activeStep === "apply_refinement" ? (
        <TerasActionButton
          data-refinement-action="apply-refinement"
          busy={applyInFlight}
          disabled={readOnly || blocked || !canApply || applyInFlight}
          onClick={onApplyRefinement}
        >
          {applyInFlight ? "Applying…" : preparationOnly ? "Record preparation" : "Apply Refinement"}
        </TerasActionButton>
      ) : (
        <>
          <TerasActionButton data-refinement-action="return-to-register"
            emphasis={onPlanWork ? "secondary" : "primary"} onClick={onRequestClose}>
            {returnLabel}
          </TerasActionButton>
          {onPlanWork && <TerasActionButton onClick={onPlanWork}>Plan PI work</TerasActionButton>}
        </>
      )}
    </>
  );
}
