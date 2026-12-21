import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  assertDeliveryWorkSessionDecision,
  recoveryFromWorkSession,
  assertDeliveryWorkSessionRecovery,
  assertDeliveryWorkSessionDecisionInput,
  assertDeliveryWorkSessionProjection,
  assertDeliveryWorkSessionSnapshot,
  deliveryWorkSessionTargetId,
} from "../../src/domain-workspaces/delivery/live-runtime/delivery-work-session-live-contract.ts";
import {
  closeDeliveryWorkSession,
  recoverDeliveryWorkSession,
  reconstructDeliveryWorkSession,
  continueDeliveryWorkSession,
  deliveryWorkSessionOperator,
  mergeDeliveryWorkSession,
  prepareDeliveryWorkSessionDecision,
  readDeliveryWorkSession,
  startDeliveryWorkSession,
} from "../../src/domain-workspaces/delivery/server/delivery-work-session-oos-client.ts";
import { DeliveryOosError } from "../../src/domain-workspaces/delivery/server/delivery-oos-client.ts";
import {
  directExecutionWorkSessionTarget,
  workSessionCommand,
  workSessionCommandLabel,
  workSessionReviewUrl,
  packageExecutionWorkSessionTarget,
  parseExecutionWorkItemReference,
} from "../../src/domain-workspaces/delivery/presentation/surfaces/execution-board/work-session/execution-work-session-target.ts";
import {
  assertCanonicalSourceRequest,
  canonicalSourceResponse,
} from "../support/console-source-projection.mjs";
import { DeliveryCommandUnconfirmed, submitTrackedDeliveryCommand } from "../../src/domain-workspaces/delivery/live-runtime/delivery-command-outcome.ts";

const env = {
  GOVERNANCE_CONSOLE_OPERATOR_ID: "operator:console-owner",
  OOS_BASE_URL: "http://127.0.0.1:8080",
  OOS_CALLER_ID: "governance-operations-console",
  OOS_CALLER_SECRET: "test-only-console-secret",
};

test("a lost Work Session response follows the original journal entry without resubmitting", async (t) => {
  const originalWindow = globalThis.window;
  const tab = new Map();
  globalThis.window = { sessionStorage: {
    getItem: key => tab.get(key) ?? null,
    setItem: (key, value) => tab.set(key, value),
    removeItem: key => tab.delete(key),
  } };
  t.after(() => {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  });

  const scope = "work-session:714";
  const reference = { kind: "work-session", target: "714", commandId: "work-session-command:console-prepare-original" };
  const result = projection({ receipt: true });
  result.command_receipt.command_id = reference.commandId;
  const accept = (body, recovered) => {
    assert.equal(recovered, true);
    return assertDeliveryWorkSessionProjection(body);
  };
  const reject = (body) => new Error(body.error);
  const journal = t.mock.method(globalThis, "fetch", async (path, options) => {
    assert.equal(path, "/api/delivery/execution/714/work-session/commands/" + encodeURIComponent(reference.commandId));
    assert.equal(options.method, undefined);
    return jsonResponse({ state: "completed", result });
  });

  for (const status of [408, 502, 503]) {
    const send = t.mock.fn(async () => {
      await assert.rejects(submitTrackedDeliveryCommand({
        scope,
        reference: { ...reference, commandId: "work-session-command:console-prepare-duplicate" },
        send: () => assert.fail("A second command must wait for the original result"),
        accept,
        reject,
      }), DeliveryCommandUnconfirmed);
      return jsonResponse({ error: "The original response was lost" }, status);
    });
    assert.deepEqual(await submitTrackedDeliveryCommand({ scope, reference, send, accept, reject }), result);
    assert.equal(send.mock.callCount(), 1);
    assert.equal(tab.size, 0);
  }
  assert.equal(journal.mock.callCount(), 3);

  await assert.rejects(submitTrackedDeliveryCommand({
    scope,
    reference,
    send: async () => jsonResponse({ error: "Request rejected before effects" }, 400),
    accept: () => assert.fail("Rejected input cannot produce local progress"),
    reject,
  }), /Request rejected before effects/);
  assert.equal(tab.size, 0);
  assert.equal(journal.mock.callCount(), 3);
});

test("case:delivery-execution-source-provenance-positive reads and advances only OOS-owned state", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const body = init.body ? JSON.parse(String(init.body)) : null;
    calls.push({ body, headers: init.headers, method: init.method, url: String(url) });
    const value = projection({
        receipt: init.method === "POST",
        revision:
          init.method === "POST"
            ? "2026-08-27T02:01:00.000Z"
            : "2026-08-27T02:00:00.000Z",
      });
    if (init.method === "GET") {
      assertCanonicalSourceRequest(init);
      return canonicalSourceResponse(value, {
        recordRef: "openproject://work_packages/714",
        sourceOwner: "workspace-delivery-art",
      });
    }
    return jsonResponse(value);
  };

  const current = await readDeliveryWorkSession(714, { env, fetchImpl });
  const continued = await continueDeliveryWorkSession(
    714,
    {
      commandId: "work-session-command:console-continue-714-1",
      expectedSessionRevision: current.session_revision,
    },
    { env, fetchImpl },
  );

  assert.equal(current.work_item_id, "work-item-714");
  assert.equal(continued.command_receipt.result_state, "source-work");
  assert.equal(
    calls[0].url,
    "http://127.0.0.1:8080/v1/delivery-work-items/714/work-session",
  );
  assert.equal(calls[0].method, "GET");
  assert.equal(calls[0].headers["x-oos-operator-id"], "operator:console-owner");
  assert.equal(calls[1].method, "POST");
  assert.match(calls[1].url, /\/work-session\/continue$/);
  assert.deepEqual(calls[1].body, {
    command: {
      command_id: "work-session-command:console-continue-714-1",
      expected_session_revision: "2026-08-27T02:00:00.000Z",
    },
  });
});

test("case:delivery-work-session-start preserves the reviewed decision and command identity", async () => {
  const calls = [];
  const decision = acceptedDecision();
  const fetchImpl = async (url, init) => {
    calls.push({
      body: JSON.parse(String(init.body)),
      headers: init.headers,
      url: String(url),
    });
    return jsonResponse(projection({ receipt: true }));
  };

  await startDeliveryWorkSession(
    714,
    {
      commandId: "work-session-command:console-start-714-1",
      decision,
      expectedSessionRevision: null,
    },
    { env, fetchImpl },
  );

  assert.deepEqual(calls[0].body.command.decision, decision);
  assert.equal(
    calls[0].headers["x-oos-caller-id"],
    "governance-operations-console",
  );
  assert.equal(
    calls[0].headers["x-oos-caller-secret"],
    "test-only-console-secret",
  );
  assert.equal(
    calls[0].headers["x-oos-operator-id"],
    "operator:console-owner",
  );
  assert.deepEqual(deliveryWorkSessionOperator(env), {
    decision_source: "operator",
    id: "operator:console-owner",
  });
});

test("ordinary source authorization is forwarded separately from the unchanged actual Work Session decision", async () => {
  const bodies = [], sourceIntentRef = "source-intent:actual-session/successor+1";
  const fetchImpl = async (_url, init) => { bodies.push(JSON.parse(init.body)); return jsonResponse(projection({ receipt: true })); };
  const decision = acceptedDecision();
  await startDeliveryWorkSession(714, { commandId: "work-session-command:source-start", expectedSessionRevision: null, decision, sourceIntentRef }, { env, fetchImpl });
  await continueDeliveryWorkSession(714, { commandId: "work-session-command:source-continue", expectedSessionRevision: "2026-08-27T02:00:00.000Z", sourceIntentRef }, { env, fetchImpl });
  assert.deepEqual(bodies[0].command.decision, decision); assert.equal(bodies[0].command.source_intent_ref, sourceIntentRef); assert.equal(bodies[1].command.source_intent_ref, sourceIntentRef);
  const value = projection(); value.source_authorization = { intent_ref: sourceIntentRef, session_id: value.session_id, revision: "2026-08-27T02:00:00.001Z" };
  assert.equal(assertDeliveryWorkSessionProjection(value).source_authorization.intent_ref, sourceIntentRef);
  value.source_authorization.session_id = "different-session"; assert.throws(() => assertDeliveryWorkSessionProjection(value), /another session/);
});

test("case:delivery-work-session-terminal-actions preserve exact revision and bounded routes", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ body: JSON.parse(String(init.body)), url: String(url) });
    return jsonResponse(projection({ receipt: true }));
  };
  const command = {
    commandId: "work-session-command:console-terminal-714-1",
    expectedSessionRevision: "2026-08-27T02:00:00.000Z",
  };

  await mergeDeliveryWorkSession(714, command, { env, fetchImpl });
  await closeDeliveryWorkSession(714, command, { env, fetchImpl });

  assert.match(calls[0].url, /\/work-session\/merge$/);
  assert.match(calls[1].url, /\/work-session\/close$/);
  for (const call of calls) {
    assert.deepEqual(call.body, {
      command: {
        command_id: command.commandId,
        expected_session_revision: command.expectedSessionRevision,
      },
    });
  }
});

test("case:delivery-execution-end-to-end-positive rebuilds accepted input from a fresh OOS-owned draft", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(String(init.body));
    calls.push({ body, url: String(url) });
    return jsonResponse({
      ...projection({ session: false }),
      decision_draft: preparedDecisionDraft(),
    });
  };

  const decision = await prepareDeliveryWorkSessionDecision(
    714,
    decisionInput(),
    "work-session-command:console-start-714-2",
    null,
    { env, fetchImpl },
  );
  assert.equal(calls.length, 1);
  assert.match(
    calls[0].body.command.command_id,
    /^work-session-command:console-prepare-[a-f0-9]{64}$/,
  );
  assert.equal(calls[0].body.command.decision, undefined);
  assert.deepEqual(decision, acceptedDecision());
});

test("explicit shared landing coverage survives fresh source preparation without browser-derived identity", async () => {
  const recordedPlan = { recorded_artifact_digest: `sha256:${"b".repeat(64)}` };
  const input = { ...decisionInput(), architecture: { required: true, artifactLocation: recordedPlan },
    coveredWorkItemIds: ["work-item-714", "work-item-715", "work-item-716"],
    caller_id: "untrusted-caller", operator: { id: "untrusted-operator" } };
  assert.equal(assertDeliveryWorkSessionDecisionInput(input), input);
  const draft = preparedDecisionDraft();
  const result = await prepareDeliveryWorkSessionDecision(714, input, "work-session-command:coverage-714", null, {
    env, fetchImpl: async (_url, init) => {
      assert.equal(JSON.parse(init.body).command.decision, undefined);
      return jsonResponse({ ...projection({ session: false }), decision_draft: draft });
    },
  });
  assert.deepEqual(result.covered_work_item_ids, input.coveredWorkItemIds);
  assert.equal(result.work_item_id, "work-item-714");
  assert.equal(result.caller_id, env.OOS_CALLER_ID);
  assert.equal(result.operator.id, env.GOVERNANCE_CONSOLE_OPERATOR_ID);
  assert.deepEqual(draft.covered_work_item_ids, ["work-item-714"]);
  assertDeliveryWorkSessionDecision(result);
  assert.deepEqual(result.architecture, { required: true, artifact_location: recordedPlan });
});

test("invalid coverage cannot replace the selected target or create an owner preparation", async () => {
  for (const [coveredWorkItemIds, expectedFailure] of [
    [[], /non-empty and unique/],
    [["work-item-714", "work-item-714"], /non-empty and unique/],
    [["714"], /covered ART items is invalid/],
    [["work-item-0"], /covered ART items is invalid/],
  ]) {
    assert.throws(() => assertDeliveryWorkSessionDecisionInput({ ...decisionInput(), coveredWorkItemIds }), expectedFailure);
  }
  let calls = 0;
  await assert.rejects(prepareDeliveryWorkSessionDecision(714,
    { ...decisionInput(), coveredWorkItemIds: ["work-item-715"] }, "work-session-command:wrong-coverage", null,
    { env, fetchImpl: async () => { ++calls; assert.fail("No owner preparation for another target"); } }),
  error => error.code === "delivery_work_session_coverage_target_required");
  assert.equal(calls, 0);
});

test("case:delivery-execution-source-provenance-negative rejects mismatched source and malformed drafts", async () => {
  await assert.rejects(
    readDeliveryWorkSession(714, {
      env,
      fetchImpl: async (_url, init) => {
        assertCanonicalSourceRequest(init);
        return canonicalSourceResponse(
          { ...projection(), work_item_id: "work-item-715" },
          {
            recordRef: "openproject://work_packages/714",
            sourceOwner: "workspace-delivery-art",
          },
        );
      },
    }),
    (error) =>
      error instanceof DeliveryOosError &&
      error.code === "delivery_work_session_target_mismatch" &&
      error.status === 502,
  );

  const malformedDecision = acceptedDecision();
  malformedDecision.architecture.artifact_location = null;
  assert.throws(
    () => assertDeliveryWorkSessionDecision(malformedDecision),
    /architecture must name/i,
  );
  assert.throws(() => deliveryWorkSessionTargetId(0), /target is invalid/i);
  assert.throws(
    () => deliveryWorkSessionTargetId(Number.MAX_SAFE_INTEGER + 1),
    /target is invalid/i,
  );
});

test("Delivery work-session target entry normalizes exact ART references without inventing package truth", () => {
  assert.equal(parseExecutionWorkItemReference("1175"), 1175);
  assert.equal(parseExecutionWorkItemReference(" #1175 "), 1175);
  assert.equal(parseExecutionWorkItemReference("work-item-1175"), 1175);
  for (const invalid of ["", "#0", "item-1175", "1175 extra", "9007199254740992"]) {
    assert.throws(() => parseExecutionWorkItemReference(invalid), /Enter a work item number/i);
  }

  assert.deepEqual(directExecutionWorkSessionTarget(1175), {
    description:
      "Check what this work needs before you start or continue.",
    entry: "direct",
    sourceLabel: "Entry route",
    sourceValue: "Opened by work item number",
    title: "Work item #1175",
    workItemId: 1175,
  });
  assert.deepEqual(
    packageExecutionWorkSessionTarget(
      {
        delivery_package_id: "package-1",
        legacy_epic_id: 714,
        display_name: "Selected package",
        source_ref: "openproject://work_packages/714",
        summary: "Package-owned execution target.",
      },
      714,
    ),
    {
      description: "Package-owned execution target.",
      entry: "package",
      sourceLabel: "Package",
      sourceValue: "Epic #714",
      title: "Selected package",
      workItemId: 714,
    },
  );
});

test("case:delivery-execution-end-to-end-negative keeps browser authority bounded", () => {
  const hookSource = readFileSync(
    new URL(
      "../../src/domain-workspaces/delivery/live-runtime/use-delivery-work-session-live-runtime.ts",
      import.meta.url,
    ),
    "utf8",
  );
  const modalSource = readFileSync(
    new URL(
      "../../src/domain-workspaces/delivery/presentation/surfaces/execution-board/work-session/execution-work-session-modal.tsx",
      import.meta.url,
    ),
    "utf8",
  );

  for (const source of [hookSource, modalSource]) {
    assert.doesNotMatch(source, /OOS_CALLER_SECRET/);
    assert.doesNotMatch(source, /fetch\([^)]*openproject:/is);
    assert.doesNotMatch(source, /\/v1\/.*openproject/i);
    assert.doesNotMatch(source, /recordLocalDeliveryExecutionAction/);
    assert.doesNotMatch(source, /submitExecutionActionCommand/);
  }
  assert.match(hookSource, /work-session-command:console-/);
  assert.match(hookSource, /expectedSessionRevision/);
  assert.match(hookSource, /command\("merge"\)/);
  assert.match(hookSource, /command\("close"\)/);
  assert.match(modalSource, /projection\.command_receipt/);
  const actionSource = readFileSync(new URL("../../src/domain-workspaces/delivery/presentation/surfaces/execution-board/work-session/execution-work-session-target.ts", import.meta.url), "utf8");
  assert.match(actionSource, /source-merge-approval-required/);
  assert.match(actionSource, /art-closeout-required/);
  assert.match(actionSource, /draft-finalization/);
  assert.match(actionSource, /project-review-evidence/);
  assert.match(actionSource, /cleanup-required/);
  assert.match(actionSource, /cleanup-retry-required/);
  assert.equal(workSessionCommand("art-closeout-required"), "close");
  assert.equal(workSessionCommandLabel("art-closeout-required"), "Complete the covered work");
  assert.match(modalSource, /projection\.closeout/);
});

test("Delivery work-session contracts accept incomplete OOS drafts but require accepted decisions", () => {
  const draft = acceptedDecision();
  draft.architecture = { artifact_location: null, required: null };
  assert.equal(assertDeliveryWorkSessionDecision(draft, true).work_item_id, "work-item-714");
  assert.throws(
    () => assertDeliveryWorkSessionDecision(draft),
    /architecture requirement is required/i,
  );
  assert.equal(
    assertDeliveryWorkSessionProjection({
      ...projection(),
      decision_draft: draft,
    }).decision_draft.architecture.required,
    null,
  );
  assert.equal(
    assertDeliveryWorkSessionSnapshot({
      error: null,
      mode: "live",
      observedAt: "2026-08-27T02:00:00.000Z",
      projection: projection(),
      status: "current",
    }).status,
    "current",
  );
});

test("Delivery work-session contracts validate lifecycle and terminal evidence projections", () => {
  const terminal = {
    ...projection(),
    cleanup_receipt: { outcome: "complete" },
    lifecycle_context: {
      commissioned: true,
      default_mode: "packet",
      latest_binding: null,
      measurements: {
        denied_count: 0,
        packet_count: 2,
        raw_fallback_count: 0,
      },
    },
    projection: {
      complete: true,
      gate: null,
      state: "complete",
      summary: "Source and evidence are complete.",
    },
    pull_request: { state: "merged" },
    covered_work_item_ids: ["work-item-714", "work-item-715"],
    closeout: {
      ancestor_dispositions: [
        {
          disposition: "ready-for-closeout",
          open_descendant_count: 0,
          status: "In progress",
          subject: "Delivery feature",
          type: "Feature",
          work_item_id: "work-item-700",
        },
      ],
      completed: [{ status: "done", work_item_id: "work-item-714" }],
      covered_work_item_ids: ["work-item-714", "work-item-715"],
      failed: [{ work_item_id: "work-item-715" }],
      initiative_disposition: {
        blocked_count: 0,
        delivery_id: "delivery-698",
        disposition: "retained-open-work",
        epic_status: "In progress",
        open_descendant_count: 1,
        ready_for_closeout: false,
        reasons: ["One descendant remains open."],
      },
      packet_digest: `sha256:${"c".repeat(64)}`,
      packet_id: "review-packet:delivery-698-work-item-714",
      parent_closeouts: [],
      skipped_work_items: [],
      state: "partial_failure",
    },
  };
  assert.equal(
    assertDeliveryWorkSessionProjection(terminal).cleanup_receipt.outcome,
    "complete",
  );
  assert.deepEqual(
    assertDeliveryWorkSessionProjection(terminal).closeout.covered_work_item_ids,
    ["work-item-714", "work-item-715"],
  );
  assert.equal(
    assertDeliveryWorkSessionProjection(terminal).closeout.initiative_disposition
      .disposition,
    "retained-open-work",
  );
  assert.throws(
    () =>
      assertDeliveryWorkSessionProjection({
        ...terminal,
        lifecycle_context: {
          ...terminal.lifecycle_context,
          measurements: {
            ...terminal.lifecycle_context.measurements,
            raw_fallback_count: -1,
          },
        },
      }),
    /raw_fallback_count is invalid/i,
  );
  assert.throws(
    () =>
      assertDeliveryWorkSessionProjection({
        ...terminal,
        closeout: {
          ...terminal.closeout,
          ancestor_dispositions: [
            {
              ...terminal.closeout.ancestor_dispositions[0],
              disposition: "work-complete",
            },
          ],
        },
      }),
    /ancestor disposition is invalid/i,
  );
});

function acceptedDecision() {
  return {
    architecture: {
      artifact_location: {
        relative_path: ".art/architecture-packet-delivery-886-v1.json",
        repo: "operator-orchestration-service",
      },
      required: true,
    },
    artifact_type: "delivery_art_work_session_decision",
    caller_id: "governance-operations-console",
    covered_work_item_ids: ["work-item-714"],
    human_gate_work_item_ids: { security_acceptance: [] },
    landing_unit: {
      base_ref: "origin/main",
      branch: "feature/714-governed-work",
      decision: "child_isolated_landing_unit",
      id: "delivery-698-work-item-714",
      rollback_boundary: "Revert the selected child source unit.",
      split_reason: "The child has an independent review and rollback boundary.",
    },
    operator: {
      decision_source: "operator",
      id: "operator:console-owner",
    },
    schema_version: 1,
    work_item_id: "work-item-714",
  };
}

function preparedDecisionDraft() {
  const decision = acceptedDecision();
  decision.architecture = { artifact_location: null, required: null };
  decision.landing_unit.branch = "feature/714-replace-with-purpose";
  decision.landing_unit.rollback_boundary = "[operator-input-required] rollback";
  decision.landing_unit.split_reason = "[operator-input-required] split";
  return decision;
}

function decisionInput() {
  return {
    architecture: {
      artifactLocation: {
        relative_path: ".art/architecture-packet-delivery-886-v1.json",
        repo: "operator-orchestration-service",
      },
      required: true,
    },
    branch: "feature/714-governed-work",
    landingUnitDecision: "child_isolated_landing_unit",
    landingUnitId: "delivery-698-work-item-714",
    rollbackBoundary: "Revert the selected child source unit.",
    splitReason: "The child has an independent review and rollback boundary.",
  };
}

function projection({
  receipt = false,
  revision = "2026-08-27T02:00:00.000Z",
  session = true,
} = {}) {
  return {
    ...(receipt
      ? {
          command_receipt: {
            caller_id: "governance-operations-console",
            command_id: "work-session-command:console-continue-714-1",
            completed_at: revision,
            digest: `sha256:${"a".repeat(64)}`,
            executor_id: "source-executor:dev-integration",
            operator_id: "operator:console-owner",
            ref: "oos://delivery-art/work-session-command-receipts/continue-714-1",
            request_digest: `sha256:${"b".repeat(64)}`,
            result_state: "source-work",
            work_item_id: "work-item-714",
          },
          replayed: false,
        }
      : {}),
    delivery_id: "delivery-698",
    covered_work_item_ids: ["work-item-714"],
    landing_unit_id: session ? "delivery-698-work-item-714" : null,
    next_action: {
      authority: "governance-operations-console",
      code: "source-work-required",
      reason: "Complete the bounded source change.",
    },
    session_id: session ? "work-session:delivery-698:delivery-698-work-item-714" : null,
    session_revision: session ? revision : null,
    source: {
      base_commit: "c".repeat(40),
      branch: "feature/714-governed-work",
      changed_files: ["src/example.ts"],
      head_commit: "d".repeat(40),
      state: "unpushed",
      upstream_commit: null,
    },
    state: "source-work",
    work_item_id: "work-item-714",
    workflow_id: "delivery-art-work-session",
  };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

test("typed session actions cover retained partial closeout and reconstruction without executing owner command strings",()=>{
  assert.equal(workSessionCommand("landing-unit-closeout-retry-required"),"close");
  assert.equal(workSessionCommandLabel("landing-unit-closeout-retry-required"),"Retry completing the work");
  assert.equal(workSessionCommand("architecture-reconstruction-required"),"reconstruct");
  assert.equal(workSessionCommand("source-binding-reconstruction-required"),"reconstruct");
  assert.equal(workSessionCommand("architecture-compatible-refresh-required"),"continue");
  for(const code of ["initiative-closeout-required","initiative-work-remains","architecture-recovery-required","pull-request-review-required","unknown-shell-command"])
    assert.equal(workSessionCommand(code),null,"Navigation and human decisions cannot become generic commands");
  assert.equal(workSessionReviewUrl("https://github.com/example/repo/pull/1"),"https://github.com/example/repo/pull/1");
  for(const url of ["javascript:alert(1)","https://evil.example/repo/pull/1","https://secret@github.com/org/repo/pull/1","https://github.com/org/repo/settings"])
    assert.equal(workSessionReviewUrl(url),null);
});
test("recovery uses reviewed owner bindings and preserves exact replay input without a fresh read blocking lost acknowledgements",async()=>{
  const current=projection();current.next_action={authority:"operator-orchestration-service",code:"architecture-recovery-required",reason:"Superseded architecture"};
  current.pull_request={state:"merged",url:"https://github.com/example/repo/pull/1",head_commit:"a".repeat(40),merge_commit:"b".repeat(40)};
  const recovery=recoveryFromWorkSession(current,"Preserve this completed source attempt while replacing its superseded architecture.");
  const calls=[],command={commandId:"work-session-command:reviewed-recovery",expectedSessionRevision:current.session_revision,recovery};
  const fetchImpl=async(url,init)=>{calls.push({url:String(url),body:JSON.parse(init.body),method:init.method});return jsonResponse(projection());};
  await recoverDeliveryWorkSession(714,command,{env,fetchImpl});await recoverDeliveryWorkSession(714,command,{env,fetchImpl});
  assert.deepEqual(calls[0],calls[1]);assert.equal(calls[0].method,"POST");assert.match(calls[0].url,/work-session\/recover$/);
  assert.deepEqual(calls[0].body.command.recovery,recovery);
  assert.throws(()=>assertDeliveryWorkSessionRecovery({...recovery,session_revision:"2020-01-01T00:00:00Z"},command.expectedSessionRevision), /substantive recovery reason/);
  assert.throws(()=>recoveryFromWorkSession({...current,pull_request:{state:"missing"}},command.recovery.reason), /substantive recovery reason/);
  const before=calls.length;await assert.rejects(recoverDeliveryWorkSession(714,{...command,recovery:{...recovery,reason:"short"}},{env,fetchImpl}), /substantive recovery reason/);assert.equal(calls.length,before);
  await reconstructDeliveryWorkSession(714,{commandId:"work-session-command:reconstruct",expectedSessionRevision:current.session_revision},{env,fetchImpl});
  assert.match(calls.at(-1).url,/work-session\/reconstruct$/);
});

test("history accepts distinct closed work groups and rebuilds without an action target", () => {
  const first = {session_id:"work-session:delivery-698:work",landing_unit_id:"work",outcome:"complete",finalized_at:"2026-09-01T13:10:00Z"};
  const second = {...first,session_id:first.session_id+":r2",outcome:"complete-with-retained-resources"};
  const result = {...projection({session:false}),state:"closed",cleanup_history:[first,second],
    next_action:{code:"initiative-work-remains",authority:"workspace-delivery-art",reason:"Open the work board."},
    closed_review_unavailable:true, closed_review:{covered_work_item_ids:["work-item-714"],pull_request_urls:[], verification_recorded:false}};
  delete result.source;
  assert.deepEqual(assertDeliveryWorkSessionProjection(result),result);
  const archived = {...result, closed_review_archived_count:2};
  delete archived.closed_review; delete archived.closed_review_unavailable;
  assert.deepEqual(assertDeliveryWorkSessionProjection(archived),archived);
  const mixed = {...archived, closed_review_archived_count:1, closed_review:result.closed_review};
  assert.deepEqual(assertDeliveryWorkSessionProjection(mixed),mixed);
  for (const [patch, expectedFailure] of [
    [{closed_review_archived_count:3}, /Invalid archived review coverage/],
    [{closed_review_archived_count:0}, /Invalid archived review coverage/],
    [{closed_review_archived_count:"1"}, /Invalid archived review coverage/],
    [{closed_review_unavailable:true}, /Invalid archived review coverage/],
    [{closed_review:result.closed_review}, /Invalid archived review coverage/],
    [{closed_review_archived_count:1}, /Invalid archived review coverage/],
    [{state:"active"}, /Session history requires/],
  ]) {
    assert.throws(() => assertDeliveryWorkSessionProjection({...archived,...patch}), expectedFailure);
  }
  for (const patch of [{verification_recorded:true},{passed_checks:["Pass"]}]) {
    assert.throws(() => assertDeliveryWorkSessionProjection({...mixed, closed_review:{...mixed.closed_review,...patch}}), /Invalid archived review coverage/);
  }
  for (const [patch, expectedFailure] of [
    [{session_id:first.session_id}, /Session history requires/],
    [{session_revision:first.finalized_at}, /Session history requires/],
    [{state:"cleanup-required"}, /Session history requires/],
    [{landing_unit_id:"work"}, /Session history requires/],
    [{cleanup_receipt:first}, /Session history requires/],
    [{cleanup_history:[]}, /Session history requires/],
    [{cleanup_history:[first]}, /Session history requires/],
    [{cleanup_history:[first,first]}, /Closed session identity/],
    [{delivery_id:"delivery-699"}, /Closed session identity/],
    [{source_authorization:{intent_ref:"source-intent:other",session_id:second.session_id}}, /Source authorization belongs/],
  ]) {
    assert.throws(() => assertDeliveryWorkSessionProjection({...result,...patch}), expectedFailure);
  }
  for (const [patch, expectedFailure] of [
    [{outcome:"removed"}, /session cleanup result/],
    [{session_id:first.session_id+":r0"}, /Closed session identity/],
    [{landing_unit_id:"other"}, /Closed session identity/],
    [{finalized_at:"yesterday"}, /session closure date/],
  ]) {
    assert.throws(() => assertDeliveryWorkSessionProjection({...result,cleanup_history:[first,{...second,...patch}]}), expectedFailure);
  }
});
