"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { agentServiceObservation, type AgentProviderStatus } from "../../agent-console";
import {
  TerasActionButton, TerasActionRow, TerasContentRegion, TerasContentTray, TerasDialogMetadata,
  TerasEmptyState, TerasLoadingState, TerasModalShell, TerasRecordCellText,
  TerasPanel, TerasPanelHeader, TerasPanelStack, TerasRecordTable, TerasSegmentedControl, TerasSelectField, TerasStatusPill,
  TerasSummaryCard, TerasSummaryCardGrid, TerasTechnicalDetails,
  TerasZone, TerasZoneLayout,
  type TerasActivityLogEntry, type TerasRecordTableColumn, type TerasTone,
} from "@/teras";
import {
  componentDiagnosticsCatalog, recoveryChecks,
  type ComponentDiagnosticsId, type ComponentEventPage, type ComponentHealth, type ComponentHealthPage,
} from "../model/system-component-diagnostics";
import type { StartupEvent, SystemStatus } from "../model/system-status";
import type { SystemHealthSummary } from "../model/system-health-summary";
import { projectionUnavailable, useDiagnosticRead } from "../state/use-system-status";
import { componentEventRows, formatSystemTime, SystemEventTimeline } from "./system-event-timeline";
import { SystemHealthAdvisor } from "./system-health-advisor";
import { RecoveryGuide } from "./system-health-recovery-guide";
import styles from "./system-health-workspace.module.css";

type Section = "overview" | "services" | "events";
type Service = ComponentDiagnosticsId | "ai-connection";
type Source = ComponentDiagnosticsId | "startup";
type HealthCheck = {
  id: "startup" | "workflow" | "assistant";
  name: string;
  state: string;
  description: string;
  tone: TerasTone;
  next: string;
};

const sections = [
  { value: "overview", label: "Overview" },
  { value: "services", label: "Services" },
  { value: "events", label: "Events" },
] as const;
const services = Object.entries(componentDiagnosticsCatalog).map(([value, service]) => ({
  value: value as ComponentDiagnosticsId, label: service.name,
}));
const serviceOptions = [...services, { value: "ai-connection" as const, label: "AI connection" }];
const eventSources = [{ value: "startup" as const, label: "Startup and recovery" }, ...services];
const timeRanges = [{ value: "hour", label: "Last hour" }, { value: "day", label: "Last 24 hours" }] as const;
const startupPhases: Record<StartupEvent["phase"], string> = {
  prerequisites: "Host prerequisites", integrity: "Runtime files", repair: "Runtime recovery",
  "models-and-workflows": "Model and workflow services", services: "Service startup",
  connections: "Service connections", bindings: "Service permissions", frontend: "Console startup",
  readiness: "System readiness",
};
const outcomes = { ready: "Passed", deferred: "Waiting", failed: "Failed", "inspection-required": "Needs attention", running: "In progress" } as const;
const eventTones = { ready: "ok", deferred: "warn", failed: "danger", "inspection-required": "danger", running: "info" } as const;

function startupCheck(status: SystemStatus | null, lost: boolean): HealthCheck {
  const last = status?.events.at(-1);
  const checked = last ? `Last event ${formatSystemTime(last.at)}.` : "";
  const base = { id: "startup", name: "Startup and recovery", next: "View startup events" } as const;
  if (!status && !lost) return { ...base, state: "Checking", description: "Reading the startup record.", tone: "info" };
  if (lost || status?.state === "unavailable") return { ...base, state: "Unavailable", description: checked || "No current startup record is available.", tone: "muted" };
  if (status?.state === "recovering" || status?.state === "starting") return { ...base,
    state: status.state === "recovering" ? "Recovering" : "Starting",
    description: last ? `${startupPhases[last.phase]}. ${checked}` : "Startup is still in progress.", tone: "warn" };
  if (status?.detail === "interrupted" || last?.outcome === "failed" || last?.outcome === "inspection-required") return {
    ...base, state: "Needs attention", description: checked || "Startup was interrupted.", tone: "danger",
  };
  if (last?.outcome === "deferred") return { ...base, state: "Waiting", description: checked, tone: "warn" };
  if (last?.phase === "readiness" && last.outcome === "ready") return {
    ...base, state: "Checks passed", description: checked, tone: "ok",
  };
  return { ...base, state: "Readiness unverified", description: checked || "No completed readiness check was recorded.", tone: "muted" };
}

function workflowCheck(component: ComponentHealth | undefined, unavailable: boolean): HealthCheck {
  const base = { id: "workflow", name: "Workflow processing", next: "Inspect workflow processing" } as const;
  if (!component || unavailable) return { ...base, state: "Unverified", tone: "muted",
    description: "Current workflow processing has not been verified." };
  if (component.state !== "available") return { ...base, state: "Needs attention", tone: "warn",
    description: "The workflow runtime reported a readiness issue. Check the original run before retrying." };
  return { ...base, state: "Processing unverified", tone: "info",
    description: "Temporal instances were ready. Worker activity and run progress are unverified." };
}

function assistantCheck(provider: AgentProviderStatus | null): HealthCheck {
  const observation = agentServiceObservation(provider);
  return {
    id: "assistant", name: "AI connection", next: "Inspect AI connection",
    state: observation.label, description: observation.detail, tone: observation.tone,
  };
}

const checkColumns: TerasRecordTableColumn<HealthCheck>[] = [
  { key: "name", header: "Check", intent: "secondary", render: ({ name }) =>
    <TerasRecordCellText title={<span className={styles.checkName}>{name}<ChevronRight size={14} aria-hidden="true" /></span>} /> },
  { key: "state", header: "Status", intent: "status", render: (row) => <TerasStatusPill tone={row.tone} size="compact">{row.state}</TerasStatusPill> },
  { key: "evidence", header: "Observation", intent: "primary", render: ({ description }) => description },
];

function EventHistory({ source, setSource, status, statusLost }: {
  source: Source; setSource: (value: Source) => void; status: SystemStatus | null; statusLost: boolean;
}) {
  const [range, setRange] = useState<"hour" | "day">("day");
  const [paused, setPaused] = useState(false);
  const [retry, setRetry] = useState(0);
  const isStartup = source === "startup";
  const read = useDiagnosticRead<ComponentEventPage>(`/api/system-status/components/${source}/events`, !isStartup && !paused, 5000, projectionUnavailable, retry);
  const snapshot = read?.value ?? null;
  const startupRows: TerasActivityLogEntry[] = [...(status?.events ?? [])].reverse().map(({ at, phase, outcome }) => ({
    detail: startupPhases[phase], formattedTimestamp: formatSystemTime(at), marker: outcomes[outcome], timestamp: at, tone: eventTones[outcome],
  }));
  const anchor = snapshot?.observedAt ? Date.parse(snapshot.observedAt) : Date.now();
  const cutoff = anchor - (range === "hour" ? 3_600_000 : 86_400_000);
  const rows = isStartup ? startupRows : componentEventRows(snapshot).filter(row => Date.parse(row.timestamp) >= cutoff);
  const retained = isStartup ? statusLost : Boolean(read?.connectionLost || snapshot?.mode === "retained");
  const loading = isStartup ? !status && !statusLost : !read;
  const title = isStartup ? "Startup and recovery events" : `${componentDiagnosticsCatalog[source].name} events`;
  const statusLabel = retained ? "Last recorded" : paused ? "Paused" : undefined;
  return <TerasPanel frame="padded" treatment="state" tone="info" fit="fill" layout="header-toolbar-body" overflow="hidden" spacing="normal">
    <TerasPanelHeader kicker="Event history" title={title}
      description={isStartup ? "Each row shows what was observed at the recorded time."
        : "Timestamped health checks and workload events for this service."}
      actionsLayout="inline"
      actions={!isStartup || statusLabel ? (
        <TerasActionRow>
          {statusLabel ? <TerasStatusPill tone={retained ? "stale" : "info"}>{statusLabel}</TerasStatusPill> : null}
          {!isStartup ? <TerasActionButton emphasis="secondary" onClick={() => setPaused(!paused)}>
            {paused ? "Resume updates" : "Pause updates"}
          </TerasActionButton> : null}
        </TerasActionRow>
      ) : undefined} />
    <TerasContentTray kicker="Event filters" description="Choose startup or service events." actionsLayout="inline"
      actions={<TerasActionRow>
        <TerasSelectField label="Event source" value={source} options={eventSources} onValueChange={(value) => { setPaused(false); setSource(value); }} />
        {!isStartup ? <TerasSelectField label="Time range" value={range} options={timeRanges} onValueChange={setRange} /> : null}
      </TerasActionRow>} />
    <TerasContentRegion fill scroll gap="normal">
      <SystemEventTimeline label={title} rows={rows} loading={loading} retained={retained}
        markerLabel={isStartup ? "Recorded status" : "Source"}
        unavailable={isStartup ? status?.state === "unavailable" : snapshot?.mode === "unavailable"}
        workloadEventsUnavailable={!isStartup && snapshot?.nativeAvailable === false}
        emptyMessage={isStartup ? "No startup or recovery events were recorded." : "No events were recorded in this time range."} />
      {!isStartup && read?.connectionLost ? <TerasActionRow layout="end">
        <TerasActionButton emphasis="secondary" onClick={() => { setPaused(false); setRetry(retry + 1); }}>Retry events</TerasActionButton>
      </TerasActionRow> : null}
    </TerasContentRegion>
  </TerasPanel>;
}

function componentStatus(component: ComponentHealth | undefined, unavailable: boolean) {
  if (unavailable) return { label: component ? "Last recorded" : "Check unavailable", tone: component ? "stale" : "muted" } as const;
  if (component?.state === "available") return { label: "Instances ready", tone: "ok" } as const;
  if (component?.state === "degraded") return { label: "Partly ready", tone: "warn" } as const;
  if (component?.state === "unavailable") return { label: "No instances ready", tone: "danger" } as const;
  return { label: "Unverified", tone: "muted" } as const;
}

type ServiceRow = ComponentHealth & { signal: ReturnType<typeof componentStatus> };
const serviceColumns: TerasRecordTableColumn<ServiceRow>[] = [
  { key: "service", header: "Service", intent: "secondary", render: ({ id }) =>
    <TerasRecordCellText title={<span className={styles.checkName}>
      {componentDiagnosticsCatalog[id].name}<ChevronRight size={14} aria-hidden="true" />
    </span>} /> },
  { key: "readiness", header: "Readiness", intent: "status", render: ({ signal }) =>
    <TerasStatusPill tone={signal.tone} size="compact">{signal.label}</TerasStatusPill> },
];

function RecentServiceEvents({ id }: { id: ComponentDiagnosticsId }) {
  const read = useDiagnosticRead<ComponentEventPage>(`/api/system-status/components/${id}/events`, true, 15000, projectionUnavailable);
  const snapshot = read?.value ?? null;
  const rows = componentEventRows(snapshot).slice(0, 3);
  return <SystemEventTimeline label="Recent service events" rows={rows}
    loading={!read} retained={Boolean(read?.connectionLost || snapshot?.mode === "retained")}
    unavailable={snapshot?.mode === "unavailable"} workloadEventsUnavailable={snapshot?.nativeAvailable === false}
    emptyMessage="No events were recorded in this period." />;
}

export function SystemHealthWorkspace({ status, statusLost, providerStatus, summary, componentPage, componentsLost, onRetryReadiness, onClose, onOpenAgent }: {
  status: SystemStatus | null;
  statusLost: boolean;
  providerStatus: AgentProviderStatus | null;
  summary: SystemHealthSummary;
  componentPage: ComponentHealthPage | null;
  componentsLost: boolean;
  onRetryReadiness: () => void;
  onClose: () => void;
  onOpenAgent: () => void;
}) {
  const activePanel = useId();
  const advisorOpenerId = useId();
  const restoreAdvisorFocus = useRef(false);
  const [section, setSection] = useState<Section>("overview");
  const [selected, setSelected] = useState<Service>("temporal-frontend");
  const [source, setSource] = useState<Source>("startup");
  const [advisorOpen, setAdvisorOpen] = useState(false);
  const components = componentPage?.components ?? [];
  const componentsUnavailable = componentsLost || componentPage?.mode === "unavailable";
  const startup = startupCheck(status, statusLost);
  const affectedWorkflow = components.find(item =>
    (item.id === "oos-api" || item.id === "temporal-frontend") && item.state !== "available");
  const workflow = workflowCheck(affectedWorkflow ?? components.find(item => item.id === "temporal-frontend"), componentsUnavailable);
  const assistant = assistantCheck(providerStatus);
  const checks = [startup, workflow, assistant];
  const aiSelected = selected === "ai-connection";
  const componentId = selected === "ai-connection" ? null : selected;
  const activeService = componentId ? componentDiagnosticsCatalog[componentId] : null;
  const component = components.find(item => item.id === componentId);
  const serviceStatus = componentStatus(component, componentsUnavailable);
  const knownCoverage = Boolean(componentPage && !componentsUnavailable);
  const ready = components.filter(service => service.state === "available").length;
  const lastStartupEvent = status?.events.at(-1);
  const canOpenAdvisor = componentId !== null && section !== "overview" && (section !== "events" || source !== "startup");
  const showAdvisor = advisorOpen && canOpenAdvisor;

  useEffect(() => {
    if (!showAdvisor && restoreAdvisorFocus.current) {
      restoreAdvisorFocus.current = false;
      document.getElementById(advisorOpenerId)?.focus({ preventScroll: true });
    }
  }, [advisorOpenerId, showAdvisor]);

  function returnToTroubleshooting() {
    restoreAdvisorFocus.current = true;
    setAdvisorOpen(false);
  }

  function openService(id: Service) {
    setSelected(id);
    setAdvisorOpen(false);
    setSection("services");
  }
  function openEvents(id: Source) {
    setSource(id);
    if (id !== "startup") setSelected(id);
    setAdvisorOpen(false);
    setSection("events");
  }
  function openCheck(id: HealthCheck["id"]) {
    if (id === "startup") openEvents("startup");
    if (id === "workflow") openService(affectedWorkflow?.id ?? "temporal-frontend");
    if (id === "assistant") openService("ai-connection");
  }
  function inspectPriority() {
    if (summary.attention === "startup" || summary.attention === "assistant") openCheck(summary.attention);
    else if (summary.attention) openService(summary.attention);
    else openCheck("workflow");
  }
  const priorityAction = summary.attention === "startup" ? startup.next
    : summary.attention === "assistant" ? assistant.next
      : summary.attention ? `Inspect ${componentDiagnosticsCatalog[summary.attention].name}` : workflow.next;

  return <TerasModalShell width="medium" height="fill" bodyLayout="fill"
    kicker="Installation" title="System Health"
    description={status?.previewLabel ?? "Review observed health, recent events and the next check for this installation."}
    onClose={onClose} surfaceId="system-health-workspace" modalAttributes={{ className: styles.compactShell }}
    headerActions={<TerasSegmentedControl ariaLabel="System health sections" value={section}
      onValueChange={(next) => { setAdvisorOpen(false); setSection(next); }}
      options={sections} tabPanelId={activePanel} />}>
    <TerasZoneLayout variant="main-aside">
      <TerasZone fit="fill" spacing="compact" id={activePanel} role="tabpanel"
        aria-label={sections.find(({ value }) => value === section)?.label}>
        <TerasPanelStack fill="last">
        {section === "overview" ? <>
          <TerasPanel frame="padded" fit="content" treatment="rail" tone={summary.tone} spacing="normal">
            <TerasPanelHeader kicker="Overview" title="Service readiness" description={summary.title}
              statusLabel={summary.label} statusTone={summary.tone} />
            <TerasSummaryCardGrid density="compact">
              <TerasSummaryCard label="Services checked" value={knownCoverage ? components.length : "—"} variant="dense" />
              <TerasSummaryCard label="Ready" value={knownCoverage ? ready : "—"} tone={knownCoverage && ready > 0 ? "ok" : "muted"} variant="dense" />
              <TerasSummaryCard label="Need attention" value={knownCoverage ? components.length - ready : "—"}
                tone={knownCoverage && ready < components.length ? "warn" : "muted"} variant="dense" />
            </TerasSummaryCardGrid>
          </TerasPanel>
          <TerasPanel frame="padded" fit="fill" treatment="neutral" layout="header-body" spacing="normal" overflow="hidden">
            <TerasPanelHeader kicker="Health checks" title="What was checked"
              description="Open a check to see its evidence and what still needs verification." />
            <TerasRecordTable ariaLabel="Installation health checks" density="compact" columns={checkColumns} rows={checks}
              fill getRowId={(row) => row.id} onSelect={(row) => openCheck(row.id)} />
          </TerasPanel>
        </> : null}

        {section === "services" ? <>
          <TerasPanel frame="padded" treatment="rail" tone={aiSelected ? assistant.tone : "info"} fit="content" spacing="normal">
            <TerasPanelHeader kicker="Selected service" title={aiSelected ? "AI connection" : activeService?.name}
              description={aiSelected ? assistant.description : activeService?.role}
              statusLabel={aiSelected ? assistant.state : serviceStatus.label} statusTone={aiSelected ? assistant.tone : serviceStatus.tone} />
            <TerasSelectField label="Service or connection" value={selected} options={serviceOptions} onValueChange={openService} />
          </TerasPanel>
          <TerasPanel frame="padded" treatment="neutral" fit="fill" layout="header-body-footer" spacing="normal" overflow="hidden">
            <TerasPanelHeader kicker="Evidence" title={aiSelected ? "Connection checks" : "Service checks"}
              description={aiSelected ? "Each result describes a separate part of the assistant connection."
                : "Review the latest workload observation and recent events."} />
            <TerasContentRegion fill scroll gap="normal">
              {aiSelected ? <TerasDialogMetadata ariaLabel="AI connection observations" items={[
                { label: "Assistant service", value: assistant.state },
                { label: "Model reply", value: "Unverified" },
                { label: "Last observation", value: providerStatus?.observedAt ? formatSystemTime(providerStatus.observedAt) : "Unavailable" },
              ]} /> : !componentPage && !componentsLost ? <TerasLoadingState fill label="Checking service…" />
                : component ? <>
                  <TerasDialogMetadata ariaLabel="Service observations" items={[
                    { label: componentsUnavailable ? "Last recorded observation" : "Latest observation", value: formatSystemTime(component.checkedAt) },
                    { label: "Coverage", value: selected === "temporal-frontend" ? "Instance readiness. Worker and workflow progress unverified." : "Instance readiness" },
                  ]} />
                  <TerasTechnicalDetails items={[{ label: "Instances ready", value: `${component.ready} of ${component.desired}` }]} />
                  {componentId ? <RecentServiceEvents key={componentId} id={componentId} /> : null}
                </> : <TerasEmptyState fill>No usable observation for this service.</TerasEmptyState>}
            </TerasContentRegion>
            <TerasActionRow layout="end">
              {!aiSelected && componentsUnavailable ? <TerasActionButton emphasis="secondary" onClick={onRetryReadiness}>Retry readiness check</TerasActionButton> : null}
              {componentId ? <TerasActionButton emphasis="secondary" onClick={() => openEvents(componentId)}>View service events</TerasActionButton> : null}
            </TerasActionRow>
          </TerasPanel>
        </> : null}

        {section === "events" ? <EventHistory source={source} setSource={(value) => { setSource(value); setAdvisorOpen(false); if (value !== "startup") setSelected(value); }}
          status={status} statusLost={statusLost} /> : null}
        </TerasPanelStack>
      </TerasZone>
      <TerasZone fit="fill" spacing="compact" role="region" aria-label="Troubleshooting">
        <TerasPanelStack className={canOpenAdvisor ? styles.troubleshootingTransition : undefined}
          fill="last" key={showAdvisor ? "advisor" : "troubleshooting"}>
        {section === "overview" ? <>
          <TerasPanel frame="padded" fit="content" treatment="rail" tone={summary.attention ? summary.tone : "info"} density="comfortable" spacing="compact">
            <TerasPanelHeader kicker="Troubleshooting" title={summary.attention ? "What to check next" : "Inspect a health check"}
              description={summary.attention ? summary.detail
                : "Choose a check to see its evidence."} />
            <TerasActionRow layout="end"><TerasActionButton emphasis={summary.attention ? "primary" : "secondary"} onClick={inspectPriority}>{priorityAction}</TerasActionButton></TerasActionRow>
          </TerasPanel>
          <TerasPanel frame="padded" fit="fill" treatment="state" tone="info" layout="header-body" spacing="normal" overflow="hidden">
            <TerasPanelHeader kicker="Service readiness" title="Core services" description="Select a service to inspect its latest observation." />
            {!componentPage && !componentsLost ? <TerasLoadingState fill label="Checking services…" />
              : components.length ? <TerasRecordTable ariaLabel="Core service readiness" columns={serviceColumns}
                rows={components.map(item => ({ ...item, signal: componentStatus(item, componentsUnavailable) }))}
                density="compact" fill getRowId={(item) => item.id} onSelect={(item) => openService(item.id)} />
              : <TerasEmptyState fill>Service observations are unavailable.</TerasEmptyState>}
          </TerasPanel>
        </> : (section === "events" && source === "startup") ? <>
          <TerasPanel frame="padded" treatment="rail" tone={startup.tone} fit="content" spacing="normal">
            <TerasPanelHeader kicker="Startup recovery" title="Check the last recorded attempt"
              description="Use the event times and results to see what completed and where startup stopped." />
            <TerasActionRow layout="split"><RecoveryGuide topic="startup" /></TerasActionRow>
          </TerasPanel>
          <TerasPanel frame="padded" treatment="state" tone="info" fit="fill" layout="header-body" spacing="normal">
            <TerasPanelHeader kicker="Recorded attempt" title={startup.state} description="Details from the startup record." />
            <TerasContentRegion fill scroll>
              <TerasDialogMetadata ariaLabel="Startup attempt details" items={[
                { label: "Operation", value: status?.operation === "restart" ? "Restart" : status?.operation === "activate" ? "Startup" : "Unverified" },
                { label: "Latest phase", value: lastStartupEvent ? startupPhases[lastStartupEvent.phase] : "Unavailable" },
                { label: "Recorded at", value: lastStartupEvent ? formatSystemTime(lastStartupEvent.at) : "Unavailable" },
              ]} />
            </TerasContentRegion>
          </TerasPanel>
        </> : aiSelected ? <TerasPanel frame="padded" fit="content" treatment="rail" tone={assistant.tone} layout="header-body-footer" spacing="normal">
          <TerasPanelHeader kicker="Troubleshooting" title="Before retrying an assistant request"
            description="Check the original conversation for a reply, then inspect the connection if the issue persists." />
          <TerasActionRow layout="end"><TerasActionButton onClick={onOpenAgent}>Open Agent diagnostics</TerasActionButton></TerasActionRow>
        </TerasPanel> : showAdvisor && componentId
          ? <SystemHealthAdvisor key={componentId} id={componentId}
            mode={status?.previewLabel || componentPage?.mode === "review" ? "preview"
              : componentPage?.mode === "current" && !componentsLost ? "current" : "unavailable"}
            onBack={returnToTroubleshooting} />
          : componentId ? <>
          <TerasPanel frame="padded" fit="content" treatment="rail" tone="info" spacing="normal">
            <TerasPanelHeader kicker="Troubleshooting" title={`Check ${activeService?.name}`}
              description={recoveryChecks[componentId].readOnlyCheck} />
            <TerasActionRow layout="split">
              <RecoveryGuide key={componentId} topic={componentId} />
            </TerasActionRow>
            <TerasActionRow layout="end">
              <TerasActionButton id={advisorOpenerId} emphasis="primary" onClick={() => setAdvisorOpen(true)}>
                Open Health advisor
              </TerasActionButton>
            </TerasActionRow>
          </TerasPanel>
          <TerasPanel frame="padded" treatment="state" tone="info" fit="fill" layout="header-body" spacing="normal">
            <TerasPanelHeader kicker="Observation coverage" title="What this check covers"
              description="Use this result when deciding what needs a separate check." />
            <TerasContentRegion fill scroll>
              <TerasDialogMetadata ariaLabel="Coverage facts" items={[
                { label: "Service supports", value: activeService?.workflow },
                { label: "Measured", value: "Readiness of the expected service instances" },
              ]} />
            </TerasContentRegion>
          </TerasPanel>
        </> : null}
        </TerasPanelStack>
      </TerasZone>
    </TerasZoneLayout>
  </TerasModalShell>;
}
