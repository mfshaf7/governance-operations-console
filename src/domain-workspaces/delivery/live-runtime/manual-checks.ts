import { completionObject } from "./delivery-item-completion-contract.ts";

export type SavedManualChecks = {
  schema_version: 1; owner_repo: string; profile_digest: string;
  manual_checks: { id:string; action:string; expected_result:string }[];
};
export type CheckResult = {id:string; result:"PASS"|"FAIL"|"NOT APPLICABLE"|""; observation:string};
export type ManualReview = {profileDigest:string; results:CheckResult[]};
export const observationLimit = 512;
export function savedManualChecks(value:unknown, owner:string): SavedManualChecks {
  const plan = completionObject(value);
  const rows = plan.manual_checks;
  const ids = new Set<string>();
  if (Object.keys(plan).sort().join() !== "manual_checks,owner_repo,profile_digest,schema_version" ||
      plan.schema_version !== 1 || plan.owner_repo !== owner || typeof plan.profile_digest !== "string" ||
      !/^sha256:[a-f0-9]{64}$/.test(plan.profile_digest) || !Array.isArray(rows) || rows.length > 48) {
    throw Error("The saved plan could not be matched to this repository.");
  }
  for (const value of rows) {
    const row=completionObject(value);
    if(Object.keys(row).sort().join()!=="action,expected_result,id" || typeof row.id!=="string" ||
       !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(row.id) || ids.has(row.id) ||
       ![row.action,row.expected_result].every(text=>typeof text==="string" && text.trim() && Array.from(text).length<=2048)) {
      throw Error("A saved manual check is incomplete or repeated.");
    }
    ids.add(row.id);
  }
  return plan as SavedManualChecks;
}

// Only operator-entered observations and references go to the shared work item.
// The ordered checklist plus the plan revision identifies each exact instruction.
export function manualEvidence(plan:SavedManualChecks, value:unknown) {
  const review=completionObject(value);
  const results=review.results;
  if (Object.keys(review).sort().join()!=="profileDigest,results" || review.profileDigest!==plan.profile_digest ||
      !Array.isArray(results) || results.length!==plan.manual_checks.length || !results.length) {
    throw Error("Reload the current verification plan and review every check.");
  }
  return results.map((value,index)=>{
    const item=completionObject(value);
    if (Object.keys(item).sort().join()!=="id,observation,result" || item.id!==plan.manual_checks[index].id ||
        typeof item.result!=="string" || !["PASS","FAIL","NOT APPLICABLE"].includes(item.result) ||
        typeof item.observation!=="string" || !item.observation.trim() ||
        /[\r\n\u2028\u2029]/.test(item.observation) || Array.from(item.observation).length>observationLimit) {
      throw Error("Choose a result and describe what happened for check " + (index + 1) + ".");
    }
    return "- " + item.result + ": Manual check " + (index+1) + " · " + item.observation.trim() +
      " (plan " + plan.profile_digest + ")";
  }).join("\n");
}
