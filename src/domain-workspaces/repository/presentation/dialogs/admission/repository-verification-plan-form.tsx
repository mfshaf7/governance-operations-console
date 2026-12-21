"use client";

import { useState, type ReactNode } from "react";
import {
  TerasActionButton, TerasActionRow, TerasContentTray, TerasDialogMetadata,
  TerasFieldStack, TerasFieldGrid, TerasTextListField, TerasList, TerasNoteField, TerasSelectField, TerasSignalItem, TerasTextField,
} from "@/teras";

import { limitTextEdit, textLimitHint } from "../../../../../teras/text-limits.ts";
import { manualLimit, maximumManualChecks, emptyManualCheck, emptyVerificationCommand,
  verificationChanges, type VerificationMode, type VerificationCommand, type ManualCheck } from "../../../domain/verification-plan.ts";

const modeOptions: { value: VerificationMode; label: string }[] = [
  { value: "manual", label: "Manual checks" },
  { value: "automated", label: "Existing automated tests" },
  { value: "mixed", label: "Both manual checks and automated tests" },
];

const testEnvironments = [
  { value: "pure-unit", label: "Code only" },
  { value: "filesystem", label: "Reads or writes files" },
  { value: "real-git", label: "Uses a Git repository" },
  { value: "sandbox-runtime", label: "Runs an isolated copy of the app" },
  { value: "live-backend", label: "Connects to a live service" },
  { value: "process-crash", label: "Checks recovery after a crash" },
];

export function RepositoryVerificationPlanForm({
  disabled, mode, manual, commands, saved, onModeChange, onManualChange, onCommandsChange,
}: {
  disabled: boolean;
  mode: VerificationMode;
  manual: ManualCheck[];
  commands: VerificationCommand[];
  saved: { mode: unknown; manualCount: number; commandCount: number };
  onModeChange: (value: VerificationMode) => void;
  onManualChange: (value: ManualCheck[]) => void;
  onCommandsChange: (value: VerificationCommand[]) => void;
}) {
  const [manualSelection, setManualSelection] = useState<string | null>(null);
  const [commandSelection, setCommandSelection] = useState<string | null>(null);
  const manualEntry = manual.find(check => check.id === manualSelection) ?? manual[0];
  const commandEntry = commands.find(command => command.id === commandSelection) ?? commands[0];
  const savedMode = modeOptions.find(option => option.value === saved.mode)?.label ??
    (saved.commandCount ? "Existing test commands" : "No plan saved");

  function editManual(patch: Partial<ManualCheck>) {
    onManualChange(manual.map(check => check.id === manualEntry?.id ? { ...check, ...patch } : check));
  }
  function editCommand(patch: Partial<VerificationCommand>) {
    onCommandsChange(commands.map(command => command.id === commandEntry?.id ? { ...command, ...patch } : command));
  }

  const removed = mode === "manual" ? saved.commandCount : mode === "automated" ? saved.manualCount : 0;
  return <>
    <TerasFieldGrid align="stretch" spacing="normal">
      <TerasContentTray kicker="Saved verification plan" description="Currently in the repository.">
        <TerasDialogMetadata ariaLabel="Saved verification plan" items={[
          { label: "Method", value: savedMode },
          { label: "Checks", value: saved.manualCount + " manual · " + saved.commandCount + " automated" },
        ]} />
      </TerasContentTray>
      <TerasContentTray kicker="Verification method" description="Use manual checks if the project has no automated tests yet.">
        <TerasSelectField disabled={disabled} label="How should this project be checked?" value={mode}
          onValueChange={value => onModeChange(value as VerificationMode)} options={modeOptions} />
      </TerasContentTray>
    </TerasFieldGrid>
    {removed ? <TerasList frame="contained"><TerasSignalItem tone="warn" label="Removal on merge"
      title={"This change removes " + removed + " saved " + (mode === "manual" ? "automated test" : "manual check") + (removed === 1 ? "" : "s")}
      detail="Choose both methods to include both lists. Switching back restores your draft." /></TerasList> : null}
    <Sections split={mode === "mixed"}>
    {mode !== "automated" ? <TerasContentTray kicker="Manual checks" description="Describe an action and the result you expect.">
      <TerasFieldStack spacing="normal">
        {manual.length ? <TerasList frame="contained" scrollHeight={manual.length > 2 ? "medium" : undefined}>{manual.map((check, index) => (
          <TerasSignalItem key={check.id} label={`Check ${index + 1}`} title={check.action.slice(0,100) + (check.action.length > 100 ? "…" : "") || "New manual check"}
            detail={check.expected.slice(0,96) + (check.expected.length > 96 ? "…" : "") || null} {...(disabled ? { statusLabel: "Reading" } : { actionLabel: "Edit check", ariaLabel: `Edit check ${index + 1}`,
              onSelect: () => setManualSelection(check.id) })} />
        ))}</TerasList> : null}
        {manualEntry ? <TerasContentTray title={`Edit check ${manual.indexOf(manualEntry) + 1}`}>
          <TerasFieldStack spacing="normal">
            <TerasNoteField minimumHeight="short" disabled={disabled} label={`Check ${manual.indexOf(manualEntry) + 1}: action`}
              value={manualEntry.action} placeholder="For example: Add a task, then refresh the page"
              helper={textLimitHint(manualEntry.action, manualLimit)} onValueChange={action => editManual({ action: limitTextEdit(manualEntry.action,action,manualLimit) })} />
            <TerasNoteField minimumHeight="short" disabled={disabled} label="Expected result" value={manualEntry.expected}
              placeholder="The task is still in the list" helper={textLimitHint(manualEntry.expected, manualLimit)} onValueChange={expected => editManual({ expected: limitTextEdit(manualEntry.expected,expected,manualLimit) })} />
          </TerasFieldStack>
        </TerasContentTray> : null}
        <TerasActionRow>
          <TerasActionButton emphasis="secondary" disabled={disabled || manual.length >= maximumManualChecks} onClick={() => {
            const check = emptyManualCheck(`manual-${crypto.randomUUID()}`);
            onManualChange([...manual, check]);
            setManualSelection(check.id);
          }}>Add manual check</TerasActionButton>
          {manualEntry ? <TerasActionButton emphasis="secondary" disabled={disabled}
            onClick={() => onManualChange(manual.filter(check => check.id !== manualEntry.id))}>Remove selected check</TerasActionButton> : null}
        </TerasActionRow>
      </TerasFieldStack>
    </TerasContentTray> : null}
    {mode !== "manual" ? <TerasContentTray kicker="Existing test commands" description="Use tests that already work in your project. For npm test, choose npm and enter test as the first argument.">
      <TerasFieldStack spacing="normal">
        {commands.length ? <TerasList frame="contained" scrollHeight={commands.length > 2 ? "medium" : undefined}>{commands.map((command, index) => (
          <TerasSignalItem key={command.id} label={`Test ${index + 1}`} title={command.name || "New test command"}
            detail={command.executable || null} {...(disabled ? { statusLabel: "Reading" } : { actionLabel: "Edit command", ariaLabel: `Edit test command ${index + 1}`,
              onSelect: () => setCommandSelection(command.id) })} />
        ))}</TerasList> : null}
        {commandEntry ? <TerasContentTray title={`Edit test command ${commands.indexOf(commandEntry) + 1}`}>
          <TerasFieldStack spacing="normal">
            <TerasFieldGrid spacing="normal">
            <TerasTextField disabled={disabled} label={`Test ${commands.indexOf(commandEntry) + 1}: name`}
              value={commandEntry.name} onValueChange={name => editCommand({ name })} />
            <TerasSelectField disabled={disabled} label="Program" value={commandEntry.executable}
              onValueChange={executable => editCommand({ executable })}
              options={[{ value: "", label: "Select a program" }, ...["git", "node", "npm", "python3"].map(value => ({ value, label: value }))]} />
            </TerasFieldGrid>
            <TerasSelectField disabled={disabled} label="What does this test use?" value={commandEntry.fidelity}
              onValueChange={fidelity => editCommand({ fidelity })} options={testEnvironments} />
            <TerasTextListField disabled={disabled} label="Command arguments" multiline
              description="Enter each argument separately. A line break stays inside its argument."
              items={commandEntry.args} minItems={1} maxItems={Number.MAX_SAFE_INTEGER}
              itemLabel={index => "Argument " + (index + 1)} visibleItems={2}
              addLabel="Add argument" placeholder="For example, test" onItemsChange={args => editCommand({args})} />
          </TerasFieldStack>
        </TerasContentTray> : null}
        <TerasActionRow>
          <TerasActionButton emphasis="secondary" disabled={disabled} onClick={() => {
            const command = emptyVerificationCommand(`application-${crypto.randomUUID()}`);
            onCommandsChange([...commands, command]);
            setCommandSelection(command.id);
          }}>Add test command</TerasActionButton>
          {commandEntry ? <TerasActionButton emphasis="secondary" disabled={disabled}
            onClick={() => onCommandsChange(commands.filter(command => command.id !== commandEntry.id))}>Remove selected command</TerasActionButton> : null}
        </TerasActionRow>
      </TerasFieldStack>
    </TerasContentTray> : null}
    </Sections>
  </>;
}

function Sections({split, children}: {split: boolean; children: ReactNode}) {
  return split ? <TerasFieldGrid align="stretch" spacing="normal">{children}</TerasFieldGrid> : <>{children}</>;
}

export function VerificationReview({before,after,changed}: {before:Record<string,unknown>; after:Record<string,unknown>; changed:boolean}) {
  const changes = verificationChanges(before,after);
  const removed = changes.filter(change => change.kind === "Removed").length;
  return <TerasContentTray kicker="Review" title={changed ? "Verification plan changes" : "No changes needed"}
    description={changed ? (removed ? "Merging removes " + removed + " saved " + (removed === 1 ? "check." : "checks.") : "The saved plan stays in use until the change is merged.")
      : "The saved plan already matches your choices."}>
    {changes.length ? <TerasList frame="contained" scrollHeight={changes.length > 3 ? "medium" : undefined}>
      {changes.map(change => <TerasSignalItem key={change.id} label={change.kind} title={change.title}
        detail={change.detail} tone={change.kind==="Removed"?"warn":"muted"} textOverflow="wrap" />)}
    </TerasList> : null}
  </TerasContentTray>;
}
