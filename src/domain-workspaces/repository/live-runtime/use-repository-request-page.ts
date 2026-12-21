"use client";

import {RegisterWindowPositionError} from "../../../console-integration/registers/read-register-window.ts";
import type { ProposalRepositoryGateRequest } from "../../operation-contracts/proposal-repository-live.ts";
import { readRepositoryPageResponse, useRepositoryPage } from "./use-repository-page.ts";

type RepositoryRequestSelection = { query: string; status: string };

const requestIdentity = (row: ProposalRepositoryGateRequest) => row.proposalId;

async function readRequests(query: URLSearchParams, selectionKey: string, signal: AbortSignal) {
  const body = await readRepositoryPageResponse("/api/repositories/requests/register", query, signal).catch(error=>{
    if(error?.status===409)throw new RegisterWindowPositionError("Repository requests changed. Refresh from the first page.");
    throw error;
  });
  if (body?.mode !== "live" || body.status !== "current" || !Array.isArray(body.records) ||
      body.records.length > 25 || !body.page || JSON.stringify(body.page.selection) !== selectionKey ||
      body.page.next_cursor !== null && (typeof body.page.next_cursor !== "string" || body.page.next_cursor.length > 8192) ||
      body.records.some((row: ProposalRepositoryGateRequest) => !row.proposalId || !row.recordVersion || row.sourceCurrent !== true) ||
      new Set(body.records.map(requestIdentity)).size !== body.records.length) {
    throw new Error("The request source returned a different or invalid page.");
  }
  return { rows: body.records as ProposalRepositoryGateRequest[], nextCursor: body.page.next_cursor as string | null };
}

export function useRepositoryRequestPage(selection: RepositoryRequestSelection, enabled: boolean) {
  const page = useRepositoryPage({ selection, enabled, label: "Repository requests", readPage: readRequests, identity: requestIdentity });
  return { ...page, records: page.retained ? page.records.map(row => ({ ...row, sourceCurrent: false })) : page.records };
}
