import type { CommandCenterAttentionCandidate } from "../read-model/command-center-attention.ts";
export function priorityTitle(candidate: CommandCenterAttentionCandidate) {
    return candidate.subject.title.startsWith("profile:")
        ? `${candidate.subject.title.slice("profile:".length)} profile`
        : candidate.subject.title;
}

export function prioritySourceSubject(candidate: CommandCenterAttentionCandidate) {
    const title = priorityTitle(candidate);
    const reference = candidate.correlationRef;
    if (candidate.subject.kind === "proposal") {
        return { title, reference: `Proposal ${candidate.subject.ref}` };
    }

    if (candidate.subject.kind === "delivery-intake-source" && reference && /^IDEA-\d+$/i.test(reference)) {
        const prefix = `${reference} `;
        const proposalName = title.startsWith(prefix) ? title.slice(prefix.length).trimStart() : title;
        return { title: proposalName, reference: `Proposal ${reference}` };
    }

    return { title, reference: candidate.subject.displayRef ?? null };
}

export function priorityMove(candidate: CommandCenterAttentionCandidate) {
    return candidate.requiredMove.label === "request-correction"
        ? "Review requested correction"
        : candidate.requiredMove.label;
}
export function priorityExplanation(candidate: CommandCenterAttentionCandidate) {
    if (candidate.requiredMove.label === "request-correction" && /source credential/i.test(candidate.reason)) {
        return "Platform reports a failed source-credential operation. Review the original request and its required source version before retrying. The source explanation is available in Source details.";
    }
    return candidate.reason;
}
