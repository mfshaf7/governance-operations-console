"use client";

import {useLayoutEffect,useRef} from "react";
import { TerasActionButton, TerasActionRow } from "./teras-action";
import {useRegisterPageSize,registerPageSizes} from "../console-integration/registers/use-register-page-size.ts";
import {TerasSelectControl} from "./teras-select-control";
import styles from "./teras-patterns.module.css";
import { TerasRecordMetaText } from "./teras-record-table";

// Navigation belongs to the register footer, outside its scrolling body.
// A missing total stays unknown; it is never inferred from a visible page.
export function TerasRegisterPagination({ label, offset, count, total, page, pending = false, unavailable = false, disabled = false,
  preferenceKey = label, hasPrevious, hasNext, onPrevious, onNext, onReset, recovery, nextLabel = "Next page", density = "normal", hideControls = false }: {
  preferenceKey?:string; label: string; offset: number; count: number; total?: number | null; page: number;
  pending?: boolean; unavailable?: boolean; disabled?:boolean; hasPrevious: boolean; hasNext: boolean;
  onPrevious: () => void; onNext: () => void; onReset?: () => void; nextLabel?: string;
  density?: "normal" | "compact";
  hideControls?: boolean;
  recovery?: { label: string; message: string; onRetry: () => void };
}) {
  const {pageSize,setPageSize}=useRegisterPageSize(preferenceKey);
  const navigationEmphasis = density === "compact" ? "primary" : "secondary";
  const navigation=useRef<HTMLElement|null>(null),resetKey=useRef("");
  useLayoutEffect(()=>{
    if(pending)return;const key=JSON.stringify([offset,pageSize]);if(resetKey.current===key)return;resetKey.current=key;
    const body=navigation.current?.closest('[data-register-footer="true"]')?.querySelector<HTMLElement>('[data-teras-register-body="true"]');
    if(body){body.scrollTop=0;for(const frame of body.querySelectorAll<HTMLElement>('[data-profile]'))frame.scrollTop=0;}
  },[offset,pageSize,pending]);
  return <nav ref={navigation} aria-label={`${label} pages`} aria-busy={pending} className={styles.registerPagination} data-density={density}>
    <TerasActionRow layout="split" end={hideControls ? undefined : <>
        <div className={styles.registerPageSize}><TerasRecordMetaText>Rows per page</TerasRecordMetaText><TerasSelectControl ariaLabel={`${label} rows per page`} placeholder="25" value={String(pageSize)} options={registerPageSizes.map(size=>({value:String(size),label:String(size)}))} onValueChange={value=>setPageSize(Number(value))} disabled={pending || disabled} menuPlacement="portal" /></div>
        {!recovery && onReset ? <TerasActionButton emphasis="secondary" disabled={pending || disabled} onClick={onReset}>Refresh first page</TerasActionButton> : null}
        <TerasActionButton emphasis={navigationEmphasis} disabled={pending || disabled || unavailable || !hasPrevious} onClick={onPrevious}>Previous</TerasActionButton>
        <TerasActionButton emphasis={navigationEmphasis} disabled={pending || disabled || unavailable || !hasNext} onClick={onNext}>{nextLabel}</TerasActionButton>
      </>}>
      {recovery && !pending ? (
        <TerasActionRow>
          <TerasActionButton emphasis="secondary" disabled={disabled} onClick={recovery.onRetry}>{recovery.label}</TerasActionButton>
          <div role="alert"><TerasRecordMetaText tone="danger">{recovery.message}</TerasRecordMetaText></div>
        </TerasActionRow>
      ) : (
        <div role="status"><TerasRecordMetaText>{pending ? "Loading page…" : unavailable ? "Page unavailable" : `${count ? `Showing ${offset + 1}–${offset + count}${total == null ? "" : ` of ${total}`}` : hasNext ? "No matches yet" : "No matches"} · Page ${page}`}</TerasRecordMetaText></div>
      )}
    </TerasActionRow>
  </nav>;
}
