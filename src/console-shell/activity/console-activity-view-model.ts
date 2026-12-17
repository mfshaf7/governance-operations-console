import type { ConsoleActivityEvent } from "../../console-integration/activity-contract.ts";
export function isRoutineActivityRead(event: ConsoleActivityEvent) {
    return !["blocked", "failed", "stale"].includes(event.outcome) && !event.nextActions?.length && event.source.owner === "workspace-governance-control-fabric" &&
        /(?:[.\s_-])read$/i.test(event.action.label);
}
// These words can be introduced by the presentation rather than appearing
// in the source. A search entirely in these labels needs the original scan.
const labels = {
    governance: "Governance", workflow: "Workflow", planning: "Delivery planning evidence",
    readiness: "Delivery readiness evidence", prototype: "Prototype governance evidence",
    receipt: "Governance receipt", evidence: "Governance evidence", digest: "sha256",
    read: "Saved record access", saved: "Evidence saved", access: "Evidence access",
    storage: "Evidence storage", unknown: "The source does not provide a project name for this record.",
};

export function activitySearchLiteral(query: string, outcomeLabels: readonly string[]) {
    // Case changes, punctuation, and word boundaries in a generated title
    // cannot create a new contiguous ASCII word. Keep the final match local.
    const synthetic = [...Object.values(labels), ...outcomeLabels].join(" ").toLowerCase();
    const words = query.toLocaleLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
    // Prefer the distinguishing number or suffix of an identifier over
    // a long shared prefix such as the name of a workflow.
    const usable = words.filter(word => !synthetic.includes(word)).reverse();
    return usable.find(word => /[0-9]/.test(word)) ?? usable.sort((a,b) => b.length - a.length)[0];
}

function readableAction(value: string) {
    return value.replaceAll(/([a-z])([A-Z])/g, "$1 $2").replaceAll(/[._-]+/g, " ").replaceAll(/\s+/g, " ").trim();
}
export function activityPresentation(event: ConsoleActivityEvent) {
    const source = event.source.label === "WGCF governance" ? labels.governance
        : event.source.label === "OOS workflow" ? labels.workflow : event.source.label;
    const uri = /^[a-z][a-z0-9+.-]*:\/\//i.test(event.subject.label) || /^(?:sha256:)?[a-f0-9]{40,}$/i.test(event.subject.label);
    const ref = event.subject.ref;
    const subjectType = !uri ? event.subject.label
        : /\/artifacts\/delivery-art\//.test(ref) ? labels.planning
            : /art-readiness|delivery-art-readiness/.test(ref) ? labels.readiness
                : /prototype/.test(ref) ? labels.prototype
                    : /\/receipts\//.test(ref) ? labels.receipt
                        : labels.evidence;
    const digest = ref.match(/(?:sha256[:/])([a-f0-9]{16,64})(?:$|[/?#])/i)?.[1];
    const subject = uri && digest ? `${subjectType} · ${labels.digest}:${digest.slice(0, 12)}…` : subjectType;
    const action = /artifact[.\s_-]+registry[.\s_-]+read/i.test(event.action.label) ? labels.read
        : /artifact[.\s_-]+registry[.\s_-]+persisted/i.test(event.action.label) ? labels.saved
            : readableAction(event.action.label);
    const summary = uri
        ? labels.unknown
        : event.summary;
    const category = /(?:[.\s_-])read$/i.test(event.action.label) && event.source.owner === "workspace-governance-control-fabric"
        ? labels.access : /artifact[.\s_-]+registry[.\s_-]+persisted/i.test(event.action.label) ? labels.storage : readableAction(event.category);
    return { action, subject, source, summary, category, title: `${action} · ${subject}`, routine: isRoutineActivityRead(event) };
}
