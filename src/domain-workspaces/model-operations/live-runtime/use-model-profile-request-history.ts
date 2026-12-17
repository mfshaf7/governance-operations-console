"use client";

import { useState } from "react";
import { historySearchText } from "../work-model/model-history-query.ts";
import { assertModelProfileRequestPage, profileRequestSummary, type ModelProfileRequestSummary } from "../work-model/profile-requests/model-profile-history-contract.ts";
import { modelProfileRequestsPreview, modelProfilePolicyReviewPreview } from "../read-model/fixtures/model-review-preview.fixture.ts";
import type { ModelProfileRequestProjection } from "./model-operations-live-types.ts";
import { useModelHistoryPage } from "./use-model-history-page.ts";

const identity = (row: ModelProfileRequestSummary) => row.request_id;

async function readRequests(params: URLSearchParams, signal: AbortSignal, preview: boolean) {
  if (preview) {
    const q = (params.get("q") ?? "").toLowerCase();
    const review = params.get("review_state");
    const implementation = params.get("fulfillment_state");
    const rows = modelProfileRequestsPreview().map(profileRequestSummary)
      .filter(row => (!review || row.review_state === review) && (!implementation || row.fulfillment_state === implementation) &&
        [row.display_name, row.request_id].some(value => value.toLowerCase().includes(q)))
      .sort((left, right) => left.request_id.localeCompare(right.request_id));
    return { rows, nextCursor: null };
  }

  const response = await fetch("/api/model-operations/requests" + (params.size ? "?" + params : ""), { cache: "no-store", signal });
  if (!response.ok) {
    throw Object.assign(new Error("Request history could not be loaded. The profile register remains available."), { status: response.status });
  }
  const page = assertModelProfileRequestPage(await response.json(), params.get("cursor"), Number(params.get("limit") ?? 25));
  return { rows: page.requests, nextCursor: page.next_cursor };
}

export function useModelProfileRequestHistory(open: boolean, preview: boolean) {
  const [search, setSearch] = useState("");
  const [review, setReview] = useState("all");
  const [implementation, setImplementation] = useState("all");
  const params = new URLSearchParams();
  if (search.trim()) params.set("q", search.trim());
  if (review !== "all") params.set("review_state", review);
  if (implementation !== "all") params.set("fulfillment_state", implementation);
  const history = useModelHistoryPage({ enabled: open, label: "Profile requests", query: params.toString(), preview, read: readRequests, identity });
  return {
    ...history,
    search, setSearch: (value: string) => setSearch(historySearchText(value)),
    review, setReview, implementation, setImplementation,
    previewPolicy: (request: ModelProfileRequestProjection) => preview ? modelProfilePolicyReviewPreview(request) : null,
  };
}
