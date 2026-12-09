"use client";

import { useState } from "react";
import {
  TerasActionButton, TerasActionRow, TerasContentTray, TerasDialogMetadata,
  TerasFieldStack, TerasList, TerasNoteField, TerasSelectField, TerasSignalItem, TerasTextField,
} from "@/teras";

export type VerificationMode = "manual" | "automated" | "mixed";
export type ManualCheck = { id: string; action: string; expected: string };
export type VerificationCommand = {
  id: string; original?: Record<string, unknown>; name: string; executable: string;
  args: string; fidelity: string; timeout: string;
};

export const emptyManualCheck = (id: string): ManualCheck => ({ id, action: "", expected: "" });
export const emptyVerificationCommand = (id: string): VerificationCommand => ({
  id, name: "", executable: "", args: "", fidelity: "pure-unit", timeout: "120",
});

const modeOptions: { value: VerificationMode; label: string }[] = [
  { value: "manual", label: "By using the application" },
  { value: "automated", label: "Run existing automated tests" },
  { value: "mixed", label: "Both manual checks and automated tests" },
];

const testEnvironments = [
  { value: "pure-unit", label: "Isolated logic" },
  { value: "filesystem", label: "Files" },
  { value: "real-git", label: "Actual Git repository" },
  { value: "sandbox-runtime", label: "Isolated running application" },
  { value: "live-backend", label: "Live backend" },
  { value: "process-crash", label: "Process recovery" },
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

  return <>
    <TerasContentTray kicker="Saved verification plan" description="These are the reviewed instructions currently stored with the repository.">
      <TerasDialogMetadata ariaLabel="Saved verification plan" items={[
        { label: "Method", value: savedMode },
        { label: "Manual checks", value: String(saved.manualCount) },
        { label: "Test commands", value: String(saved.commandCount) },
      ]} />
    </TerasContentTray>
    <TerasSelectField disabled={disabled} label="How will you verify application behavior?" value={mode}
      onValueChange={value => onModeChange(value as VerificationMode)} options={modeOptions} />
    {mode !== "automated" ? <TerasContentTray kicker="Manual checks" description="Describe an action and the result you expect.">
      <TerasFieldStack spacing="normal">
        {manual.length ? <TerasList frame="contained" scrollHeight={manual.length > 2 ? "medium" : undefined}>{manual.map((check, index) => (
          <TerasSignalItem key={check.id} label={`Check ${index + 1}`} title={check.action || "New manual check"}
            detail={check.expected || null} {...(disabled ? { statusLabel: "Reading" } : { actionLabel: "Edit check", ariaLabel: `Edit check ${index + 1}`,
              onSelect: () => setManualSelection(check.id) })} />
        ))}</TerasList> : null}
        {manualEntry ? <TerasContentTray title={`Edit check ${manual.indexOf(manualEntry) + 1}`}>
          <TerasFieldStack spacing="normal">
            <TerasTextField disabled={disabled} label={`Check ${manual.indexOf(manualEntry) + 1}: action`}
              value={manualEntry.action} placeholder="For example: Add a task, then refresh the page"
              onValueChange={action => editManual({ action })} />
            <TerasTextField disabled={disabled} label="Expected result" value={manualEntry.expected}
              placeholder="The task is still in the list" onValueChange={expected => editManual({ expected })} />
          </TerasFieldStack>
        </TerasContentTray> : null}
        <TerasActionRow>
          <TerasActionButton emphasis="secondary" disabled={disabled || manual.length >= 48} onClick={() => {
            const check = emptyManualCheck(`manual-${crypto.randomUUID()}`);
            onManualChange([...manual, check]);
            setManualSelection(check.id);
          }}>Add manual check</TerasActionButton>
          {manualEntry ? <TerasActionButton emphasis="secondary" disabled={disabled}
            onClick={() => onManualChange(manual.filter(check => check.id !== manualEntry.id))}>Remove selected check</TerasActionButton> : null}
        </TerasActionRow>
      </TerasFieldStack>
    </TerasContentTray> : null}
    {mode !== "manual" ? <TerasContentTray kicker="Existing test commands" description="Use a command you already run for this project. For npm test, select npm and enter test as the argument.">
      <TerasFieldStack spacing="normal">
        {commands.length ? <TerasList frame="contained" scrollHeight={commands.length > 2 ? "medium" : undefined}>{commands.map((command, index) => (
          <TerasSignalItem key={command.id} label={`Test ${index + 1}`} title={command.name || "New test command"}
            detail={command.executable || null} {...(disabled ? { statusLabel: "Reading" } : { actionLabel: "Edit command", ariaLabel: `Edit test command ${index + 1}`,
              onSelect: () => setCommandSelection(command.id) })} />
        ))}</TerasList> : null}
        {commandEntry ? <TerasContentTray title={`Edit test command ${commands.indexOf(commandEntry) + 1}`}>
          <TerasFieldStack spacing="normal">
            <TerasTextField disabled={disabled} label={`Test ${commands.indexOf(commandEntry) + 1}: name`}
              value={commandEntry.name} onValueChange={name => editCommand({ name })} />
            <TerasSelectField disabled={disabled} label="Program" value={commandEntry.executable}
              onValueChange={executable => editCommand({ executable })}
              options={[{ value: "", label: "Select a program" }, ...["git", "node", "npm", "python3"].map(value => ({ value, label: value }))]} />
            <TerasNoteField disabled={disabled} label="Arguments (one per line)" value={commandEntry.args}
              placeholder="For npm test, enter: test" onValueChange={args => editCommand({ args })} />
            <TerasSelectField disabled={disabled} label="Test environment" value={commandEntry.fidelity}
              onValueChange={fidelity => editCommand({ fidelity })} options={testEnvironments} />
          </TerasFieldStack>
        </TerasContentTray> : null}
        <TerasActionRow>
          <TerasActionButton emphasis="secondary" disabled={disabled || commands.length >= 16} onClick={() => {
            const command = emptyVerificationCommand(`application-${crypto.randomUUID()}`);
            onCommandsChange([...commands, command]);
            setCommandSelection(command.id);
          }}>Add test command</TerasActionButton>
          {commandEntry ? <TerasActionButton emphasis="secondary" disabled={disabled}
            onClick={() => onCommandsChange(commands.filter(command => command.id !== commandEntry.id))}>Remove selected command</TerasActionButton> : null}
        </TerasActionRow>
      </TerasFieldStack>
    </TerasContentTray> : null}
  </>;
}
