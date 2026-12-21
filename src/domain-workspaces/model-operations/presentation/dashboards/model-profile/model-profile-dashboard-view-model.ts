import type { TerasMetadataItem, TerasTone } from "@/teras";
import type { ModelProfileRecord, ModelProfileCheckId, ModelProfileCheckProjection } from "../../../read-model/types/model-operations-types.ts";
import { modelProfileAvailability, modelProfileChecks } from "../../../read-model/selectors/model-profile-selectors.ts";

function words(value: string) {
  return value.replace(/[-_]+/g, " ").replace(/\b\w/g, word=>word.toUpperCase());
}
export {modelProfileTitle,modelProfilePurpose} from "../../shared/model-profile-display-model.ts";
const checkGuidance:Record<ModelProfileCheckId,string> = {
  "profile-policy": "Use Change profile policy in Profile status to review permissions and limits.",
  "consumer-contract": "Ask the workflow maintainer to register or enable the integration. Profile settings only control data access and limits.",
  "access-plane": "Ask the service maintainer to resolve the reported access restriction.",
  "runtime-controls": "Review the runtime requirements with the service maintainer. Profile settings cannot change service readiness.",
  "security-acceptance": "In Manage Requests, find the original activation or exception request for this profile. An authorized reviewer must record the Security decision.",
};

type ProfileStatus = {
  label: string;
  tone: TerasTone;
  title: string;
  description: string;
  policyIntent?: "activate" | "amend";
  reviewId?: ModelProfileCheckId;
};

function profileStatus(profile: ModelProfileRecord, checks: ModelProfileCheckProjection[], needsWorkflow: boolean): ProfileStatus {
  const { policy, accessPlane, requiredMove } = profile;
  if (policy.lifecycle === "retired") {
    return {label:"Retired", tone:"muted", title:"Kept for reference",
      description:"This profile is read-only. Request a replacement from Purpose profiles if access is still needed."};
  }
  if (policy.source.freshness !== "current") {
    return {label:policy.source.freshness === "stale" ? "Stale" : "Unverified", tone:"stale",
      title:"Current policy required", description:"Reopen this profile with current policy data before requesting a change.",
      reviewId:"profile-policy"};
  }
  if (policy.lifecycle === "suspended") {
    return {label:"Suspended", tone:"warn", title:"Activation required", policyIntent:"activate",
      description:"Request activation once the workflow requirements are met. The profile stays suspended until Security approves and the change is verified."};
  }
  if (policy.lifecycle === "exception") {
    return {label:"Exception", tone:"warn", title:"Review exception limits", policyIntent:"amend",
      description:"Check the approved scope and activation conditions before using this profile.", reviewId:"access-plane"};
  }
  const availability = modelProfileAvailability(profile);
  const failed = checks.find(check=>check.id!=="consumer-contract" && check.state!=="ready");
  const reviewId = !accessPlane.activationAllowed ? "access-plane" :
    failed?.id ?? (needsWorkflow ? "consumer-contract" : undefined);
  if (reviewId === "consumer-contract") {
    const unavailable = availability==="blocked";
    return {label:unavailable ? "Blocked" : "Limited", tone:unavailable ? "danger" : "warn",
      title:unavailable ? "Workflow access required" : "Some workflows need review",
      description:unavailable ? "No workflow is currently permitted to use this profile." :
        "Check which workflows can use the profile and which still need access.",
      reviewId, policyIntent:"amend"};
  }
  if (reviewId) {
    const blocked = !accessPlane.activationAllowed || failed?.state==="blocked" || availability==="blocked";
    return {label:blocked ? "Blocked" : "Check required", tone:blocked ? "danger" : "warn", reviewId,
      title:checks.find(check=>check.id===reviewId)?.label ?? requiredMove.label,
      description:reviewId==="access-plane" ? (accessPlane.activationAllowed ? "Review service access before using this profile." : accessPlane.reason || requiredMove.detail) :
        reviewId==="runtime-controls" && profile.evidenceScope==="policy-summary" ?
          "Review the activation conditions before using this profile." : checkGuidance[reviewId],
      policyIntent:"amend"};
  }
  if (requiredMove.state!=="ready") {
    return {label:"Check required", tone:"warn", title:requiredMove.label,
      description:requiredMove.detail, policyIntent:"amend"};
  }
  return {label:"Active", tone:"ok", title:profile.evidenceScope==="policy-summary" ? "Policy permits use" : "Available to permitted workflows",
    description:"This policy controls allowed inputs and operating limits. Model health is shown in Models & routing.",
    policyIntent:"amend"};
}

export function modelProfileDashboardProjection(profile: ModelProfileRecord) {
  const summaryOnly = profile.evidenceScope === "policy-summary";
  const consumers = profile.consumers;
  const needsWorkflow = !consumers.length || consumers.some(row=>row.eligibility!=="eligible" || row.blockers.length>0);
  const mixedWorkflows = needsWorkflow && consumers.some(row=>row.eligibility==="eligible");
  const labels:Record<ModelProfileCheckId,{label:string;detail:string}>={
    "profile-policy":{label:"Profile permission",detail:"Whether this profile is active and its policy evidence is current."},
    "consumer-contract":{label:"Calling integrations",detail:summaryOnly ? "Integrations listed in this policy. Each invocation still checks its context and permissions." : "Whether the registered workflows meet their caller requirements."},
    "access-plane":{label:"Access and activation",detail:"Whether the policy permits access through the governed AI service."},
    "runtime-controls":{label:summaryOnly ? "Activation conditions" : "Runtime requirements",detail:summaryOnly ? "Policy activation conditions; provider health is read in Models & routing." : "The runtime requirements reported for this profile."},
    "security-acceptance":{label:"Security review",detail:"The Security decision referenced by the profile policy."},
  };
  const checks = modelProfileChecks(profile).map((check):ModelProfileCheckProjection & {stateLabel?: string}=>{
    const facts = [...check.facts];
    if (check.id==="profile-policy") {
      facts.push({label:"Required action",value:profile.requiredMove.label},
        {label:"Reason",value:profile.requiredMove.detail});
    }
    if (check.id==="consumer-contract") {
      for (const consumer of consumers) {
        for (const blocker of consumer.blockers) {
          facts.push({label:words(consumer.callerWorkflow)+" · "+blocker.label,
            value:words(blocker.owner)+" · "+blocker.detail});
        }
      }
    }
    if (check.id==="consumer-contract" && mixedWorkflows) {
      return {...check,...labels[check.id],facts, stateLabel:"Limited",tone:"warn"};
    }
    return {...check,...labels[check.id],facts};
  });
  const status = profileStatus(profile, checks, needsWorkflow);
  const guidance = {...checkGuidance};
  if (status.policyIntent==="activate") {
    guidance["profile-policy"]="Use Change profile policy in Profile status to request activation after the outstanding requirements are met.";
  }
  if (summaryOnly) guidance["runtime-controls"]="Check which activation requirements still need evidence.";
  return {summaryOnly, status, checks, needsWorkflow, checkGuidance:guidance,
    environments:[...new Set(consumers.flatMap(consumer=>consumer.environments))].map(value=>value==="dev-integration" ? "Dev integration" : value==="prod" ? "Production" : words(value)),
    evidenceLabel:summaryOnly ? "Profile change evidence" : "Latest audit",
    referenceDescription:summaryOnly
      ? "Verify the policy version. Evidence covers policy changes only."
      : "Match the profile to its source policy and check the latest audit record.",
  };
}
export function modelProfileDashboardFacts(profile: ModelProfileRecord, view: ReturnType<typeof modelProfileDashboardProjection>): TerasMetadataItem[] {
  return [
    {label:"Integrations",value:String(profile.consumers.length)},
    {label:"Environment",value:view.environments.join(", ")||"Not reported"},
    {label:"Evidence",value:view.summaryOnly ? "Policy summary" : "Detailed record"},
  ];
}
export function modelProfileReferenceFacts(profile: ModelProfileRecord): TerasMetadataItem[] {
  const {profileId, purpose, source} = profile.policy;
  return [
    {label:"Profile ID", value:profileId},
    {label:"Purpose code", value:purpose},
    {label:"Policy source", value:source.ref},
    {label:"Source revision", value:source.sourceVersion},
    {label:"Evidence read", value:source.observedAt},
  ];
}
