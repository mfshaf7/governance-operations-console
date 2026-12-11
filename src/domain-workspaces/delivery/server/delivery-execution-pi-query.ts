import { ownerQueryFetch } from "../../../console-integration/server/owner-query-fetch.ts";
import { deliveryOosRequest, DeliveryOosError, resolveDeliveryOosConfig } from "./delivery-oos-client.ts";
import { readDeliveryRegister } from "./delivery-register-query.ts";

type PISourcePackage = {
  id: number;
  source_ref: string;
  title: string;
  status: string;
  items: unknown[];
};

type ExecutionPISource = {
  schema_version: 1;
  workflow_id: "delivery-execution-pi";
  mutation_authority: "none";
  pi: string;
  epic_id: number | null;
  after: number;
  packages: PISourcePackage[];
  related_pis: Array<{ pi: string; recorded_item_count: number; assigned_item_count: number }>;
  previous_review: { pi: string; open_items: number } | null;
  total: number;
  next_after: number | null;
};

export async function readDeliveryExecutionParent(query: URLSearchParams, signal: AbortSignal) {
  const item = query.get("item");
  if (query.size !== 2 || query.getAll("view").length !== 1 || !item ||
      !/^[1-9]\d*$/u.test(item) || !Number.isSafeInteger(Number(item))) {
    throw new DeliveryOosError("Enter a valid work item number.", "delivery_execution_pi_invalid", 400);
  }
  const owner = ownerQueryFetch(signal);
  const raw = await deliveryOosRequest(resolveDeliveryOosConfig(), `/v1/delivery-work-items/work-item-${item}/continuation-context`,
    { method: "GET" }, owner.fetchImpl, 30_000).catch(async error => {
      if (!(error instanceof DeliveryOosError) || error.code !== "initiative_epic_not_executable") throw error;
      const deliveryId = `delivery-${item}`;
      const exact = await readDeliveryRegister(new URLSearchParams({ view: "register", surface: "execution", scope: "all", id: deliveryId }), signal);
      const row = exact.projection.packages[0];
      if (exact.projection.packages.length !== 1 || row?.delivery_package_id !== deliveryId ||
          row.source_ref !== `openproject://work_packages/${item}`) throw error;
      return { workflow_id: "delivery-work-item-continuation-context", work_item_id: `work-item-${item}`,
        work_item_record_ref: row.source_ref, delivery_id: deliveryId, delivery_record_ref: row.source_ref };
    }) as Record<string, unknown> | null;
  if (raw?.workflow_id !== "delivery-work-item-continuation-context" || raw.work_item_id !== `work-item-${item}` ||
      raw.work_item_record_ref !== `openproject://work_packages/${item}` || typeof raw.delivery_id !== "string" ||
      !/^delivery-[1-9]\d*$/u.test(raw.delivery_id) ||
      raw.delivery_record_ref !== `openproject://work_packages/${raw.delivery_id.slice(9)}`) {
    throw new DeliveryOosError("The original Epic could not be verified.", "delivery_execution_pi_unverified", 502);
  }
  return { delivery_id: raw.delivery_id };
}

export async function readDeliveryExecutionPI(query: URLSearchParams, signal: AbortSignal) {
  const pi = query.get("pi");
  const after = query.get("after") ?? "0";
  const limit = query.get("limit") ?? "25";
  const epic = query.get("epic_id");
  const reviewPI = query.get("review_pi");
  if ([...query.keys()].some(key => !["view", "pi", "after", "limit", "epic_id", "review_pi"].includes(key) || query.getAll(key).length !== 1) ||
      !pi || !/^(?:PI-\d{4}-\d{2}|unscheduled)$/u.test(pi) || !/^(0|[1-9]\d*)$/u.test(after) ||
      !Number.isSafeInteger(Number(after)) || !/^[1-9]\d?$/u.test(limit) || Number(limit) > 25 ||
      epic !== null && (!/^[1-9]\d*$/u.test(epic) || !Number.isSafeInteger(Number(epic)) || after !== "0") ||
      reviewPI !== null && (!/^PI-\d{4}-\d{2}$/u.test(reviewPI) || reviewPI === pi || after !== "0" || epic !== null)) {
    throw new DeliveryOosError("Select a valid PI or Delivery package.", "delivery_execution_pi_invalid", 400);
  }
  const owner = ownerQueryFetch(signal);
  const recordRef = epic === null ? "openproject://projects/workspace-delivery-art/initiatives" : `openproject://work_packages/${epic}`;
  const source = await deliveryOosRequest(resolveDeliveryOosConfig(), `/v1/delivery-initiatives?${query}`, {
    method: "GET",
  }, owner.fetchImpl, 40_000, {
    authority: "operator-orchestration-service", sourceOwner: "workspace-delivery-art", recordRef,
  }) as Partial<ExecutionPISource> | null;
  const epicId = epic === null ? null : Number(epic);
  if (source?.schema_version !== 1 || source.workflow_id !== "delivery-execution-pi" ||
      source.mutation_authority !== "none" || source.pi !== pi || source.epic_id !== epicId || source.after !== Number(after) ||
      !Array.isArray(source.packages) || source.packages.length > Number(limit) || source.total === undefined ||
      !Number.isSafeInteger(source.total) || source.total < source.packages.length ||
      !Array.isArray(source.related_pis) || epicId === null && source.related_pis.length > 0 ||
      (reviewPI === null ? source.previous_review !== null : source.previous_review?.pi !== reviewPI ||
        !Number.isSafeInteger(source.previous_review.open_items) || source.previous_review.open_items < 0) ||
      source.packages.some((row, index, rows) => !Number.isSafeInteger(row?.id) || row.id <= (rows[index - 1]?.id ?? Number(after)) ||
        row.source_ref !== `openproject://work_packages/${row.id}` || epicId !== null && row.id !== epicId ||
        typeof row.title !== "string" || typeof row.status !== "string" || !Array.isArray(row.items)) ||
      source.next_after !== null && (epicId !== null || source.next_after !== source.packages.at(-1)?.id ||
        source.packages.length !== Number(limit))) {
    throw new DeliveryOosError("Delivery could not verify the selected PI records.", "delivery_execution_pi_unverified", 502);
  }
  return source as ExecutionPISource;
}
