// These endpoints and native maxLength both count UTF-16 code units.
// Keep recovered over-limit text intact so the operator can correct it.
export function repositoryTextHint(value: string, limit: number, detail?: string) {
  const count = (n: number) => n.toLocaleString("en-GB");
  const remaining = limit - value.length;
  return <small role="status" aria-atomic="true">
    {detail && <>{detail}<br /></>}
    {count(value.length)} / {count(limit)} characters ({remaining < 0 ? `remove ${count(-remaining)}` : `${count(remaining)} remaining`})
  </small>;
}
