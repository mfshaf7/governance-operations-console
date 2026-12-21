import assert from "node:assert/strict";
import { mkdtemp, readFile, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { readSystemStatus } from "../../src/runtime-readiness/server/platform-system-status-adapter.ts";

test("Platform startup status reports its attempt generation and never projects provenance fields", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "console-startup-adapter-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const path = join(root, "startup.json");
  const env = { GOVERNANCE_CONSOLE_RUNTIME_OBSERVATION_PATH: join(root, "runtime.json") };
  const bootId = (await readFile("/proc/sys/kernel/random/boot_id", "utf8")).trim();
  const stat = await readFile("/proc/self/stat", "utf8");
  const startTicks = stat.slice(stat.lastIndexOf(")") + 1).trim().split(/\s+/)[19];
  const event = (phase, outcome) => ({ phase, outcome, at: new Date().toISOString() });
  const payload = {
    schemaVersion: "console-startup-log/v1",
    authority: "platform-engineering",
    operation: "activate",
    generation: { bootId, startTicks, pid: process.pid },
    release: null,
    events: [event("prerequisites", "running")],
  };

  function save(value = payload) {
    return writeFile(path, JSON.stringify(value), { mode: 0o600 });
  }

  await save();
  const running = await readSystemStatus(env);
  assert.equal(running.state, "starting");
  assert.equal("generation" in running, false);
  payload.events.push(event("integrity", "running"), event("repair", "running"));
  await save();
  assert.equal((await readSystemStatus(env)).state, "recovering");
  await save({ ...payload, generation: { ...payload.generation, startTicks: "0" } });
  assert.equal((await readSystemStatus(env)).detail, "interrupted");
  payload.events.push(event("readiness", "running"), event("readiness", "ready"));
  payload.release = "a".repeat(40);
  await save();
  const stale = await readSystemStatus(env);
  assert.equal(stale.state, "unavailable");
  assert.equal(stale.events.at(-1).outcome, "ready");
  assert.equal((await readSystemStatus({ ...env, GOVERNANCE_CONSOLE_STARTUP_LOG_REVIEW: "true" })).state, "review");
  await save({ ...payload, privateLog: "sensitive output" });
  await assert.rejects(readSystemStatus(env), { name: "Error", message: "" });
  await save();
  assert.deepEqual(await readSystemStatus(env), stale);
  const valid = join(root, "known-good.json");
  await rename(path, valid);
  await symlink(valid, path);
  await assert.rejects(readSystemStatus(env), { code: "ELOOP" });
});

test("component streams retain bounded approved records and ignore private fields", async (t) => {
  const { readSystemComponentEvents } = await import("../../src/runtime-readiness/server/platform-component-diagnostics.ts");
  const root = await mkdtemp(join(tmpdir(), "console-diagnostic-stream-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const path = join(root, "component-events.json");
  const env = { GOVERNANCE_CONSOLE_RUNTIME_OBSERVATION_PATH: join(root, "runtime.json") };
  const now = new Date();
  const event = { code: "replicas-adjusted", source: "workload", at: now.toISOString(), message: "private workload output" };
  const stream = { workloadEventsAvailable: true, events: [event] };
  const document = {
    schemaVersion: "console-component-events/v1",
    observedAt: now.toISOString(),
    validUntil: new Date(now.getTime() + 120_000).toISOString(),
    streams: { "oos-api": stream, "temporal-frontend": { workloadEventsAvailable: false, events: [] } },
  };
  await writeFile(path, JSON.stringify(document), { mode: 0o600 });
  const result = await readSystemComponentEvents("oos-api", env, now);
  assert.equal(result.mode, "current");
  assert.equal("message" in result.events[0], false);
  assert.equal((await readSystemComponentEvents("temporal-frontend", env, now)).events.length, 0);
  assert.equal((await readSystemComponentEvents("oos-api", env, new Date(now.getTime() + 180_000))).mode, "retained");
  stream.events[0].code = "unapproved";
  await writeFile(path, JSON.stringify(document), { mode: 0o600 });
  assert.equal((await readSystemComponentEvents("oos-api", env, now)).mode, "unavailable");
});
