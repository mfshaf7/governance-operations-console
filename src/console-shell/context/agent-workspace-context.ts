import { createAgentContextCandidate, type AgentContextCandidate } from "./agent-context-candidate.ts";
import type { ConsoleWorkspaceId } from "../../console-architecture.ts";
import type { OperationWorkbenchPathLabel } from "../../operation-workbench/operation-workbench-domain-registry.ts";

// Read only the already validated same-origin projections. Never copy arbitrary
// owner payloads, credentials, prompts, drafts, endpoints or source bytes.
export const agentContextSources = {
  continuity: "/api/workspace-continuity",
  registry: "/api/workspace-registry",
  proposals: "/api/proposals",
  prototypes: "/api/prototypes/records?view=attention",
  delivery: "/api/delivery/workspace?view=operating-summary",
  orchestration: "/api/orchestration",
  lifecycle: "/api/lifecycle-transitions",
  platform: "/api/environment-operations?view=attention",
  models: "/api/model-operations/runtime/registry",
  repositories: "/api/repositories/custody/requests",
} as const;
export type AgentContextSource = keyof typeof agentContextSources;
export type AgentOwnerSnapshot = { state: "current" | "unavailable" | "preview"; detail: string; revision: string | null; capturedAt: string; partial?: boolean };
export type AgentOwnerSnapshots = Partial<Record<AgentContextSource, AgentOwnerSnapshot>>;
const object = (v: unknown): Record<string, unknown> => v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};
const list = (v: unknown): unknown[] => { if (!Array.isArray(v)) throw new Error("Missing owner collection"); return v; };
const label = (v: unknown) => typeof v === "string" ? v.replace(/[\r\n\t]/g, " ").slice(0, 50) : "unspecified";
const examples = (rows: unknown[], id: string, title: string) => rows.slice(0, 2).map(row => `${label(object(row)[id]).slice(0, 24)}: ${label(object(row)[title]).slice(0, 32)}`).join("; ");
const revision = (v: unknown) => typeof v === "string" && /^(sha256:)?[0-9a-f]{40,64}$/.test(v) ? v : null;
const tally = (rows: unknown[], key: string) => {
  const counts = new Map<string, number>();
  for (const row of rows) { const state = label(object(row)[key]); counts.set(state, (counts.get(state) ?? 0) + 1); }
  return [...counts].sort(([a], [b]) => a.localeCompare(b)).slice(0, 5).map(([key, count]) => `${key}=${count}`).join(", ");
};
export function projectAgentOwnerSnapshot(source: AgentContextSource, value: unknown, capturedAt: string): AgentOwnerSnapshot {
  const body = object(value);
  if (body.mode === "disconnected-preview") return { state: "preview", detail: "Disconnected preview; excluded from live context", revision: null, capturedAt };
  if (body.error || ["offline", "stale", "unavailable"].includes(String(body.status))) throw new Error("Owner not current");
  let detail: string; let sourceRevision: string | null = null;let partial=false;
  if (source === "continuity") {
    if (body.artifact_type !== "workspace-continuity-projection" || body.projection_state !== "current") throw new Error("Continuity not current");
    const products = list(body.products);
    detail = `${list(body.inventory).length} inventory entries; ${list(body.intake).length} intake entries; ${products.length} products (${tally(products, "posture")}). Products: ${products.slice(0, 3).map(p => label(object(p).name)).join(", ")}`;
    sourceRevision = revision(object(body.authority).revision);
  } else if (source === "registry") {
    const legacy = body.workflow_id === "workspace-registry-view" ? object(body.legacy_snapshot) : body;
    if (legacy.workflow_id !== "workspace-inventory-registry" || !revision(legacy.authority_revision)) throw new Error("Registry not current");
    // Native project identities/descriptions are for operator inspection, not
    // automatic model context. Retain the public legacy summary separately.
    const rows = list(legacy.records); detail = `${rows.length} ${body.workflow_id === "workspace-registry-view" ? "legacy Registry" : "Registry"} entries (${tally(rows, "posture")}); ${examples(rows, "id", "name")}${body.workflow_id === "workspace-registry-view" ? "; internal records connected, private details excluded" : ""}`; sourceRevision = revision(legacy.authority_revision);
  } else if (source === "repositories") {
    if (body.mode !== "live" || body.status !== "current") throw new Error("Repository not current");
    const rows = list(body.records); detail = `${rows.length} recorded repositories; current inventory and exact provider readback remain separate`;
  } else if (source === "models") {
    const configuration = object(body.configuration); const settings = object(configuration.configuration);
    const selected = object(object(settings.default).primary);
    const model = object(object(settings.models)[String(selected.model_id)]);
    const assistant = object(object(object(settings.overrides)["agent-console-assistant-v1/assistant_response"]).primary);
    const assistantModel = object(object(settings.models)[String(assistant.model_id)]);
    detail = `${list(body.backends).length} backends; ${list(body.tasks).length} tasks; configuration revision ${label(String(configuration.current_revision))}; default ${label(model.backend_id)}/${label(model.model)} (${label(selected.effort)}); Agent ${label(assistantModel.model)} (${label(assistant.effort)})`;
    sourceRevision = revision(configuration.digest);
  } else {
    if (body.mode !== "live") throw new Error("Live owner projection required");
    if (source === "proposals") {
      const rows = list(body.records);
      if (rows.some(r => object(object(r).projection).projection_state !== "current")) throw new Error("Proposal not current");
      const coverage=object(body.coverage),page=object(body.page);
      partial=coverage.complete===false || Boolean(page.next_cursor);
      const total=typeof coverage.total==='number'?coverage.total:typeof page.source_total==='number'?page.source_total:rows.length;
      const counts = body.lifecycle ? Object.entries(object(body.lifecycle)).filter(([,n]) => Number(n)>0)
        .sort(([a],[b])=>a.localeCompare(b)).map(([key,n])=>key+"="+n).join(", ") : tally(rows.map(r=>object(r).projection),"status");
      detail = `${partial?`Partial: ${coverage.loaded ?? rows.length} of ${total}`:total} proposals (${counts}); ${examples(body.indexed ? list(object(body.indexed).examples) : rows.map(r => object(r).projection), "proposal_id", "title")}`;
    } else if (source === "prototypes") {
      const projection = object(body.projection); const rows = list(object(projection.readModel).records);
      partial=object(body.coverage).complete===false || object(projection.coverage).complete===false || Boolean(object(body.page).next_cursor || object(projection.ownerPage).next_cursor);
      detail = `${partial ? "Partial: " : ""}${rows.length} prototypes (${tally(rows, "lifecycle")}); ${rows.slice(0, 2).map(r => label(object(r).name)).join(", ")}`;
      sourceRevision = revision(projection.sourceRevision);
    } else if (source === "delivery") {
      const projection = object(body.projection), counts = object(projection.counts);
      const values = ["new", "ready", "in-progress", "blocked", "parked"].map(key => counts[key]);
      if (projection.status !== "current" || !values.every((n): n is number => Number.isSafeInteger(n) && (n as number) >= 0)) {
        throw new Error("Delivery not current");
      }
      const [queued, ready, inProgress, blocked, parked] = values;
      const total = queued + ready + inProgress + blocked;
      detail = `${total} current Delivery ${total === 1 ? "package" : "packages"} (${queued} new, ${ready} ready, ${inProgress} in progress, ${blocked} blocked); ${parked} parked. Recorded package statuses.`;
      sourceRevision = revision(projection.source_revision);
    } else if (source === "orchestration") {
      const rows = list(body.runs); partial=rows.length>=100; detail = `${partial ? "Partial recent window: " : ""}${list(body.definitions).length} definitions; ${rows.length} runs (${tally(rows, "state")})`;
    } else if (source === "lifecycle") {
      const rows = list(body.transitions); partial=body.truncated===true; detail = `${rows.length} OOS journal records (${tally(rows, "state")}); native owner handoff readbacks are shown separately in Lifecycle; ${body.truncated ? "truncated" : "bounded owner read"}`;
    } else {
      const catalog = object(body.catalog);
      if (catalog.freshness !== "current") throw new Error("Platform catalog not current");
      const rows = list(body.operations);
      const count = body.operationCount === undefined ? rows.length : body.operationCount;
      if (typeof count !== "number" || !Number.isSafeInteger(count) || count < rows.length || count > 200) throw Error("Invalid operation count");
      const states = body.operationStates === undefined ? rows : list(body.operationStates).map(state => {
        if (typeof state !== "string" || !["blocked","cancelled","failed","queued","requested","running","succeeded"].includes(state)) throw Error("Invalid operation state");
        return { state };
      });
      if (states.length !== count) throw Error("Incomplete operation states");
      partial = count >= 200;
      detail = `${partial ? "Partial recent window: " : ""}${list(catalog.subjects).length} admitted Platform subjects; ${count} retained operations (${tally(states, "state")}). Legacy environment cards are preview-only.`;
      sourceRevision = revision(catalog.source_version);
    }
  }
  return { state: "current", detail: detail.slice(0, 160), revision: sourceRevision, capturedAt, ...(partial?{partial:true}:{}) };
}
export type ConsoleOwnerPage = ConsoleWorkspaceId | OperationWorkbenchPathLabel;
const titles = { "dev-integration": "Dev Integration", "governed-releases": "Governed Releases", "lifecycle-transitions": "Lifecycle Transitions", "workspace-registry": "Workspace Registry", PROPOSAL: "Proposal", REPOSITORY: "Repository", DELIVERY: "Delivery", PROTOTYPE: "Prototype", PORTFOLIO: "Portfolio", MODEL: "Model Operations", ORCHESTRATION: "Orchestration" } satisfies Record<ConsoleOwnerPage, string>;
const pageSources = { "dev-integration": "platform", "governed-releases": "platform", "lifecycle-transitions": "lifecycle", "workspace-registry": "registry", PROPOSAL: "proposals", REPOSITORY: "repositories", DELIVERY: "delivery", PROTOTYPE: "prototypes", PORTFOLIO: "continuity", MODEL: "models", ORCHESTRATION: "orchestration" } satisfies Record<ConsoleOwnerPage, AgentContextSource>;
export function buildAgentWorkspaceContext(snapshots: AgentOwnerSnapshots, now = new Date().toISOString(), workspaceId?: ConsoleOwnerPage): AgentContextCandidate {
  const sources: AgentContextSource[] = workspaceId ? [pageSources[workspaceId]] : ["continuity", "repositories", "proposals", "prototypes", "delivery", "orchestration", "lifecycle", "platform", "models"];
  let current = 0,partial=0;
  const sourceSignals = sources.map(source => {
    const snapshot = snapshots[source]; const age = snapshot ? Date.parse(now) - Date.parse(snapshot.capturedAt) : Infinity;
    if (!snapshot) return `${source}: loading; no live facts attached`;
    if (snapshot.state !== "current" || !Number.isFinite(age) || age < 0 || age > 120_000) return `${source}: ${snapshot?.state === "preview" ? "preview only" : "unavailable or expired"}; no live facts attached`;
    current += 1;
    if(snapshot.partial)partial++;
    return `${source}: ${snapshot.detail}; ${snapshot.revision ? `revision ${snapshot.revision.slice(0, 19)}` : `read ${snapshot.capturedAt}`}`.slice(0, 225);
  });
  // Registry continuity and repository custody share one bounded inventory
  // signal. Preserve both coverage states without increasing the eight-item
  // admission contract or dropping an owner from the overview.
  const signals = workspaceId ? sourceSignals : [sourceSignals[0].slice(0, 145) + "; " + sourceSignals[1].slice(0, 145), ...sourceSignals.slice(2)];
  return createAgentContextCandidate({
    id: workspaceId ? `page:${workspaceId}` : "workspace:console", scope: workspaceId ? "page" : "workspace",
    title: workspaceId ? titles[workspaceId] : "Console workspace", surfaceKind: workspaceId ?? "console-workspace",
    sourceMode: current ? "source-projected" : "unavailable", sourceAuthority: "Console composition of validated OOS, WGCF and Platform reads",
    status: `${current}/${sources.length} sources current${partial?` · ${partial} incomplete`:""}`, displayTone: current === sources.length && !partial ? "info" : "warn",
    summary: workspaceId ? `${titles[workspaceId]} page context. ${workspaceId === "dev-integration" || workspaceId === "governed-releases" ? "Platform coverage does not establish live status for legacy preview cards or a selected profile." : "Page collection summary; individual record details require the owning view."}` : "Current cross-Console overview: Registry/Portfolio, Repository, Proposal, Prototype, Delivery, Orchestration, Lifecycle, Platform and Models. Coverage below is explicit; omitted records and private details are not known.",
    freshness: "Owner read snapshots expire after 120 seconds; unavailable sources have no attached facts", projectedAt: now, observedAt: current ? now : null,
    boundary: "Read-only operator context; CGG admission required. No approval, mutation, source authoring or release authority. Preview fixtures, raw source, logs, secrets and host telemetry excluded. Open the owner view for full evidence.",
    // Reference this visible Console composition, not an arbitrary first owner
    // as if it attested the other inputs. More sources do not grow the refs cap.
    refs: workspaceId ? sources.map(source => `console:${agentContextSources[source]}`) : ["console://agent-context/workspace-overview"], signals,
    safeActions: ["Explain the visible current facts and coverage limits", "Direct the operator to the owning surface for missing details"],
  });
}
