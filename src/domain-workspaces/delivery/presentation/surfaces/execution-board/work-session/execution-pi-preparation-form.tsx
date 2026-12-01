"use client";

import { TerasFieldStack, TerasNoteField, TerasSelectField, TerasTextField } from "@/teras";
import { useRepositoryCatalogChoices } from "../../../../../../workspace-registry/live-runtime/use-repository-catalog-choices.ts";
import { piPreparationFields, type PiPreparation, type PiPreparationDraft, type PiPreparationField } from "../../../../live-runtime/delivery-item-completion-contract.ts";

export function ExecutionPiPreparationForm({ preparation, draft, disabled, onChange }: {
  preparation: PiPreparation;
  draft: PiPreparationDraft;
  disabled: boolean;
  onChange: (field: PiPreparationField, value: string) => void;
}) {
  const repositories = useRepositoryCatalogChoices(true, preparation.owner_repo);
  const repoOptions = new Map((repositories.result?.options ?? []).map(option => [option.valueKey, option.label]));
  if (draft.owner_repo && !repoOptions.has(draft.owner_repo)) repoOptions.set(draft.owner_repo, draft.owner_repo);
  const people = new Map(preparation.people.map(person => [person.login, person.label]));
  return <TerasFieldStack spacing="normal">
    <TerasTextField label="Find a registered repository" value={repositories.query} onValueChange={repositories.onQueryChange} disabled={disabled} />
    <TerasSelectField label="Repository" value={draft.owner_repo} disabled={disabled || repositories.loading}
      helper={repositories.error ?? (repositories.loading ? "Reading registered repositories…" : undefined)}
      onValueChange={value => onChange("owner_repo", value)}
      options={[{ value: "", label: "Choose a repository" }, ...Array.from(repoOptions, ([value, label]) => ({ value, label }))]} />
    <TerasTextField label="Delivery team" required value={draft.delivery_team} disabled={disabled} maxLength={120}
      onValueChange={value => onChange("delivery_team", value)} />
    {(["assignee_login", "responsible_login"] as const).map(field => <TerasSelectField key={field}
      label={piPreparationFields[field]} value={draft[field]} disabled={disabled}
      onValueChange={value => onChange(field, value)}
      options={[
        { value: "", label: "Choose a person" },
        ...(draft[field] && !people.has(draft[field]) ? [{ value: draft[field], label: draft[field] }] : []),
        ...Array.from(people, ([value, label]) => ({ value, label })),
      ]} />)}
    {(["outcome", "why_this_pi", "success_signal", "acceptance_criteria", "definition_of_ready", "definition_of_done"] as const).map(field =>
      <TerasNoteField key={field} label={piPreparationFields[field]} required minimumHeight="short"
        value={draft[field]} disabled={disabled} maxLength={4000} onValueChange={value => onChange(field, value)} />)}
  </TerasFieldStack>;
}
