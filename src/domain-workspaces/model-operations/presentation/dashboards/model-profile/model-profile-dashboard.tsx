"use client";

import {useMemo,useState} from "react";
import {
  TerasActionButton,TerasActionRow,TerasContentRegion,TerasContentTray,
  TerasDetailGrid,TerasEmptyState,TerasList,TerasDialogMetadata,TerasModalShell,
  TerasPanel,TerasPanelHeader,TerasStatusItem,TerasStatusPill,TerasFactTable,TerasTrayStack,
} from "@/teras";
import type {ModelProfileRecord} from "../../../read-model/types/model-operations-types.ts";
import {ModelProfileCheckDialog,ModelProfileInspectorDialog,type ModelProfileInspector} from "../../dialogs/profile-inspector/model-profile-inspector-dialog.tsx";
import {modelConsumerEligibilityLabel,modelConsumerEligibilityTone,modelReadinessLabel,modelReadinessTone} from "../../shared/model-profile-display-model.ts";
import {modelProfileReferenceFacts,modelProfileDashboardFacts,modelProfileDashboardProjection,modelProfilePurpose,modelProfileTitle} from "./model-profile-dashboard-view-model.ts";
import {ModelProfileLifecycleDialog} from '../../workflows/profile-request/model-profile-lifecycle-dialog.tsx';
import {ModelProfileRequestHistoryDialog} from '../../dialogs/request-history/model-profile-request-history-dialog.tsx';
import type {ModelProfileRequestProjection} from '../../../live-runtime/model-operations-live-types.ts';

export function ModelProfileDashboard({onClose,onOpenRouting,onManageRequests,profile,preview=false}:{onManageRequests?:()=>void;onClose:()=>void;onOpenRouting?:()=>void;profile:ModelProfileRecord|null;preview?:boolean}) {
  const [activeCheck,setActiveCheck]=useState<ReturnType<typeof modelProfileDashboardProjection>["checks"][number]|null>(null);
  const [activeInspector,setActiveInspector]=useState<ModelProfileInspector|null>(null);
  const [changeIntent,setChangeIntent]=useState<"amend"|"activate"|null>(null),[recorded,setRecorded]=useState<ModelProfileRequestProjection|null>(null);
  const view=useMemo(()=>profile ? modelProfileDashboardProjection(profile):null,[profile]);
  if(!profile||!view)return null;
  const close=()=>{setActiveCheck(null);setActiveInspector(null);setChangeIntent(null);setRecorded(null);onClose();};
  const {status} = view;
  const {policyIntent} = status;
  const requirements = {label:view.summaryOnly ? "View activation conditions" : "View runtime requirements",open:()=>setActiveInspector("runtime")};
  const requests = onManageRequests ? {label:"Manage Requests",open:()=>{setActiveCheck(null);onManageRequests();}} : undefined;
  const reviewCheck = view.checks.find(check=>check.id===status.reviewId);
  const resolution = reviewCheck?.id==="security-acceptance" && requests ? requests :
    reviewCheck?.id==="runtime-controls" ? requirements :
    reviewCheck ? {
      label:reviewCheck.id==="consumer-contract" ? "Review workflows" :
        reviewCheck.id==="access-plane" ? "Review access" : "Inspect "+reviewCheck.label.toLowerCase(),
      open:()=>setActiveCheck(reviewCheck),
    } : undefined;
  const checkAction = activeCheck?.id==="security-acceptance" ? requests :
    activeCheck && ["runtime-controls","access-plane","consumer-contract"].includes(activeCheck.id) ? requirements : undefined;
  const checkGuidance = !activeCheck ? undefined :
    !status.policyIntent ? status.description :
    activeCheck.state==="ready" && !(activeCheck.id==="consumer-contract" && view.needsWorkflow) ? undefined :
    view.checkGuidance[activeCheck.id];
  return <>
    <TerasModalShell bodyLayout="fill" height="primary-zone" width="large" surfaceId="model-profile-dashboard"
      kicker="Purpose profiles" title="Model Profile Dashboard"
      description="Review the permissions, workflows and recorded checks for a purpose profile." onClose={close}>
        <TerasDetailGrid variant="balanced" data-model-profile-dashboard="true">
          <TerasContentRegion scroll gap="normal" role="region" aria-label="Profile overview and permission checks" tabIndex={0}>
            <TerasPanel frame="padded" treatment="rail" tone="info" spacing="normal">
              <TerasPanelHeader kicker="Profile overview" title={modelProfileTitle(profile)} description={modelProfilePurpose(profile)} />
              <TerasDialogMetadata ariaLabel="Profile scope" items={modelProfileDashboardFacts(profile,view).map(({label, ...fact}) => ({...fact, label: String(label)}))} />
              {onOpenRouting ? <TerasActionRow>
                <TerasActionButton emphasis="secondary" onClick={onOpenRouting}>View routing</TerasActionButton>
              </TerasActionRow> : null}
            </TerasPanel>
            <TerasPanel frame="padded" treatment="neutral" spacing="normal">
              <TerasPanelHeader kicker="Permission checks" title="What permits or blocks use" description={view.summaryOnly ? "These checks describe the policy and its activation. They do not test a live model connection." : "Open a check for its reported conditions and evidence."}
                statusLabel={`${view.checks.length} checks`} statusTone="info" />
              <TerasTrayStack role="group" aria-label="Permission checks">
                {view.checks.map(check => (
                  <TerasContentTray
                    key={check.id}
                    actionsLayout="inline"
                    kicker={check.label}
                    description={check.detail}
                    actions={
                      <TerasActionRow>
                        <TerasStatusPill tone={check.tone}>{check.stateLabel ?? modelReadinessLabel(check.state)}</TerasStatusPill>
                        <TerasActionButton
                          emphasis="secondary"
                          size="table-compact"
                          aria-label={`Inspect ${check.label}`}
                          onClick={() => setActiveCheck(check)}
                        >
                          Inspect
                        </TerasActionButton>
                      </TerasActionRow>
                    }
                  />
                ))}
              </TerasTrayStack>
            </TerasPanel>
          </TerasContentRegion>
          <TerasContentRegion scroll gap="normal" role="region" aria-label="Workflow eligibility and profile evidence" tabIndex={0}>
            <TerasPanel frame="padded" treatment="rail" tone={status.tone} spacing="normal" aria-label="Profile status">
              <TerasPanelHeader kicker="Profile status" title={status.title} description={status.description}
                statusLabel={status.label} statusTone={status.tone} />
              {policyIntent || resolution ? <TerasActionRow>
                {policyIntent ? <TerasActionButton emphasis={resolution ? "secondary" : "primary"}
                  onClick={()=>setChangeIntent(policyIntent)}>Change profile policy</TerasActionButton> : null}
                {resolution ? <TerasActionButton emphasis="primary" onClick={resolution.open}>{resolution.label}</TerasActionButton> : null}
              </TerasActionRow> : null}
            </TerasPanel>

            <TerasPanel frame="padded" treatment="neutral" spacing="normal">
              <TerasPanelHeader kicker="Who can use this profile" title="Calling integrations" description={view.summaryOnly ? "One integration can run several tasks. Each request still needs permission. Check model verification in Models & routing." : "Eligibility is reported separately for each workflow."}
                statusLabel={`${profile.consumers.length} listed`} statusTone="info" />
              {profile.consumers.length ? <TerasList>{profile.consumers.map(consumer=><TerasStatusItem key={consumer.callerId}
                label={consumer.callerWorkflow.replace(/[-_]/g," ")} detail={consumer.callerRepo}
                status={view.summaryOnly && consumer.eligibility==="eligible" ? "Policy permits" : modelConsumerEligibilityLabel(consumer.eligibility)} tone={modelConsumerEligibilityTone(consumer.eligibility)} />)}</TerasList> : <TerasEmptyState>No workflow is listed in this profile.</TerasEmptyState>}
            </TerasPanel>
            <TerasPanel frame="padded" treatment="neutral" spacing="normal" aria-label="Profile reference">
              <TerasPanelHeader
                kicker="Reference"
                title={view.summaryOnly ? "Policy, activation and evidence" : "Policy, runtime and evidence"}
                description={view.referenceDescription}
                statusLabel={<><span>{view.evidenceLabel}</span> · {profile.latestAudit.state==="unknown" ? "Not reported" : modelReadinessLabel(profile.latestAudit.state)}</>}
                statusTone={modelReadinessTone(profile.latestAudit.state)}
              />
              <TerasFactTable ariaLabel="Profile reference facts" items={modelProfileReferenceFacts(profile)} />
              <TerasActionRow>
                <TerasActionButton emphasis="secondary" onClick={()=>setActiveInspector("policy")}>Inspect policy</TerasActionButton>
                <TerasActionButton emphasis="secondary" onClick={()=>setActiveInspector("runtime")}>
                  {view.summaryOnly ? "Inspect activation" : "Inspect runtime"}
                </TerasActionButton>
                <TerasActionButton emphasis="secondary" onClick={()=>setActiveInspector("latest-audit")}>Inspect evidence</TerasActionButton>
              </TerasActionRow>
            </TerasPanel>
          </TerasContentRegion>
        </TerasDetailGrid>
    </TerasModalShell>
    <ModelProfileCheckDialog check={activeCheck} guidance={checkGuidance ?? undefined}
      action={status.policyIntent ? checkAction : undefined}
      onClose={()=>setActiveCheck(null)} />
    <ModelProfileInspectorDialog inspector={activeInspector} profile={profile} onClose={()=>setActiveInspector(null)} />
    {changeIntent?<ModelProfileLifecycleDialog initialIntent={changeIntent} profile={profile} preview={preview} onClose={()=>setChangeIntent(null)} onRecorded={result=>{setActiveCheck(null);setChangeIntent(null);setRecorded(result);}}/>:null}
    {recorded?<ModelProfileRequestHistoryDialog preview={preview} returnLabel="Back to profile dashboard" open initialRequestId={recorded.request_id} requests={[recorded]} onClose={()=>setRecorded(null)} onChanged={async()=>undefined}/>:null}
  </>;
}
