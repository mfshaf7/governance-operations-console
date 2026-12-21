import { canonicalStringify } from "./repository-canonical-json.ts";

export type VerificationMode = "manual" | "automated" | "mixed";
export type ManualCheck = { id: string; action: string; expected: string };
export type VerificationCommand = {
  id: string; original?: Record<string, unknown>; name: string; executable: string;
  args: string[]; fidelity: string; timeout: string;
};
type Profile = Record<string, unknown>;
type Instructions = { mode?: string; manual_checks?: { id: string; action: string; expected_result: string }[] };
type Step = { id: string; name?: string; action?: string; expected_result?: string; args?: string[]; executable?: string; fidelity?: string };
const appTest = (command: Profile) => command.kind === "tests" && command.scope !== "source-controls";
export const manualLimit = 2048;
export const maximumManualChecks = 48;
export const emptyManualCheck = (id: string): ManualCheck => ({ id, action: "", expected: "" });
export const emptyVerificationCommand = (id: string): VerificationCommand => ({
  id, name: "", executable: "", args: [""], fidelity: "pure-unit", timeout: "120",
});

export function verificationProfile(profile: Profile, mode: VerificationMode, manual: ManualCheck[], checks: VerificationCommand[]) {
  const selected = mode === "manual" ? [] : checks;
  const tests = new Map(selected.map(check => [check.id, {
    ...check.original, id: check.id, kind: "tests", name: check.name, executable: check.executable,
    args: check.args, fidelity: check.fidelity, conformance_binding: check.original?.conformance_binding ?? "none",
    timeout_seconds: Number(check.timeout), scope: "application",
  }]));
  // Preserve command order, even when the repository interleaves validations and tests.
  const commands: Profile[] = [];
  for (const original of profile.commands as Profile[]) {
    if (!appTest(original)) {
      commands.push(!profile.application_verification && original.kind === "validations" ? { ...original, scope: "source-controls" } : original);
      continue;
    }
    const id = String(original.id), updated = tests.get(id);
    if (updated) commands.push(updated);
    tests.delete(id);
  }
  return { ...profile, commands: [...commands, ...tests.values()],
    application_verification: { mode, manual_checks: mode === "automated" ? [] :
      manual.map(check => ({id: check.id, action: check.action, expected_result: check.expected})) } };
}

export function verificationIssue(profile: ReturnType<typeof verificationProfile>, intent: Record<string,unknown>) {
  const { mode, manual_checks: manual } = profile.application_verification;
  if (mode !== "automated" && !manual.length) return "Add a manual check.";
  for (const [i, item] of manual.entries()) {
    if (![item.action,item.expected_result].every(value => value.trim() && Array.from(value).length <= manualLimit)) {
      return "Complete the action and expected result for check " + (i + 1) + ".";
    }
  }
  const tests = profile.commands.filter(appTest);
  if (mode !== "manual" && !tests.length) return "Add a test command.";
  for (const [i, test] of tests.entries()) {
    if (!String(test.name).trim() || !test.executable || !Array.isArray(test.args) ||
        !test.args.length || test.args.some(arg => !arg)) return "Complete the name, program and arguments for test " + (i + 1) + ".";
  }
  const encoder = new TextEncoder();
  return encoder.encode(JSON.stringify(intent)).length > 60_000 ||
    encoder.encode(JSON.stringify(profile, null, 2)).length + 1 > 65_536
    ? "The combined checks exceed the plan size limit. Shorten them before reviewing." : null;
}

export function verificationChanges(before: Profile, after: Profile) {
  const changes: {kind: string; title: string; detail: string; id: string}[] = [];
  function compare(first: Step[], second: Step[], type: string) {
    const saved = new Map(first.map(step => [step.id, step]));
    const draft = new Map(second.map(step => [step.id, step]));
    for (const id of new Set([...saved.keys(), ...draft.keys()])) {
      const a = saved.get(id), b = draft.get(id);
      if (a && b && canonicalStringify(a) === canonicalStringify(b)) continue;
      const label = (step: Step) => step.action ?? step.name ?? "";
      const details: string[] = [];
      if (a && b) {
        if (label(a) !== label(b)) details.push("Previously “" + label(a) + "”");
        if (a.expected_result !== b.expected_result) details.push("Expected result changed from “" + a.expected_result + "” to “" + b.expected_result + "”");
        if (a.executable !== b.executable) details.push("Program changed from " + a.executable + " to " + b.executable);
        if (JSON.stringify(a.args) !== JSON.stringify(b.args)) details.push("Command arguments changed");
        if (a.fidelity !== b.fidelity) details.push("Test environment changed");
        if (!details.length) details.push("Test settings changed");
      } else if (a) details.push("This check will no longer be part of the plan");
      else if (b) details.push(b.expected_result ?? "Runs with " + b.executable);
      changes.push({id:type+id,kind:!a ? "Added" : !b ? "Removed" : "Changed",
        title:type+" · "+label((b ?? a)!),
        detail:details.join(" · "),
      });
    }
  }
  compare((before.application_verification as Instructions)?.manual_checks ?? [],
    (after.application_verification as Instructions).manual_checks ?? [], "Manual check");
  compare((before.commands as Profile[]).filter(appTest) as Step[], (after.commands as Profile[]).filter(appTest) as Step[], "Automated test");
  return changes;
}
