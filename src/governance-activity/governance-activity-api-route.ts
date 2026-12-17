import { readActivityDetail } from "./governance-activity-detail.ts";
import { activitySelection } from "./governance-activity-query.ts";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";

import { composeGovernanceActivity } from "./governance-activity-composer.ts";
import { GovernanceActivityValidationError } from "./governance-activity-validation.ts";

const noStoreHeaders = { "Cache-Control": "no-store" };

export async function listGovernanceActivityRoute(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    if (params.get("view") === "detail") {
      return NextResponse.json(await readActivityDetail(params, { signal: request.signal }), { headers: noStoreHeaders });
    }
    const selection = activitySelection(params);
    const snapshot = await composeGovernanceActivity({ selection, signal: request.signal });
    if (selection.history || snapshot.mode !== "live" || snapshot.status === "offline") {
      return NextResponse.json(snapshot, { headers: noStoreHeaders });
    }
    const digest = createHash("sha256").update(JSON.stringify(snapshot.events)).digest("hex");
    const unchanged = request?.headers?.get("X-Activity-Events") === digest;
    return NextResponse.json(unchanged ? { ...snapshot, events: null } : snapshot, {
      headers: { ...noStoreHeaders, "X-Activity-Events": digest },
    });
  } catch (error) {
    const normalized = error instanceof GovernanceActivityValidationError
      ? error
      : new GovernanceActivityValidationError(
          "Governance Activity composition failed.",
          "governance_activity_composition_failed",
        );
    return NextResponse.json(
      {
        code: normalized.code,
        error: "Governance Activity is unavailable because an owner projection was invalid.",
        events: [],
        mode: "live",
        observedAt: new Date().toISOString(),
        sources: [],
        status: "offline",
        truncated: false,
      },
      { headers: noStoreHeaders, status: normalized.status },
    );
  }
}
