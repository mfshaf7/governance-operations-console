import type { ActivityQuery, GovernanceActivitySnapshot } from "../../governance-activity/governance-activity-types.ts";

export class ActivityAccessError extends Error {}
export const historyWindow = 200;
export const timeOptions = [
  { label: "All time", value: "all" }, { label: "Last hour", value: "1" },
  { label: "Last 24 hours", value: "24" }, { label: "Last 7 days", value: "168" },
  { label: "Last 30 days", value: "720" }, { label: "Custom range", value: "custom" },
];

export function activityRange(period: string, from: string, to: string, now: number) {
  if (period === "all") return {};
  if (period !== "custom") return {
    start: new Date(now - Number(period) * 3600000).toISOString(), end: new Date(now).toISOString(),
  };
  if (!from || !to) return { error: "Choose a start and end time in UTC." };
  const start = Date.parse(from + "Z"), end = Date.parse(to + "Z");
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) return { error: "End must be later than start." };
  return { start: new Date(start).toISOString(), end: new Date(end).toISOString() };
}

export async function readActivityHistory(selection: ActivityQuery, cursor?: string | null,
  signal?: AbortSignal, fetchImpl: typeof fetch = fetch): Promise<GovernanceActivitySnapshot> {
  const params = new URLSearchParams({ view: "history" });
  if (selection.query) params.set("q", selection.query);
  if (selection.outcome !== "all") params.set("outcome", selection.outcome);
  if (selection.source !== "all") params.set("source", selection.source);
  if (selection.start) params.set("start", selection.start);
  if (selection.end) params.set("end", selection.end);
  if (selection.includeRoutine) params.set("routine", "1");
  if (cursor) params.set("cursor", cursor);
  const response = await fetchImpl("/api/governance-activity?" + params, { cache: "no-store", signal });
  if ([401, 403].includes(response.status)) throw new ActivityAccessError();
  if (!response.ok) throw new Error("History unavailable");
  const page = await response.json() as GovernanceActivitySnapshot;
  if (page.mode !== "live" || !["current", "partial"].includes(page.status) ||
      !Array.isArray(page.events) || page.events.length > 25 || !Array.isArray(page.sources) ||
      page.events.some(event => !event.eventId || !Number.isFinite(Date.parse(event.occurredAt))) ||
      (page.nextCursor != null && (typeof page.nextCursor !== "string" || !/^[\w-]{1,8192}$/.test(page.nextCursor)))) {
    throw new Error("History unavailable");
  }
  if (cursor && cursor === page.nextCursor) throw new Error("History did not advance");
  return page;
}

export function appendHistory(previous: GovernanceActivitySnapshot, page: GovernanceActivitySnapshot) {
  const events = new Map(previous.events.map(event => [event.eventId, event]));
  let last = previous.events.at(-1);
  for (const event of page.events) {
    const duplicate = events.get(event.eventId);
    if (duplicate) {
      if (JSON.stringify(duplicate) !== JSON.stringify(event)) throw new Error("Conflicting history identities");
      continue;
    }
    if (last && Date.parse(event.occurredAt) > Date.parse(last.occurredAt)) throw new Error("Unordered history");
    events.set(event.eventId, event);
    last = event;
  }
  const sources = new Map(previous.sources.map(source => [source.sourceId, source]));
  for (const source of page.sources) sources.set(source.sourceId, source);
  return { ...page, status: previous.status === "partial" ? previous.status : page.status,
    truncated: previous.truncated || page.truncated, events: [...events.values()].slice(-historyWindow), sources: [...sources.values()],
    added: events.size - previous.events.length };
}
