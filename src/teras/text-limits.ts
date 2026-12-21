export function textLimitHint(value: string, limit: number, unit: "codepoints" | "utf16" = "codepoints") {
  const used = unit === "utf16" ? value.length : Array.from(value).length;
  const count = (n: number) => n.toLocaleString("en-US");
  const left = limit - used;
  const hint = left < 0 ? "remove " + count(-left) : count(left) + " remaining";
  return count(used) + " / " + count(limit) + " characters (" + hint + ")";
}

// Native maxlength counts UTF-16 units. Keep full Unicode characters and
// preserve text after the selection when an insertion only partly fits.
export function limitTextEdit(previous: string, next: string, limit: number) {
  if (next.length <= limit) return next;
  const old = Array.from(previous);
  // Let the author shorten a recovered draft without truncating the original.
  if (old.length > limit) {
    return Array.from(next).length < old.length ? next : previous;
  }
  let start = 0;
  while (start < previous.length && previous[start] === next[start]) start++;
  if (start && /[\uD800-\uDBFF]/.test(next[start - 1])) start--;
  let end = previous.length;
  let tail = next.length;
  while (end > start && tail > start && previous[end - 1] === next[tail - 1]) {
    end--; tail--;
  }
  if (tail < next.length && /[\uDC00-\uDFFF]/.test(next[tail])) tail++;
  const prefix = next.slice(0, start);
  const suffix = next.slice(tail);
  let room = limit - Array.from(prefix).length - Array.from(suffix).length;
  let added = "";
  for (const char of next.slice(start, tail)) {
    if (room-- <= 0) break;
    added += char;
  }
  return prefix + added + suffix;
}
