"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readRegisterWindow, RegisterWindowPositionError } from "../../../console-integration/registers/read-register-window.ts";
import { useRegisterPageSize } from "../../../console-integration/registers/use-register-page-size.ts";

type Position = { cursor: string | null; offset: number };
type HistoryPage<Row> = { rows: Row[]; nextCursor: string | null };
type Result<Row> = HistoryPage<Row> & { selection: string; scope: string; offset: number };
type Failure = { scope: string; message: string; firstPage: boolean; denied: boolean };
const firstPage: Position = { cursor: null, offset: 0 };
const emptyRows: never[] = [];

export function useModelHistoryPage<Row>({ enabled, label, query, preview, read, identity }: {
  enabled: boolean;
  label: string;
  query: string;
  preview: boolean;
  read: (params: URLSearchParams, signal: AbortSignal, preview: boolean) => Promise<HistoryPage<Row>>;
  identity: (row: Row) => string;
}) {
  const { pageSize } = useRegisterPageSize(label);
  const selection = JSON.stringify([label, query, pageSize, preview]);
  const [navigation, setNavigation] = useState({ selection, trail: [firstPage] });
  const trail = navigation.selection === selection ? navigation.trail : [firstPage];
  if (navigation.selection !== selection) setNavigation({ selection, trail });
  const { cursor, offset } = trail.at(-1) ?? firstPage;
  const scope = JSON.stringify([selection, cursor]);
  const [result, setResult] = useState<Result<Row> | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [settled, setSettled] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const active = useRef<AbortController | null>(null);

  const refresh = useCallback(async (background = false) => {
    if (!enabled || background && active.current) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    if (!background) {
      setFailure(null);
      setLoading(true);
    }
    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]);
      const page = await readRegisterWindow({ cursor, pageSize, scope: selection, signal, identity,
        readPage: nativeCursor => {
          const params = new URLSearchParams(query);
          if (!preview) params.set("limit", String(pageSize));
          if (nativeCursor) params.set("cursor", nativeCursor);
          return read(params, signal, preview);
        },
      });
      if (active.current === controller) {
        setResult({ ...page, selection, scope, offset });
        setFailure(null);
      }
    } catch (error) {
      if (active.current !== controller || controller.signal.aborted) return;
      const status = (error as { status?: number }).status;
      const denied = status === 401 || status === 403;
      if (denied) setResult(null);
      setFailure({ scope, denied, message: error instanceof Error ? error.message : "History could not be read.",
        firstPage: error instanceof RegisterWindowPositionError });
    } finally {
      if (active.current === controller) {
        active.current = null;
        setSettled(scope);
        setLoading(false);
      }
    }
  }, [enabled, cursor, pageSize, selection, scope, identity, query, read, preview, offset]);

  useEffect(() => {
    if (!enabled) return;
    const timer = window.setTimeout(() => void refresh(), new URLSearchParams(query).has("q") ? 300 : 0);
    return () => {
      window.clearTimeout(timer);
      active.current?.abort();
      active.current = null;
    };
  }, [enabled, query, refresh]);

  const issue = failure?.scope === scope ? failure : null;
  const pending = enabled && (loading || settled !== scope) && !issue;
  const visible = enabled && result?.selection === selection && (result.scope === scope || issue) ? result : null;
  const nextCursor = !issue && visible?.scope === scope ? visible.nextCursor : null;
  const hasPrevious = trail.length > 1;
  function retry() {
    if (issue?.firstPage && hasPrevious) setNavigation({ selection, trail: [firstPage] });
    else void refresh();
  }

  return {
    rows: visible?.rows ?? emptyRows,
    offset: visible?.offset ?? offset,
    page: trail.length,
    pending,
    issue,
    recovery: issue ? {
      label: issue.firstPage ? "Refresh first page" : "Retry",
      message: visible?.rows.length ? "Showing the last verified page. " + issue.message : issue.message,
      onRetry: retry,
    } : undefined,
    refresh,
    hasPrevious,
    hasNext: Boolean(nextCursor),
    next: () => {
      if (!pending && nextCursor && visible) setNavigation({ selection, trail: [...trail, { cursor: nextCursor, offset: offset + visible.rows.length }] });
    },
    previous: () => {
      if (!pending && !issue && hasPrevious) setNavigation({ selection, trail: trail.slice(0, -1) });
    },
    retry,
  };
}
