// Isolated synthetic UI conformance only. This is not live operating evidence.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { buildRepositoryProvisionRequest } from "../src/domain-workspaces/repository/server/repository-custody-oos-client.ts";
import { repositoryUiFixture } from "../tests/support/repository-ui-fixture.mjs";
import { mockRepositoryRegister } from "../tests/support/repository-register-fixture.mjs";
import { provisioningResult } from "../tests/support/repository-provisioning-result.mjs";

const base = process.env.CONSOLE_REPOSITORY_GATE_TEST_URL ?? "http://127.0.0.1:3318";
const parsed = new URL(base);
if (parsed.hostname !== "127.0.0.1" || parsed.port === "3317") throw new Error("Use a separate loopback test instance, never the operator Console.");
const digest = character => `sha256:${character.repeat(64)}`;
const config = {
  operatorId: "operator:synthetic-console",
  policyProfileRef: { uri: "repo://synthetic/custody", digest: digest("2") },
  credentialBindingRef: { uri: "platform://synthetic/provisioning", digest: digest("3") },
};
const intent = {
  approvalNote: "Synthetic isolated approval, not a live provider command.",
  custodyKind: "dedicated-owner-repo", repositoryDescription: "Isolated provisioning UI conformance.",
  repositoryName: "isolated-provisioning", repositoryOwner: "example-organization",
  requestedAt: new Date().toISOString(), requestId: "repository-custody-request:isolated-provisioning-001",
  templateReviewed: true, visibility: "private", workspaceOwnerRef: "repo:isolated-provisioning",
};
const failed = provisioningResult(buildRepositoryProvisionRequest(intent, config));
failed.status = "failed";
failed.next_action = "request-correction";
failed.failure = { code: "repository_provider_readback_stale", message: "Provider branch-deletion setting does not match the approved baseline.", retryable: false };
failed.provider_operation.state = "provider-acknowledged";
failed.provider_operation.completion_path = null;
failed.provider_readback.applied_provisioning.settings.merge_policy.delete_branch_on_merge = false;
failed.receipt.outcome = "failed";
failed.receipt.workflow_status = "failed";
failed.receipt.repository_identity = null;
failed.receipt.custody.after = "unrecorded";
for (const key of Object.keys(failed.receipt.downstream_handoffs)) failed.receipt.downstream_handoffs[key] = "not-requested";
const applyingRequest = buildRepositoryProvisionRequest({ ...intent,
  requestId: `${intent.requestId}-applying`, repositoryName: "isolated-resume" }, config);
const applying = provisioningResult(applyingRequest, { status: "applying" });
let records = [failed, applying];
const originalFailure = JSON.stringify(failed);
const submissions = [];
const fixture = await repositoryUiFixture({proposalId:null});
const browser = await chromium.launch({ headless: true });
try {
  const desktop = {width: 2560, height: 1440};
  const page = await browser.newPage({ viewport: desktop, screen: desktop, deviceScaleFactor: 1, serviceWorkers: "block" });
  await page.route("**/*", route => {
    const req = route.request();
    return new URL(req.url()).origin === parsed.origin && req.method() === "GET" ? route.continue() : route.abort();
  });
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.route("**/api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === "POST" && path === "/api/repositories/provisioning/requests") {
      const body = request.postDataJSON();
      submissions.push(body);
      let result;
      if (body.resume === true) {
        assert.deepEqual(body, { requestId: applyingRequest.request_id, resume: true });
        result = provisioningResult(applyingRequest);
        records = records.map(item => item.request.request_id === applyingRequest.request_id ? result : item);
      } else {
        assert.equal(body.correctionOfRequestId, intent.requestId);
        assert.notEqual(body.requestId, intent.requestId);
        assert.equal(body.repositoryName, intent.repositoryName);
        assert.equal(body.repositoryOwner, intent.repositoryOwner);
        assert.equal(body.templateReviewed, true);
        result = provisioningResult(buildRepositoryProvisionRequest(body, config));
        records = [...records, result];
      }
      return route.fulfill({ status: 201, json: result });
    }
    assert.equal(request.method(), "GET", "No unrelated mutation is permitted by this isolated case.");
    if (path === "/api/console/capabilities") return route.fulfill({json:fixture.capabilities});
    if (path === "/api/proposals") return route.fulfill({json:{mode:"live",status:"current",records:[],observedAt:new Date().toISOString()}});
    if (path === "/api/workspace-continuity") return route.fulfill({json:fixture.continuity});
    if (path === "/api/repositories/custody/connections") {
      const id = `github:${intent.repositoryOwner}`;
      const ref = config.credentialBindingRef;
      return route.fulfill({json:{schema_version:1,default_connection_id:id,connections:[{
        id,account:intent.repositoryOwner,account_id:"1234",account_type:"organization",
        capabilities:{metadata:true,provisioning:true,lifecycle:false},credential_bindings:{metadata:ref,provisioning:ref},
      }]}});
    }
    if (path === "/api/repositories/custody/requests") return route.fulfill({ json: {
      schema_version: 1, mode: "live", status: "current", error: null, records, next_cursor: null,
    } });
    return route.fulfill({ status: 503, json: { error: "Unrelated owner isolated.", mode: "live", status: "offline" } });
  });
  await mockRepositoryRegister(page, fixture, {empty:true});
  async function openRetained(name) {
    await page.goto(base, {waitUntil:"domcontentloaded"});
    await page.waitForFunction(() => {
      const button=document.querySelector('button[title="Open REPOSITORY"]');
      const props=button && Object.keys(button).find(key=>key.startsWith("__reactProps$"));
      return Boolean(props && button[props]?.onClick);
    });
    await page.locator('button[title="Open REPOSITORY"]').click();
    await page.getByRole("button", {name:"Creation history",exact:true}).click();
    await page.getByRole("dialog",{name:"Creation history",exact:true}).getByRole("button",{name}).click();
    return page.getByRole("dialog", {name:"Repository request",exact:true});
  }
  let dialog = await openRetained(/isolated-provisioning.*Failed/);
  await dialog.getByRole("heading", {name:/custody incomplete/}).waitFor();
  assert.equal(await dialog.getByLabel("Repository name", {exact:true}).count(),0);
  await dialog.getByRole("button",{name:"Review correction",exact:true}).click();
  const review=page.getByRole("dialog",{name:"Review correction",exact:true});
  const complete=review.getByRole("button",{name:"Apply reviewed correction",exact:true});
  const reason=review.getByRole("textbox",{name:"Approval note",exact:true});
  assert.equal(await reason.inputValue(),"");
  assert.equal(await complete.isEnabled(),false);
  await reason.fill("Approve completing the exact retained settings without another creation.");
  assert.equal(submissions.length,0);
  await complete.click();
  await dialog.getByRole("heading", {name:"Repository created",exact:true}).waitFor();
  assert.equal(submissions.length,1);
  assert.equal(JSON.stringify(failed),originalFailure);
  dialog=await openRetained(/isolated-resume.*In progress/);
  assert.equal(await dialog.getByRole("textbox",{name:"Approval note"}).count(),0);
  await dialog.getByRole("button",{name:"Resume original request",exact:true}).click();
  await dialog.getByRole("heading",{name:"Repository created",exact:true}).waitFor();
  assert.equal(submissions.length,2);
  assert.deepEqual(pageErrors,[]);
  console.log("Isolated repository correction, reload and exact-request resume passed.");
} finally { await browser.close(); }
