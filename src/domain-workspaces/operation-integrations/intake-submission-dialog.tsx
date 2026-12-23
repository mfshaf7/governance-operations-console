import { TerasActionButton, TerasDialog, TerasPanel, TerasPanelHeader, type TerasTone } from "@/teras";
import { requestMessage, requestStatusLabels, type IntakeRequest } from "../operation-contracts/delivery-request.ts";

const tones: Record<IntakeRequest["status"], TerasTone> = {
  pending: "info",
  applying: "warn",
  accepted: "ok",
  declined: "muted",
  withdrawn: "muted",
};

// Acknowledging receipt and accepting work are separate decisions. Use the
// verified response to this submission, even while the source refreshes.
export function IntakeSubmissionDialog({ request, onClose }: {
  request: IntakeRequest;
  onClose: () => void;
}) {
  const proposal = request.kind === "proposal";
  const pending = request.status === "pending";
  const tone = tones[request.status];
  return (
    <TerasDialog
      open
      width="standard"
      height="content"
      contentOverflow="auto"
      kicker={proposal ? "Proposal handoff" : "Prototype handoff"}
      title={pending ? "Sent to Delivery Intake" : "Delivery request status"}
      onClose={onClose}
      actions={<TerasActionButton onClick={onClose}>Back to handoff</TerasActionButton>}
    >
      <TerasPanel aria-label="Delivery request" fit="content" frame="padded" treatment="rail" tone={tone}>
        <TerasPanelHeader
          kicker={proposal ? "Proposal #" + request.source_id.replace(/^idea-/, "") : "Prototype Studio"}
          title={request.title}
          statusLabel={requestStatusLabels[request.status]}
          statusTone={tone}
          description={pending
            ? "Track this request in Delivery → Intake. Work Design starts only after acceptance."
            : requestMessage(request)}
        />
      </TerasPanel>
    </TerasDialog>
  );
}
