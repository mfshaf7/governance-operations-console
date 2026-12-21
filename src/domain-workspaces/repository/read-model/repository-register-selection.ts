import type {RepositoryWorkspaceRecord} from "../domain/repository-types.ts";
import {repositoryRuntimeLaneStatusLabel, repositorySecurityBindingStatusLabel} from "./repository-workspace-labels.ts";

export const repositoryRegisterStatuses = ["admitted", "ready", "blocked", "retired"] as const;
export const registrationGroups = {admitted: "Registered", ready: "Onboarding", blocked: "Needs attention", retired: "Retired"};
export function repositoryStage(record: RepositoryWorkspaceRecord) {
  if (record.blockers.some(issue => issue.id === "current-inventory-unavailable")) return "Unknown";
  if (record.workspaceRegistration?.posture === "suspended") return "Suspended";
  if (record.registrationReview === "out-of-scope") return "Outside workspace";
  if (record.registrationReview === "admitted") return "Activation required";
  if (record.registrationReview === "proposed") return "Review pending";
  return record.admissionState === "ready" ? "Ready to register" : registrationGroups[record.admissionState];
}

export function onboardingAction(record: RepositoryWorkspaceRecord) {
  if (record.registrationReview === "admitted") return "Review activation in Registry";
  if (record.registrationReview === "proposed") return "Continue review in Registry";
  return "Start onboarding in Registry";
}

export type RepositoryRegisterSelection={query:string;status:string;account:string};
export function repositoryMatchesSelection(record:RepositoryWorkspaceRecord,selection:RepositoryRegisterSelection){
  return (selection.status==="all"||record.admissionState===selection.status)&&
    (selection.account==="all"||record.providerIdentity?.owner.toLowerCase()===selection.account)&&
    (!selection.query||[repositoryStage(record),registrationGroups[record.admissionState],record.visibility,record.admissionState,record.boundary,record.githubUrl,record.id,record.lastValidation,record.lifecycle,record.name,record.nextAction,record.owner,record.purpose,record.repoClass,record.role,record.routeSource,record.runtimeLane.decision,record.runtimeLane.profileRef,record.runtimeLane.status,repositoryRuntimeLaneStatusLabel(record.runtimeLane.status),record.securityBinding.status,repositorySecurityBindingStatusLabel(record.securityBinding.status)].join(" ").toLowerCase().includes(selection.query.toLowerCase()));
}
