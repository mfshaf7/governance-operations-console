export const intakeSearchLimit = 128;

export function intakeQuery(text: string) {
  // Case folding can expand a single character past the service limit.
  return text.trim().toLowerCase().slice(0, intakeSearchLimit).replace(/[\uD800-\uDBFF]$/, "");
}

export const isProposalRef = (ref: unknown): ref is string =>
  typeof ref === "string" && /^openproject:\/\/work_packages\/[1-9]\d*$/.test(ref);

export type ReceiptStatus = "consumed" | "unverified";
export type IntakeSelection = { query: string; origin: string; owner: string; status: ReceiptStatus | "all" };
export type IntakeRow = {
  delivery_id: string; title: string; source_kind: "proposal" | "prototype";
  linked_proposal_ref?: string; status: ReceiptStatus; owner: string | null; source_id: string | null;
  source_ref: string | null; receipt_ref: string | null;
};
export type IntakeRegister = {
  schema_version: 1; workflow_id: "delivery-intake-register"; scope: "history";
  handoff_total?: number;
  rows: IntakeRow[]; owners: string[]; counts: Record<ReceiptStatus, number>;
  selection: IntakeSelection; total: number; limit: number; offset: number;
  next_cursor: string | null; projected_at: string; revision: string;
};

const validText = (value: unknown) => typeof value === "string" && value.trim().length > 0;
const natural = (n: number) => Number.isSafeInteger(n) && n >= 0;
const cursorPattern = /^[1-9]\d{0,8}\.[a-f0-9]{64}$/;
export function intakeSelection(query: URLSearchParams) {
  const status = query.get("status") ?? "all";
  const origin = query.get("origin") ?? "all";
  const owner = query.get("owner") ?? "all";
  const q = (query.get("q") ?? "").trim().toLowerCase();
  const limit = query.get("limit") ?? "25";
  const cursor = query.get("cursor");
  if ([...query.keys()].some(key => !["view","status","owner","origin","q","limit","cursor"].includes(key) || query.getAll(key).length !== 1) ||
      query.get("view") !== "register" || !["25","50","100"].includes(limit) || !["all","proposal","prototype"].includes(origin) || !owner || owner.length > 256 ||
      !["all","unverified","consumed"].includes(status) || q.length > intakeSearchLimit || (cursor !== null && !cursorPattern.test(cursor))) {
    throw Error("Invalid Intake filters.");
  }
  return { selection: {query:q, origin, owner, status:status as IntakeSelection["status"]},
    limit:Number(limit), offset:cursor ? Number(cursor.split(".")[0]) : 0 };
}

export function assertIntakeRegister(value: unknown, query: URLSearchParams): IntakeRegister {
  const { selection, limit, offset } = intakeSelection(query);
  const v = value as IntakeRegister;
  const counts = v?.counts;
  const exact = /^(?:delivery-|epic\s+#?|#)([1-9]\d*)$/.exec(selection.query);
  if (v?.schema_version !== 1 || v.workflow_id !== "delivery-intake-register" || v.scope !== "history" ||
      !/^[a-f0-9]{64}$/.test(v.revision) || !Number.isFinite(Date.parse(v.projected_at)) ||
      v.selection?.query !== selection.query || (v.selection.origin ?? "all") !== selection.origin || v.selection.owner !== selection.owner || v.selection.status !== selection.status ||
      (v.handoff_total !== undefined && (!natural(v.handoff_total) || v.handoff_total < counts?.consumed + counts?.unverified)) ||
      !natural(counts?.consumed) || !natural(counts.unverified) || !natural(v.total) ||
      v.total !== (selection.status === "all" ? counts.consumed + counts.unverified : counts[selection.status]) ||
      v.offset !== offset || v.limit !== limit || offset % limit || offset && offset >= v.total ||
      !Array.isArray(v.owners) || !v.owners.every(validText) || new Set(v.owners).size !== v.owners.length ||
      !Array.isArray(v.rows) || v.rows.length !== Math.min(limit, v.total - offset) ||
      (offset + limit < v.total ? !v.next_cursor || !cursorPattern.test(v.next_cursor) ||
        !v.next_cursor.startsWith(String(offset + limit) + ".") : v.next_cursor !== null) ||
      v.rows.some((row, i) => !/^delivery-[1-9]\d*$/.test(row?.delivery_id) || !validText(row.title) ||
        (i > 0 && Number(row.delivery_id.slice(9)) <= Number(v.rows[i-1].delivery_id.slice(9))) ||
        (exact && row.delivery_id !== "delivery-" + exact[1]) ||
        (selection.origin!=="all" && selection.origin!==row.source_kind) || !["proposal","prototype"].includes(row.source_kind) || !["unverified","consumed"].includes(row.status) ||
        (selection.status !== "all" && row.status !== selection.status) ||
        (selection.owner !== "all" && row.owner !== selection.owner) ||
        (row.owner !== null && !v.owners.includes(row.owner)) ||
        (row.linked_proposal_ref !== undefined && (row.status !== "unverified" || row.source_kind !== "proposal" ||
          !isProposalRef(row.linked_proposal_ref) || row.linked_proposal_ref === "openproject://work_packages/" + row.delivery_id.slice(9))) ||
        [row.source_id, row.source_ref, row.receipt_ref].some(ref => row.status === "consumed" ? !validText(ref) : ref !== null)) ||
      v.rows.filter(row=>row.status==="consumed").length > counts.consumed ||
      v.rows.filter(row=>row.status==="unverified").length > counts.unverified) {
    throw Error("The Intake register does not match this request.");
  }
  return v;
}

// Proposal links target an Epic. Lifecycle links may instead identify the
// original source. Never interpret an OpenProject source as the target Epic.
export function intakeFocusRef(value: string) {
  const idea = /^idea-([1-9][0-9]*)$/.exec(value);
  if (idea) return "openproject://work_packages/" + idea[1];
  const prototype = /^prototype-([a-z0-9][a-z0-9._-]*)$/.exec(value);
  if (prototype) return "record://prototypes/" + prototype[1];
  return value.replace(/^(?:delivery:|delivery-package:)([1-9][0-9]*)$/, "delivery-$1");
}

export function focusedHandoff(rows: IntakeRow[], value: string) {
  const key = intakeFocusRef(value);
  const matches = rows.filter(row => /^delivery-[1-9][0-9]*$/.test(key)
    ? row.delivery_id === key : row.source_id === key || row.source_ref === key || row.linked_proposal_ref === key);
  return matches.length === 1 ? matches[0] : null;
}
