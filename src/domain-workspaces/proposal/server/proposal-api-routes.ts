import { NextRequest, NextResponse } from "next/server";
import { isRegisterSummaryCounts } from "../../../console-integration/registers/register-summary-counts.ts";
import { ownerQueryFetch } from "../../../console-integration/server/owner-query-fetch.ts";
import { priorityIndex } from "./proposal-priority-index.ts";
import { actionDigest } from "../live-runtime/proposal-action-pages.ts";
import { proposalOverviewWindow } from "../live-runtime/proposal-overview-window.ts";
import { proposalSearchLimit } from "../work-model/proposal-text-limits.ts";
import { proposalRegisterStatuses } from "../domain/proposal-types.ts";

import type {
  ProposalLiveCaptureRequest,
  ProposalLiveCommandRequest,
  ProposalLiveHandoffApplicationRequest,
  ProposalLiveTargetApplicationRequest,
  ProposalLiveRecord,
} from "../live-runtime/proposal-live-types.ts";
import {
  applyProposalCommand,
  applyProposalDeliveryHandoff,
  captureProposal,
  checkProposalRepositoryReadiness,
  commandProposalTargetApplication,
  readProposalTargetApplication,
  listProposalRegister,
  readProposalOverview,
  proposalPriorityScope,
  ProposalUnchanged,
  readProposalLiveRecord,
  readProposalHistoryPage,
  lookupCapturedProposal,
  proposalOosConfigured,
  ProposalOosError,
  startProposalTargetApplication,
  resolveProposalRepositoryGate,
} from "./proposal-oos-client.ts";

const noStoreHeaders = { "Cache-Control": "no-store" };

export async function resolveProposalRepositoryGateRoute(request: NextRequest, proposalId: string, check = false) {
  try {
    const value: unknown = await request.json().catch(() => null);
    if (!isRecord(value) || value.proposalId !== proposalId || !/^idea-[1-9][0-9]*$/.test(proposalId) ||
        Object.keys(value).some((key) => !["proposalId", "recordRef", "recordVersion", "custodyRequestId", "custodyReceiptRef", "notes"].includes(key)) ||
        value.recordRef !== `openproject://work_packages/${proposalId.slice(5)}` ||
        typeof value.recordVersion !== "string" || !/^version-[0-9]+$/.test(value.recordVersion) ||
        typeof value.custodyRequestId !== "string" || !/^repository-custody-request:[A-Za-z0-9._:-]+$/.test(value.custodyRequestId) ||
        !isRecord(value.custodyReceiptRef) || typeof value.custodyReceiptRef.uri !== "string" ||
        typeof value.custodyReceiptRef.digest !== "string" || !/^sha256:[a-f0-9]{64}$/.test(value.custodyReceiptRef.digest) ||
        (check ? Object.hasOwn(value, "notes") : typeof value.notes !== "string" || !value.notes.trim() || value.notes.length > 1000)) {
      throw new ProposalOosError("Review the exact Proposal source and successful repository result.", "proposal_repository_resolution_intent_invalid", 400);
    }
    const selection = { proposalId, recordRef: String(value.recordRef), recordVersion: value.recordVersion,
      custodyRequestId: value.custodyRequestId, custodyReceiptRef: { uri: value.custodyReceiptRef.uri, digest: value.custodyReceiptRef.digest } };
    if (check) return NextResponse.json(await checkProposalRepositoryReadiness(selection), { headers: noStoreHeaders });
    const result = await resolveProposalRepositoryGate({ ...selection, notes: String(value.notes) });
    return NextResponse.json(result, { headers: noStoreHeaders, status: result.replayed ? 200 : 201 });
  } catch (error) { return proposalErrorResponse(error); }
}

export async function listProposalsRoute(request?: NextRequest) {
  if (!proposalOosConfigured()) {
    return NextResponse.json(
      {
        error: null,
        mode: "disconnected-preview",
        observedAt: new Date().toISOString(),
        records: [],
        status: "current",
      },
      { headers: noStoreHeaders },
    );
  }

  try {
    const query = request?.nextUrl.searchParams ?? new URLSearchParams();
    if (["workspace","moves","handoffs","attachments"].includes(query.get("view")??"")) {
      const result=await readProposalOverview(query,ownerQueryFetch(request?.signal).fetchImpl);
      return NextResponse.json(result,{headers:noStoreHeaders});
    }
    if (request && query.get("view") === "priorities") return await readPriorities(request);
    const first = query.get("first");
    const includeCounts = request?.headers?.get("X-Proposal-Counts") === "include";
    const digest = query.get("view") === "digest";
    const search = query.get("view") === "search";
    const overview = query.get("view") === "overview" || digest;
    const summary = query.get("view") === "summary";
    if ([...query.keys()].some(key => !["query", "status", "ingress", "cursor", "view", "first"].includes(key) || query.getAll(key).length !== 1) ||
        first !== null && (query.size !== 1 || !["25","50","100"].includes(first)) || includeCounts && !first ||
        (query.get("query")?.length ?? 0) > proposalSearchLimit || query.has("view") && !overview && !summary && !search ||
        overview && ["query", "status", "ingress"].some(key => query.has(key)) || summary && query.has("status")) {
      throw new ProposalOosError("Review the proposal search and filters.", "proposal_query_invalid", 400);
    }
    const conditional = request?.headers?.get("X-Proposal-Version");
    const probe = conditional && /^(check|sha256:[a-f0-9]{64})$/.test(conditional) ? conditional : null;
    const owner = ownerQueryFetch(request?.signal);
    const headers: Record<string, string> = { ...noStoreHeaders };
    const transport: typeof fetch = async (input, init) => {
      const countsOnly = search && query.has("cursor") && request?.headers.get("X-Proposal-Counts") === "only";
      if (!probe && !countsOnly && !includeCounts) return owner.fetchImpl(input, init);
      const outgoing = new Headers(init?.headers);
      if (probe) outgoing.set("X-Proposal-Version", probe);
      if (countsOnly) outgoing.set("X-Proposal-Counts", "only");
      if (includeCounts) outgoing.set("X-Proposal-Counts", "include");
      const response = await owner.fetchImpl(input, { ...init, headers: outgoing });
      const tag = response.headers.get("X-Proposal-Version");
      if (tag && /^sha256:[a-f0-9]{64}$/.test(tag)) headers["X-Proposal-Version"] = tag;
      if (!includeCounts && (!query.has("cursor") || !query.has("view")) && response.status === 204 && tag && tag === probe && probe !== "check") {
        throw new ProposalUnchanged(tag);
      }
      return response;
    };
    const {records, counts, countsCursor, page, recheck, lifecycle} = await listProposalRegister(
      {query: query.get("query") ?? "", status: query.get("status") ?? "all", ingress: query.get("ingress") ?? "all"},
      query.get("cursor"), { overview, summary, digest, search, first, includeCounts, fetchImpl: transport },
    );
    if (recheck) headers["X-Proposal-Recheck"] = "required";
    if (digest) {
      if (!isRegisterSummaryCounts(lifecycle, ["accepted", "captured", "triaged", "implemented", "parked", "rejected"])) {
        throw new ProposalOosError("Proposal coverage could not be verified.", "proposal_digest_invalid", 502);
      }
      const scanned = Object.values(lifecycle).reduce((sum, value) => sum + value, 0);
      if (scanned < records.length || scanned > Math.min(page.source_total, 100) || (page.next_cursor && scanned !== 100)) {
        throw new ProposalOosError("Proposal coverage changed.", "proposal_digest_invalid", 502);
      }
    }
    if (summary || ((search || includeCounts) && counts !== undefined)) {
      if ((summary && records.length) || !isRegisterSummaryCounts(counts, proposalRegisterStatuses) ||
          Object.values(counts).reduce((total, count) => total + count, 0) > page.source_total) {
        throw new ProposalOosError("Proposal counts could not be verified.", "proposal_summary_invalid", 502);
      }
      if (includeCounts && Object.values(counts).reduce((sum,n)=>sum+n,0) !== Math.min(100,page.source_total)) {
        throw new ProposalOosError("Proposal totals are incomplete.", "proposal_summary_invalid", 502);
      }
      if (summary) return NextResponse.json({ counts, next_cursor: page.next_cursor }, { headers });
    }
    const window = digest ? proposalOverviewWindow(records.map(projectProposalOverviewRecord), !query.has("cursor")) : null;
    const indexOnly = window && query.has("cursor") && request?.headers.get("X-Proposal-Actions") === "index";
    const version = query.has("cursor") ? probe : headers["X-Proposal-Version"];
    const collecting = Boolean(window && version && version !== "check" && (query.has("cursor") || page.next_cursor));
    const digestValue = (collecting || indexOnly) && window?.actions.length ? await actionDigest(window.actions) : null;
    if (collecting && window && version) {
      await priorityIndex.add(proposalPriorityScope(version), query.get("cursor"), page.next_cursor, window.actions, digestValue, recheck);
    }
    const projection = window && indexOnly && window.actions.length
      ? {records:window.records, actionIndex:{
          items:window.actions.map(({id,status})=>({id,status})), digest:digestValue,
        }}
      : window ?? { records: records.map(record => overview ? projectProposalOverviewRecord(record) : projectProposalRegisterRecord(record)) };
    return NextResponse.json(
      {
        error: null,
        mode: "live",
        observedAt: new Date().toISOString(),
        ...(digest ? { lifecycle } : {}),
        ...(search ? { counts } : {}),
        ...(includeCounts ? {openingSummary: counts ? {counts, next_cursor:countsCursor, total:page.source_total} : null} : {}),
        ...projection,
        page,
        status: "current",
      },
      { headers },
    );
  } catch (error) {
    if (error instanceof ProposalOosError && [401,403,409].includes(error.status)) priorityIndex.drop();
    if (error instanceof ProposalUnchanged) return new NextResponse(null, {
      status: 204, headers: { ...noStoreHeaders, "X-Proposal-Version": error.message },
    });
    return proposalErrorResponse(error);
  }
}

// A match list contains only positions within this reader's exact overview.
// Its visible rows are read separately after merging other Console sources.
async function readPriorities(request: NextRequest) {
  const version = request.headers.get("X-Proposal-Version");
  const signature = request.headers.get("X-Proposal-Index");
  const encoded = request.headers.get("X-Proposal-Query");
  const selection = request.headers.get("X-Proposal-Positions");
  const invalid = new ProposalOosError("Review the priority search.", "proposal_query_invalid", 400);
  if (request.nextUrl.searchParams.size !== 1 || !version || !/^sha256:[a-f0-9]{64}$/.test(version) ||
      !signature || !/^[a-f0-9]{64}$/.test(signature) || (encoded === null) === (selection === null)) throw invalid;
  let query = "";
  let positions: number[] = [];
  if (encoded !== null) {
    if (!encoded || encoded.length > 6000) throw invalid;
    try { query = decodeURIComponent(encoded); } catch { throw invalid; }
    if (!query || query !== query.toLowerCase().trim()) throw invalid;
  } else {
    if (!selection || !/^(?:0|[1-9][0-9]{0,5})(?:,(?:0|[1-9][0-9]{0,5})){0,99}$/.test(selection)) throw invalid;
    positions = selection.split(",").map(Number);
    if (new Set(positions).size !== positions.length) throw invalid;
  }
  const owner = ownerQueryFetch(request.signal);
  // Use the existing authorized digest probe. A different revision is never
  // a cache miss. It invalidates the whole overview, even on an empty result.
  try {
    await listProposalRegister(undefined, null, {digest:true,fetchImpl:async (input,init) => {
      const headers = new Headers(init?.headers);
      headers.set("X-Proposal-Version",version);
      const result = await owner.fetchImpl(input,{...init,headers});
      if (result.status === 204 && result.headers.get("X-Proposal-Version") === version)
        throw new ProposalUnchanged(version);
      return result;
    }});
    throw new ProposalOosError("Refresh the Proposal overview.", "proposal_register_changed",409);
  } catch (error) {
    if (!(error instanceof ProposalUnchanged)) throw error;
  }
  owner.signal.throwIfAborted();
  const index = priorityIndex.lookup(proposalPriorityScope(version),signature);
  const headers = {...noStoreHeaders, "X-Proposal-Version":version,"X-Proposal-Index":signature};
  if (!index) return NextResponse.json({available:false},{headers});
  if (positions.some(i => i >= index.size)) throw invalid;
  if (positions.length) return NextResponse.json({actions:index.page(positions),size:index.size},{headers});
  const { matches } = index.search(query);
  return NextResponse.json({matches,total:matches.length,size:index.size},{headers});
}

function projectProposalRegisterRecord(record: ProposalLiveRecord): ProposalLiveRecord {
  const { projection } = record;
  // Keep enough text for the selected card to render its existing 240-character
  // excerpt. Full text and draft content are read through the exact proposal.
  const excerpt = (text: string | null) => {
    const value = text?.replace(/\s+/g, " ").trim() ?? null;
    if (!value || value.length <= 240) return value;
    // Include a whole non-space character so a second trim preserves the overflow marker.
    const lookahead = value[240] === " " ? 241 : 240;
    return value.slice(0, lookahead + (/[\uD800-\uDBFF]/.test(value[lookahead]) ? 2 : 1));
  };
  return { ...record, projection: {
    ...projection,
    body: excerpt(projection.body),
    decision_notes: excerpt(projection.decision_notes),
    triage_summary: excerpt(projection.triage_summary),
  } };
}

function projectProposalOverviewRecord(record: ProposalLiveRecord): ProposalLiveRecord {
  const { projection } = record;
  return { ...record, projection: {
    ...projection,
    body: null,
    decision_notes: null,
    triage_summary: null,
    source: { ...projection.source, context_ref: {}, native_ref: {} },
    route: projection.route && {
      ...projection.route,
      rationale: "",
      source_custody: { ...projection.route.source_custody, rationale: "" },
    },
  } };
}

export async function readProposalRecordRoute(_request: NextRequest, proposalId: string) {
  try { return NextResponse.json(await readProposalLiveRecord(proposalId), {headers:noStoreHeaders}); }
  catch(error) { return proposalErrorResponse(error); }
}
export async function readProposalHistoryRoute(request: NextRequest, proposalId: string) {
  try { return NextResponse.json(await readProposalHistoryPage(proposalId, request.nextUrl.searchParams.get("cursor")), {headers:noStoreHeaders}); }
  catch(error) { return proposalErrorResponse(error); }
}
export async function lookupProposalCaptureRoute(request: NextRequest) {
  try { return NextResponse.json(await lookupCapturedProposal(assertCaptureRequest(await request.json().catch(()=>null))), {headers:noStoreHeaders}); }
  catch(error) { return proposalErrorResponse(error); }
}

// Match the service's command budget even on a chunked request. Apply this
// to new writes only. Recovery still compares the original text exactly.
async function readNewCapture(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const bytes = new Uint8Array(65_536);
  let size = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      if (size + part.value.length > bytes.length) {
        await reader.cancel().catch(() => undefined);
        throw new ProposalOosError("The proposal is too large to submit.", "proposal_capture_too_large", 413);
      }
      bytes.set(part.value, size);
      size += part.value.length;
    }
  } finally {
    reader.releaseLock();
  }
  try { return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size))); }
  catch { return null; }
}

export async function captureProposalRoute(request: NextRequest) {
  try {
    const body = assertCaptureRequest(await readNewCapture(request));
    const proposalId = await captureProposal(body);
    return NextResponse.json(
      { proposalId },
      { headers: noStoreHeaders, status: 201 },
    );
  } catch (error) {
    return proposalErrorResponse(error);
  }
}

export async function applyProposalCommandRoute(
  request: NextRequest,
  proposalId: string,
) {
  try {
    const body = assertCommandRequest(
      await request.json().catch(() => null),
      proposalId,
    );
    const result = await applyProposalCommand(body);
    return NextResponse.json(result, {
      headers: noStoreHeaders,
      status: result.replayed ? 200 : 201,
    });
  } catch (error) {
    return proposalErrorResponse(error);
  }
}

export async function applyProposalDeliveryHandoffRoute(
  request: NextRequest,
  proposalId: string,
) {
  try {
    const body = assertHandoffApplicationRequest(
      await request.json().catch(() => null),
      proposalId,
    );
    const result = await applyProposalDeliveryHandoff(body);
    return NextResponse.json(result, {
      headers: noStoreHeaders,
      status: 202,
    });
  } catch (error) {
    return proposalErrorResponse(error);
  }
}

export async function proposalTargetApplicationRoute(
  request: NextRequest,
  proposalId: string,
) {
  try {
    if (request.method === "GET") {
      return NextResponse.json(await readProposalTargetApplication(proposalId), { headers: noStoreHeaders });
    }
    if (request.method === "DELETE") {
      return NextResponse.json(
        await commandProposalTargetApplication(proposalId, "cancel"),
        { headers: noStoreHeaders },
      );
    }
    const value = await request.json().catch(() => null);
    if (!isRecord(value) || !new Set(["continue", "start"]).has(String(value.action))) {
      throw new ProposalOosError(
        "Proposal target application action is invalid.",
        "proposal_target_action_invalid",
        400,
      );
    }
    const result = value.action === "start"
      ? await startProposalTargetApplication(
          assertTargetApplicationRequest(value, proposalId),
        )
      : await commandProposalTargetApplication(proposalId, "continue");
    return NextResponse.json(result, { headers: noStoreHeaders });
  } catch (error) {
    return proposalErrorResponse(error);
  }
}

function assertCaptureRequest(value: unknown): ProposalLiveCaptureRequest {
  if (
    !isRecord(value) ||
    typeof value.body !== "string" ||
    typeof value.requestId !== "string" ||
    typeof value.title !== "string" ||
    !value.body.trim() ||
    !value.requestId.trim() ||
    !value.title.trim()
  ) {
    throw new ProposalOosError(
      "Proposal capture requires title, context, and request identity.",
      "proposal_capture_invalid",
      400,
    );
  }
  return value as unknown as ProposalLiveCaptureRequest;
}

function assertCommandRequest(
  value: unknown,
  proposalId: string,
): ProposalLiveCommandRequest {
  if (
    !isRecord(value) ||
    value.proposalId !== proposalId ||
    typeof value.commandId !== "string" ||
    !isRecord(value.source) ||
    !isRecord(value.payload)
  ) {
    throw new ProposalOosError(
      "Proposal command request is invalid.",
      "proposal_command_invalid",
      400,
    );
  }
  return value as unknown as ProposalLiveCommandRequest;
}

function assertHandoffApplicationRequest(
  value: unknown,
  proposalId: string,
): ProposalLiveHandoffApplicationRequest {
  if (
    !isRecord(value) ||
    value.proposalId !== proposalId ||
    !isRecord(value.source) ||
    (value.previous!==undefined && (typeof value.previous!=="string"||!/^[a-f0-9-]{36}$/.test(value.previous))) ||
    typeof value.source.handoffPacketRef !== "string" ||
    typeof value.source.recordRef !== "string" ||
    typeof value.source.recordVersion !== "string" ||
    value.source.status !== "accepted"
  ) {
    throw new ProposalOosError(
      "Proposal handoff application request is invalid.",
      "proposal_handoff_application_invalid",
      400,
    );
  }
  return value as unknown as ProposalLiveHandoffApplicationRequest;
}

function assertTargetApplicationRequest(
  value: Record<string, unknown>,
  proposalId: string,
): ProposalLiveTargetApplicationRequest {
  if (
    value.action !== "start" ||
    value.proposalId !== proposalId ||
    !isRecord(value.source) ||
    typeof value.source.handoffPacketRef !== "string" ||
    typeof value.source.recordRef !== "string" ||
    typeof value.source.recordVersion !== "string" ||
    value.source.status !== "accepted"
  ) {
    throw new ProposalOosError(
      "Proposal target application request is invalid.",
      "proposal_target_application_invalid",
      400,
    );
  }
  return value as unknown as ProposalLiveTargetApplicationRequest;
}

function proposalErrorResponse(error: unknown) {
  const status = error instanceof ProposalOosError ? error.status : 502;
  const code =
    error instanceof ProposalOosError ? error.code : "proposal_adapter_failed";
  const message = error instanceof Error ? error.message : "Proposal adapter failed.";
  return NextResponse.json(
    { code, error: message, mode: "live", status: "offline" },
    { headers: noStoreHeaders, status },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
