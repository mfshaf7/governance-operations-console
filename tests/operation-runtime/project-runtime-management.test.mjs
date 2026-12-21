import assert from "node:assert/strict";
import test from "node:test";
import { readRuntimeManagementRequest, runtimeManagementResult } from "../../src/console-integration/source-authoring/server/project-runtime-management-request.ts";

const subject = { kind: "delivery", ref: "work-item-71" };
const setup = {
  subject, project_ref: "project:71", source_session_id: "session:71", read_only: false,
  configured: false, setup: null, save_command_id: null,
  source_commit: "a".repeat(40), configured_source_commit: null,
  scope: { repository_id: 71, app_root: ".", environment_ref: "development" },
  settings: { run_port: 4100, data_mib: 0 },
};
const command = "control:original";
const operationId = `project-operation:${"a".repeat(64)}`;
const operation = {
  state: "stopped", command_id: command, operation_id: operationId, configuration_revision: "setup:71",
  observed_at: "2026-11-30T00:00:00Z", revision: 4, owner_receipt_ref: "receipt:71",
};
const confirmation = `sha256:${"b".repeat(64)}`;
const ownerInstance = { ...setup, instance: { revision: 4, operation, last_qualified: null, reset_data_revision: confirmation } };
const read = (segments, query = "") => readRuntimeManagementRequest(new Request(`http://console.invalid/runtime${query}`), segments);
const post = (segments, body) => readRuntimeManagementRequest(new Request("http://console.invalid/runtime", {
  method: "POST", body: JSON.stringify(body),
}), segments);

test("setup and current instance readback preserve project identity and unavailable states", async () => {
  const settings = await read(["settings"]);
  assert.equal(runtimeManagementResult(settings, setup, subject).setup, null);
  assert.throws(() => runtimeManagementResult(settings, { ...setup, subject: { ...subject, ref: "work-item-72" } }, subject), /another project/);
  assert.throws(() => runtimeManagementResult(settings, { ...setup, configured: true }, subject), /setup and configuration disagree/);
  const request = await read(["instance"]);
  assert.equal(runtimeManagementResult(request, { ...setup, instance: null }, subject).instance, null);
  assert.equal(runtimeManagementResult(request, ownerInstance, subject).instance.reset_data_revision, null);
  const confirm = await read(["instance"], "?include_reset_confirmation=true");
  assert.equal(runtimeManagementResult(confirm, ownerInstance, subject).instance.reset_data_revision, confirmation);
  assert.throws(() => runtimeManagementResult(confirm, { ...ownerInstance, read_only: true }, subject), /Reset confirmation/);
});

test("the instances page keeps a continuation when access filtering removes every row", async () => {
  const request = await read(["instances"], "?limit=25");
  const owner = { instances: [], next_after: "e".repeat(64) };
  assert.deepEqual(runtimeManagementResult(request, owner, subject), owner);
  await assert.rejects(read(["instances"], "?limit=51"), /runtime limit or revision/);
  await assert.rejects(read(["instances"], "?limit=25&limit=25"), /one runtime selection/);
});

test("Reset requires exact confirmation and original action reads reject another command", async () => {
  const input = { action: "reset", command_id: command, expected_revision: 4 };
  await assert.rejects(post(["instance", "control"], input), /Source editor input or owner response/);
  await assert.rejects(post(["instance", "control"], { ...input, confirmed_data_revision: confirmation, project_ref: "project:72" }), /Source editor input or owner response/);
  const request = await post(["instance", "control"], { ...input, confirmed_data_revision: confirmation });
  assert.equal(request.status, 202);
  assert.equal(request.recordSuffix, undefined);
  assert.equal(runtimeManagementResult(request, { ...operation, data_reset: true }, subject).data_reset, true);
  const original = await read(["instance", "commands", command], `?operation_id=${operationId}`);
  assert.equal(original.recordSuffix, "/instance/commands/control:original");
  assert.throws(() => runtimeManagementResult(original, { ...operation, operation_id: `project-operation:${"b".repeat(64)}` }, subject), /another operation/);
  assert.throws(() => runtimeManagementResult(original, { ...operation, command_id: "control:another" }, subject), /another operation/);
});

test("logs reject foreign operation/stream and are bounded by UTF-8 bytes", async () => {
  const request = await read(["instance", "commands", command, "logs"], `?operation_id=${operationId}&stream=api&lines=2&byte_limit=4`);
  assert.equal(request.recordSuffix, undefined);
  const owner = { project_ref: "project:71", command_id: command, operation_id: operationId,
    stream: "api", logs: { text: "é\né", truncated: true } };
  assert.throws(() => runtimeManagementResult(request, owner, subject), /Logs exceed/);
  assert.throws(() => runtimeManagementResult(request, { ...owner, stream: "primary", logs: null }, subject), /Logs do not match/);
  assert.deepEqual(runtimeManagementResult(request, { ...owner, logs: null }, subject), { project_ref: "project:71", logs: null });
});
