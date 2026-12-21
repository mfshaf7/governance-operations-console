import type { ReactNode } from "react";
import {TerasContentTray,TerasEmptyState,TerasFieldStack,TerasDialogMetadata,TerasReadoutField,TerasPanel,TerasPanelHeader,TerasTechnicalDetails,TerasTimeline,TerasTimelineItem} from "@/teras";
import type {ModelProfileRequestProjection} from "../../../live-runtime/model-operations-live-types.ts";
import {modelProfileRequestEvent,modelProfileRequestHistoryMetadata,modelProfileRequestTechnicalMetadata,modelProfileRequirementMetadata} from "./model-profile-request-history-view-model.ts";

export function ModelProfileRequestDetails({request, nextMove, children}:{children?:ReactNode;request:ModelProfileRequestProjection; nextMove?: string}) {
  return <TerasPanel frame="padded" treatment="neutral" spacing="normal" fit="content">
    <TerasPanelHeader kicker="Request details" title={request.request.profile_intent.display_name} description={nextMove} />
    <TerasDialogMetadata fit="content" ariaLabel="Requested permissions" items={modelProfileRequestHistoryMetadata(request)} />
    <TerasReadoutField label="Purpose" surface="field" value={request.request.profile_intent.intended_purpose} fit="content" />
    <TerasReadoutField label="Why it is needed" surface="field" format="literal" value={request.request.profile_intent.operator_justification} fit="content" />
    <TerasReadoutField label="Operating rules" surface="field" fit="content" value={<ul>{request.request.profile_intent.operational_expectations.map((rule, index) => <li key={index}>{rule}</li>)}</ul>} />
    {request.requirements.length?<TerasContentTray kicker="Requested changes"><TerasFieldStack>{request.requirements.map(r=><TerasDialogMetadata ariaLabel="Requested change" key={String(r.requirement_id)} items={modelProfileRequirementMetadata(r)} />)}</TerasFieldStack></TerasContentTray>:null}
    <TerasTechnicalDetails>
      <TerasDialogMetadata fit="content" ariaLabel="Technical details" items={modelProfileRequestTechnicalMetadata(request)} />
    </TerasTechnicalDetails>
    {children}
  </TerasPanel>;
}
export function ModelProfileRequestEvents({ request }: { request: ModelProfileRequestProjection }) {
  return (
    <TerasPanel frame="padded" treatment="neutral" spacing="normal" fit="content">
      <TerasPanelHeader kicker="Recorded activity" title="Timeline"
        description="Expand an event to inspect its recorded details. Times are shown in UTC." />
      {request.history.length ? (
        <TerasTimeline ariaLabel="Profile request events">
          {request.history.map(event => {
            const row = modelProfileRequestEvent(event);
            return <TerasTimelineItem key={event.sequence}
              label={row.label} detail={row.summary} displayTimestamp={row.displayTimestamp}
              timestamp={row.timestamp} status={row.status} tone={row.tone}
              evidence={<TerasTechnicalDetails summary="Event details">
                <TerasDialogMetadata ariaLabel="Event evidence" items={row.evidence} />
              </TerasTechnicalDetails>} />;
          })}
        </TerasTimeline>
      ) : <TerasEmptyState>No recorded events</TerasEmptyState>}
    </TerasPanel>
  );
}
