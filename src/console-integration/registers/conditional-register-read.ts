// A revision hint may suppress an unchanged background download only while
// the complete, authorized result is held by this particular reader.
export function conditionalRegisterRead<T>() {
  let saved: { tag: string; value: T; at: number } | undefined;
  return async (fetchImpl: typeof fetch, signal: AbortSignal, read: (transport: typeof fetch) => Promise<T>,
    complete: (value: T) => boolean, force = false) => {
    const now = Date.now();
    const prior = !force && saved && now >= saved.at && now - saved.at < 300_000 ? saved : undefined;
    saved = undefined;
    let first = true;
    let reusable = true;
    const observe = (response: Response) => {
      // A journal-only confirmation can arrive without changing the
      // proposal version. One such page invalidates reuse of the whole read.
      if (response.headers.get("X-Proposal-Recheck") === "required") reusable = false;
      return response;
    };
    let tag: string | null = null;
    const unchanged = new Error("Unchanged collection");
    const transport: typeof fetch = async (url, init) => {
      if (!first) {
        const headers = new Headers(init?.headers);
        if (tag) headers.set("X-Proposal-Version", tag);
        return observe(await fetchImpl(url, { ...init, headers }));
      }
      first = false;
      const headers = new Headers(init?.headers);
      headers.set("X-Proposal-Version", prior?.tag ?? "check");
      const response = observe(await fetchImpl(url, { ...init, headers }));
      tag = response.headers?.get("X-Proposal-Version") ?? null;
      if (response.status === 204 && prior && tag === prior.tag) throw unchanged;
      return response;
    };
    try {
      const value = await read(transport);
      signal.throwIfAborted();
      if (reusable && tag && /^sha256:[a-f0-9]{64}$/.test(tag) && complete(value)) saved = { tag, value, at: now };
      return value;
    } catch (error) {
      if (error !== unchanged || !prior || signal.aborted) throw error;
      saved = prior;
      return prior.value;
    }
  };
}
