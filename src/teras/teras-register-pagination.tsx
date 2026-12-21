"use client";

import {useLayoutEffect,useRef} from "react";
import { TerasActionButton, TerasActionRow } from "./teras-action";
import {useRegisterPageSize,registerPageSizes} from "../console-integration/registers/use-register-page-size.ts";
import {TerasSelectControl} from "./teras-select-control";
import styles from "./teras-patterns.module.css";
import { TerasLoadingState } from "./teras-loading-state";
import { TerasReadFailure } from "./teras-empty-state";
import { TerasRecordMetaText } from "./teras-record-table";

type RegisterRecovery = { label: string; message: string; onRetry: () => void };

function retryRegister(button: HTMLButtonElement, retry: () => void) {
  // The action disappears while loading. Keep keyboard focus in this register.
  const panel = button.closest("[data-register-density]");
  panel?.querySelector<HTMLElement>("[data-teras-register-body]")?.focus({ preventScroll: true });
  retry();
}

// Only visible, authorized rows justify a footer during a read failure.
export function registerReadRecovery(count: number, failure: RegisterRecovery | undefined,
  { title, denied = false, disabled = false, pending = false }: {
    title: string; denied?: boolean; disabled?: boolean; pending?: boolean;
  }) {
  if (!failure || (count > 0 && !denied)) return { body: null, footer: failure };
  return {
    body: <TerasReadFailure label={denied ? "Access denied" : title}
      detail={denied ? "Check your sign-in or permissions." : failure.message}
      action={<TerasActionButton emphasis="secondary" disabled={disabled} busy={pending}
        onClick={event => retryRegister(event.currentTarget, failure.onRetry)}>
        {denied ? "Check access again" : failure.label}
      </TerasActionButton>} />,
    footer: undefined,
  };
}

// Navigation belongs to the register footer, outside its scrolling body.
// A missing total stays unknown; it is never inferred from a visible page.
export function TerasRegisterPagination({ label, offset, count, total, page, pending = false, showProgress = false, unavailable = false, disabled = false,
  preferenceKey = label, hasPrevious, hasNext, onPrevious, onNext, onReset, recovery, nextLabel = "Next page", density = "normal", hideControls = false }: {
  preferenceKey?:string; label: string; offset: number; count: number; total?: number | null; page: number;
  /** The footer owns the wait when a verified page stays on screen. */
  showProgress?: boolean;
  pending?: boolean; unavailable?: boolean; disabled?:boolean; hasPrevious: boolean; hasNext: boolean;
  onPrevious: () => void; onNext: () => void; onReset?: () => void; nextLabel?: string;
  density?: "normal" | "compact";
  hideControls?: boolean;
  recovery?: RegisterRecovery;
}) {
  const {pageSize,setPageSize}=useRegisterPageSize(preferenceKey);
  const navigationEmphasis = density === "compact" ? "primary" : "secondary";
  const navigation=useRef<HTMLElement|null>(null),resetKey=useRef("");
  useLayoutEffect(()=>{
    if(pending)return;const key=JSON.stringify([offset,pageSize]);if(resetKey.current===key)return;resetKey.current=key;
    const body=navigation.current?.closest('[data-register-footer="true"]')?.querySelector<HTMLElement>('[data-teras-register-body="true"]');
    if(body){body.scrollTop=0;for(const frame of body.querySelectorAll<HTMLElement>('[data-profile]'))frame.scrollTop=0;}
  },[offset,pageSize,pending]);
  // A busy ancestor can defer the live announcement until the new page has already arrived.
  return <nav ref={navigation} aria-label={`${label} pages`} aria-busy={showProgress ? undefined : pending} className={styles.registerPagination} data-density={density}>
    <TerasActionRow layout="split" end={hideControls ? undefined : <>
        <div className={styles.registerPageSize}><TerasRecordMetaText>Rows per page</TerasRecordMetaText><TerasSelectControl ariaLabel={`${label} rows per page`} placeholder="25" value={String(pageSize)} options={registerPageSizes.map(size=>({value:String(size),label:String(size)}))} onValueChange={value=>setPageSize(Number(value))} disabled={pending || disabled} menuPlacement="portal" /></div>
        {!recovery && onReset ? <TerasActionButton emphasis="secondary" disabled={pending || disabled} onClick={onReset}>Refresh first page</TerasActionButton> : null}
        <TerasActionButton emphasis={navigationEmphasis} disabled={pending || disabled || unavailable || !hasPrevious} onClick={onPrevious}>Previous</TerasActionButton>
        <TerasActionButton emphasis={navigationEmphasis} disabled={pending || disabled || unavailable || !hasNext} onClick={onNext}>{nextLabel}</TerasActionButton>
      </>}>
      {recovery && !pending ? (
        <TerasActionRow>
          <TerasActionButton emphasis="secondary" disabled={disabled} onClick={event => retryRegister(event.currentTarget, recovery.onRetry)}>{recovery.label}</TerasActionButton>
          <div role="alert"><TerasRecordMetaText tone="danger">{recovery.message}</TerasRecordMetaText></div>
        </TerasActionRow>
      ) : (
        <div role={pending && showProgress ? undefined : "status"}><TerasRecordMetaText>{pending ? (showProgress ? <TerasLoadingState compact label="Loading page…" /> : "Loading page…") : unavailable ? "Page unavailable" : `${count ? `Showing ${offset + 1}–${offset + count}${total == null ? "" : ` of ${total}`}` : hasNext ? "No matches yet" : "No matches"} · Page ${page}`}</TerasRecordMetaText></div>
      )}
    </TerasActionRow>
  </nav>;
}
