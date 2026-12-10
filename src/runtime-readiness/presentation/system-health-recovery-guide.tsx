"use client";

import { useState } from "react";

import { TerasActionButton, TerasContentTray, TerasDialog, TerasDocument, TerasTrayStack } from "@/teras";
import {
  componentDiagnosticsCatalog,
  recoveryChecks,
  startupRecoveryGuidance,
  type ComponentDiagnosticsId,
} from "../model/system-component-diagnostics";

export function RecoveryGuide({ topic }: { topic: ComponentDiagnosticsId | "startup" }) {
  const [open, setOpen] = useState(false);
  const startup = topic === "startup";
  const guide = startup ? startupRecoveryGuidance : recoveryChecks[topic];
  const title = startup ? "Startup recovery guide" : `${componentDiagnosticsCatalog[topic].name} recovery guide`;

  return <>
    <TerasActionButton aria-haspopup="dialog" emphasis="secondary" onClick={() => setOpen(true)}>
      {startup ? "View startup recovery guide" : "View recovery guide"}
    </TerasActionButton>
    <TerasDialog
      closeLabel="Close recovery guide"
      contentOverflow="auto"
      description={guide.readOnlyCheck}
      height="content"
      kicker="System Health"
      onClose={() => setOpen(false)}
      open={open}
      title={title}
      width="standard"
    >
      <TerasTrayStack spacing="loose">
        <TerasContentTray kicker="What to check">
          <TerasDocument ariaLabel="Recovery checks" content={guide.steps.map((step, index) => `${index + 1}. ${step}`).join("\n")} />
        </TerasContentTray>
        <TerasContentTray kicker="When to ask for help" description={guide.escalation} />
      </TerasTrayStack>
    </TerasDialog>
  </>;
}
