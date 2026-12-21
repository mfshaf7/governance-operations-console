function timelineFormatters(timeZone?: "UTC") {
  const options = { timeZone };
  return {
    date: new Intl.DateTimeFormat("en-GB", { ...options, day: "2-digit", month: "2-digit", year: "numeric" }),
    time: new Intl.DateTimeFormat("en-GB", { ...options, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }),
  };
}

const local = timelineFormatters();
const utc = timelineFormatters("UTC");

export function timelineParts(timestamp: string, timeZone?: "UTC") {
  const instant = new Date(timestamp);
  if (!Number.isFinite(instant.getTime())) return null;
  const format = timeZone === "UTC" ? utc : local;
  return { date: format.date.format(instant), time: format.time.format(instant) + (timeZone === "UTC" ? " UTC" : "") };
}

export function formatTimelineTimestamp(timestamp: string, timeZone?: "UTC") {
  const parts = timelineParts(timestamp, timeZone);
  return parts ? parts.date + " " + parts.time : "Time unavailable";
}
