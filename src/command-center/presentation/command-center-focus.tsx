"use client";

import {
  TerasContentTray,
  TerasDialog,
  TerasDialogMetadata,
  TerasEmptyState,
  TerasFieldStack,
  TerasList,
  TerasLoadingIndicator,
  TerasLoadingState,
  TerasReadoutField,
  TerasStatusPill,
  TerasTechnicalDetails,
  TerasWorkReference,
} from "@/teras";

import {
  ArrowUpRight,
  ChevronRight,
  Clock3,
  Info,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { deferredReviews, matchesAttention, priorityPages } from "../read-model/attention-window";
import { useAttentionWindow } from "./use-attention-window";
import { AttentionPageControls, AttentionPageState } from "./attention-page-controls";

import {
  ConsoleSurfaceActionGroup,
  ConsoleSurfaceButton,
  ConsoleSurfaceEmptyState,
  ConsoleSurfaceFilterBar,
  ConsoleSurfaceTechnicalDetails,
} from "../../console-shell/console-surface-controls";
import {
  consoleStatusCardClass,
  type ConsoleTone,
} from "../../console-shell/console-shell-status";
import type {
  CommandCenterAttentionCandidate,
  CommandCenterAttentionFreshness,
  CommandCenterAttentionSnapshot,
  CommandCenterAttentionUrgency,
} from "../read-model/command-center-attention";
import { attentionCandidateTone, attentionFreshnessTone } from "../read-model/attention-tone";
import { CommandCenterStatusDot } from "./command-center-presentation-support";
import styles from "./command-center-focus.module.css";
import { priorityExplanation, priorityMove, prioritySourceSubject, priorityTitle } from "./priority-view-model.ts";

function projectionTone(
  snapshot: CommandCenterAttentionSnapshot,
): ConsoleTone {
  if (snapshot.sources.some(source => source.source.freshness === "loading") && !snapshot.sources.some(source => source.source.freshness === "unavailable")) return "info";
  if (
    snapshot.sources.some(
      (source) => source.source.freshness === "unavailable",
    ) ||
    snapshot.issues.length > 0
  ) {
    return "danger";
  }

  if (
    snapshot.sources.some(
      (source) =>
        source.source.freshness === "stale" ||
        source.source.freshness === "unverified",
    )
  ) {
    return "stale";
  }

  return "ok";
}

function formatToken(value: string) {
  return value
    .split("-")
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ");
}

function formatTimestamp(value: string | null) {
  if (!value) {
    return "Not scheduled";
  }

  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) {
    return value;
  }

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
    year: "numeric",
  }).format(timestamp);
}

function timingLabel(candidate: CommandCenterAttentionCandidate) {
  if (candidate.dueAt) {
    return `Due ${formatTimestamp(candidate.dueAt)}`;
  }

  if (candidate.reviewAt) {
    return `Review ${formatTimestamp(candidate.reviewAt)}`;
  }

  return "No due window";
}

function sourcePostureLabel(freshness: CommandCenterAttentionFreshness) {
  if (freshness === "current") {
    return "Current";
  }

  return formatToken(freshness);
}

type AttentionUrgencyFilter =
  | "all"
  | CommandCenterAttentionUrgency;

const attentionUrgencyOptions = [
  { label: "All urgency", value: "all" },
  { label: "Critical", value: "critical" },
  { label: "High", value: "high" },
  { label: "Normal", value: "normal" },
  { label: "Low", value: "low" },
] as const satisfies readonly Readonly<{
  label: string;
  value: AttentionUrgencyFilter;
}>[];

function AttentionQueueRow({
  active,
  candidate,
  index,
  onSelect,
}: {
  active: boolean;
  candidate: CommandCenterAttentionCandidate;
  index: number;
  onSelect: () => void;
}) {
  const tone = attentionCandidateTone(candidate);

  return (
    <button
      aria-pressed={active}
      data-priority-id={candidate.candidateId}
      className={consoleStatusCardClass(
        tone,
        `${styles.queueRow} ${active ? styles.queueRowActive : ""}`,
      )}
      data-tone={tone}
      type="button"
      onClick={onSelect}
    >
      <span className={styles.queueRank}>
        {String(index + 1).padStart(2, "0")}
      </span>
      <span className={styles.queueCopy}>
        <span className={styles.queueRowHeader}>
          <span className={styles.toneDot} data-tone={tone}>
            <CommandCenterStatusDot tone={tone} />
          </span>
          <span>{formatToken(candidate.attentionClass)}</span>
        </span>
        <strong title={priorityTitle(candidate)}>
          {priorityTitle(candidate)}
        </strong>
        <small title={priorityMove(candidate)}>
          {priorityMove(candidate)}
        </small>
      </span>
      <span className={styles.queueSide}>
        <span>{formatToken(candidate.urgency)}</span>
        <small title={candidate.owner.label}>{candidate.owner.label}</small>
        <ChevronRight aria-hidden="true" size={15} />
      </span>
    </button>
  );
}

function SourceReferences({ title, references, empty }: {
  title: string;
  references: readonly string[];
  empty: string;
}) {
  return (
    <TerasContentTray title={title}>
      {references.length ? (
        <TerasList ariaLabel={title}>
          {references.map((reference, index) => (
            <TerasReadoutField key={`${index}:${reference}`} role="listitem" aria-label="Reference"
              fit="content" value={reference} />
          ))}
        </TerasList>
      ) : <TerasEmptyState>{empty}</TerasEmptyState>}
    </TerasContentTray>
  );
}

function SourceDetailsDialog({
  candidate,
  checking,
  onClose,
}: {
  candidate: CommandCenterAttentionCandidate | null;
  checking: boolean;
  onClose: () => void;
}) {
  const explanation = candidate ? priorityExplanation(candidate) : "";
  const subject = candidate ? prioritySourceSubject(candidate) : null;
  const referencesLabel = "Source and record references";
  return (
    <TerasDialog
      contentOverflow="auto"
      description="See why this item needs attention and where its information came from."
      kicker="Priority source"
      height="content"
      onClose={onClose}
      open={checking || Boolean(candidate)}
      title="Source and evidence"
      width="standard"
    >
      {checking ? <TerasLoadingState label="Checking source details…" /> : candidate && subject ? (
        <TerasFieldStack spacing="normal">
          <TerasContentTray
            kicker="Priority item"
            title={subject.reference ? <>
              <TerasWorkReference>{subject.reference}</TerasWorkReference>
              {subject.title ? ` - ${subject.title}` : null}
            </> : subject.title}
            description={explanation}
          />
          <TerasDialogMetadata ariaLabel="Source facts" items={[
            { label: "Source", value: candidate.owner.label },
            { label: "Freshness", value: <TerasStatusPill size="compact" tone={attentionFreshnessTone(candidate.source.freshness)}>
              {sourcePostureLabel(candidate.source.freshness)}
            </TerasStatusPill> },
            { label: "Observed", value: formatTimestamp(candidate.source.observedAt) },
          ]} />
          <TerasTechnicalDetails summary={referencesLabel} items={[]}>
            <TerasDialogMetadata ariaLabel={referencesLabel} items={[
              { label: "Authority", value: candidate.source.authority },
              ...(explanation !== candidate.reason ? [{ label: "Original source explanation", value: candidate.reason }] : []),
              {
                label: "Source mode",
                value: formatToken(candidate.source.mode),
              },
              {
                label: "Version",
                value: candidate.source.version,
              },
              {
                label: "Projected",
                value: formatTimestamp(candidate.source.projectedAt),
              },
              { label: "Record last changed", value: candidate.subject.updatedAt ? formatTimestamp(candidate.subject.updatedAt) : "Not supplied by the source" },
              {
                label: "Subject ref",
                value: candidate.subject.ref,
              },
              {
                label: "Required move ref",
                value: candidate.requiredMove.id,
              },
              {
                label: "Source reference",
                value: candidate.owner.ref,
              },
              {
                label: "Source ref",
                value: candidate.source.ref,
              },
            ]} />
          </TerasTechnicalDetails>
          <SourceReferences title="Evidence" references={candidate.evidenceRefs} empty="No evidence references recorded." />
          <SourceReferences title="Receipts" references={candidate.receiptRefs} empty="No receipt references recorded." />
        </TerasFieldStack>
      ) : null}
    </TerasDialog>
  );
}

function PriorityDetail({
  candidate,
  onOpen,
  onOpenSource,
}: {
  candidate: CommandCenterAttentionCandidate | null;
  onOpen: (candidate: CommandCenterAttentionCandidate) => void;
  onOpenSource: (candidate: CommandCenterAttentionCandidate) => void;
}) {
  return (
    <section aria-label="Selected priority" className={`${styles.view} ${styles.priorityView}`}>
      {candidate ? (
        <>
          <header
            className={styles.priorityHeader}
            data-tone={attentionCandidateTone(candidate)}
          >
            <div className={styles.priorityEyebrow}>
              <span
                className={styles.toneDot}
                data-tone={attentionCandidateTone(candidate)}
              >
                <CommandCenterStatusDot tone={attentionCandidateTone(candidate)} />
              </span>
              <span>{formatToken(candidate.attentionClass)}</span>
              <span>{formatToken(candidate.urgency)}</span>
              <span>{sourcePostureLabel(candidate.source.freshness)}</span>
            </div>
            <h3>{priorityTitle(candidate)}</h3>
            <p>{priorityExplanation(candidate)}</p>
          </header>

          <div className={styles.requiredMove} role="group" aria-label="Required move">
            <div>
              <span>Required move</span>
              <strong>{priorityMove(candidate)}</strong>
            </div>
            <span className={styles.timing}>
              <Clock3 aria-hidden="true" size={14} />
              {timingLabel(candidate)}
            </span>
          </div>

          <ConsoleSurfaceTechnicalDetails
            items={[
              {
                label: "Responsible component",
                value: candidate.owner.label,
              },
              {
                label: "Authority",
                value: candidate.source.authority,
              },
              {
                label: "Projection",
                meta: formatToken(candidate.source.mode),
                tone: attentionFreshnessTone(candidate.source.freshness),
                value: sourcePostureLabel(candidate.source.freshness),
              },
              { label: "Record last changed", value: candidate.subject.updatedAt ? formatTimestamp(candidate.subject.updatedAt) : "Not supplied by the source" },
              {
                label: "Subject ref",
                value: candidate.subject.ref,
              },
            ]}
          />

          <div className={styles.priorityActions}>
            {candidate.route.availability === "unavailable" ? (
              <p className={styles.routeUnavailable}>
                {candidate.route.unavailableReason}
              </p>
            ) : (
              <span />
            )}
            <ConsoleSurfaceActionGroup align="end">
              <ConsoleSurfaceButton
                icon={<Info aria-hidden="true" size={14} />}
                variant="secondary"
                onClick={() => onOpenSource(candidate)}
              >
                Source details
              </ConsoleSurfaceButton>
              <ConsoleSurfaceButton
                disabled={candidate.route.availability === "unavailable"}
                icon={<ArrowUpRight aria-hidden="true" size={14} />}
                title={candidate.route.unavailableReason ?? undefined}
                variant="primary"
                onClick={() => onOpen(candidate)}
              >
                {candidate.route.label}
              </ConsoleSurfaceButton>
            </ConsoleSurfaceActionGroup>
          </div>
        </>
      ) : (
        <ConsoleSurfaceEmptyState
          detail="Select an source-projected move from the attention queue."
          title="No selected priority"
        />
      )}
    </section>
  );
}

// The page unmounts during verification. Save its position, never its rows.
// A new filter, a different page or a failed read starts from the top.
function useQueuePosition(pageKey: string, reset: boolean) {
  const position = useRef<{ key: string; top: number; focused?: string } | null>(null);
  useEffect(() => {
    if (reset) position.current = null;
  }, [reset]);
  return useCallback((list: HTMLDivElement | null) => {
    if (!list) return;
    const saved = position.current;
    position.current = null;
    if (saved?.key === pageKey) {
      list.scrollTop = saved.top;
      if (saved.focused && document.activeElement === document.body) {
        const row = Array.from(list.querySelectorAll<HTMLElement>("[data-priority-id]"))
          .find(item => item.dataset.priorityId === saved.focused);
        row?.focus({ preventScroll: true });
        row?.scrollIntoView({ block: "nearest", behavior: "instant" });
      }
    }
    return () => {
      const active = document.activeElement;
      position.current = {
        key: pageKey,
        top: list.scrollTop,
        focused: active instanceof HTMLElement && list.contains(active) ? active.dataset.priorityId : undefined,
      };
    };
  }, [pageKey]);
}

export function CommandCenterFocus({
  onOpenCandidate,
  onSelectCandidate,
  selectedCandidate,
  snapshot,
}: {
  onOpenCandidate: (candidate: CommandCenterAttentionCandidate) => void;
  onSelectCandidate: (candidate: CommandCenterAttentionCandidate | null) => void;
  selectedCandidate: CommandCenterAttentionCandidate | null;
  snapshot: CommandCenterAttentionSnapshot;
}) {
  const [searchValue, setSearchValue] = useState("");
  // Keep only identity across a page read. A previous row cannot supply
  // details or authorize an action while its replacement is being checked.
  const [preferredId, setPreferredId] = useState(selectedCandidate?.candidateId);
  const [sourceDialogId, setSourceDialogId] = useState<string>();
  const [urgencyFilter, setUrgencyFilter] =
    useState<AttentionUrgencyFilter>("all");
  const sourceTone = projectionTone(snapshot);
  const degradedSourceCount = snapshot.sources.filter(
    (source) => source.source.freshness !== "current",
  ).length;
  const loadingSourceCount = snapshot.sources.filter(source => source.source.freshness === "loading").length;
  const projectionPostureLabel =
    snapshot.issues.length > 0
      ? `${snapshot.issues.length} projection ${
          snapshot.issues.length === 1 ? "issue" : "issues"
        }`
      : loadingSourceCount > 0
        ? `${loadingSourceCount} ${loadingSourceCount === 1 ? "source" : "sources"} loading`
      : degradedSourceCount > 0
        ? `${degradedSourceCount} ${degradedSourceCount === 1 ? "source needs" : "sources need"} review`
        : `${snapshot.sources.length} sources current`;
  const normalizedSearch = searchValue.trim().toLowerCase();
  const paged = Boolean(priorityPages(snapshot)) || deferredReviews(snapshot).length > 0;
  const filter = {query:normalizedSearch,urgency:urgencyFilter};
  const priorities = useAttentionWindow(paged ? snapshot : undefined, filter);
  const filteredCandidates = paged ? priorities.value?.rows ?? [] : snapshot.candidates.filter(item=>matchesAttention(item,filter));
  const count = priorities.value?.total ?? filteredCandidates.length;
  const checking = paged && !priorities.value && !priorities.failed;
  const active = filteredCandidates.find(item => item.candidateId === preferredId)
    ?? filteredCandidates[0] ?? null;
  const pageKey = JSON.stringify([normalizedSearch, urgencyFilter, priorities.value?.offset ?? 0]);
  const queueRef = useQueuePosition(pageKey, !checking && !active);
  const activeId = active?.candidateId;
  useEffect(() => {
    if (checking) return;
    setPreferredId(activeId);
    if (sourceDialogId !== activeId) setSourceDialogId(undefined);
  }, [checking, activeId, sourceDialogId]);
  useEffect(() => {
    if (activeId !== selectedCandidate?.candidateId) onSelectCandidate(active);
  }, [active, activeId, selectedCandidate, onSelectCandidate]);
  return (
    <div className={styles.root} role="region" aria-label="Operator priority">
      <header className={styles.header}>
        <div className={styles.headerCopy}>
          <p>Command Center Focus</p>
          <h2>Operator priority</h2>
          <span>Prioritized actions from connected workflow services. Source details retain the original facts.</span>
        </div>
        <div className={styles.projectionPosture} data-tone={sourceTone}>
          <span className={styles.toneDot} data-tone={sourceTone}>
            <CommandCenterStatusDot tone={sourceTone} />
          </span>
          <span>
            {loadingSourceCount > 0 ? <TerasLoadingIndicator /> : null}
            {projectionPostureLabel}
          </span>
        </div>
      </header>

      <div className={styles.deck}>
        <div className={styles.filterRow}>
          <ConsoleSurfaceFilterBar
            filters={[
              {
                label: "Urgency",
                onChange: (value) =>
                  setUrgencyFilter(value as AttentionUrgencyFilter),
                options: attentionUrgencyOptions,
                value: urgencyFilter,
              },
            ]}
            onSearchChange={setSearchValue}
            searchPlaceholder="Search priorities"
            searchValue={searchValue}
          />
        </div>

        <section
          className={`${styles.view} ${styles.attentionView}`}
          aria-label="Priority list"
          data-page-failed={priorities.failed}
          ref={priorities.panel}
          tabIndex={-1}
        >
          <header className={styles.viewHeader}>
            <div>
              <p>Needs attention</p>
              <h3>{paged && !priorities.value ? "Priorities" : count === 1 ? "1 matching priority" : count + " matching priorities"}</h3>
              <span>
                Ordered by urgency, observation freshness and responsible component.
              </span>
            </div>
            {paged && !priorities.value ? null : <span className={styles.visibleCount}>
              {paged && priorities.value && count > filteredCandidates.length
                ? (priorities.value.offset+1) + "–" + (priorities.value.offset+filteredCandidates.length) + " of " + count
                : count + " listed"}
            </span>}
          </header>
          {paged && !priorities.value ? <AttentionPageState page={priorities} /> : loadingSourceCount > 0 && !snapshot.candidates.length && !paged ? <TerasLoadingState label="Checking required actions…" /> : filteredCandidates.length > 0 ? (
            <div className={styles.queueViewport} key={pageKey} ref={queueRef}>
              {filteredCandidates.map((candidate, index) => (
                <AttentionQueueRow
                  active={
                    candidate.candidateId ===
                    active?.candidateId
                  }
                  candidate={candidate}
                  index={(priorities.value?.offset ?? 0) + index}
                  key={candidate.candidateId}
                  onSelect={() => {
                    setPreferredId(candidate.candidateId);
                    onSelectCandidate(candidate);
                  }}
                />
              ))}
              <AttentionPageControls page={priorities} />
            </div>
          ) : (
            <ConsoleSurfaceEmptyState
              detail="Adjust the search or urgency filter to see other priorities."
              title="No matching priorities"
            />
          )}
        </section>

        {!priorities.failed && (
          <PriorityDetail
            candidate={active}
            onOpen={onOpenCandidate}
            onOpenSource={item => setSourceDialogId(item.candidateId)}
          />
        )}
      </div>

      <SourceDetailsDialog
        candidate={sourceDialogId === activeId ? active : null}
        checking={checking && sourceDialogId !== undefined}
        onClose={() => setSourceDialogId(undefined)}
      />
    </div>
  );
}
