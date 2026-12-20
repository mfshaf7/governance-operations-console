"use client";

import { TerasContentFrame, TerasLoadingState, TerasReadFailure, TerasRecordMetaText } from "@/teras";
import { ConsoleSurfaceActionGroup, ConsoleSurfaceButton } from "../../console-shell/console-surface-controls";
import { attentionPageSize } from "../read-model/attention-window";
import type { useAttentionWindow } from "./use-attention-window";

type Page = { page: ReturnType<typeof useAttentionWindow> };

export function AttentionPageState({ page }: Page) {
  if (!page.failed) return <TerasLoadingState label="Checking priorities…" />;
  return (
    <TerasContentFrame variant="single-region">
      <TerasReadFailure
        label="Priorities unavailable"
        detail="Could not confirm these priorities. Try again."
        onRetry={page.retry}
      />
    </TerasContentFrame>
  );
}

export function AttentionPageControls({ page }: Page) {
  if (!page.value || page.value.total <= attentionPageSize) return null;
  const { offset, rows, total } = page.value;
  return (
    <ConsoleSurfaceActionGroup align="end">
      <div role="status">
        <TerasRecordMetaText>
          Page {1 + offset / attentionPageSize} of {Math.ceil(total / attentionPageSize)}
        </TerasRecordMetaText>
      </div>
      <ConsoleSurfaceButton disabled={!offset} onClick={page.previous}>Previous</ConsoleSurfaceButton>
      <ConsoleSurfaceButton disabled={offset + rows.length >= total} onClick={page.next}>Next</ConsoleSurfaceButton>
    </ConsoleSurfaceActionGroup>
  );
}
