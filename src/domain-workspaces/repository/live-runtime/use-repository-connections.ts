"use client";
import { useEffect, useState } from "react";
import { assertRepositoryConnections, type RepositoryConnections } from "./repository-connections.ts";

export function useRepositoryConnections(enabled: boolean) {
  const [value, setValue] = useState<RepositoryConnections | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [failure, setFailure] = useState<{ message: string; retryable: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) { setValue(null); setFailure(null); setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true); setFailure(null);
    void fetch("/api/repositories/custody/connections", {cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)])})
      .then(async response => {
        if (!response.ok) {
          const denied = response.status === 401 || response.status === 403;
          throw Object.assign(new Error(denied ? "This Console session cannot read connected GitHub accounts. Check your sign-in and access."
            : "GitHub connections could not be checked."), { retryable: !denied });
        }
        return assertRepositoryConnections(await response.json());
      }).then(result => { if (!controller.signal.aborted) setValue(result); })
      .catch(error => {
        if (!controller.signal.aborted) {
          setValue(null);
          setFailure({
            message: error instanceof Error ? error.message : "GitHub connections are unavailable.",
            retryable: (error as { retryable?: boolean }).retryable !== false,
          });
        }
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [enabled, attempt]);
  return { value, loading, error: failure?.message ?? null, retryable: failure?.retryable ?? false, retry: () => setAttempt(current => current + 1) };
}
