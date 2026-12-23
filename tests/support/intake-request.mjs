export function sampleIntakeRequest(patch = {}) {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    kind: "proposal",
    source_id: "idea-851",
    source_version: "version-19",
    title: "Review the pilot",
    summary: "Check the pilot before offering it more widely.",
    owner: null,
    sender: "operator:sample",
    sent_at: "2026-06-21T10:00:00Z",
    status: "pending",
    reviewer: null,
    decided_at: null,
    reason: null,
    target_ref: null,
    receipt_ref: null,
    can_withdraw: true,
    can_resume: false,
    ...patch,
  };
}
