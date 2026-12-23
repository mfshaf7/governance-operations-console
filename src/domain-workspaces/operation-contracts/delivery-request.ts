export type IntakeAction = "accept" | "decline" | "withdraw";
export type RequestStatus = "pending" | "applying" | "accepted" | "withdrawn" | "declined";
export const requestStatusLabels: Record<RequestStatus, string> = {
  pending: "Awaiting review",
  applying: "Check acceptance",
  accepted: "Accepted",
  withdrawn: "Withdrawn",
  declined: "Declined",
};
export type IntakeRequest = {
  id: string;
  kind: "proposal" | "prototype";
  source_id: string;
  source_version: string;
  title: string;
  summary: string;
  owner: string | null;
  sender: string;
  sent_at: string;
  status: RequestStatus;
  reviewer: string | null;
  decided_at: string | null;
  reason: string | null;
  can_withdraw: boolean;
  can_resume: boolean;
  target_ref: string | null;
  receipt_ref: string | null;
};
export type RequestPage = {
  view: "pending" | "decided";
  q: string;
  offset: number;
  limit: number;
  total: number;
  counts: Partial<Record<RequestStatus, number>>;
  rows: IntakeRequest[];
};

const statuses = ["pending", "applying", "accepted", "withdrawn", "declined"];
const text = (s: unknown): s is string => typeof s === "string" && !!s.trim();
function invalid(): never {
  throw new Error("The Delivery request could not be verified. Reload Intake.");
}
export function intakeId(id: unknown): id is string {
  return (
    typeof id === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)
  );
}
export function verifyIntakeRequest(value: unknown, source?: string, version?: string): IntakeRequest {
  const row = value as IntakeRequest;
  if (
    !row ||
    !intakeId(row.id) ||
    !["proposal", "prototype"].includes(row.kind) ||
    !text(row.source_id) ||
    (source && source !== row.kind + ":" + row.source_id) ||
    !text(row.source_version) ||
    (version && row.source_version !== version) ||
    !statuses.includes(row.status) ||
    !text(row.title) ||
    typeof row.summary !== "string" ||
    !(row.owner === null || text(row.owner)) ||
    !text(row.sender) ||
    !text(row.sent_at) ||
    !Number.isFinite(Date.parse(row.sent_at)) ||
    typeof row.can_resume !== "boolean" ||
    (row.can_resume && row.status !== "applying") ||
    typeof row.can_withdraw !== "boolean" ||
    (row.can_withdraw && row.status !== "pending") ||
    (row.status === "pending"
      ? row.reviewer !== null || row.decided_at !== null
      : !text(row.reviewer) || !text(row.decided_at) || !Number.isFinite(Date.parse(row.decided_at))) ||
    (row.status === "declined" ? !text(row.reason) || row.reason.length > 500 : row.reason !== null) ||
    (row.status === "accepted"
      ? !text(row.receipt_ref) ||
        !text(row.target_ref) ||
        !/^openproject:\/\/work_packages\/[1-9]\d*$/.test(row.target_ref)
      : row.receipt_ref !== null || row.target_ref !== null)
  )
    invalid();
  return row;
}
export function reviewCount(value: unknown) {
  const page = value as { view: string; counts: { pending?: number; applying?: number } };
  if (
    page?.view !== "counts" ||
    !page.counts ||
    typeof page.counts !== "object" ||
    Array.isArray(page.counts) ||
    Object.entries(page.counts).some(
      ([key, n]) => !["pending", "applying"].includes(key) || !Number.isSafeInteger(n) || n < 0,
    )
  )
    invalid();
  return (page.counts.pending ?? 0) + (page.counts.applying ?? 0);
}
export function requestResult(value: unknown, query: URLSearchParams) {
  if (query.get("view") === "counts") {
    reviewCount(value);
    return value as { view: "counts" };
  }
  const source = query.get("source");
  if (source) {
    const result = value as { source: string; request: unknown };
    if (result?.source !== source) invalid();
    return { source, request: result.request === null ? null : verifyIntakeRequest(result.request, source) };
  }
  return verifyRequestPage(value, query);
}
export function verifyRequestPage(value: unknown, query: URLSearchParams): RequestPage {
  const page = value as RequestPage;
  if (
    !page ||
    !["pending", "decided"].includes(page.view) ||
    page.view !== query.get("view") ||
    page.q !== (query.get("q") ?? "") ||
    page.limit !== Number(query.get("limit")) ||
    ![25, 50, 100].includes(page.limit) ||
    page.offset !== Number(query.get("offset")) ||
    !Number.isSafeInteger(page.offset) ||
    page.offset < 0 ||
    !Number.isSafeInteger(page.total) ||
    page.total < 0 ||
    !page.counts ||
    typeof page.counts !== "object" ||
    Array.isArray(page.counts) ||
    Object.entries(page.counts).some(
      ([key, n]) => !statuses.includes(key) || !Number.isSafeInteger(n) || n < 0,
    ) ||
    !Array.isArray(page.rows) ||
    page.rows.length !== Math.min(page.limit, Math.max(page.total - page.offset, 0)) ||
    page.rows.some(
      (r) => ["pending", "applying"].includes(verifyIntakeRequest(r).status) !== (page.view === "pending"),
    ) ||
    new Set(page.rows.map((r) => r.id)).size !== page.rows.length
  )
    invalid();
  const relevant =
    page.view === "pending"
      ? (["pending", "applying"] as const)
      : (["accepted", "withdrawn", "declined"] as const);
  const available = relevant.reduce((n, s) => n + (page.counts[s] ?? 0), 0);
  if (
    page.total > available ||
    (!page.q && page.total !== available) ||
    relevant.some((s) => page.rows.filter((row) => row.status === s).length > (page.counts[s] ?? 0))
  )
    invalid();
  return page;
}

export async function latestRequest(source: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ source });
  const response = await fetch("/api/delivery/intake/requests?" + query, { cache: "no-store", signal });
  if (!response.ok) invalid();
  const result = requestResult(await response.json(), query);
  if (!("request" in result)) invalid();
  return result.request;
}
export function requestMessage(row: IntakeRequest) {
  switch (row.status) {
    case "pending":
      return "Awaiting review in Delivery → Intake. Work Design starts only after acceptance.";
    case "applying":
      return "Accepted. Open Delivery → Intake to check the Epic and finish the handoff.";
    case "declined":
      return "Delivery declined this handoff. " + row.reason;
    case "withdrawn":
      return "The sender withdrew this handoff. The original work is unchanged.";
    case "accepted":
      return "Delivery confirmed Epic #" + row.target_ref?.split("/").at(-1) + ".";
  }
}
