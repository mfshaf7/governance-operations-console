"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  readRegisterWindow,
  RegisterWindowPositionError,
} from "../../../console-integration/registers/read-register-window.ts";
import { useRegisterPageSize } from "../../../console-integration/registers/use-register-page-size.ts";

type Position = { cursor: string | null; offset: number };
type Result<Row> = Position & { key: string; rows: Row[]; nextCursor: string | null };
type Failure = { scope: string; message: string; accessDenied: boolean; needsFirstPage: boolean };
type RepositoryPageRead<Row> = (
  query: URLSearchParams,
  selectionKey: string,
  signal: AbortSignal,
) => Promise<{ rows: Row[]; nextCursor: string | null }>;

const emptyRows: never[] = [];
const firstPage: Position = { cursor: null, offset: 0 };

export async function readRepositoryPageResponse(url: string, query: URLSearchParams, signal: AbortSignal) {
  const response = await fetch(`${url}?${query}`, { cache: "no-store", signal });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw Object.assign(new Error(typeof body?.error === "string" ? body.error : "The register could not be read."), {
      status: response.status,
    });
  }
  return body;
}

export function useRepositoryPage<Row>(options: {
  enabled: boolean;
  label: string;
  selection: Record<string, string>;
  readPage: RepositoryPageRead<Row>;
  identity: (row: Row) => string;
}) {
  const { enabled, label, selection, readPage, identity } = options;
  const { pageSize } = useRegisterPageSize(label);
  const selectionKey = JSON.stringify(selection);
  const key = JSON.stringify([selectionKey, pageSize]);
  const [position, setPosition] = useState({ key, history: [firstPage] });
  if (position.key !== key) setPosition({ key, history: [firstPage] });
  const history = position.key === key ? position.history : [firstPage];
  const entry = history.at(-1) ?? firstPage;
  const { cursor, offset } = entry;
  const scope = JSON.stringify([key, cursor]);
  const [result, setResult] = useState<Result<Row> | null>(null);
  const [settledScope, setSettledScope] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [failure, setFailure] = useState<Failure | null>(null);
  const active = useRef<AbortController | null>(null);

  const refresh = useCallback(async (background = false) => {
    if (!enabled || background && active.current) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    if (!background) setLoading(true);

    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(80_000)]);
      const window = await readRegisterWindow({
        cursor, pageSize, scope: key, signal, identity,
        readPage: (nativeCursor) => {
          const { query, ...filters } = JSON.parse(selectionKey) as Record<string, string>;
          const params = new URLSearchParams({ q: query, ...filters });
          if (nativeCursor) params.set("cursor", nativeCursor);
          return readPage(params, selectionKey, signal);
        },
      });
      if (active.current !== controller) return;
      setResult({ key, cursor, offset, rows: window.rows, nextCursor: window.nextCursor });
      setFailure(null);
    } catch (error) {
      if (active.current !== controller || controller.signal.aborted) return;
      const status = (error as { status?: number }).status;
      const accessDenied = status === 401 || status === 403;
      if (accessDenied) setResult(null);
      setFailure({
        scope,
        message: error instanceof Error ? error.message : "The register could not be read.",
        accessDenied,
        needsFirstPage: error instanceof RegisterWindowPositionError,
      });
    } finally {
      if (active.current === controller) {
        active.current = null;
        setSettledScope(scope);
        setLoading(false);
      }
    }
  }, [enabled, key, selectionKey, scope, cursor, offset, pageSize, readPage, identity]);

  const latestRefresh = useRef(refresh);
  latestRefresh.current = refresh;
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setTimeout(() => void refresh(), 200);
    return () => {
      window.clearTimeout(timer);
      const previous = active.current;
      active.current = null;
      previous?.abort();
    };
  }, [enabled, refresh]);
  useEffect(() => {
    if (!enabled) return;
    const refreshVisiblePage = () => {
      if (document.visibilityState === "visible") void latestRefresh.current(true);
    };
    const timer = window.setInterval(refreshVisiblePage, 30_000);
    document.addEventListener("visibilitychange", refreshVisiblePage);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshVisiblePage);
    };
  }, [enabled]);

  const issue = failure?.scope === scope ? failure : null;
  const pending = enabled && (loading || settledScope !== scope);
  const visible = enabled && result?.key === key && (result.cursor === cursor || issue && !issue.accessDenied)
    ? result : null;
  const retained = Boolean(visible && issue);
  const nextCursor = visible?.cursor === cursor ? visible.nextCursor : null;

  function first() {
    if (history.length > 1) setPosition({ key, history: [firstPage] });
    else void refresh();
  }

  return {
    records: visible?.rows ?? emptyRows,
    loading: pending,
    error: issue?.message ?? null,
    accessDenied: issue?.accessDenied ?? false,
    retained,
    offset: visible?.offset ?? offset,
    pageNumber: history.length,
    nextCursor,
    hasPrevious: history.length > 1,
    refresh,
    retry: issue?.needsFirstPage ? first : () => void refresh(),
    retryLabel: issue?.needsFirstPage ? "Refresh first page" : "Retry",
    next: () => {
      if (nextCursor && visible && !pending && !issue) {
        setPosition({ key, history: [...history, { cursor: nextCursor, offset: offset + visible.rows.length }] });
      }
    },
    previous: () => {
      if (history.length > 1 && !pending && !issue) setPosition({ key, history: history.slice(0, -1) });
    },
  };
}
