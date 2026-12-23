import { test, expect } from "@playwright/test";
import { bodies } from "../console-architecture/agent-workspace-fixtures.mjs";
import { proposalCompletionRecord } from "../support/proposal-completion-fixture.mjs";
const agentContextSources = { continuity: "/api/workspace-continuity", registry: "/api/workspace-registry", repositories: "/api/repositories/custody/requests", proposals: "/api/proposals", prototypes: "/api/prototypes/records", delivery: "/api/delivery/workspace", orchestration: "/api/orchestration", lifecycle: "/api/lifecycle-transitions", platform: "/api/environment-operations", models: "/api/model-operations/runtime/registry" };
const base = process.env.CONSOLE_TEST_BASE_URL ?? "http://127.0.0.1:3320";
test.setTimeout(120_000);
test.use({ actionTimeout: 15_000, navigationTimeout: 60_000, viewport: { width: 1600, height: 1050 } });
test.beforeEach(async ({ page }) => {
 await page.route("**/api/saved-work/advisor-conversation/**", route =>
  route.fulfill({ json: { mode: "disconnected-preview" } }));
 for (const [source, path] of Object.entries(agentContextSources)) {
  const exactPathWithQuery = new RegExp(path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:\\?.*)?$');
  await page.route(exactPathWithQuery, route => route.fulfill({ json: source === "lifecycle" ? { ...bodies.lifecycle, status: "current", error: null, observedAt: new Date().toISOString() }
    : source === "repositories" ? { ...bodies[source], schema_version: 1, next_cursor: null }
    : source === "proposals" ? {mode:"live",status:"current",observedAt:new Date().toISOString(),records:[{...proposalCompletionRecord({status:"captured",body:"PRIVATE BODY MUST NOT ENTER MODEL"}),summaryOnly:true}],
      page:{source_total:1,selector:{query:"",status:"all",ingress:"all"},next_cursor:null}}
    : bodies[source] }));
 }
 await page.route("**/api/agent-interaction*", route => {
  if (route.request().method() === "DELETE") return route.fulfill({ json: { closed: true } });
  return route.fulfill({ json: { checkedAt: new Date().toISOString(), endpoint: null, freshness: "live", model: "agent-console-assistant-v1", modelCount: 1, observedAt: new Date().toISOString(), provider: "governed-ai-gateway", safetyMode: "oos-session/cgg-model-safe/governed-ai/manual-operator-request", status: "online" } });
 });
 await page.goto(base, { waitUntil: "domcontentloaded" });
 // Owner context arrives only after the client effect has mounted.
 await page.waitForFunction(() => {
  const button = document.querySelector('[data-agent-console-dock][aria-label="Agent Console"] .model-dock-mode-select');
  const key = button && Object.keys(button).find(value => value.startsWith('__reactProps$'));
  return Boolean(key && button[key].onClick);
 }, null, { timeout: 60000 });
 const embedded = page.locator('[data-agent-console-dock][aria-label="Agent Console"]');
 await embedded.getByRole("button", { name: "Agent context mode", exact: true }).click();
 await expect(embedded.getByRole("button", { name: "Workspace", exact: true })).toBeEnabled({ timeout: 60_000 });
 await page.keyboard.press("Escape");
 // A real state transition proves interaction before navigation.
 await page.getByRole("button", { name: "Inspect context", exact: true }).first().click();
 await expect(page.getByRole("dialog", { name: "Inspect context", exact: true })).toBeVisible();
 await page.keyboard.press("Escape");
});
const dockFor = page => page.locator('[data-agent-console-dock][aria-label="Docking Agent"]');
async function navigate(page, title) {
 await page.getByRole("navigation", { name: "Console navigation", exact: true }).hover();
 const button = page.locator(`button[title="${title}"]`);
 await button.focus(); await button.press("Enter");
 await expect(button).toHaveAttribute("aria-current", "page");
 await expect(dockFor(page)).toBeVisible();
}
test("Workspace is usable from home; changing scope restores its own working conversation and closes the old session", async ({ page }) => {
 const embedded = page.locator('[data-agent-console-dock][aria-label="Agent Console"]');
 const mode = embedded.getByRole("button", { name: "Agent context mode", exact: true });
 await mode.click();
 const workspace = embedded.getByRole("button", { name: "Workspace", exact: true });
 await expect(workspace).toBeEnabled();
 let closed = 0; page.on("request", r => { if (r.method() === "DELETE" && r.url().endsWith("/api/agent-interaction")) closed++; });
 await workspace.click();
 await expect(mode).toContainText("Workspace");
 await expect(embedded.locator(".model-dock-context-title")).toContainText("Console workspace");
 const input = embedded.getByRole("textbox", { name: "Agent terminal command input", exact: true });
 await input.fill("context"); await input.press("Enter");
 await expect(embedded.locator(".terminal-transcript")).toContainText("9/9 sources current");
 await mode.click();
 await embedded.getByRole("button", { name: "Focus", exact: true }).click();
 await expect(embedded.locator(".terminal-transcript")).toContainText("Current context:");
 await expect(embedded.locator(".terminal-transcript")).not.toContainText("9/9 sources current");
 expect(closed).toBe(2);
});
for (const [title, id] of [["Dev Integration", "dev-integration"], ["Governed Releases", "governed-releases"], ["Lifecycle Transitions", "lifecycle-transitions"], ["Workspace Registry", "workspace-registry"]]) {
 test(`${title}: real native-dialog click, correct Focus, Workspace switch and Escape`, async ({ page }) => {
  const dock = dockFor(page);
  const input = dock.getByRole("textbox", { name: "Agent terminal command input", exact: true });
  await input.fill("Keep my unsent prompt");
  await navigate(page, title);
  await expect(dock.locator("xpath=ancestor::dialog")).toHaveCount(1);
  await dock.getByRole("button", { name: "Expand agent interaction console", exact: true }).click();
  await expect(input).toHaveValue("Keep my unsent prompt");
  await expect(dock.locator(".model-dock-context-title")).toContainText(title);
  await input.fill("context"); await input.press("Enter");
  await expect(dock.locator(".terminal-transcript")).toContainText(`PAGE CANDIDATE / ${id}`);
  await dock.getByRole("button", { name: "Floating agent context mode", exact: true }).click();
  await dock.getByRole("button", { name: "Workspace", exact: true }).click();
  await expect(dock.locator(".model-dock-context-title")).toContainText("Console workspace");
  await input.fill("context"); await input.press("Enter");
  await expect(dock.locator(".terminal-transcript")).toContainText("WORKSPACE CANDIDATE / console-workspace");
  await input.focus(); await page.keyboard.press("Escape");
  await expect(dock).not.toHaveClass(/model-dock-expanded/);
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  // Escape outside the Agent retains the workspace's native close behavior.
  await page.locator('dialog[open] button[aria-label="Close modal"]').first().focus();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(dock).toBeVisible();
  await expect(dock.getByRole("button", { name: "Floating agent context mode", exact: true })).toContainText("Workspace");
 });
}

test("Docking Agent keeps history recovery out of the transcript and retains unsent input", async ({ page }) => {
 let recovered = false;
 await page.route("**/api/saved-work/advisor-conversation/**", route => recovered
  ? route.fulfill({ json: { mode: "disconnected-preview" } })
  : route.fulfill({ status: 503, json: { error: "Conversation history unavailable." } }));
 await navigate(page, "Dev Integration");
 const dock = dockFor(page);
 await dock.getByRole("button", { name: "Expand agent interaction console", exact: true }).click();
 await page.setViewportSize({ width: 1280, height: 720 });
 const contextCheck = dock.getByRole("img", { name: "Context check", exact: true });
 const checkTip = dock.getByRole("tooltip");
 await expect(checkTip).toBeHidden();
 await contextCheck.hover();
 await expect(checkTip).toHaveText("Context is checked for sensitive content and size before sending.");
 await page.mouse.move(0, 0);
 await expect(checkTip).toBeHidden();
 await dock.getByRole("button", { name: "Compact agent interaction console", exact: true }).focus();
 await page.keyboard.press("Tab");
 await expect(contextCheck).toBeFocused();
 await expect(checkTip).toBeVisible();
 const prompt = dock.getByRole("textbox", { name: "Agent terminal command input", exact: true });
 await prompt.fill("Keep my unsent follow-up");
 const recovery = dock.getByRole("button", { name: "Conversation recovery options" });
 const dialog = page.getByRole("dialog", { name: "Conversation history unavailable", exact: true });
 const retry = dialog.getByRole("button", { name: "Retry loading history", exact: true });
 const newConversation = dock.getByRole("button", { name: "New conversation", exact: true });
 await expect(recovery).toHaveAttribute("aria-haspopup", "dialog");
 await expect(dialog).toBeHidden();
 const recoveryBox = await recovery.boundingBox();
 const newConversationBox = await newConversation.boundingBox();
 expect(recoveryBox.x + recoveryBox.width).toBeLessThan(newConversationBox.x);
 const transcript = dock.getByRole("log", { name: "Agent messages" });
 const messageHeight = await transcript.evaluate(region => region.clientHeight);
 await recovery.press("Enter");
 await expect(dialog).toBeVisible();
 await expect(retry).toBeInViewport({ ratio: 1 });
 await page.keyboard.press("Escape");
 await expect(dialog).toBeHidden();
 await expect(recovery).toBeFocused();
 expect(await transcript.evaluate(region => region.clientHeight)).toBe(messageHeight);
 await expect(prompt).toBeInViewport({ ratio: 1 });
 await recovery.click();
 recovered = true;
 await retry.click();
 await expect(dialog).toBeHidden();
 await expect(recovery).toBeHidden();
 await expect(prompt).toHaveValue("Keep my unsent follow-up");
});

test("Docking Agent prioritizes replies and lets the operator reopen context on short desktops", async ({ page }) => {
 const reply = [
  "The current runtime is ready. Start by opening the project profile and checking that it points to the revision you want to test.",
  "Then run the application and open its preview. Check that the main screen loads and try the action you changed.",
  "If a check fails, open the runtime logs and use the failing step to guide the next change.",
 ].join("\n\n");
 await page.route("**/api/agent-interaction*", route => {
  if (route.request().method() !== "POST") return route.fallback();
  return route.fulfill({ body: reply, headers: {
   "Content-Type": "text/plain", "X-Agent-Context-Admitted": "true", "X-Agent-Context-Artifact": "sha256:" + "a".repeat(64),
   "X-Agent-CGG-Receipt": "synthetic:cgg-receipt", "X-Agent-Invocation": "synthetic:invocation", "X-Agent-Receipt": "synthetic:receipt",
   "X-Agent-Receipt-Digest": "sha256:" + "b".repeat(64), "X-Agent-Session": "synthetic:session",
  } });
 });
 await navigate(page, "Dev Integration");
 const dock = dockFor(page);
 await dock.getByRole("button", { name: "Expand agent interaction console", exact: true }).click();
 const prompt = dock.getByRole("textbox", { name: "Agent terminal command input", exact: true });
 const transcript = dock.getByRole("log", { name: "Agent messages" });
 const run = dock.getByRole("button", { name: "Run agent command" });
 const contextDetails = dock.getByRole("button", { name: "Context details", exact: true });
 const summary = dock.locator(".model-dock-context-summary");
 await expect(contextDetails).toBeHidden();
 await expect(summary).toBeVisible();

 await page.setViewportSize({ width: 1280, height: 720 });
 await prompt.fill("What should I check in my local project?");
 await run.click();
 await expect(transcript).toContainText("use the failing step to guide the next change");
 const draft = "Show me where to find those logs.";
 await prompt.fill(draft);
 for (const viewport of [{ width: 1280, height: 720 }, { width: 1200, height: 600 }]) {
  await page.setViewportSize(viewport);
  await expect(dock.locator(".model-dock-context-title")).toHaveText("Dev Integration");
  await expect(contextDetails).toHaveAttribute("aria-expanded", "false");
  await expect(summary).toBeHidden();
  await expect(prompt).toBeInViewport({ ratio: 1 });
  await expect(run).toBeInViewport({ ratio: 1 });
  const compactHeight = await transcript.evaluate(log => log.clientHeight);
  expect(compactHeight).toBeGreaterThanOrEqual(185);
  const response = transcript.locator(".terminal-entry-agent pre").last();
  expect((await response.boundingBox()).width).toBeGreaterThan((await transcript.boundingBox()).width * 0.9);
  await transcript.press("Home");
  await expect.poll(() => transcript.evaluate(log => log.scrollTop)).toBe(0);
  await transcript.press("End");
  await expect.poll(() => transcript.evaluate(log => log.scrollTop)).toBeGreaterThan(0);
  await contextDetails.press("Enter");
  await expect(summary).toBeVisible();
  await expect(contextDetails).toHaveAttribute("aria-expanded", "true");
  expect(await transcript.evaluate(log => log.clientHeight)).toBeLessThan(compactHeight);
  await contextDetails.press("Enter");
  await expect(summary).toBeHidden();
  await expect(prompt).toHaveValue(draft);
  await expect(transcript).toContainText("The current runtime is ready.");
 }
});

test("expanded Agent Console can continue temporarily without restoring or overwriting history", async ({ page }) => {
 let conversationWrites = 0;
 let modelRequests = 0;
 await page.route("**/api/saved-work/advisor-conversation/**", route => {
  if (route.request().method() !== "GET") conversationWrites++;
  return route.fulfill({ status: 503, json: { error: "Conversation history unavailable." } });
 });
 await page.route("**/api/agent-interaction*", route => {
  if (route.request().method() === "POST") modelRequests++;
  return route.fallback();
 });
 await page.reload();
 const agent = page.locator('[data-agent-console-dock][aria-label="Agent Console"]');
 await agent.getByRole("button", { name: "Expand agent interaction console", exact: true }).click();
 const expanded = page.getByRole("dialog", { name: "Agent Console", exact: true });
 await expect(expanded).toBeVisible();
 const prompt = agent.getByRole("textbox", { name: "Agent terminal command input", exact: true });
 await prompt.fill("Keep my current draft");
 const run = agent.getByRole("button", { name: "Run agent command" });
 await expect(run).toBeDisabled();
 await agent.getByRole("button", { name: "Conversation recovery options" }).click();
 const dialog = page.getByRole("dialog", { name: "Conversation history unavailable", exact: true });
 await expect(dialog).toContainText("Temporary messages aren’t saved to the server.");
 await dialog.getByRole("button", { name: "Continue without history", exact: true }).click();
 await expect(dialog).toBeHidden();
 await expect(expanded).toBeVisible();
 await expect(run).toBeEnabled();
 await expect(prompt).toHaveValue("Keep my current draft");
 await expect(agent.getByRole("status", { name: "Conversation save status" })).toContainText("conversation is not server-saved");
 expect(conversationWrites).toBe(0);
 expect(modelRequests).toBe(0);
});

test("a nested profile dialog hides the Agent and preserves prompt and native focus", async ({ page }) => {
 await page.route(/\/api\/environment-operations(?:\?.*)?$/, route => route.fulfill({ json: { mode: "disconnected-preview", status: "current", catalog: null, operations: [], observedAt: new Date().toISOString(), error: null } }));
 const dock = dockFor(page);
 await dock.getByRole("textbox", { name: "Agent terminal command input", exact: true }).fill("Retain through nested dialog");
 await navigate(page, "Dev Integration");
 await page.locator('dialog[open]').first().getByRole("button", { name: "Request Profile", exact: true }).click();
 const nested = page.getByRole("dialog", { name: "Dev Integration Profile Request", exact: true });
 await expect(page.locator("dialog[open]")).toHaveCount(2);
 await expect(dock).toBeHidden();
 await expect(nested.getByRole("button", { name: "Close modal", exact: true })).toBeFocused();
 await page.keyboard.press("Escape");
 await expect(page.locator("dialog[open]")).toHaveCount(1);
 await expect(dock).toBeVisible();
 await dock.getByRole("button", { name: "Expand agent interaction console", exact: true }).click();
 await expect(dock.getByRole("textbox", { name: "Agent terminal command input", exact: true })).toHaveValue("Retain through nested dialog");
 expect(await page.locator("body").evaluate(body => body.style.overflow)).toBe("hidden");
});

test("moving the presentation during a pending invocation keeps one request and receives its response", async ({ page }) => {
 let complete; const release = new Promise(resolve => { complete = resolve; }); let submitted; let requests = 0;
 let completeClose; const closeReleased = new Promise(resolve => { completeClose = resolve; });
 await page.route("**/api/agent-interaction*", async route => {
  if (route.request().method() === "DELETE") { await closeReleased; return route.fallback(); }
  if (route.request().method() !== "POST") return route.fallback();
  requests++; submitted = route.request().postDataJSON();
  await release;
  await route.fulfill({ body: "Synthetic retained response", headers: {
   "Content-Type": "text/plain", "X-Agent-Context-Admitted": "true", "X-Agent-Context-Artifact": "sha256:" + "a".repeat(64),
   "X-Agent-CGG-Receipt": "synthetic:cgg-receipt", "X-Agent-Invocation": "synthetic:invocation", "X-Agent-Receipt": "synthetic:receipt",
   "X-Agent-Receipt-Digest": "sha256:" + "b".repeat(64), "X-Agent-Session": "synthetic:session",
  } });
 });
 const dock = dockFor(page);
 await dock.getByRole("button", { name: "Floating agent context mode", exact: true }).click();
 await dock.getByRole("button", { name: "Workspace", exact: true }).click();
 const input = dock.getByRole("textbox", { name: "Agent terminal command input", exact: true });
 await expect(input).toBeDisabled();
 await expect(dock.getByRole("button", { name: "Changing agent mode", exact: true })).toBeDisabled();
 completeClose();
 await expect(dock.getByRole("button", { name: "Floating agent context mode", exact: true })).toContainText("Workspace");
 const request = page.waitForRequest(r => r.url().endsWith("/api/agent-interaction") && r.method() === "POST");
 await input.fill("Explain this workspace without taking action"); await dock.getByRole("button",{name:"Run agent command",exact:true}).click(); await request;
 await navigate(page, "Workspace Registry");
 await dock.getByRole("button", { name: "Expand agent interaction console", exact: true }).click();
 await expect(dock.getByRole("button", { name: "Cancel agent request", exact: true })).toBeVisible();
 complete();
 await expect(dock.locator(".terminal-transcript")).toContainText("Synthetic retained response");
 expect(requests).toBe(1); expect(submitted.context.mode).toBe("workspace"); expect(submitted.context.candidate.id).toBe("workspace:console");
});

test("open-and-run commits the new mode and nonce before submitting its matching candidate", async ({ page }) => {
 let closed;
 await page.route("**/api/agent-interaction*", async route => {
  if (route.request().method() === "DELETE") { closed = route.request().postDataJSON(); return route.fallback(); }
  if (route.request().method() === "POST") return route.fulfill({ status: 409, json: { error: "Synthetic owner denial after request inspection" } });
  return route.fallback();
 });
 const submitted = page.waitForRequest(r => r.url().endsWith("/api/agent-interaction") && r.method() === "POST");
 await page.evaluate(() => window.dispatchEvent(new CustomEvent("governance-console:open-agent", { detail: { mode: "workspace", prompt: "Explain workspace coverage", autoRun: true } })));
 const request = (await submitted).postDataJSON();
 expect(request.context.mode).toBe("workspace"); expect(request.context.candidate.scope).toBe("workspace");
 expect(request.session.nonce).not.toBe(closed.session.nonce);
});

for (const label of ["Agent Console", "Docking Agent"]) {
 test(`${label} protects an unsent message when starting a new conversation`, async ({ page }) => {
  let resetCalls = 0;
  let rejectReset = true;
  await page.route("**/api/agent-interaction", route => {
   if (route.request().method() !== "DELETE") return route.fallback();
   resetCalls++;
   return route.fulfill({
    status: rejectReset ? 503 : 200,
    json: rejectReset ? { error: "Test session could not be closed" } : { closed: true },
   });
  });
  const agent = page.getByRole("region", { name: label, exact: true });
  const start = agent.getByRole("button", { name: "New conversation", exact: true });
  const input = agent.getByRole("textbox", { name: "Agent terminal command input", exact: true });
  const guard = page.getByRole("alertdialog", { name: "Start a new conversation?", exact: true });
  await expect(start).toBeEnabled();
  await input.fill("Unsent message");
  await start.click();
  await expect(guard.getByRole("button", { name: "Keep editing", exact: true })).toBeFocused();
  await guard.getByRole("button", { name: "Keep editing", exact: true }).click();
  await expect(input).toHaveValue("Unsent message");
  expect(resetCalls).toBe(0);
  await start.click();
  await guard.getByRole("button", { name: "Start new", exact: true }).click();
  await expect(guard).toBeHidden();
  await expect(input).toHaveValue("Unsent message");
  await expect(agent).toContainText("Test session could not be closed");
  rejectReset = false;
  await start.click();
  await guard.getByRole("button", { name: "Start new", exact: true }).click();
  await expect(input).toHaveValue("");
  expect(resetCalls).toBe(2);
 });
}

test("an operator profile warning keeps edits on Escape and discards only on request", async ({ page }) => {
  const account = page.getByRole("button", { name: /Open account/i }).first();
  await account.click();
  const name = page.getByRole("textbox", { name: /Display name/i });
  const original = await name.inputValue();
  await name.fill("Workshop operator");
  await page.keyboard.press("Escape");
  const guard = page.getByRole("alertdialog", { name: "Discard profile changes?", exact: true });
  await expect(guard.getByRole("button", { name: "Keep editing" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(guard).toBeHidden();
  await expect(name).toHaveValue("Workshop operator");
  await page.keyboard.press("Escape");
  await guard.getByRole("button", { name: "Discard changes", exact: true }).click();
  await expect(name).toBeHidden();
  await account.click();
  await expect(name).toHaveValue(original);
});
