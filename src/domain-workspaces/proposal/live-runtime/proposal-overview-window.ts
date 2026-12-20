import type { ProposalAction, ProposalLiveRecord } from "./proposal-live-types.ts";

// Run after verifying the owner response, before sending it to the browser.
export function proposalOverviewWindow(records: ProposalLiveRecord[], first: boolean) {
  // Retain only the fields needed to show each action. Skip closed work
  // without a repository request, handoff or one of the two examples.
  const compact: ProposalAction[] = [];
  const retained = records.filter(({projection:p}, index) => {
    if (first && index < 2 || p.handoff.state === "applied" ||
        p.route?.source_custody.classification === "new-repo-required") return true;
    if (p.delivery_ref || ["implemented","parked","rejected"].includes(p.status)) return false;
    if (p.repository_resolution_history_pending || p.route?.source_custody.repository_gate_state === "pending") return true;
    const status = p.status === "captured" || p.status === "triaged" ? p.status : "ready-to-route";
    compact.push({id:p.proposal_id,version:p.record_version,title:p.title,updatedAt:p.updated_at,status});
    return false;
  });
  return { records: retained, actions: compact };
}
