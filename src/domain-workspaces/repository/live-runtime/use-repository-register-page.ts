"use client";

import { useMemo } from "react";
import { repositoryRegisterStatuses } from "../read-model/repository-register-selection.ts";
import { isRegisterSummaryCounts } from "../../../console-integration/registers/register-summary-counts.ts";
import { useRegisterSummary } from "../../../console-integration/registers/use-register-summary.ts";
import type { RepositoryWorkspaceRecord } from "../domain/repository-types.ts";
import type { RepositoryRegisterSelection } from "../read-model/repository-register-selection.ts";
import { readRepositoryPageResponse, useRepositoryPage } from "./use-repository-page.ts";

const repositoryIdentity = (row: RepositoryWorkspaceRecord) => row.id;

async function readRepositories(query: URLSearchParams, selectionKey: string, signal: AbortSignal) {
  const body = await readRepositoryPageResponse("/api/repositories/register", query, signal);
  if (body?.mode !== "live" || body.status !== "current" || !Array.isArray(body.records) ||
      body.records.length > 25 || !body.page || JSON.stringify(body.page.selection) !== selectionKey ||
      body.page.next_cursor !== null && (typeof body.page.next_cursor !== "string" || body.page.next_cursor.length > 1400) ||
      body.records.some((row: RepositoryWorkspaceRecord) => !row.id || !row.providerIdentity || !repositoryRegisterStatuses.includes(row.admissionState) ||
        body.page.selection.status !== "all" && row.admissionState !== body.page.selection.status ||
        body.page.selection.account !== "all" && row.providerIdentity.owner.toLowerCase() !== body.page.selection.account) ||
      new Set(body.records.map(repositoryIdentity)).size !== body.records.length) {
    throw new Error("The repository source returned a different or invalid page.");
  }
  const counts = body.page.counts;
  if (counts !== undefined && !isRegisterSummaryCounts(counts,repositoryRegisterStatuses)) throw new Error("Repository totals could not be verified.");
  const countCursor: unknown = body.page.count_cursor ?? null;
  if (countCursor !== null && (typeof countCursor !== "string" || !/^[A-Za-z0-9_-]{1,1400}$/.test(countCursor))) throw new Error("Repository totals have an invalid continuation.");
  return { counts, countCursor, rows: body.records as RepositoryWorkspaceRecord[], nextCursor: body.page.next_cursor as string | null };
}

export function useRepositoryRegisterPage(selection: RepositoryRegisterSelection, enabled: boolean) {
  const page = useRepositoryPage({ selection, enabled, label: "Repository", readPage: readRepositories, identity: repositoryIdentity });
  const opening = page.opening;
  const partial = useMemo(() => opening?.countCursor
    ? {kind:"filtered" as const, counts:opening.counts, next_cursor:opening.countCursor}
    : undefined, [opening]);
  const unavailable = page.accessDenied || page.invalidPosition || Boolean(page.error && !page.retained);
  const independent = useRegisterSummary(enabled && !unavailable &&
    (!page.loading || page.records.length > 0) && (!opening || partial)
    ? `/api/repositories/register?${new URLSearchParams({view:"summary", q:selection.query, account:selection.account})}`
    : null, repositoryRegisterStatuses, 0, page.deny, 0, partial);
  const counts = unavailable ? null : opening && !partial ? opening.counts : independent;
  const complete = selection.status === "all" && !page.nextCursor && !page.offset;
  const matches = counts && repositoryRegisterStatuses.every(status => {
    const visible = page.records.filter(record => record.admissionState === status).length;
    return complete ? counts[status] === visible : counts[status] >= visible;
  });
  const total = counts ? (selection.status==="all" ? Object.values(counts).reduce((a,b)=>a+b,0) : counts[selection.status]) : 0;
  const expected = page.offset + page.records.length;
  const conflict = Boolean(counts && (!matches || !Number.isSafeInteger(total) || (page.nextCursor ? total < expected : total !== expected)));
  // The source cursor can lead to uninspected records with no further matches.
  const confirmedEnd = counts && !conflict && total === expected;
  return {...page, nextCursor: confirmedEnd ? null : page.nextCursor, counts: conflict ? null : counts, conflict};
}
