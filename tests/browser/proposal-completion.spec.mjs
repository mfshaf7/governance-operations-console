import {sampleIntakeRequest} from "../support/intake-request.mjs";
import { checkIntakeEntry, watchIntakeEntry } from "../support/intake-entry.mjs";
import { test, expect } from "@playwright/test";
import { proposalCompletionRecord, proposalCompletionRoute } from "../support/proposal-completion-fixture.mjs";

const base = process.env.CONSOLE_TEST_BASE_URL ?? "http://127.0.0.1:4317";
test.setTimeout(90000);

async function checkHubHistory(page) {
  const hub = page.getByRole("dialog", {name:"Proposal Hub", exact:true});
  const history = page.getByRole("dialog", {name:"Proposal History", exact:true});
  const steps = hub.locator('[data-teras-hub-slot="progress"]');
  for (const label of ["Triage", "Disposition", "Handoff"]) {
    await expect(steps.getByRole("button", {name:new RegExp(label)})).toBeVisible();
  }
  for (const [slot, label] of [["action", "Open History"], ["history", "View History"]]) {
    const panel = hub.locator(`[data-teras-hub-slot="${slot}"]`);
    await panel.getByRole("button", {name:label, exact:true}).click();
    await expect(history).toBeVisible();
    await history.getByRole("button", {name:"Back to Hub", exact:true}).click();
    await expect(hub).toBeVisible();
  }
}

async function openProposalRow(page, record, titleOverride) {
  const writes = [];
  await page.route("**/api/**", route => {
    if (["GET", "HEAD", "OPTIONS"].includes(route.request().method())) return route.fallback();
    writes.push(route.request().url());
    return route.abort();
  });
  if (record) {
    await page.route(url => url.pathname === "/api/proposals" && !url.searchParams.has("view"), route => route.fulfill({json: {
      mode: "live", status: "current", error: null, observedAt: new Date().toISOString(), records: [record],
    }}));
    await page.route(`**/api/proposals/${record.projection.proposal_id}`, route =>
      route.fulfill({json: {...record, summaryOnly: false}}));
  }
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => {
    const n = document.querySelector('button[title="Open PROPOSAL"]');
    const key = n && Object.keys(n).find(key => key.startsWith("__reactProps$"));
    return Boolean(key && n[key].onClick);
  }, null, {timeout: 60000});
  await page.locator('button[title="Open PROPOSAL"]').click();
  const title = titleOverride ?? record?.projection.title ?? "Completed proposal";
  const row = page.getByRole("row").filter({hasText: title});
  await expect(row).toBeVisible({timeout:60000});
  if (!record && !titleOverride) {
    const table = page.getByRole("table", {name:"Proposals",exact:true});
    const count = await table.locator("tbody tr").count();
    await expect(page.getByText(`Search all ${count} proposals in this preview.`, {exact:true})).toBeVisible();
    await expect.poll(() => table.evaluate(t => t.offsetWidth - t.parentElement.clientWidth)).toBeLessThanOrEqual(1);
  }
  return { row, writes };
}

async function openProposal(page, record, titleOverride) {
  const { row, writes } = await openProposalRow(page, record, titleOverride);
  await row.click();
  const launcher = page.locator('[data-proposal-open-hub-action="true"]');
  const startsInHistory = /view history/i.test(await launcher.textContent() ?? "");
  await launcher.click();
  if (startsInHistory) await page.getByRole('dialog', {name:'Proposal History', exact:true}).getByRole('button', {name:'Back to Hub', exact:true}).click();
  return writes;
}

test("historical implementation stays Done through Hub, locked Disposition and History", async ({page}) => {
  const writes = await openProposal(page, proposalCompletionRecord());
  await expect(page.getByRole("heading", {name:"Proposal Complete",exact:true})).toBeVisible();
  await expect(page.getByText("Route Needed",{exact:true})).toHaveCount(0);
  await expect(page.locator('[data-proposal-hub-primary-action="true"]')).toHaveText("Open History");
  const hub = page.getByRole("dialog", {name:"Proposal Hub",exact:true});
  await expect(hub.getByRole("button",{name:/Handoff/})).toBeDisabled();
  await hub.getByRole("button",{name:/Disposition.*Archive/}).click();
  const confirmation = page.getByRole("region", {name:"Disposition Gate", exact:true});
  await expect(confirmation).toContainText("Read-only");
  await expect(confirmation).toHaveCSS("--panel-rgb", /^245,\s*239,\s*226$/);
  await expect(page.getByText("No route details were recorded for this completed proposal. No new route is required.",{exact:true})).toBeVisible();
  await expect(page.getByRole("radiogroup",{name:"Proposal route target",exact:true})).toHaveCount(0);
  await expect(page.getByRole('button', {name:'Record decision', exact:true})).toHaveCount(0);
  await expect(page.getByRole("textbox",{name:"Decision notes",exact:true})).toHaveAttribute("readonly", "");
  await page.locator('[data-proposal-workflow-action="view-history"]').click();
  await expect(page.getByRole("dialog",{name:"Proposal History",exact:true})).toBeVisible();
  expect(writes).toEqual([]);
});

for (const target of ["delivery", "prototype"]) test(`completed ${target} handoff retains read-only inspection`, async ({page}) => {
  const targetRecord = target === "delivery" ? "openproject://work_packages/901" : "record://prototype-captures/proposal-851";
  const record = proposalCompletionRecord({status:"accepted",record_version:"version-19",route:proposalCompletionRoute(target),handoff:{state:"applied",packet_ref:"proposal-handoff:idea-851:version-17",target_receipt_ref:"receipt:example",target_record_ref:targetRecord}});
  const preparedEvent = {
    schema_version:1, event_id:"proposal-event:851:prepared", event_type:"handoff-prepared",
    proposal_id:"idea-851", record_version:"version-18", status_before:"accepted", status_after:"accepted",
    actor:{kind:"operator",id:"operator:fixture"}, command_id:"command:prepare", receipt_refs:["receipt:prepare"],
    summary:"Keep the first release limited to the original pilot.", occurred_at:"2026-06-21T06:00:00Z",
  };
  record.history.events = [preparedEvent, {...preparedEvent,event_id:"proposal-event:851:applied",event_type:"handoff-applied",
    record_version:"version-19",command_id:"command:apply",receipt_refs:["receipt:example"],summary:"Applied the prepared Proposal handoff.",occurred_at:"2026-06-21T07:00:00Z"}];
  const writes = await openProposal(page, record);
  await expect(page.getByRole("heading",{name:"Proposal Complete",exact:true})).toBeVisible();
  await page.getByRole("dialog",{name:"Proposal Hub",exact:true}).getByRole("button",{name:/Handoff.*Archive/}).click();
  await expect(page.getByRole("dialog",{name:"Proposal Handoff",exact:true})).toBeVisible();
  const confirmation = page.getByRole("region", {name:"Handoff confirmation", exact:true});
  await expect(confirmation.getByRole("heading", {name:"Handoff recorded", exact:true})).toBeVisible();
  await expect(confirmation).toHaveCSS("--panel-rgb", /^130,\s*236,\s*151$/);
  const summary = page.getByRole("region", {name:"Handoff summary", exact:true});
  await expect(summary).toContainText(record.projection.triage_summary);
  await expect(summary).toContainText(record.projection.decision_notes);
  await expect(summary).toContainText(record.projection.route.rationale);
  await expect(summary.getByRole("table", {name:"Handoff summary facts"})).toContainText(target === "delivery" ? "Epic #901" : "proposal-851");
  await expect(page.getByRole("article", {name:"Handoff notes", exact:true})).toHaveText(preparedEvent.summary);
  await expect(confirmation.getByRole("button", {name:target === "delivery" ? "Open Work Design" : "Open Prototype", exact:true})).toBeEnabled();
  await expect(page.locator('[data-proposal-workflow-action="view-history"]')).toBeEnabled();
  expect(await page.getByRole("dialog",{name:"Proposal Handoff",exact:true}).locator('textarea:not([readonly]):not([disabled])').count()).toBe(0);
  await page.locator('[data-proposal-workflow-action="view-history"]').click();
  await expect(page.getByRole("dialog",{name:"Proposal History",exact:true})).toBeVisible();
  expect(writes).toEqual([]);
});

async function applyDeliveryHandoff(page) {
  const record = proposalCompletionRecord({
    status: "accepted", record_version: "version-18", route: proposalCompletionRoute(),
    handoff: { state: "ready", packet_ref: "proposal-handoff:idea-851:version-17", target_receipt_ref: null, target_record_ref: null },
  });
  const prepared = {
    schema_version: 1, event_id: "proposal-event:851:prepared", event_type: "handoff-prepared",
    proposal_id: "idea-851", record_version: "version-18", status_before: "accepted", status_after: "accepted",
    actor: { kind: "operator", id: "operator:fixture" }, command_id: "command:prepare", receipt_refs: ["receipt:prepare"],
    summary: "Review the pilot results before extending the work.", occurred_at: "2026-06-21T06:00:00Z",
  };
  record.history.events = [prepared];
  let pending=null;
  await page.route("**/api/delivery/intake/requests?**",route=>route.fulfill({json:{source:"proposal:idea-851",request:pending}}));
  const writes = await openProposal(page, record);
  await page.locator('[data-proposal-hub-primary-action="true"]').click();
  const handoff = page.getByRole("dialog", { name: "Proposal Handoff", exact: true });
  await expect(handoff.getByRole("article", { name: "Handoff notes", exact: true })).toHaveText(prepared.summary);
  let applications = 0;
  await page.route("**/api/proposals/idea-851/handoff/apply", async route => {
    expect(route.request().postDataJSON()).toEqual({ proposalId: "idea-851", source: {
      handoffPacketRef: "proposal-handoff:idea-851:version-17",
      recordRef: "openproject://work_packages/851", recordVersion: "version-18", status: "accepted",
    }});
    applications++;
    pending = sampleIntakeRequest({source_version:"version-18", title:record.projection.title});
    await route.fulfill({status:202,json:pending});
  });
  await handoff.getByRole("button", { name: "Send to Delivery Intake", exact: true }).click();
  const result = page.getByRole("dialog", { name: "Sent to Delivery Intake", exact: true });
  const receipt = result.getByRole("region", { name: "Delivery request" });
  await expect(receipt).toHaveAttribute("data-treatment", "rail");
  await expect(receipt).toContainText(record.projection.title);
  await expect(receipt).toContainText("Awaiting review");
  await expect(receipt).toContainText("Work Design starts only after acceptance.");
  await expect(result.getByRole("button", { name: "Back to handoff" })).toBeEnabled();
  await expect(result).not.toContainText("Epic #");
  return {result,handoff,prepared,writes,applicationCount:()=>applications};
}

test("Proposal sends one request and shows pending instead of an Epic", async ({page}) => {
  const {result,handoff,prepared,writes,applicationCount}=await applyDeliveryHandoff(page);
  await page.keyboard.press("Escape");
  await expect(result).toBeHidden();
  await expect(handoff).toContainText("Awaiting review in Delivery");
  await expect(handoff.getByRole("article",{name:"Handoff notes",exact:true})).toHaveText(prepared.summary);
  await expect(handoff.getByRole("button",{name:"Send to Delivery Intake",exact:true})).toHaveCount(0);
  expect(applicationCount()).toBe(1);
  expect(writes).toEqual([]);
});

test("active acceptance still requests the missing route", async ({page}) => {
  await openProposal(page, proposalCompletionRecord({status:"accepted"}));
  await expect(page.getByRole("heading",{name:"Disposition Needs Route",exact:true}).first()).toBeVisible();
  await expect(page.locator('[data-proposal-hub-primary-action="true"]')).toHaveText("Complete Disposition");
});

test("retained route remains inspectable when historical decision notes are absent", async ({page}) => {
  const writes = await openProposal(page, proposalCompletionRecord({route:proposalCompletionRoute(), decision_notes:null}));
  await page.getByRole("dialog",{name:"Proposal Hub",exact:true}).getByRole("button",{name:/Disposition.*Archive/}).click();
  await expect(page.getByText("No decision notes were recorded for this completed proposal.",{exact:true})).toBeVisible();
  await expect(page.getByText("Historical route",{exact:true})).toHaveCount(0);
  await expect(page.getByRole("radiogroup",{name:"Proposal route target",exact:true})).toBeVisible();
  await expect(page.getByRole("radiogroup",{name:"Proposal route target",exact:true}).getByRole("radio").first()).toBeDisabled();
  await expect(page.locator('[data-proposal-workflow-action="view-history"]')).toBeEnabled();
  expect(writes).toEqual([]);
});

test("Recorded facts keep each status at the right edge beside wrapping text", { tag: "@smoke" }, async ({page}) => {
  const { row } = await openProposalRow(page, undefined, "PR-740");
  await row.getByRole("button", { name: "Inspect", exact: true }).click();
  const facts = page.getByRole("table", { name: "Recorded proposal facts" });
  await expect(facts).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const status of ["info", "reference"]) {
    const pill = facts.getByText(status, {exact:true});
    await expect(pill).toBeVisible();
    const layout = await pill.evaluate(el => {
      const cell = el.closest("td");
      const text = cell.querySelector("p");
      const range = document.createRange();
      range.selectNodeContents(text);
      const lines = [...range.getClientRects()];
      const badge = el.getBoundingClientRect();
      const value = text.getBoundingClientRect();
      return {
        lines: lines.length,
        gap: badge.left - Math.max(...lines.map(line => line.right)),
        inset: cell.getBoundingClientRect().right - badge.right,
        offset: Math.abs((badge.top + badge.bottom - value.top - value.bottom) / 2),
      };
    });
    expect(layout.lines).toBeGreaterThan(1);
    expect(layout.gap).toBeGreaterThan(0);
    expect(Math.abs(layout.inset)).toBeLessThanOrEqual(2);
    expect(layout.offset).toBeLessThanOrEqual(1);
  }
});

test("ordinary disconnected preview includes the completed proposal's recorded route", async ({page}) => {
  const writes = await openProposal(page);
  await expect(page.getByRole("heading",{name:"Delivery Complete",exact:true})).toBeVisible();
  await expect(page.getByText("implemented",{exact:true})).toBeVisible();
  const hub = page.getByRole('dialog', {name:'Proposal Hub', exact:true});
  await expect(hub.getByText("PR-PREVIEW-COMPLETE", {exact:true})).toBeVisible();
  await expect(hub.getByText("openproject://work_packages/9003", {exact:true})).toBeVisible();
  await checkHubHistory(page);
  await expect(page.locator('[data-proposal-hub-primary-action="true"]')).toHaveText("Open History");
  await page.locator('[data-proposal-hub-primary-action="true"]').click();
  const history = page.getByRole("dialog",{name:"Proposal History",exact:true});
  await expect(history.getByRole("button",{name:/^Handoff recorded,/})).toBeVisible();
  await history.getByRole("button",{name:/^Decision recorded,/}).click();
  await expect(history.getByText("governance-operations-console",{exact:true})).toBeVisible();
  expect(writes).toEqual([]);
});

for (const status of ["done","retired"]) test(`older accepted Proposal shows linked Delivery ${status} without a new route`,async({page})=>{
  const record={...proposalCompletionRecord({status:"accepted",delivery_ref:"openproject://work_packages/901"}),
    deliveryLink:{recordRef:"openproject://work_packages/901",status,sourceState:"current",observedAt:"2026-06-21T08:00:00Z"}};
  const writes=await openProposal(page,record);
  await expect(page.getByRole("heading",{name:status==="done"?"Delivery Complete":"Delivery Retired",exact:true})).toBeVisible();
  await expect(page.getByText("Route Needed",{exact:true})).toHaveCount(0);
  await expect(page.getByText(status==="done"?"The linked Delivery work is done. The Proposal still says accepted; source closeout is pending. No new route is required.":"This proposal already moved to Delivery. The linked initiative was retired; retirement is not implementation evidence. No new route is required.",{exact:true})).toBeVisible();
  await expect(page.locator('[data-proposal-hub-primary-action="true"]')).toHaveText("Open History");
  expect(writes).toEqual([]);
});

test("retired example is available in the ordinary disconnected preview",async({page})=>{
  await openProposal(page,undefined,"Retired Delivery — no route needed");
  await expect(page.getByRole("heading",{name:"Delivery Retired",exact:true})).toBeVisible();
  await checkHubHistory(page);
  await expect(page.getByText("Route Needed",{exact:true})).toHaveCount(0);
});

test("an unavailable Delivery outcome preserves inspection without inviting another route", async ({page}) => {
  const record = proposalCompletionRecord({status:"accepted", delivery_ref:"openproject://work_packages/901"});
  record.deliveryLink = {recordRef:record.projection.delivery_ref, sourceState:"unavailable",
    status:null, observedAt:"2026-06-21T08:00:00Z"};
  const writes = await openProposal(page, record);
  await expect(page.getByRole("heading", {name:"Delivery Outcome Unavailable", exact:true})).toBeVisible();
  await checkHubHistory(page);
  const next = page.locator('[data-proposal-hub-primary-action="true"]');
  await expect(next).toHaveText("Open History");
  await next.click();
  await expect(page.getByRole("dialog", {name:"Proposal History", exact:true})).toBeVisible();
  expect(writes).toEqual([]);
});

test("an interrupted confirmation keeps the linked repository and blocks a second handoff", async ({page}) => {
  const url = "https://github.com/example-workspace/todo";
  const record = proposalCompletionRecord({
    status:"accepted", title:"Team task list",
    route:{target:"prototype", rationale:"Explore the project.", source_custody:{
      classification:"new-repo-required", repository_mode:"new", repository_gate_state:"resolved",
      owner:"repo:todo", source_ref:url, rationale:"Use the reviewed repository.",
    }},
    repository_resolution:{
      resolution_id:"repository-resolution:idea-851:review", custody_request_id:"repository-custody-request:todo",
      receipt_ref:"repository-resolution:idea-851:"+"c".repeat(64), source_version:"version-16", proposal_id:"idea-851",
      repository_request_ref:"repo-request://proposal/idea-851", resolved_owner:"repo:todo", resolved_repo_ref:url,
      recorded_at:"2026-06-21T08:00:00Z", notes:"Use the reviewed repository.",
      custody_receipt_ref:{uri:"oos://receipts/repository-custody/todo.json", digest:"sha256:"+"a".repeat(64)},
    },
    repository_resolution_history_pending:true,
  });
  await page.route("**/api/repositories/custody/requests?*",r=>r.fulfill({status:503,json:{error:"Temporary outage"}}));
  const writes = await openProposal(page,record);
  const hub = page.getByRole("dialog",{name:"Proposal Hub",exact:true});
  await expect(hub.getByRole("heading",{name:"Repository confirmation pending",exact:true})).toBeVisible();
  await expect(hub).not.toContainText("Repo Needed");
  await hub.locator('[data-proposal-hub-primary-action="true"]').click();
  const handoff = page.getByRole("dialog",{name:"Proposal Handoff",exact:true});
  await expect(handoff.getByRole("link",{name:"example-workspace/todo",exact:true})).toHaveAttribute("href",url);
  await expect(handoff).toContainText("Confirm example-workspace/todo in Repositories to continue.");
  await expect(handoff.getByRole("button",{name:"Open repository request",exact:true})).toBeVisible();
  await expect(handoff.getByRole("textbox",{name:"Handoff notes",exact:true})).toHaveCount(0);
  expect(writes).toEqual([]);
});

test("Prototype waits for the original handoff and retries only the read", async ({page}) => {
  const record = proposalCompletionRecord({
    title: "Team calendar pilot", body: "Try out a shared calendar for the team.",
    status: "accepted", record_version: "version-18", route: proposalCompletionRoute("prototype"),
    decision_notes: "Try the calendar with a single team before extending it.",
    handoff: {state:"ready", packet_ref:"proposal-handoff:idea-851:version-17", target_receipt_ref:null, target_record_ref:null},
  });
  record.history.events = [{
    schema_version:1, event_id:"proposal-event:851:prepared", event_type:"handoff-prepared",
    proposal_id:"idea-851", record_version:"version-18", status_before:"accepted", status_after:"accepted",
    actor:{kind:"operator",id:"operator:fixture"}, command_id:"command:prepare", receipt_refs:["receipt:prepare"],
    summary:"Keep the first release limited to the original pilot.", occurred_at:"2026-06-21T06:00:00Z",
  }];
  const empty = {schema_version:1, workflow_id:"proposal-target-application", status:"not-started",
    application_id:"proposal-prototype-application:proposal-851:851", proposal_id:"idea-851",
    record_ref:record.projection.record_ref, record_version:"version-18", handoff_packet_ref:record.projection.handoff.packet_ref};
  const failures = [
    {status:503}, {status:401}, {status:403}, {status:404,json:{code:"proposal_target_not_found"}},
    {status:404}, {status:200,json:{}}, {status:200,json:{...empty,proposal_id:"idea-852"}},
    {status:200,json:{...empty,record_version:"version-17"}}, {status:200,json:{...empty,handoff_packet_ref:"other"}},
  ];
  const reads = [];
  let release;
  const held = new Promise(resolve => { release = resolve; });
  await page.route("**/api/proposals/idea-851/target-application", async route => {
    if (route.request().method() !== "GET") return route.fallback();
    const attempt = reads.length;
    reads.push(route.request().url());
    if (attempt === 0) await held;
    await route.fulfill(failures[attempt] ?? {json:empty});
  });
  const writes = await openProposal(page, record);
  await page.locator('[data-proposal-hub-primary-action="true"]').click();
  const handoff = page.getByRole("dialog",{name:"Proposal Handoff",exact:true});
  const primary = handoff.locator('[data-proposal-handoff-primary-action="true"]');
  await expect(primary).toBeVisible();
  await expect.poll(() => reads.length).toBe(1);
  await expect(primary).toBeDisabled();
  await expect(primary).toHaveText(/Checking/);
  await expect(handoff.locator('[data-teras-loading-signal]')).toHaveCount(1);
  await expect(handoff.locator('[data-teras-loading-signal]')).toBeVisible();
  release();
  for (let i=0; i<failures.length; i++) {
    const retry = handoff.getByRole("button",{name:"Retry",exact:true});
    await expect(retry).toBeVisible();
    await expect(primary).toBeDisabled();
    await expect(handoff.getByText("Start handoff to Prototype Studio")).toHaveCount(0);
    expect(reads).toHaveLength(i+1);
    await retry.click();
  }
  await expect(primary).toHaveText("Start handoff to Prototype Studio");
  await expect(primary).toBeEnabled();
  expect(reads).toHaveLength(failures.length + 1);
  expect(writes).toEqual([]);
});

test("Proposal title shows a small count and both capture fields stop typing and paste at their limits", { tag: "@smoke" }, async ({page}) => {
  await page.route("**/api/proposals**", route => route.fulfill({json:{
    mode:"disconnected-preview",status:"current",observedAt:new Date().toISOString(),records:[],error:null,
  }}));
  await page.goto(base);
  await page.waitForFunction(() => {
    const button = document.querySelector('button[title="Open PROPOSAL"]');
    return button && Object.keys(button).some(key => key.startsWith("__reactProps$"));
  });
  await page.locator('button[title="Open PROPOSAL"]').click();
  await page.getByRole("button",{name:"Capture Proposal",exact:true}).click();
  const form = page.getByRole("dialog",{name:"Capture Proposal",exact:true});
  const title = form.getByRole("textbox",{name:"Proposal title",exact:true});
  const save = form.getByRole("button",{name:"Create proposal",exact:true});
  await expect(form.getByText("Proposal title", {exact:true})).toBeVisible();
  await expect(title).toHaveAccessibleDescription("0 / 120 characters (120 remaining)");
  expect(await title.evaluate(input => {
    const counter = document.getElementById(input.getAttribute("aria-describedby")).querySelector('[role="status"]');
    return counter.getBoundingClientRect().top >= input.getBoundingClientRect().bottom &&
      parseFloat(getComputedStyle(counter).fontSize) < parseFloat(getComputedStyle(input).fontSize);
  })).toBe(true);
  await form.getByLabel("Proposal context").fill("Details stay here.");
  await expect(save).toBeDisabled();
  await title.fill("📌".repeat(119));
  await expect(title).toHaveAccessibleDescription("119 / 120 characters (1 remaining)");
  await title.press("End");
  await title.press("a");
  await title.press("b");
  await title.press("Space");
  await expect(title).toHaveValue("📌".repeat(119) + "a");
  await expect(title).toHaveAccessibleDescription("120 / 120 characters (0 remaining)");
  await expect(save).toBeEnabled();
  await title.press("Backspace");
  await expect(title).toHaveAccessibleDescription("119 / 120 characters (1 remaining)");
  await title.fill("x".repeat(125));
  await expect(title).toHaveValue("x".repeat(120));
  await title.evaluate(input => input.setSelectionRange(1, 3));
  await page.keyboard.insertText("📌ABCD");
  await expect(title).toHaveValue("x📌A" + "x".repeat(117));
  await title.press("Home");
  await title.press("z");
  await expect(title).toHaveValue("x📌A" + "x".repeat(117));
  await title.fill("  Revised title  ");
  await expect(title).toHaveAccessibleDescription("17 / 120 characters (103 remaining)");
  await expect(save).toBeEnabled();
  const description = form.getByLabel("Proposal context");
  await expect(description).toHaveValue("Details stay here.");
  await expect(description).toHaveAccessibleDescription("18 / 4,096 characters (4,078 remaining)");
  const prefix = "🌱".repeat(4095);
  await description.fill(prefix);
  await expect(description).toHaveAccessibleDescription("4,095 / 4,096 characters (1 remaining)");
  await description.press("End");
  await page.keyboard.insertText("ABCD");
  await description.press("x");
  await expect(description).toHaveValue(prefix + "A");
  await expect(description).toHaveAccessibleDescription("4,096 / 4,096 characters (0 remaining)");
  await description.press("Backspace");
  await description.press("Enter");
  await expect(description).toHaveValue(prefix + "\n");
  await expect(title).toHaveValue("  Revised title  ");
  await expect(save).toBeEnabled();
  await description.fill("   ");
  await expect(save).toBeDisabled();
});

test("Intake links from a confirmed Proposal to the correct Epic without applying twice", {tag:"@smoke"}, async ({page}) => {
  await page.route("**/api/console/capabilities", route => route.fulfill({json:{
    artifactType:"console-runtime-capability-projection",schemaVersion:1,mode:"live",capabilities:[],
  }}));
  const reads = await watchIntakeEntry(page);
  const record = proposalCompletionRecord({status:"accepted",record_version:"version-19",route:proposalCompletionRoute(),handoff:{state:"applied",packet_ref:"proposal-handoff:idea-851:version-17",target_receipt_ref:"receipt:example",target_record_ref:"openproject://work_packages/901"}});
  const writes=await openProposal(page,record);
  await page.getByRole("dialog",{name:"Proposal Hub",exact:true}).getByRole("button",{name:/Handoff.*Archive/}).click();
  await page.getByRole("button",{name:"Intake History",exact:true}).click();
  await checkIntakeEntry(page,reads,"delivery-901");
  expect(writes).toEqual([]);
});
