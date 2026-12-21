"use client";
import { useState } from "react";
import { TerasActionButton, TerasActionRow, TerasContentTray, TerasDraftCloseGuardDialog,
  TerasFieldStack, TerasLoadingState, TerasSelectField, TerasTextField } from "@/teras";
import { limitTextEdit, textLimitHint } from "../../../../../../teras/text-limits.ts";
import { observationLimit, type SavedManualChecks, type CheckResult } from "../../../../live-runtime/manual-checks.ts";

export function ManualChecksPanel({ owner, plan, results, error, loading, disabled, stale, onRead, onChange, onRemove }: {
  owner:string; plan?:SavedManualChecks; results:CheckResult[]; error:string|null; loading:boolean; disabled:boolean;
  stale:boolean; onRead:()=>void; onRemove:()=>void; onChange:(results:CheckResult[])=>void;
}) {
  const [discard,setDiscard]=useState<"reload"|"remove"|null>(null);
  function change(action:"remove"|"reload") {
    if (results.some(row=>row.observation || row.result)) setDiscard(action);
    else if (action==="reload") onRead();
    else onRemove();
  }
  if (loading) return <TerasLoadingState label="Reading manual checks…" detail="Checking the saved verification plan for this repository." />;
  if (!plan) return <TerasContentTray kicker="Manual checks" title={owner}
    description={error || "If you tested the app yourself, load the saved checks to record what you observed."}
    role={error?"alert":undefined} actions={<TerasActionButton emphasis="secondary" disabled={disabled} onClick={onRead}>
      {error?"Retry manual checks":"Load manual checks"}</TerasActionButton>} />;
  return <TerasContentTray kicker="Manual checks" title={plan.owner_repo}
    description={results.length ? "Only your results, observations and plan references go into the work item. Leave out private details."
      : "The saved plan has no manual checks. Enter other test evidence below."}>
    <TerasFieldStack spacing="normal">
      {error || stale ? <TerasContentTray role="alert" kicker="Check the plan"
        description={error || (owner===plan.owner_repo ? "The work changed. Reload the plan before recording results." : "The repository changed. Remove these results from your draft.")} /> : null}
      {plan.manual_checks.map((check,index)=>{
        const row=results[index];
        const edit=(patch:Partial<CheckResult>)=>onChange(results.map(entry=>entry.id===row.id?{...entry,...patch}:entry));
        return <TerasContentTray key={check.id} kicker={"Check "+(index+1)} title={check.action} description={"Expected: "+check.expected_result}>
          <TerasFieldStack spacing="normal">
            <TerasSelectField label={"Check "+(index+1)+" result"} disabled={disabled || stale} value={row.result}
              options={[{value:"",label:"Choose the observed result"},{value:"PASS",label:"Passed"},{value:"FAIL",label:"Failed"},
                {value:"NOT APPLICABLE",label:"Not applicable"}]} onValueChange={result=>edit({result:result as CheckResult["result"]})}/>
            <TerasTextField label={row.result==="NOT APPLICABLE"?"Why does this check not apply?":"What happened?"}
              helper={textLimitHint(row.observation,observationLimit)} disabled={disabled || stale} value={row.observation}
              onValueChange={text=>edit({observation:limitTextEdit(row.observation,text,observationLimit)})}/>
          </TerasFieldStack>
        </TerasContentTray>;
      })}
      <TerasActionRow>
        <TerasActionButton emphasis="secondary" disabled={disabled} onClick={()=>change("remove")}>Remove from draft</TerasActionButton>
        {stale && owner===plan.owner_repo ? <TerasActionButton disabled={disabled} onClick={()=>change("reload")}>Reload checks</TerasActionButton>:null}
      </TerasActionRow>
      <TerasDraftCloseGuardDialog open={!!discard} kicker="Unsaved observations" title="Discard manual results?"
        description="This removes your observations from this draft. Your other evidence stays in place."
        leaveLabel={discard==="reload"?"Discard and reload":"Discard results"} onKeepEditing={()=>setDiscard(null)}
        onLeave={()=>{setDiscard(null);if(discard==="reload")onRead();else onRemove();}}/>
    </TerasFieldStack>
  </TerasContentTray>;
}
