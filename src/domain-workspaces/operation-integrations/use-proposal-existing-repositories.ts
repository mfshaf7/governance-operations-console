"use client";
import {useEffect} from "react";
import {useConsoleRuntimeCapabilities} from "../../console-integration/configuration/use-console-runtime-capabilities.ts";
import {useRepositoryCatalogChoices} from "../../workspace-registry/live-runtime/use-repository-catalog-choices.ts";
import {repositoryCurrentCatalogOption} from "../../workspace-registry/repository-catalog-choices.ts";
import {useRepositoryRegistrationStatus} from "../../workspace-registry/live-runtime/use-repository-registration-status.ts";
import {repositoryOwnerRepoCatalogOptions} from "./repository-owner-repo-catalog-projection.ts";

export function useProposalExistingRepositories(selectedRef: string) {
  const runtime = useConsoleRuntimeCapabilities(), mode = runtime.projection?.mode;
  const search = useRepositoryCatalogChoices(mode === "live");
  const name = /^repo:\/\/([a-z0-9][a-z0-9._-]{0,127})$/.exec(selectedRef)?.[1] ?? "";
  const checked = mode === "live" && Boolean(name);
  const exact = useRepositoryCatalogChoices(checked, name);
  const registration = useRepositoryRegistrationStatus(checked ? [name] : [], checked);
  const refreshSearch = search.refresh;
  const refreshSelected = exact.refresh;
  useEffect(() => {
    if (mode !== "live") return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      refreshSearch(true);
      if (checked) refreshSelected(true);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [checked, mode, refreshSearch, refreshSelected]);
  const snapshot = search.result?.snapshot;
  const preview = mode === "disconnected-preview";
  const previewOptions = preview ? repositoryOwnerRepoCatalogOptions() : [];
  const source = exact.query === name && exact.result
    ? repositoryCurrentCatalogOption(exact.result.snapshot, name, registration.value)
    : null;
  const selected = preview ? previewOptions.find(repo => `repo://${repo.valueKey}` === selectedRef) ?? null : source;
  const options = (preview ? previewOptions : search.result?.options ?? []).map(repo => (
    { label: repo.label, owner: `repo:${repo.valueKey}`, value: `repo://${repo.valueKey}` }
  ));
  if (name && !options.some(option => option.value === selectedRef)) {
    options.push({ label: selected?.label ?? name, owner: `repo:${name}`, value: selectedRef });
  }
  const selectedLoading = checked && (exact.query !== name || exact.loading ||
    (!registration.value && !registration.error && !exact.error));
  const selectedError = checked ? exact.error ?? registration.error ??
    (!selectedLoading && !selected ? "The selected repository could not be verified as active. Check its registration or choose another repository." : null) : null;
  return {
    loading: runtime.status === "loading" || search.loading,
    ready: preview || mode === "live" && Boolean(snapshot) && !search.error && !search.loading,
    options,
    selectedReady: Boolean(selected),
    selectedLoading,
    selectedError,
    refresh: async () => { search.refresh(); if (checked) { exact.refresh(); registration.retry(); } },
    search: {
      query: search.query,
      maxLength: search.maxLength,
      onQueryChange: search.onQueryChange,
      more: search.result?.more ?? false,
      empty: Boolean(search.result && !search.result.more && !search.result.options.length),
      error: search.error,
    },
  };
}
