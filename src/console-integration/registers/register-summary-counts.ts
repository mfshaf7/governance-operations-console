export function isRegisterSummaryCounts(
  value: unknown,
  statuses: readonly string[],
): value is Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const counts = value as Record<string, unknown>;
  return Object.keys(counts).length === statuses.length &&
    statuses.every(status => Number.isSafeInteger(counts[status]) && Number(counts[status]) >= 0);
}
