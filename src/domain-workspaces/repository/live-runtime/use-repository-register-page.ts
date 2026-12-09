"use client";

import type { RepositoryWorkspaceRecord } from "../domain/repository-types.ts";
import type { RepositoryRegisterSelection } from "../read-model/repository-register-selection.ts";
import { readRepositoryPageResponse, useRepositoryPage } from "./use-repository-page.ts";

const repositoryIdentity = (row: RepositoryWorkspaceRecord) => row.id;

async function readRepositories(query: URLSearchParams, selectionKey: string, signal: AbortSignal) {
  const body = await readRepositoryPageResponse("/api/repositories/register", query, signal);
  if (body?.mode !== "live" || body.status !== "current" || !Array.isArray(body.records) ||
      body.records.length > 25 || !body.page || JSON.stringify(body.page.selection) !== selectionKey ||
      body.page.next_cursor !== null && (typeof body.page.next_cursor !== "string" || body.page.next_cursor.length > 1400) ||
      body.records.some((row: RepositoryWorkspaceRecord) => !row.id || !row.providerIdentity) ||
      new Set(body.records.map(repositoryIdentity)).size !== body.records.length) {
    throw new Error("The repository source returned a different or invalid page.");
  }
  return { rows: body.records as RepositoryWorkspaceRecord[], nextCursor: body.page.next_cursor as string | null };
}

export function useRepositoryRegisterPage(selection: RepositoryRegisterSelection, enabled: boolean) {
  return useRepositoryPage({ selection, enabled, label: "Repository", readPage: readRepositories, identity: repositoryIdentity });
}
