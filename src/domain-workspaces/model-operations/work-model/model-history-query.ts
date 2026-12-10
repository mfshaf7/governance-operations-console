export function modelHistoryQuery(query: URLSearchParams, filters: readonly string[]): URLSearchParams {
  const keys = ["cursor", "q", ...filters];
  if ([...query.keys()].some(key => !keys.includes(key) || query.getAll(key).length !== 1)) {
    throw new Error("The history query has unsupported or repeated options.");
  }
  const search = query.get("q") ?? "";
  if (Array.from(search).length > 160 || /[\u0000-\u001f\u007f]/u.test(search)) {
    throw new Error("History search must use up to 160 characters.");
  }
  return new URLSearchParams(query);
}

export function historySearchText(value: string) {
  return Array.from(value.replace(/[\u0000-\u001f\u007f]/gu, "")).slice(0, 160).join("");
}
