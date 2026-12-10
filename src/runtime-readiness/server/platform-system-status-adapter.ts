import { constants } from "node:fs";
import { open, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { resolveConsoleRuntimeObservationConfiguration } from "../../console-integration/configuration/console-runtime-configuration.ts";
import { startupOutcomes, startupPhases, type StartupEvent, type SystemStatus } from "../model/system-status.ts";
import { readRuntimeComponentProjection } from "./platform-runtime-observation-adapter.ts";

const maxBytes = 8192;
const bootIdFile = "/proc/sys/kernel/random/boot_id";
const clockToleranceMs = 30_000;
const retryGraceMs = 90_000;

type StartupGeneration = { bootId: string; pid: number; startTicks: string };

function exactObject(value: unknown, keys: string[]): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key)));
}

function member<T extends string>(choices: readonly T[], value: unknown): value is T {
  return typeof value === "string" && choices.some((choice) => value === choice);
}

export function unavailableSystemStatus(): SystemStatus {
  return { state: "unavailable", operation: null, release: null, checkedAt: null, events: [], detail: null };
}

export async function readPrivateRuntimeDocument(path: string, limit = maxBytes): Promise<unknown> {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await file.stat();
    if (!info.isFile() || (info.mode & 0o777) !== 0o600 ||
        info.uid !== process.getuid?.() || info.size < 1 || info.size > limit) throw new Error();
    const buffer = Buffer.alloc(limit + 1);
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    if (bytesRead > limit) throw new Error();
    return JSON.parse(buffer.toString("utf8", 0, bytesRead));
  } finally {
    await file.close();
  }
}

function validateStartupDocument(value: unknown, now: Date) {
  if (!exactObject(value, ["schemaVersion", "authority", "operation", "generation", "release", "events"]) ||
      value.schemaVersion !== "console-startup-log/v1" || value.authority !== "platform-engineering" ||
      !member(["activate", "restart"] as const, value.operation) ||
      !Array.isArray(value.events) || value.events.length === 0 || value.events.length > startupPhases.length + 1) throw new Error();

  const generation = value.generation;
  if (!exactObject(generation, ["bootId", "pid", "startTicks"]) ||
      typeof generation.bootId !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(generation.bootId) ||
      typeof generation.pid !== "number" || !Number.isInteger(generation.pid) || generation.pid < 1 || generation.pid > 4_194_304 ||
      typeof generation.startTicks !== "string" || !/^\d{1,20}$/.test(generation.startTicks)) throw new Error();

  const events: StartupEvent[] = [];
  let precedingTime = 0;
  for (const event of value.events) {
    if (!exactObject(event, ["at", "phase", "outcome"]) ||
        !member(startupPhases, event.phase) || !member(startupOutcomes, event.outcome) ||
        typeof event.at !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(event.at)) throw new Error();
    const timestamp = Date.parse(event.at);
    const prior = events.at(-1);
    if (!Number.isFinite(timestamp) || timestamp < precedingTime || timestamp > now.getTime() + clockToleranceMs ||
        (prior && prior.outcome !== "running") ||
        (event.outcome === "running" ? events.some((entry) => entry.phase === event.phase) : prior?.phase !== event.phase)) throw new Error();
    precedingTime = timestamp;
    events.push({ at: new Date(timestamp).toISOString(), phase: event.phase, outcome: event.outcome });
  }

  const last = events[events.length - 1];
  const ready = last.outcome === "ready";
  const release = typeof value.release === "string" && /^[0-9a-f]{40}$/.test(value.release) ? value.release : null;
  if ((ready && (last.phase !== "readiness" || !release)) || (!ready && value.release !== null)) throw new Error();

  return {
    events,
    generation: { bootId: generation.bootId, pid: generation.pid, startTicks: generation.startTicks },
    last,
    operation: value.operation,
    release,
  };
}

async function generationRunning(generation: StartupGeneration) {
  try {
    const stat = await readFile(`/proc/${generation.pid}/stat`, "utf8");
    const fields = stat.slice(stat.lastIndexOf(")") + 1).trim().split(/\s+/);
    return fields[0] !== "Z" && fields[0] !== "X" && fields[19] === generation.startTicks;
  } catch {
    return false;
  }
}

export async function readSystemStatus(env = process.env, now = new Date()): Promise<SystemStatus> {
  const { projectionPath } = resolveConsoleRuntimeObservationConfiguration(env);
  const startup = validateStartupDocument(await readPrivateRuntimeDocument(join(dirname(projectionPath), "startup.json")), now);
  const { events, generation, last, operation, release } = startup;
  const result = { ...unavailableSystemStatus(), events, operation, release };

  if (env.GOVERNANCE_CONSOLE_STARTUP_LOG_REVIEW === "true") return { ...result, state: "review" };
  const bootId = (await readFile(bootIdFile, "utf8")).trim();
  if (generation.bootId !== bootId) return { ...result, detail: "interrupted" };

  if (last.outcome === "running") {
    return await generationRunning(generation)
      ? { ...result, state: operation === "restart" || events.some((event) => event.phase === "repair") ? "recovering" : "starting" }
      : { ...result, state: "attention", detail: "interrupted" };
  }
  if (last.outcome === "deferred" && now.getTime() - Date.parse(last.at) <= retryGraceMs) {
    return { ...result, state: "recovering" };
  }
  if (last.outcome !== "ready") return { ...result, state: "attention" };

  try {
    const observation = await readRuntimeComponentProjection(env, now);
    const checkedAt = observation.source.observedAt;
    return observation.components.length && observation.components.every((component) => component.status === "available")
      ? { ...result, state: "ready", checkedAt }
      : { ...result, state: "attention", detail: "component-attention", checkedAt };
  } catch {
    return { ...result, detail: "observations-unavailable" };
  }
}
