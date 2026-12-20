"use client";

import { useEffect, useMemo, useState } from "react";

import {
  TerasFullscreenSurfaceFrame,
  TerasEmptyState,
  TerasActionButton,
  TerasContentFrame,
  TerasReadFailure,
  TerasLoadingState,
  TerasModalShell,
  TerasSurfaceNav,
  TerasSurfaceNavButton,
  TerasSurfaceSummaryHeader,
} from "@/teras";
import type {
  ConsoleEntryIntent,
  ConsoleSurfaceEntryIntent,
} from "../../../console-architecture";

import type {
  OperationWorkbenchPathLabel,
} from "../../../operation-workbench/operation-workbench-domain-registry";
import type {
  LifecycleTransitionRouteId,
} from "../../model/lifecycle-transition-types";
import type {
  LifecycleTransitionProjection,
} from "../../read-model/lifecycle-transition-projection-types";
import type {
  LifecycleTransitionRuntimePosture,
} from "../../live-runtime/lifecycle-transition-live-types";
import {
  buildLifecycleTransitionRouteOverviews,
} from "../lifecycle-transition-overview-view-model";
import {useHandoffCounts} from "./use-handoff-page";
import { LifecycleTransitionsWorkspaceSurface } from "./lifecycle-transitions-workspace-surface";
import {
  lifecycleTransitionWorkspaceMetrics,
  lifecycleTransitionRouteNavLabel,
  lifecycleTransitionWorkspaceStatus,
} from "./lifecycle-transitions-workspace-view-model";
import { resolveLifecycleTransitionResume } from "../../routing/lifecycle-transition-resume";

export function LifecycleTransitionsWorkspace({
  entryIntent,
  onClose,
  onOpenWorkbenchSurface,
  runtimePosture,
  transitions,
}: {
  entryIntent?: ConsoleEntryIntent | null;
  onClose: () => void;
  onOpenWorkbenchSurface: (
    surfaceLabel: OperationWorkbenchPathLabel,
    focusIntent?: ConsoleSurfaceEntryIntent | null,
  ) => void;
  runtimePosture: LifecycleTransitionRuntimePosture | null;
  transitions: readonly LifecycleTransitionProjection[];
}) {
  const counts=useHandoffCounts(runtimePosture,transitions);
  const routes = useMemo(
    () => buildLifecycleTransitionRouteOverviews(transitions,counts.value),
    [transitions,counts.value],
  );
  const resume = useMemo(
    () =>
      resolveLifecycleTransitionResume({
        entryIntent,
        runtimePosture,
        transitions,
      }),
    [entryIntent, runtimePosture, transitions],
  );
  const [activeRouteId, setActiveRouteId] =
    useState<LifecycleTransitionRouteId>(routes[0].routeId);
  const activeRoute =
    routes.find((route) => route.routeId === activeRouteId) ?? routes[0];

  useEffect(() => {
    if (resume.state !== "ready") {
      return;
    }
    setActiveRouteId(resume.routeId);
  }, [resume]);

  return (
    <TerasModalShell
      agentHost
      bodyLayout="fill"
      description="Track handoffs between workspaces and open the record that owns the next step."
      height="fill"
      kicker="Lifecycle Transitions"
      onClose={onClose}
      surfaceId="lifecycle-transitions-workspace"
      title="Lifecycle Transitions"
      width="viewport"
    >
      {counts.failed ? (
        <TerasContentFrame variant="single-region">
          <TerasReadFailure
            label="Handoff totals unavailable"
            detail="Could not count Proposal handoffs. Try loading the totals again."
            action={
              <TerasActionButton emphasis="secondary" onClick={event => {
                event.currentTarget.closest("dialog")?.focus({ preventScroll: true });
                counts.retry();
              }}>Retry</TerasActionButton>
            }
          />
        </TerasContentFrame>
      ) : !runtimePosture || counts.loading ? <TerasLoadingState fill label="Loading workspace handoffs…" /> : resume.state === "blocked" ? (
        <TerasEmptyState fill>
          {resume.message}
        </TerasEmptyState>
      ) : (
        <TerasFullscreenSurfaceFrame
          data-lifecycle-transition-route={activeRoute.routeId}
          nav={
            <TerasSurfaceNav
              ariaLabel="Lifecycle transition routes"
              description="Choose a handoff route."
              kicker="Route Nav"
              title="Transition Routes"
            >
              {routes.map((route, index) => (
                <TerasSurfaceNavButton
                  current={route.routeId === activeRoute.routeId}
                  kicker={String(index + 1).padStart(2, "0")}
                  key={route.routeId}
                  meta={String(route.totalCount)}
                  onClick={() => setActiveRouteId(route.routeId)}
                  aria-label={lifecycleTransitionRouteNavLabel(route.routeId)}
                  title={<>{route.sourceLabel}<br />→ {route.targetLabel}</>}
                  tone={route.tone}
                />
              ))}
            </TerasSurfaceNav>
          }
          summary={
            <TerasSurfaceSummaryHeader
              ariaLabel="Lifecycle transition route summary"
              metrics={lifecycleTransitionWorkspaceMetrics(activeRoute)}
              statuses={lifecycleTransitionWorkspaceStatus(
                activeRoute,
                runtimePosture,
              )}
              title={`${activeRoute.sourceLabel} to ${activeRoute.targetLabel}`}
              titleKicker="Route Summary"
            />
          }
        >
          <LifecycleTransitionsWorkspaceSurface
            focusTransitionId={
              resume.state === "ready" ? resume.transitionId : null
            }
            key={activeRoute.routeId}
            onOpenWorkbenchSurface={onOpenWorkbenchSurface}
            route={activeRoute}
            runtimePosture={runtimePosture}
          />
        </TerasFullscreenSurfaceFrame>
      )}
    </TerasModalShell>
  );
}
