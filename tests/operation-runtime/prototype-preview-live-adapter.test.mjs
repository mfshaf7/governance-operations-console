import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, unlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  canonicalDigest,
  assertPrototypePreviewProjection,
} from "../../src/domain-workspaces/prototype/live-runtime/prototype-preview-live-contract.ts";
import {
  projectPrototypePreviewOwnerRecord,
  projectPrototypePreviewOwnerReceipt,
} from "../../src/domain-workspaces/prototype/live-runtime/prototype-preview-live-projection.ts";
import {
  commandPrototypePreviewOwner,
  provePrototypePreviewOwner,
  PrototypePreviewOwnerError,
  readPrototypePreviewOwner,
} from "../../src/domain-workspaces/prototype/server/prototype-preview-owner-client.ts";
import {
  consolePrototypePreviewModeSelected,
  resolveConsolePrototypePreviewConfiguration,
} from "../../src/console-integration/configuration/console-runtime-configuration.ts";

const revision = "5fb10dad78be88c65c3fe2a5deaaf0384bed844d";
const profileDigest = `sha256:${"a".repeat(64)}`;
const sourceDigest = `sha256:${"b".repeat(64)}`;
const receiptRef = {
  digest: `sha256:${"c".repeat(64)}`,
  ref: "preview-runtime://receipts/prototype-preview-receipt:1234567890abcdef12345678",
};
const config = {
  ownerRepoRoot: "/srv/workspace-prototype-studio",
  sourceRevision: revision,
  stateRoot: "/run/user/1000/workspace-prototype-studio/preview-runtime",
};

test("commissioned Preview separates reviewed owner code from fresh canonical record identity without fallback", async (context) => {
  const root = mkdtempSync(join(tmpdir(), "console-preview-records-"));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, ".git"));
  const checkpoint = join(root, ".git", "console-record-authority.json");
  const current = "a".repeat(40);
  const sourceConfig = { ...config, ownerRepoRoot: root, recordAuthorityFreshnessRequired: true };
  let calls = 0;
  const runner = async () => { calls += 1; return { stdout: JSON.stringify({ ...stoppedProjection(), source_revision: current }), stderr: "" }; };
  const valid = { schema_version: 1, owner_repo: "workspace-prototype-studio", trusted_ref: "refs/remotes/origin/main",
    reviewed_revision: revision, record_revision: current, observed_at: new Date().toISOString(), valid_until: new Date(Date.now() + 300000).toISOString() };
  const denied = () => assert.rejects(readPrototypePreviewOwner("client-review-portal", { config: sourceConfig, runner }),
    (error) => error.code === "prototype_preview_record_authority_unavailable" && error.status === 503);
  await denied();
  assert.equal(calls, 0);
  writeFileSync(checkpoint, JSON.stringify(valid));
  const projection = await readPrototypePreviewOwner("client-review-portal", { config: sourceConfig, runner });
  assert.equal(projection.source_revision, current);
  assert.equal(calls, 1);
  for (const value of [null, [], { ...valid, reviewed_revision: current }, { ...valid, owner_repo: "workspace-governance" },
    { ...valid, valid_until: new Date(Date.now() - 1000).toISOString() }, { ...valid, trusted_ref: "HEAD" },
    { ...valid, valid_until: new Date(Date.now() + 3600000).toISOString() }]) {
    writeFileSync(checkpoint, JSON.stringify(value));
    await denied();
  }
  unlinkSync(checkpoint);
  const target = join(root, "checkpoint.json"); writeFileSync(target, JSON.stringify(valid));
  symlinkSync(target, checkpoint);
  await denied();
  assert.equal(calls, 1);
});

test("Preview owner configuration is all-or-nothing and keeps state outside source", () => {
  assert.equal(consolePrototypePreviewModeSelected({}), false);
  assert.equal(
    consolePrototypePreviewModeSelected({
      GOVERNANCE_CONSOLE_PROTOTYPE_PREVIEW_OWNER_REPO_ROOT: config.ownerRepoRoot,
    }),
    true,
  );
  assert.deepEqual(
    resolveConsolePrototypePreviewConfiguration({
      GOVERNANCE_CONSOLE_PROTOTYPE_PREVIEW_OWNER_REPO_ROOT: config.ownerRepoRoot,
      GOVERNANCE_CONSOLE_PROTOTYPE_PREVIEW_SOURCE_REVISION: revision,
      GOVERNANCE_CONSOLE_PROTOTYPE_PREVIEW_STATE_ROOT: config.stateRoot,
    }),
    config,
  );
  assert.throws(() =>
    resolveConsolePrototypePreviewConfiguration({
      GOVERNANCE_CONSOLE_PROTOTYPE_PREVIEW_OWNER_REPO_ROOT: config.ownerRepoRoot,
      GOVERNANCE_CONSOLE_PROTOTYPE_PREVIEW_SOURCE_REVISION: revision,
      GOVERNANCE_CONSOLE_PROTOTYPE_PREVIEW_STATE_ROOT: `${config.ownerRepoRoot}/.state`,
    }),
    { code: "console_prototype_preview_state_root_invalid" },
  );
});

test("Preview projection accepts exact loopback owner truth and denies overclaim", () => {
  assert.equal(
    assertPrototypePreviewProjection(stoppedProjection(), {
      prototypeSlug: "client-review-portal",
      sourceRevision: revision,
    }).runtime_state,
    "stopped",
  );
  assert.throws(() =>
    assertPrototypePreviewProjection(
      {
        ...runningProjection(),
        boundary: { ...runningProjection().boundary, public_ingress: true },
      },
      { prototypeSlug: "client-review-portal", sourceRevision: revision },
    ),
    { code: "prototype_preview_projection_invalid" },
  );
  assert.throws(() =>
    assertPrototypePreviewProjection(
      { ...runningProjection(), source_revision: "0".repeat(40) },
      { prototypeSlug: "client-review-portal", sourceRevision: revision },
    ),
    { code: "prototype_preview_projection_invalid" },
  );
});

test("Console invokes only the fixed Studio command and binds receipt to readback", async () => {
  const receipt = ownerReceipt();
  const calls = [];
  const runner = queuedRunner(
    [
      stoppedProjection(),
      { receipt, schema_version: 1, status: "applied" },
      runningProjection(receipt),
    ],
    calls,
  );
  const result = await commandPrototypePreviewOwner(
    "client-review-portal",
    {
      action: "start",
      expected: {
        instance_id: null,
        profile_digest: profileDigest,
        runtime_state: "stopped",
        source_digest: sourceDigest,
        source_revision: revision,
      },
      request_id: "console-preview:test:start:001",
    },
    { config, runner },
  );
  assert.equal(result.command.receipt.receipt_digest, receipt.receipt_digest);
  assert.equal(result.projection.runtime_state, "running");
  assert.equal(calls.length, 3);
  assert.ok(calls.every((call) => call.executable === "python3"));
  assert.ok(calls.every((call) => call.options.cwd === config.ownerRepoRoot));
  assert.equal(JSON.stringify(calls).includes("OOS_CALLER_SECRET"), false);
  assert.ok(calls[1].args.includes("start"));
  assert.ok(calls[1].args.includes("console-preview:test:start:001"));
  const expectedIndex = calls[1].args.indexOf("--expected-state");
  assert.deepEqual(JSON.parse(calls[1].args[expectedIndex + 1]), {
    instance_id: null,
    profile_digest: profileDigest,
    runtime_state: "stopped",
    source_digest: sourceDigest,
    source_revision: revision,
  });
});

test("stop acknowledges native stopped readback without inventing a latest running receipt", async () => {
  const previous = ownerReceipt();
  const current = runningProjection(previous);
  const expected = { instance_id: current.instance_id, profile_digest: profileDigest, runtime_state: "running", source_digest: sourceDigest, source_revision: revision };
  const { receipt_digest, ...body } = previous;
  const stopBody = { ...body, action: "stop", before_state: "running", after_state: "stopped", expected, request_id: "console-preview:test:stop:001" };
  const receipt = { ...stopBody, receipt_digest: canonicalDigest(stopBody) };
  for (const status of ["applied", "replayed"]) {
    const result = await commandPrototypePreviewOwner("client-review-portal", { action: "stop", expected, request_id: receipt.request_id }, {
      config, runner: queuedRunner([current, { schema_version: 1, status, receipt }, stoppedProjection()], []),
    });
    assert.equal(result.projection.runtime_state, "stopped");
    assert.equal(result.projection.latest_receipt, null);
    assert.equal(result.command.receipt.receipt_digest, receipt.receipt_digest);
  }
  const conflicting = [
    { ...stoppedProjection(), latest_receipt: { ref: `preview-runtime://receipts/${receipt.receipt_id}`, digest: `sha256:${"0".repeat(64)}` } },
    { ...stoppedProjection(), latest_receipt: { ref: "preview-runtime://receipts/prototype-preview-receipt:aaaaaaaaaaaaaaaaaaaaaaaa", digest: receipt.receipt_digest } },
    current,
  ];
  for (const readback of conflicting) await assert.rejects(commandPrototypePreviewOwner("client-review-portal", { action: "stop", expected, request_id: receipt.request_id }, {
    config, runner: queuedRunner([current, { schema_version: 1, status: "applied", receipt }, readback], []),
  }), error => error.code === "prototype_preview_owner_contract_invalid");
});

test("running start and restart cannot omit or substitute the exact latest receipt", async () => {
  for (const action of ["start", "restart"]) {
    const prior = runningProjection(ownerReceipt());
    const initial = action === "start" ? stoppedProjection() : prior;
    const expected = { instance_id: initial.instance_id, profile_digest: profileDigest, runtime_state: initial.runtime_state, source_digest: sourceDigest, source_revision: revision };
    const { receipt_digest, ...body } = ownerReceipt();
    const changed = { ...body, action, expected, before_state: expected.runtime_state, request_id: `console-preview:test:${action}:001` };
    const receipt = { ...changed, receipt_digest: canonicalDigest(changed) };
    for (const latest_receipt of [null, { ref: `preview-runtime://receipts/${receipt.receipt_id}`, digest: `sha256:${"0".repeat(64)}` }, { ref: "preview-runtime://receipts/prototype-preview-receipt:aaaaaaaaaaaaaaaaaaaaaaaa", digest: receipt.receipt_digest }]) {
      await assert.rejects(commandPrototypePreviewOwner("client-review-portal", { action, expected, request_id: receipt.request_id }, {
        config, runner: queuedRunner([initial, { schema_version: 1, status: "applied", receipt }, { ...runningProjection(receipt), latest_receipt }], []),
      }), error => error.code === "prototype_preview_owner_contract_invalid");
    }
  }
});

test("Preview admits only Studio's paired metadata-only or browser-local boundaries", async () => {
  for (const [mutation, persistence] of [["none", "runtime-metadata-only"], ["prototype-local", "browser-local"]]) {
    const projection = runningProjection();
    projection.boundary.mutation_boundary = mutation;
    projection.boundary.persistence_model = persistence;
    const result = await readPrototypePreviewOwner("client-review-portal", {
      config, runner: queuedRunner([projection], []),
    });
    assert.deepEqual(result.boundary, projection.boundary);
  }
  for (const [mutation, persistence] of [["none", "browser-local"], ["prototype-local", "runtime-metadata-only"],
    ["real-system", "browser-local"], ["prototype-local", "database"], ["none", null]]) {
    const projection = runningProjection();
    projection.boundary.mutation_boundary = mutation;
    projection.boundary.persistence_model = persistence;
    await assert.rejects(readPrototypePreviewOwner("client-review-portal", {
      config, runner: queuedRunner([projection], []),
    }), (error) => error.code === "prototype_preview_owner_contract_invalid");
  }
  for (const deniedBoundary of [{ data_mode: "real-readonly" }, { external_network: true },
    { public_ingress: true }, { visibility_tier: "public" }]) {
    const projection = runningProjection();
    Object.assign(projection.boundary, {
      mutation_boundary: "prototype-local", persistence_model: "browser-local", ...deniedBoundary,
    });
    assert.throws(() => assertPrototypePreviewProjection(projection, {
      prototypeSlug: "client-review-portal", sourceRevision: revision,
    }), { code: "prototype_preview_projection_invalid" });
  }
});

test("stale Console intent fails before Studio mutation", async () => {
  const calls = [];
  await assert.rejects(
    commandPrototypePreviewOwner(
      "client-review-portal",
      {
        action: "start",
        expected: {
          instance_id: "ffffffffffffffffffffffff",
          profile_digest: profileDigest,
          runtime_state: "running",
          source_digest: sourceDigest,
          source_revision: revision,
        },
        request_id: "console-preview:test:stale:001",
      },
      { config, runner: queuedRunner([stoppedProjection()], calls) },
    ),
    (error) =>
      error instanceof PrototypePreviewOwnerError &&
      error.code === "prototype_preview_expected_state_stale",
  );
  assert.equal(calls.length, 1);
});

test("receipt must preserve the exact atomic expected-state binding", async () => {
  const receipt = ownerReceipt();
  const conflictingBody = {
    ...receipt,
    expected: {
      ...receipt.expected,
      source_digest: `sha256:${"f".repeat(64)}`,
    },
  };
  delete conflictingBody.receipt_digest;
  const conflicting = {
    ...conflictingBody,
    receipt_digest: canonicalDigest(conflictingBody),
  };
  await assert.rejects(
    commandPrototypePreviewOwner(
      "client-review-portal",
      {
        action: "start",
        expected: receipt.expected,
        request_id: receipt.request_id,
      },
      {
        config,
        runner: queuedRunner(
          [
            stoppedProjection(),
            { receipt: conflicting, schema_version: 1, status: "applied" },
          ],
          [],
        ),
      },
    ),
    (error) =>
      error instanceof PrototypePreviewOwnerError &&
      error.code === "prototype_preview_owner_contract_invalid",
  );
});

test("proof binds current owner projection, receipt, and Security gate", async () => {
  const receipt = ownerReceipt();
  const projection = runningProjection(receipt);
  const proof = {
    health_digest: `sha256:${"d".repeat(64)}`,
    negative_checks: Object.fromEntries(
      ["bind", "ingress", "network", "mutation", "data", "maturity", "source", "receipt"].map(
        (key) => [key, true],
      ),
    ),
    positive_checks: ["profile", "source", "instance", "receipt"],
    profile_id: "client-review-portal",
    projection_digest: canonicalDigest(projection),
    prototype_id: "prototype:client-review-portal",
    receipt: projection.latest_receipt,
    schema_version: 1,
    security_decision: "evaluated-by-oos-before-operating-ready",
    security_gate: "gate:preview-runtime-operating-acceptance",
    status: "proven",
  };
  const result = await provePrototypePreviewOwner("client-review-portal", {
    config,
    runner: queuedRunner([projection, proof], []),
  });
  assert.equal(result.proof.projection_digest, canonicalDigest(projection));
});

test("owner failure is bounded and disconnected mode never invokes a command", async () => {
  await assert.rejects(
    readPrototypePreviewOwner("client-review-portal", { env: {} }),
    (error) =>
      error instanceof PrototypePreviewOwnerError &&
      error.code === "prototype_preview_live_mode_required",
  );
  await assert.rejects(
    readPrototypePreviewOwner("client-review-portal", {
      config,
      runner: async () => {
        const error = new Error("private owner diagnostic");
        error.stdout = JSON.stringify({
          code: "stale_runtime_state",
          message: "bounded owner message",
          status: "rejected",
        });
        throw error;
      },
    }),
    (error) =>
      error instanceof PrototypePreviewOwnerError &&
      error.code === "stale_runtime_state" &&
      !error.message.includes("private owner diagnostic"),
  );
});

test("Console projection makes Studio authority and receipts visible", () => {
  const receipt = ownerReceipt();
  const command = { receipt, schema_version: 1, status: "applied" };
  const record = recordFixture();
  const projected = projectPrototypePreviewOwnerRecord(
    record,
    runningProjection(receipt),
    null,
    "live",
  );
  const projectedReceipt = projectPrototypePreviewOwnerReceipt(record.id, command);
  assert.equal(projected.preview.runtimeState, "running");
  assert.match(projected.preview.profileSource, /Workspace Prototype Studio/);
  assert.equal(projected.preview.profileState, "profile-configured");
  assert.equal(projectedReceipt.authority, "source-projected");
  assert.equal(projectedReceipt.sourceVersion, revision);
});

test("only current running owner proof opens Baseline without approving lifecycle or replacing pending Maturity", () => {
  const projection = runningProjection(ownerReceipt());
  const proof = { status: "proven", profile_id: projection.profile_id, prototype_id: projection.prototype_id, receipt: projection.latest_receipt };
  const record = { ...recordFixture(), lifecycle: "candidate", currentMove: { id: "preview-proof", actionLabel: "Open Preview Runtime" } };
  const current = projectPrototypePreviewOwnerRecord(record, projection, proof, "live");
  assert.equal(current.preview.proofState, "proof-ready");
  assert.equal(current.preview.lastProofRef, proof.receipt.ref);
  assert.equal(current.currentMove.id, "baseline-promotion");
  assert.equal(current.lifecycle, "candidate");
  for (const id of ["candidate-promotion", "baseline-promotion", "movement-request", "archive", "closeout-retirement"]) {
    const pending = { ...record, currentMove: { id } };
    assert.deepEqual(projectPrototypePreviewOwnerRecord(pending, projection, proof, "live").currentMove, pending.currentMove);
  }
  for (const lifecycle of ["exploring", "baseline-approved", "graduated", "retired"]) {
    assert.equal(projectPrototypePreviewOwnerRecord({ ...record, lifecycle }, projection, proof, "live").currentMove.id, "preview-proof");
  }
  const invalid = [
    [projection, null, "live"],
    [{ ...projection, runtime_state: "stopped" }, proof, "live"],
    [{ ...projection, runtime_state: "stale" }, proof, "live"],
    [projection, { ...proof, status: "failed" }, "live"],
    [projection, { ...proof, profile_id: "wrong" }, "live"],
    [projection, { ...proof, prototype_id: "prototype:wrong" }, "live"],
    [projection, { ...proof, receipt: { ...proof.receipt, ref: "preview-runtime://receipts/old" } }, "live"],
    [projection, { ...proof, receipt: { ...proof.receipt, digest: `sha256:${"0".repeat(64)}` } }, "live"],
    [{ ...projection, latest_receipt: null }, proof, "live"],
    [projection, proof, "loading"], [projection, proof, "error"], [null, proof, "live"],
  ];
  for (const [owner, retained, state] of invalid) {
    // Start with retained proof-ready fields, as a real owner refresh does.
    const stale = { ...current, currentMove: record.currentMove };
    const denied = projectPrototypePreviewOwnerRecord(stale, owner, retained, state);
    assert.equal(denied.preview.proofState, "not-started", JSON.stringify([owner?.runtime_state, retained?.profile_id, state]));
    assert.equal(denied.preview.lastProofRef, null);
    assert.equal(denied.preview.lastCheckedAt, null);
    assert.equal(denied.currentMove.id, "preview-proof");
    assert.deepEqual(denied.evidence, stale.evidence, "retain historical evidence without declaring it current");
  }
});

function baseProjection() {
  return {
    boundary: {
      data_mode: "synthetic",
      external_network: false,
      mutation_boundary: "none",
      persistence_model: "runtime-metadata-only",
      public_ingress: false,
      visibility_tier: "private-internal",
    },
    maturity_claim: "prototype-preview-only",
    operator_actions: ["start", "status", "restart", "stop", "proof"],
    profile_digest: profileDigest,
    profile_id: "client-review-portal",
    prototype_id: "prototype:client-review-portal",
    schema_version: 1,
    source_digest: sourceDigest,
    source_revision: revision,
  };
}

function stoppedProjection() {
  return {
    ...baseProjection(),
    endpoint: null,
    instance_id: null,
    latest_receipt: null,
    runtime_state: "stopped",
  };
}

function runningProjection(receipt = null) {
  return {
    ...baseProjection(),
    endpoint: "http://127.0.0.1:18191",
    instance_id: "1234567890abcdef12345678",
    latest_receipt: receipt
      ? { digest: receipt.receipt_digest, ref: `preview-runtime://receipts/${receipt.receipt_id}` }
      : receiptRef,
    runtime_state: "running",
  };
}

function ownerReceipt() {
  const body = {
    action: "start",
    after_state: "running",
    before_state: "stopped",
    completed_at: "2026-10-08T15:00:00Z",
    expected: {
      instance_id: null,
      profile_digest: profileDigest,
      runtime_state: "stopped",
      source_digest: sourceDigest,
      source_revision: revision,
    },
    outcome: "applied",
    profile_digest: profileDigest,
    profile_id: "client-review-portal",
    prototype_id: "prototype:client-review-portal",
    receipt_id: "prototype-preview-receipt:1234567890abcdef12345678",
    request_id: "console-preview:test:start:001",
    schema_version: 1,
    source_digest: sourceDigest,
    source_revision: revision,
  };
  return { ...body, receipt_digest: canonicalDigest(body) };
}

function queuedRunner(outputs, calls) {
  return async (executable, args, options) => {
    calls.push({ executable, args, options });
    const next = outputs.shift();
    if (!next) throw new Error("unexpected owner command");
    return { stderr: "", stdout: JSON.stringify(next) };
  };
}

function recordFixture() {
  return {
    id: "prototype-client-review-portal",
    evidence: [],
    preview: {
      address: "",
      command: "",
      healthcheckPath: "",
      lastCheckLogRef: null,
      lastCheckedAt: null,
      lastProofRef: null,
      launchAdapter: "unassigned",
      port: "",
      profileRef: "",
      profileSource: "",
      profileState: "no-profile",
      proofState: "not-started",
      runtimeState: "unknown",
      workingDirectory: "",
    },
    projectionFreshness: "fixture",
  };
}

test("owner rejection never forwards private paths or raw diagnostics to the browser",async(context)=>{
 const root=mkdtempSync(join(tmpdir(),"preview-error-safety-"));context.after(()=>rmSync(root,{recursive:true,force:true}));
 const privateMessage="cannot read /private/operator/source/profile.yaml: filesystem details";
 const ownerConfig={...config,ownerRepoRoot:root};
 const reject=code=>async()=>{const error=new Error("process failure");error.stdout=JSON.stringify({status:"rejected",code,message:privateMessage});throw error;};
 await assert.rejects(readPrototypePreviewOwner("client-review-portal",{config:ownerConfig,runner:reject("profile_unreadable")}),error=>error.code==="prototype_preview_profile_missing"&&error.status===404&&!error.message.includes("/private/"));
 mkdirSync(join(root,"records/prototype-preview-profiles"),{recursive:true});writeFileSync(join(root,"records/prototype-preview-profiles/client-review-portal.yaml"),"unreadable specimen");
 await assert.rejects(readPrototypePreviewOwner("client-review-portal",{config:ownerConfig,runner:reject("profile_unreadable")}),error=>error.code==="prototype_preview_profile_unreadable"&&!error.message.includes("/private/"));
 await assert.rejects(readPrototypePreviewOwner("client-review-portal",{config:ownerConfig,runner:reject("unknown_owner_failure")}),error=>error.code==="prototype_preview_owner_rejected"&&!error.message.includes(privateMessage));
});
