import { formatTimelineTimestamp } from "../../../../../teras/timeline-timestamp.ts";

export function inventoryMetadata(result: {models: string[];readAt: string | null}) {
  return [
    {label: "Source", value: result.readAt === null ? "Ollama · Sample data" : "Ollama"},
    ...(result.readAt ? [{label:"Read at",value:formatTimelineTimestamp(result.readAt)}] : []),
    {label: "Installed", value: String(result.models.length)},
  ];
}
