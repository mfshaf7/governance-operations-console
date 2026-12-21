"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  readRegisterWindow,
  RegisterWindowPositionError,
} from "../../../console-integration/registers/read-register-window.ts";
import { useRegisterPageSize } from "../../../console-integration/registers/use-register-page-size.ts";

type Position = { cursor: string | null; offset: number };
type PageData<Row> = { countCursor?: string | null; counts?: Record<string, number>; rows: Row[]; nextCursor: string | null };
type Opening = {counts: Record<string, number>; countCursor: string | null};
type Result<Row> = Position & {key: string; pageNumber: number; opening?: Opening; rows: Row[]; nextCursor: string | null};
type Failure = { scope: string; message: string; accessDenied: boolean; needsFirstPage: boolean };
type RepositoryPageRead<Row> = (
  query: URLSearchParams,
  selectionKey: string,
  signal: AbortSignal,
) => Promise<PageData<Row>>;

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

  const lastVerified = useRef(result);
  lastVerified.current = result;
  const restored = useRef<string | null>(null);
  const refresh = useCallback(async (reason: "refresh" | "navigation" | "background" = "refresh") => {
    const background = reason === "background";
    if (!enabled || background && active.current) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    if (!background) setLoading(true);

    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(80_000)]);
      let counts: Record<string, number> | undefined;
      let countCursor: string | null | undefined;
      let accumulate = cursor === null;
      const window = await readRegisterWindow<Row>({
        skipEmptyPages: true, continueSearch: true,
        cursor, pageSize, scope: key, signal, identity,
        readPage: async (nativeCursor) => {
          const { query, ...filters } = JSON.parse(selectionKey) as Record<string, string>;
          const params = new URLSearchParams({ q: query, ...filters });
          if (nativeCursor) params.set("cursor", nativeCursor);
          const page = await readPage(params, JSON.stringify({query:query.toLowerCase(),...filters}), signal);
          if (!page.counts) accumulate = false;
          if (accumulate && page.counts) {
            counts ??= {};
            for (const [status,count] of Object.entries(page.counts)) counts[status] = (counts[status] ?? 0) + count;
            countCursor = page.countCursor;
          }
          return page;
        },
      });
      if (active.current !== controller) return;
      const previous = lastVerified.current;
      // A source cursor can point beyond the last match. If Next beats the
      // count, finish the search without replacing the last page with a blank.
      if (cursor && !window.rows.length && !window.nextCursor &&
          previous?.key === key && previous.nextCursor === cursor) {
        restored.current = JSON.stringify([key, previous.cursor]);
        setResult({...previous, nextCursor:null});
        setFailure(null);
        setPosition(current => ({key, history:current.history.slice(0,-1)}));
        return;
      }
      // The opening counts and their continuation belong to the search.
      // Keep them stable while paging so a count in progress can finish.
      const seed = accumulate && counts ? {counts, countCursor: countCursor ?? null} : undefined;
      const prior = previous?.key === key ? previous.opening : undefined;
      const reuse = reason !== "refresh" && prior &&
        (cursor !== null || JSON.stringify(prior) === JSON.stringify(seed));
      setResult({key, cursor, offset, pageNumber:history.length, opening:reuse ? prior : seed,
        rows:window.rows, nextCursor:window.nextCursor});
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
        needsFirstPage: error instanceof RegisterWindowPositionError || status === 409 || (status === 400 && cursor !== null),
      });
    } finally {
      if (active.current === controller) {
        active.current = null;
        setSettledScope(restored.current ?? scope);
        setLoading(false);
      }
    }
  }, [enabled, key, selectionKey, scope, cursor, offset, pageSize, history.length, readPage, identity]);

  // A count can finish while navigating. Denial applies to the current
  // page without restarting the count for each cursor.
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const deny = useCallback(() => {
    const scope = currentScope.current;
    active.current?.abort();
    active.current = null;
    setResult(null);
    setSettledScope(scope);
    setLoading(false);
    setFailure({scope, message:"Check your access before reading this register again.", accessDenied:true, needsFirstPage:false});
  }, []);

  const latestRefresh = useRef(refresh);
  latestRefresh.current = refresh;
  useEffect(() => {
    const alreadyRead = restored.current === scope;
    restored.current = null;
    if (!enabled) { setResult(null); return; }
    // A restored page skips the initial read, but must still cancel any
    // subsequent refresh when the register closes or the selection changes.
    const timer = alreadyRead ? undefined
      : window.setTimeout(() => void refresh("navigation"), !JSON.parse(selectionKey).query ? 0 : 200);
    return () => {
      window.clearTimeout(timer);
      const previous = active.current;
      active.current = null;
      previous?.abort();
    };
  }, [enabled, refresh, selectionKey, scope]);
  useEffect(() => {
    if (!enabled) return;
    const refreshVisiblePage = () => {
      if (document.visibilityState === "visible") void latestRefresh.current("background");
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
  // A page change can keep the verified window for this selection. Never
  // carry rows across a new query, filters, page size, disable or denial.
  const visible = enabled && !issue?.accessDenied && result?.key === key &&
    (result.cursor === cursor || pending || issue) ? result : null;
  const retained = Boolean(visible && issue);
  const nextCursor = visible?.nextCursor ?? null;

  function first() {
    if (history.length > 1) setPosition({ key, history: [firstPage] });
    else void refresh();
  }

  return {
    opening: visible?.opening, deny,
    invalidPosition: Boolean(issue?.needsFirstPage),
    records: visible?.rows ?? emptyRows,
    loading: pending,
    error: issue?.message ?? null,
    accessDenied: issue?.accessDenied ?? false,
    retained,
    offset: visible?.offset ?? offset,
    pageNumber: visible?.pageNumber ?? history.length,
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
