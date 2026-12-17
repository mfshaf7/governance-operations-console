"use client";
import { TerasContentTray, TerasFieldGrid, TerasFactTable, TerasNoteField, TerasTextField } from "@/teras";
import { profileManagedLimitMetadata } from "../../shared/model-profile-lifecycle-view-model.ts";
export function ModelProfilePolicyFields({scope,limits,currentLimits,disabled,onScopeChange,onLimitChange}:{
 scope:string;limits:Record<string,string>;currentLimits:Record<string,number>;disabled:boolean;
 onScopeChange:(value:string)=>void;onLimitChange:(key:string,value:string)=>void;
}) {
 return <>
  <TerasContentTray kicker="Published policy" description="Profile names and operating rules enter source review. Describe permitted data; do not paste private project content or secrets." />
  <TerasContentTray kicker="Data access" description="List the allowed data in one entry per line. The existing integration enforces access."/>
  <TerasNoteField label="Approved input scope" minimumHeight="short" value={scope} maxLength={10000} disabled={disabled} onValueChange={onScopeChange} />
  <TerasContentTray kicker="Operating limits" description="Leave a field blank to keep the displayed default. The provider may apply a lower limit.">
   <TerasFieldGrid columns={2}>
    {([['max_request_bytes','Request size limit (bytes)',1024,1000000],['max_output_tokens','Response tokens — supported providers',1,32768],['timeout_seconds','Time limit (seconds)',1,300]] as const).map(([key,label,min,max])=><TerasTextField key={key} label={label} type="number" min={min} max={max}
      value={limits[key]??''} placeholder={currentLimits[key]===undefined?'Keep current setting':String(currentLimits[key])} disabled={disabled} onValueChange={value=>onLimitChange(key,value)} />)}
   </TerasFieldGrid>
   <TerasFactTable ariaLabel="Permission limits" items={profileManagedLimitMetadata()} />
  </TerasContentTray>
 </>;
}
