// Schedule from completion so a slow source never queues another poll.
export function pollVisible(read: (signal: AbortSignal) => Promise<void>, interval: number) {
  const lifetime = new AbortController();
  let timer: number | undefined;
  let busy = false;
  async function refresh() {
    window.clearTimeout(timer);
    if (document.hidden || busy || lifetime.signal.aborted) return;
    busy = true;
    try {
      await read(AbortSignal.any([lifetime.signal, AbortSignal.timeout(5_000)]));
    } finally {
      busy = false;
      if (!document.hidden && !lifetime.signal.aborted) timer = window.setTimeout(refresh, interval);
    }
  }
  document.addEventListener("visibilitychange", refresh);
  void refresh();
  return () => {
    lifetime.abort();
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", refresh);
  };
}
