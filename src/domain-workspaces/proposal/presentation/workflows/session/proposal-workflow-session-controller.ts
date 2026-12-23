"use client";
import type { IntakeRequest } from "../../../../operation-contracts/delivery-request.ts";

import { useEffect, useRef, useState } from "react";

import { ProposalUpdateFailure } from "../../../live-runtime/proposal-update-failure.ts";
import type { ProposalWorkflowActiveStep } from "../../../work-model/proposal-workflow-step-model.ts";
import {
  proposalWorkflowShellDescription,
  proposalWorkflowShellTitle,
} from "./proposal-workflow-session-view-model.ts";
import { proposalWorkflowSessionState } from "./proposal-workflow-session-state.ts";
import type { UseProposalWorkflowSessionControllerParams } from "./proposal-workflow-session-controller-types.ts";

export function useProposalWorkflowSessionController({
  decisionDraft,
  handoffDraft,
  initialStep = "hub",
  onApplyDispositionDraft,
  onApplyHandoffDraft,
  onApplyTriageDraft,
  onClose,
  onInspectProposal,
  proposal,
  repositoryGateResolution,
  routeSelectionDraft,
  triageDraft,
}: UseProposalWorkflowSessionControllerParams) {
  const submitting = useRef(false);
  const [operation, setOperation] = useState<{
    pending: boolean;
    label: string;
    error: string | null;
    result: string | null;
    outcomeTitle?: string;
    handoffResult?: boolean;
    intakeRequest?: IntakeRequest;
    failure?: ProposalUpdateFailure;
    originalInput?: string;
    retry?: () => void;
    dismissed?: boolean;
  }>({ pending: false, label: "", error: null, result: null });

  async function runOperation(
    label: string,
    outcomeTitle: string,
    task: () => Promise<void | boolean | IntakeRequest>,
    result: string,
    originalInput?: string,
    retryingOriginal = false,
  ) {
    if (submitting.current) return;
    if (!retryingOriginal && (operation.failure?.checkOriginal || operation.retry)) {
      setOperation({ ...operation, dismissed: false });
      return;
    }
    submitting.current = true;
    setOperation({ pending: true, label, error: null, result: null });
    try {
      const handoffResult = await task();
      const intakeRequest = typeof handoffResult === "object" ? handoffResult : undefined;
      setOperation({
        pending: false, label: "", error: null,
        outcomeTitle, result: intakeRequest ? null : result,
        intakeRequest,
        handoffResult: handoffResult === true,
      });
    } catch (error) {
      const failure = error instanceof ProposalUpdateFailure ? error : undefined;
      setOperation({
        pending: false, label: "", error: error instanceof Error ? error.message : "The update could not be recorded.",
        result: null, outcomeTitle, failure, originalInput,
        retry: failure?.checkOriginal ? () => void runOperation(label, outcomeTitle, task, result, originalInput, true) : undefined,
      });
    } finally {
      submitting.current = false;
    }
  }

  async function checkOriginal() {
    const check = operation.failure?.checkOriginal;
    if (!check || submitting.current) return;
    submitting.current = true;
    setOperation({ ...operation, pending: true, label: "Checking original update…" });
    try {
      if (await check()) {
        setOperation({
          pending: false, label: "", error: null, outcomeTitle: operation.outcomeTitle, result: "The original update was saved.",
          handoffResult: activeWorkflowStep === "handoff",
        });
      } else {
        setOperation({
          ...operation, pending: false, failure: undefined,
          error: "No confirmation was found for the original update. You can retry that request with the same details.",
        });
      }
    } catch (error) {
      setOperation({
        ...operation, pending: false, error: error instanceof Error ? error.message : "The original update could not be checked.",
        failure: error instanceof ProposalUpdateFailure ? error : operation.failure,
        retry: error instanceof ProposalUpdateFailure ? undefined : operation.retry,
      });
    } finally {
      submitting.current = false;
    }
  }
  const [activeWorkflowStep, setActiveWorkflowStep] =
    useState<ProposalWorkflowActiveStep>(initialStep);
  const [dispositionInputReady, setDispositionInputReady] = useState(false);
  useEffect(() => {
    setActiveWorkflowStep(initialStep);
    setOperation({pending:false,label:"",error:null,result:null});
  }, [proposal?.id, initialStep]);

  if (!proposal) {
    return null;
  }

  const {
    activeDecisionDraft,
    activeHandoffDraft,
    activeRouteSelectionDraft,
    activeTriageDraft,
    dispositionCanApply,
    dispositionReadOnly,
    footerMove,
    handoffCanApply,
    handoffReadOnly,
    handoffStepAvailable,
    hubProjection,
    progressSteps,
    sourceReviewRequired,
    triageCanApply,
    triageReadOnly,
  } = proposalWorkflowSessionState({
    activeWorkflowStep,
    decisionDraft,
    handoffDraft,
    proposal,
    repositoryGateResolution,
    routeSelectionDraft,
    triageDraft,
  });
  const { currentMove } = hubProjection;
  const requestWorkflowStep = (target: ProposalWorkflowActiveStep) => {
    if(submitting.current)return;
    if (target === activeWorkflowStep) {
      return;
    }

    setActiveWorkflowStep(target);
  };
  const runCurrentMove = () => {
    if (currentMove.target === "disposition") {
      requestWorkflowStep("disposition");
      return;
    }

    if (currentMove.target === "handoff") {
      requestWorkflowStep("handoff");
      return;
    }

    if (currentMove.target === "history") {
      requestWorkflowStep("history");
      return;
    }

    if (currentMove.target === "triage") {
      requestWorkflowStep("triage");
      return;
    }

    onInspectProposal(proposal);
  };
  const returnToHub = () => {
    if(submitting.current)return;
    requestWorkflowStep("hub");
  };
  const requestClose = () => {
    if(submitting.current)return;
    onClose();
  };
  const returnToRegister = () => {
    if(submitting.current)return;
    onClose();
  };
  const applyTriageDraftAndAdvance = async () => {
    if (triageReadOnly || !triageCanApply) {
      return;
    }

    await onApplyTriageDraft(activeTriageDraft);
    setActiveWorkflowStep(sourceReviewRequired ? "hub" : "disposition");
  };
  const applyDispositionDraftAndAdvance = async () => {
    if (dispositionReadOnly || !dispositionCanApply || !dispositionInputReady) {
      return;
    }

    await onApplyDispositionDraft({
      decisionDraft: activeDecisionDraft,
      routeSelectionDraft:
        activeDecisionDraft.outcome === "accepted"
          ? activeRouteSelectionDraft
          : null,
    });
    setActiveWorkflowStep(
      activeDecisionDraft.outcome === "accepted" &&
        activeRouteSelectionDraft.routeTarget !== "Parked"
        ? "handoff"
        : "history",
    );
  };
  const applyHandoffDraft = async (previous?:string) => {
    if (handoffReadOnly || !handoffCanApply) {
      return;
    }

    const result = await onApplyHandoffDraft(activeHandoffDraft,previous);
    return result.intakeRequest ?? result.complete;
  };
  const runFooterMove = async () => {
    if (!footerMove || footerMove.disabled) {
      return;
    }

    if (footerMove.action === "view-history") {
      requestWorkflowStep("history");
      return;
    }

    switch (activeWorkflowStep) {
      case "triage":
        if (triageReadOnly || activeTriageDraft.appliedAt) {
          requestWorkflowStep("disposition");
          return;
        }

        await applyTriageDraftAndAdvance();
        return;
      case "disposition":
        if (dispositionReadOnly || activeDecisionDraft.appliedAt) {
          requestWorkflowStep(
            activeDecisionDraft.outcome === "accepted" &&
              activeRouteSelectionDraft.routeTarget !== "Parked"
              ? "handoff"
              : "history",
          );
          return;
        }

        await applyDispositionDraftAndAdvance();
        return;
      case "handoff":
        requestWorkflowStep("history");
        return;
      case "history":
        requestClose();
        return;
      case "hub":
        runCurrentMove();
        return;
    }
  };
  return {
    operation, runOperation, checkOriginal,
    dismissOperation: () => setOperation(current => ({ ...current, dismissed: true })),
    activeDecisionDraft,
    activeHandoffDraft,
    activeRouteSelectionDraft,
    activeTriageDraft,
    activeWorkflowStep,
    applyHandoffDraft: (previous?:string) => runOperation("Sending handoff…", "Handoff updated", ()=>applyHandoffDraft(previous),
      "Check the handoff status for any remaining steps.", activeHandoffDraft.notes),
    dispositionReadOnly,
    handoffReadOnly,
    handoffStepAvailable,
    footerMove: footerMove?.action === "record-disposition" && !dispositionInputReady ? { ...footerMove, disabled: true } : footerMove,
    setDispositionInputReady,
    hubProjection,
    progressSteps,
    requestClose,
    requestWorkflowStep,
    returnToRegister,
    returnToHub,
    runFooterMove: () => footerMove?.action === "record-triage-review"
      ? runOperation("Recording review…", "Review saved", runFooterMove,
        "You can now choose what happens to this proposal.", activeTriageDraft.summary)
      : footerMove?.action === "record-disposition"
        ? runOperation("Recording decision…", "Decision saved", runFooterMove,
          "The decision is available in proposal history.",
          [
            activeDecisionDraft.outcome,
            activeDecisionDraft.notes,
            activeDecisionDraft.outcome === "accepted" ? activeRouteSelectionDraft.routeTarget : "",
            activeDecisionDraft.outcome === "accepted" ? activeRouteSelectionDraft.repoRef : "",
            activeDecisionDraft.outcome === "accepted" ? activeRouteSelectionDraft.rationale : "",
          ].filter(Boolean).join("\n\n"))
        : runFooterMove(),
    runCurrentMove,
    shellDescription: proposalWorkflowShellDescription(activeWorkflowStep),
    shellTitle: proposalWorkflowShellTitle(activeWorkflowStep),
    triageReadOnly,
  };
}
