"use client";
import {TerasActionButton,TerasStatusItem,TerasList,TerasDialog,TerasDialogMetadata,TerasEmptyState,TerasReadoutField,TerasTechnicalDetails,TerasFieldStack,TerasContentTray} from "@/teras";
import type {ModelProfileCheckProjection,ModelProfileRecord} from "../../../read-model/types/model-operations-types.ts";
import {modelReadinessLabel,modelReadinessTone} from "../../shared/model-profile-display-model.ts";
import {modelProfileCheckMetadata,modelProfileInspectorProjection} from "./model-profile-inspector-view-model.ts";
export type ModelProfileInspector="latest-audit"|"policy"|"runtime";
export function ModelProfileCheckDialog({check,onClose,guidance,action}:{
  check:ModelProfileCheckProjection|null;
  onClose:()=>void;
  guidance?:string;
  action?:{label:string;open:()=>void};
}) {
  const metadata = check ? modelProfileCheckMetadata(check) : null;
  return <TerasDialog contentOverflow="auto" height="content" width="standard" open={Boolean(check)} onClose={onClose}
    kicker="Permission check" title={check?.label ?? "Profile check"} description={check?.detail??""}>
    {metadata ? <TerasFieldStack spacing="normal">
      <TerasDialogMetadata ariaLabel="Check findings" items={metadata.findings} />
      {guidance ? <TerasContentTray actionsLayout="inline" kicker="Next step" description={guidance}
        actions={action ? <TerasActionButton size="table-compact" emphasis="primary" onClick={action.open}>{action.label}</TerasActionButton> : undefined}
      /> : null}
      <TerasTechnicalDetails>
        <TerasDialogMetadata ariaLabel="Technical evidence" items={metadata.technical} />
      </TerasTechnicalDetails>
    </TerasFieldStack> : null}
  </TerasDialog>;
}
export function ModelProfileInspectorDialog({inspector,onClose,profile}:{inspector:ModelProfileInspector|null;onClose:()=>void;profile:ModelProfileRecord}) {
  const {bounded,details,technical}=modelProfileInspectorProjection(profile,inspector);
  const titles={policy:"Profile policy",runtime:bounded?"Activation evidence":"Runtime evidence","latest-audit":bounded?"Profile change evidence":"Latest audit"};
  return <TerasDialog contentOverflow="auto" height="content" width="standard" open={Boolean(inspector)} onClose={onClose}
    kicker="Profile evidence" title={inspector ? titles[inspector] : "Profile details"}
    description={bounded ? "These are reported policy facts. They do not prove a live model connection or an AI invocation." : "Inspect the reported facts and their source."}>
    <TerasFieldStack spacing="normal">
      {details.length ? <TerasDialogMetadata ariaLabel="Profile evidence details" items={details} /> : <TerasEmptyState>No evidence has been recorded for this view.</TerasEmptyState>}
      {inspector==="policy" ? <>
        <TerasReadoutField fit="content" label="Calling integrations" format="literal" surface="field" value={profile.policy.allowedCallers.join("\n")||"None listed"} />
        {!bounded ? <TerasReadoutField fit="content" label="Allowed data" value={profile.policy.allowedDataScope.join(" / ")||"Not reported"} />:null}
      </>:null}
      {inspector==="runtime" ? <TerasList>{profile.runtime.gates.map((gate,index)=><TerasStatusItem key={gate.id} tone={modelReadinessTone(gate.state)} detail={gate.detail}
        index={String(index+1).padStart(2,"0")} label={gate.label} status={modelReadinessLabel(gate.state)} />)}</TerasList>:null}
      {bounded && inspector==="latest-audit" ? <TerasContentTray kicker="Scope" description="A profile change is separate from model activity. Absence here does not mean no AI requests have run." />:null}
      <TerasTechnicalDetails>
        <TerasDialogMetadata ariaLabel="Technical evidence" items={technical} />
      </TerasTechnicalDetails>
    </TerasFieldStack>
  </TerasDialog>;
}
