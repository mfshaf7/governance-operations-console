"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type UIEvent } from "react";

// A timeline signals demand. Its owner binds the request to its current scope,
// validates the response and retains selection. Suspend load while busy or failed.
export function useTimelineContinuation({
  count, cursor, load, emptyPage = false, offset = 0,
}: {
  count: number;
  offset?: number;
  cursor?: string | null;
  load?: () => unknown;
  emptyPage?: boolean;
}) {
  const list = useRef<HTMLOListElement>(null);
  const [fits, setFits] = useState(false);
  const total = count + offset;
  const anchor = useRef<{row: Element; top: number; tail: Element | null} | null>(null);
  const lastRequest = useRef<{ cursor: string; count: number } | null>(null);
  useLayoutEffect(() => {
    const el = list.current;
    const region = el?.parentElement;
    if (!cursor || !el || !region) {
      setFits(Boolean(cursor && !count));
      return;
    }
    // Measure against the whole region. A fallback button can shorten the list.
    const measure = () => {
      const fullHeight = el.scrollHeight + el.offsetHeight - el.clientHeight;
      setFits(region.clientHeight > 0 && fullHeight <= region.clientHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(region);
    return () => observer.disconnect();
  }, [cursor, count]);

  const [manual, setManual] = useState(false);
  useLayoutEffect(() => {
    const previous = lastRequest.current;
    const el = list.current;
    const saved = anchor.current;
    if (previous && previous.cursor !== cursor) {
      // Merged sources may insert before the visible rows. Rolling windows may
      // evict rows above them. Correct only the distance the browser did not.
      if (el && saved && saved.row.parentElement === el) {
        const shift = saved.row.getBoundingClientRect().top - el.getBoundingClientRect().top - saved.top;
        if (Math.abs(shift) > 1) el.scrollTop += shift;
      }
      anchor.current = null;
    }
    if (!cursor) {
      lastRequest.current = null;
      setManual(false);
    } else if (previous && previous.cursor !== cursor) {
      // A page containing only duplicates cannot create another scroll gesture.
      setManual(total <= previous.count || Boolean(el && saved?.tail === el.lastElementChild &&
        el.scrollHeight - el.clientHeight - el.scrollTop <= 1));
    }
  }, [cursor, total]);

  const request = () => {
    if (!load || !cursor || lastRequest.current?.cursor === cursor) return;
    const el = list.current;
    if (el) {
      const top = el.getBoundingClientRect().top;
      const row = Array.from(el.children).find(item => item.getBoundingClientRect().bottom > top + 1);
      if (row) anchor.current = { row, top: row.getBoundingClientRect().top - top, tail: el.lastElementChild };
    }
    lastRequest.current = { cursor, count: total };
    load();
  };
  // Only the first short page can advance without user input.
  useEffect(() => {
    if (fits && !emptyPage && !lastRequest.current) request();
  });

  const fallback = Boolean(load && cursor && (emptyPage || manual || (fits && lastRequest.current)));
  const automatic = Boolean(load && cursor && !fallback);
  return {
    fallback,
    resume: request,
    canScroll: automatic && !fits,
    timeline: {
      ref: list,
      onScroll: automatic ? ({currentTarget: el}: UIEvent<HTMLOListElement>) => {
        if (el.scrollTop > 0 && el.scrollHeight - el.clientHeight - el.scrollTop <= 1) request();
      } : undefined,
      onFocus: automatic ? ({currentTarget, target}: FocusEvent<HTMLOListElement>) => {
        if (currentTarget.lastElementChild?.contains(target) && target.matches(":focus-visible")) request();
      } : undefined,
    },
  };
}
