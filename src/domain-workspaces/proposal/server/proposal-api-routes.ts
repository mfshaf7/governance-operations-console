import { NextRequest, NextResponse } from "next/server";
import { isRegisterSummaryCounts } from "../../../console-integration/registers/register-summary-counts.ts";
import { ownerQueryFetch } from "../../../console-integration/server/owner-query-fetch.ts";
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
    const overview = query.get("view") === "overview";
    const summary = query.get("view") === "summary";
    if ([...query.keys()].some(key => !["query", "status", "ingress", "cursor", "view"].includes(key) || query.getAll(key).length !== 1) ||
        (query.get("query")?.length ?? 0) > 200 || query.has("view") && !overview && !summary ||
        overview && ["query", "status", "ingress"].some(key => query.has(key)) || summary && query.has("status")) {
      throw new ProposalOosError("Review the proposal search and filters.", "proposal_query_invalid", 400);
    }
    const conditional = (summary || overview)
      ? request?.headers?.get("X-Proposal-Version") : null;
    const probe = conditional && /^(check|sha256:[a-f0-9]{64})$/.test(conditional) ? conditional : null;
    const owner = ownerQueryFetch(request?.signal);
    const headers: Record<string, string> = { ...noStoreHeaders };
    const transport: typeof fetch = async (input, init) => {
      if (!probe) return owner.fetchImpl(input, init);
      const outgoing = new Headers(init?.headers);
      outgoing.set("X-Proposal-Version", probe);
      const response = await owner.fetchImpl(input, { ...init, headers: outgoing });
      const tag = response.headers.get("X-Proposal-Version");
      if (tag && /^sha256:[a-f0-9]{64}$/.test(tag)) headers["X-Proposal-Version"] = tag;
      if (!query.has("cursor") && response.status === 204 && tag && tag === probe && probe !== "check") {
        throw new ProposalUnchanged(tag);
      }
      return response;
    };
    const {records, counts, page} = await listProposalRegister(
      {query: query.get("query") ?? "", status: query.get("status") ?? "all", ingress: query.get("ingress") ?? "all"},
      query.get("cursor"), { overview, summary, fetchImpl: transport },
    );
    if (summary) {
      if (records.length || !isRegisterSummaryCounts(counts, proposalRegisterStatuses) ||
          Object.values(counts).reduce((total, count) => total + count, 0) > page.source_total) {
        throw new ProposalOosError("Proposal counts could not be verified.", "proposal_summary_invalid", 502);
      }
      return NextResponse.json({ counts, next_cursor: page.next_cursor }, { headers });
    }
    return NextResponse.json(
      {
        error: null,
        mode: "live",
        observedAt: new Date().toISOString(),
        records: records.map(record => overview ? projectProposalOverviewRecord(record) : projectProposalRegisterRecord(record)),
        page,
        status: "current",
      },
      { headers },
    );
  } catch (error) {
    if (error instanceof ProposalUnchanged) return new NextResponse(null, {
      status: 204, headers: { ...noStoreHeaders, "X-Proposal-Version": error.message },
    });
    return proposalErrorResponse(error);
  }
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

export async function captureProposalRoute(request: NextRequest) {
  try {
    const body = assertCaptureRequest(await request.json().catch(() => null));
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
      status: result.replayed ? 200 : 201,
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
