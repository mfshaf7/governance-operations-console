import { test, expect } from "../support/filled-surface-layout.mjs";

const base = process.env.CONSOLE_TEST_BASE_URL ?? "http://127.0.0.1:4317";
test.use({ actionTimeout: 15000 });
if (!process.env.CONSOLE_BROWSER_SMOKE) test.use({ viewport: { width: 1700, height: 1000 } });
test.setTimeout(90000);

async function open(page, { offline = false, view = "runtime" } = {}) {
  // The existing shell context may GET the registry independently.
  const writes = [], ownerReads = [];
  await page.route("**/api/**", route => {
    const req = route.request();
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method())) { writes.push(req.url()); return route.abort(); }
    if (req.url().includes("/model-operations/runtime/")) ownerReads.push(req.url());
    return route.continue();
  });
  // This is an explicit design-preview witness, even when the preview server
  // has a real backend connection. Offline cases deliberately exercise live failure.
  if (!offline) await page.route("**/api/console/capabilities", route => route.fulfill({ json: {
    artifactType: "console-runtime-capability-projection", schemaVersion: 1, mode: "disconnected-preview", capabilities: [],
  } }));
  if (offline) {
    await page.route("**/api/console/capabilities", route => route.fulfill({ json: {
      artifactType: "console-runtime-capability-projection", schemaVersion: 1, mode: "live", capabilities: [],
    } }));
    await page.route("**/api/model-operations/runtime/**", route => route.fulfill({ status: 503, json: { error: "Synthetic owner unavailable" } }));
  }
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => {
    const node = document.querySelector('button[title="Open MODEL"]');
    const key = node && Object.keys(node).find(value => value.startsWith("__reactProps$"));
    return Boolean(key && node[key].onClick);
  }, null, { timeout: 60000 });
  await page.locator('button[title="Open MODEL"]').click();
  const control = page.getByRole("dialog", { name: "Model Operations", exact: true });
  if (view === "runtime") await control.getByRole("radio", { name: "Models & routing", exact: true }).click();
  return { control, writes, ownerReads };
}

test("read-only preview keeps the shared compact layout, workflow search and selected-route orientation", async ({ page }) => {
  const { control, writes, ownerReads } = await open(page);
  await expect(control.getByText("Disconnected preview · read-only samples, not current provider or account state.", { exact: true })).toBeVisible();
  await expect(control.locator('[data-teras-record-control-overview-grid="true"] > *')).toHaveCount(2);
  await expect(control.getByRole("button", { name: "Primary model", exact: true })).toHaveCount(0);
  const selected = control.locator('[data-teras-selected-panel="compact"]');
  await expect(selected).toContainText("Sample reasoning model");
  await control.getByRole("searchbox", { name: "Search workflows", exact: true }).fill("sample assistant");
  await expect(control.locator("tbody tr")).toHaveCount(1);
  await control.getByRole("row").filter({ hasText: "Sample assistant" }).click();
  await expect(selected).toContainText("Uses the purpose profile’s model");
  await control.getByRole("searchbox", { name: "Search workflows", exact: true }).fill("");
  for (const width of [1200, 1440, 1700, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    const box = await selected.boundingBox();
    const action = await selected.getByRole("button", { name: "Review routing", exact: true }).boundingBox();
    expect(action.x).toBeGreaterThanOrEqual(box.x);
    expect(action.x + action.width).toBeLessThanOrEqual(box.x + box.width + 1);
    expect(action.y + action.height).toBeLessThanOrEqual(1000);
    expect(await control.evaluate(n => n.scrollWidth - n.clientWidth)).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 1700, height: 1000 });
  await control.screenshot({ path: test.info().outputPath("model-control.png") });
  expect(writes).toEqual([]); expect(ownerReads.filter(url => !url.endsWith("/registry"))).toEqual([]);
});

test("focused sample inspectors preserve saved effort and fallback without creating owner requests", { tag: "@smoke" }, async ({ page }) => {
  const { control, writes, ownerReads } = await open(page);
  await control.getByRole("button", { name: "Review routing", exact: true }).click();
  const routing = page.getByRole("dialog", { name: "Workflow routing", exact: true });
  await expect(routing.getByText("Sample reasoning model · Codex · High", { exact: true })).toBeVisible();
  await expect(routing.getByText("Sample local model · Ollama · Thinking off", { exact: true })).toBeVisible();
  await expect(routing.getByRole("button", { name: "Save routing", exact: true })).toBeDisabled();
  await expect(routing.getByRole("button", { name: "Add fallback", exact: true })).toBeEnabled();
  await routing.screenshot({ path: test.info().outputPath("routing-inspector.png") });
  await routing.getByRole("button", { name: "Back to Models & routing", exact: true }).click();
  await control.getByRole("button", { name: "Models & connections", exact: true }).click();
  const registrations = page.getByRole("dialog", { name: "Model registrations", exact: true });
  await expect(registrations.getByText("Sample · read-only", { exact: true })).toBeVisible();
  await expect(registrations.getByRole("button", { name: "Open account sign-in", exact: true })).toBeDisabled();
  await expect(registrations.getByRole("button", { name: "Verify & update registration", exact: true })).toBeDisabled();
  await expect(registrations.getByRole("button", { name: "Remove selected registration", exact: true })).toBeDisabled();
  await registrations.getByRole("button", { name: "Back to Models & routing", exact: true }).click();
  await control.getByRole("button", { name: "Operation history", exact: true }).click();
  const history = page.getByRole("dialog", { name: "Model operation history", exact: true });
  await expect(history.getByText(/Sample records\..*Registrations, sign-ins/)).toBeVisible();
  await expect(history.getByRole("button", { name: "Compare versions", exact: true })).toHaveCount(0);
  const search = history.getByLabel("Search model operations", {exact: true});
  await search.fill("reasoning");
  await expect(history.getByRole("row").filter({hasText:"Save model routing"})).toHaveCount(0);
  await history.getByRole("row").filter({ hasText: "Sample reasoning model" }).click();
  const details = history.getByRole("region", { name: "Event details", exact: true });
  await expect(details).toContainText("Result verified");
  await history.getByRole("button", { name: "Inspect event 1, Request accepted", exact: true }).click();
  await expect(details).toContainText("Queued");
  await expect(history.getByText("Sample · Completed", { exact: true })).toBeVisible();
  await history.getByRole("button", { name: "Back to operations", exact: true }).click();
  await expect(search).toHaveValue("reasoning");
  await search.fill("");
  await history.getByRole("button", { name: "Find by reference", exact: true }).click();
  await history.getByLabel("Operation reference", { exact: true }).fill("missing");
  await history.getByRole("button", { name: "Read operation", exact: true }).click();
  await expect(history).toContainText("No sample operation matches that reference.");
  await history.getByRole("button", { name: "Back to operations", exact: true }).click();
  await history.getByRole("button", { name: "Back to Models & routing", exact: true }).click();
  await control.getByRole("button", { name: "Versions", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Configuration versions", exact: true });
  await expect(settings.getByRole("button", { name: "Compare versions" })).toBeDisabled();
  await settings.getByRole("button", { name: "Previous version", exact: true }).click();
  await page.getByRole("option", { name: "Version 0", exact: true }).click();
  await settings.getByRole("button", { name: "Compare versions" }).click();
  const comparison = page.getByRole("dialog", { name: "Version 1 → Version 0", exact: true });
  await expect(comparison).toContainText("Medium");
  await expect(comparison).toContainText("High");
  await expect(comparison.getByRole("button", { name: "Restore configuration", exact: true })).toBeDisabled();
  await comparison.getByRole("button", { name: "Back to versions", exact: true }).click();
  await settings.getByRole("button", { name: "Back to Models & routing", exact: true }).click();
  await control.getByRole("button", { name: "Models & connections", exact: true }).click();
  await expect(registrations.getByRole("button", { name: "Add / manage API connections", exact: true })).toBeEnabled();
  await registrations.getByRole("button", { name: "Back to Models & routing", exact: true }).click();
  expect(writes).toEqual([]); expect(ownerReads.filter(url => !url.endsWith("/registry"))).toEqual([]);
});

test("purpose-profile filtering, checks and evidence inspectors remain separate from model configuration", async ({ page }) => {
  const { control, writes } = await open(page);
  await control.getByRole("radio", { name: "Purpose profiles", exact: true }).click();
  await expect(control.getByRole("button", { name: "Request Profile", exact: true })).toBeEnabled({ timeout: 20_000 });
  await expect(control.getByRole("button", { name: "Manage Requests", exact: true })).toBeEnabled();
  await control.getByRole("searchbox", { name: "Search model profiles", exact: true }).fill("missing-profile");
  await expect(control.getByText("No profiles match the current search and filters.", { exact: true })).toBeVisible();
  await control.getByRole("searchbox", { name: "Search model profiles", exact: true }).fill("");
  const requestPanel = control.locator('[data-teras-record-control-action-panel="true"]');
  const requirements = requestPanel.locator('[data-actions-layout="inline"]').getByRole("button", { name: "Requirements", exact: true });
  await expect(requirements).toBeVisible();
  await expect(requestPanel.getByRole("button", { name: "Requirements", exact: true })).toHaveCount(1);
  await requirements.click();
  await page.getByRole("dialog", { name: "Profile request requirements", exact: true }).getByRole("button", { name: "Close dialog", exact: true }).click();
  await expect(control.getByRole("button", { name: "Inspect local runtime", exact: true })).toHaveCount(0);
  await control.getByRole("button", { name: "Open Profile Dashboard", exact: true }).click();
  const dashboard = page.getByRole("dialog", { name: "Model Profile Dashboard", exact: true });
  const reference = dashboard.getByRole("region", { name: "Profile reference", exact: true });
  const facts = reference.getByRole("table", { name: "Profile reference facts" });
  await expect(facts).toBeVisible();
  await expect(facts.getByRole("rowheader")).toHaveText(["Profile ID", "Purpose code", "Policy source", "Source revision", "Evidence read"]);
  await expect(reference.locator("details")).toHaveCount(0);
  const actions = reference.locator(':scope > [data-teras-action-row="true"]:last-child');
  await expect(actions.getByRole("button")).toHaveText(["Inspect policy", "Inspect runtime", "Inspect evidence"]);
  await expect(reference.getByRole("button")).toHaveCount(3);
  const checks = await dashboard.getByRole("button", { name: /^Inspect / }).evaluateAll(nodes => nodes.map(n => n.getAttribute("aria-label") ?? n.textContent.trim()));
  expect(checks.length).toBeGreaterThan(3);
  for (const name of checks) {
    await dashboard.getByRole("button", { name, exact: true }).click();
    const evidence = page.getByRole("dialog", { name: /^(Profile permission|Permitted workflows|Access and activation|Runtime requirements|Security review|Latest audit|Profile policy|Runtime evidence|Activation evidence|Profile change evidence)$/ });
    if (name === "Inspect Access and activation") {
      await expect(evidence.getByText("Credentials managed by", { exact: true })).toBeVisible();
      await expect(evidence.getByText("Access reason", { exact: true })).toBeVisible();
      await expect(evidence.getByText(/Live profile activation remains blocked until/)).toBeVisible();
    }
    await evidence.getByText("Technical details", { exact: true }).click();
    const technical = evidence.getByRole("table", { name: "Technical evidence", exact: true });
    await expect(technical.getByRole("rowheader", { name: "Source", exact: true })).toBeVisible();
    await expect(technical.getByRole("rowheader", { name: "Version", exact: true })).toBeVisible();
    await evidence.getByRole("button", { name: "Close dialog", exact: true }).click();
  }
  await dashboard.screenshot({ path: test.info().outputPath("profile-dashboard.png") });
  expect(writes).toEqual([]);
});

test("Purpose-profile attention reason and dashboard remain reachable without clipped sidebar content", async ({ page }) => {
  const { control, writes } = await open(page, { view: "default" });
  const sidebar = control.locator('[data-model-operations-selected-profile="true"]');
  const dashboardAction = sidebar.getByRole("button", { name: "Open Profile Dashboard", exact: true });
  const reason = sidebar.getByText(/Live profile activation remains blocked until/);
  await expect(control.getByRole("button", { name: "Inspect local runtime", exact: true })).toHaveCount(0);
  await expect(reason).toBeVisible({ timeout: 20_000 });
  await expect(sidebar.getByText("Needs attention", { exact: true })).toBeVisible();
  await expect(sidebar.getByText("Permission status", { exact: true })).toHaveCount(0);
  for (const width of [1200, 1440, 1700, 1920]) for (const height of [900, 1000]) {
    await page.setViewportSize({ width, height });
    for (const target of [dashboardAction, reason]) {
      await target.scrollIntoViewIfNeeded();
      const clipped = await target.evaluate(node => {
        const rect = node.getBoundingClientRect(), failures = [];
        for (let parent = node.parentElement; parent; parent = parent.parentElement) {
          const style = getComputedStyle(parent), box = parent.getBoundingClientRect();
          if (["hidden", "clip", "auto"].includes(style.overflowY) && (rect.top < box.top - 0.5 || rect.bottom > box.bottom + 0.5)) failures.push("vertical");
          if (["hidden", "clip", "auto"].includes(style.overflowX) && (rect.left < box.left - 0.5 || rect.right > box.right + 0.5)) failures.push("horizontal");
        }
        return failures;
      });
      expect(clipped).toEqual([]);
    }
  }
  await page.setViewportSize({ width: 1700, height: 1000 });
  await control.screenshot({ path: test.info().outputPath("purpose-sidebar.png") });
  await dashboardAction.click();
  await expect(page.getByRole("dialog", { name: "Model Profile Dashboard", exact: true })).toBeVisible();
  expect(writes).toEqual([]);
});

test("local-runtime inspection stays in Ollama backend details and preserves unavailable source truth", async ({ page }) => {
  const { control, writes } = await open(page, { view: "default" });
  await expect(control.getByRole("button", { name: "Inspect local runtime", exact: true })).toHaveCount(0);
  await control.getByRole("radio", { name: "Models & routing", exact: true }).click();
  await expect(control.getByRole("button", { name: /Inspect.*runtime/i })).toHaveCount(0);
  await control.getByRole("button", { name: "Models & connections", exact: true }).click();
  const registrations = page.getByRole("dialog", { name: "Model registrations", exact: true });
  await expect(registrations.getByRole("button", { name: "Inspect runtime", exact: true })).toHaveCount(0);
  await registrations.getByRole("button", { name: "Provider connection", exact: true }).click();
  await page.getByRole("option", { name: "Ollama", exact: true }).click();
  await registrations.getByRole("button", { name: "Inspect runtime", exact: true }).click();
  const inspector = page.getByRole("dialog", { name: "Local model runtime", exact: true });
  await expect(inspector.getByText("Provider", { exact: true })).toBeVisible();
  await expect(inspector.getByText("No local models were reported.", { exact: true })).toBeVisible();
  await inspector.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.route("**/api/model-operations", route => route.fulfill({
    status: 503,
    json: { mode: "live", status: "offline", code: "inventory_offline", error: "Synthetic inventory unavailable" },
  }));
  await registrations.getByRole("button", { name: "Inspect runtime", exact: true }).click();
  await expect(inspector.getByText(/could not reconcile|inventory.*unavailable/i)).toBeVisible();
  await expect(inspector.getByText("Provider", { exact: true })).toHaveCount(0);
  await expect(inspector.getByText("No local models were reported.", { exact: true })).toHaveCount(0);
  expect(writes).toEqual([]);
});

test("configured-owner failure shows unavailable state without substituting preview samples", async ({ page }) => {
  const { control, writes } = await open(page, { offline: true });
  await expect(control.getByText("Synthetic owner unavailable", { exact: true })).toBeVisible();
  await expect(control.getByText(/Sample reasoning model/)).toHaveCount(0);
  await expect(control.getByRole("button", { name: "Models & connections", exact: true })).toHaveCount(0);
  expect(writes).toEqual([]);
});

test("Purpose profiles opens by default and page-selector hover/focus stays inside the modal", async ({ page }) => {
  const { control, writes } = await open(page, { view: "default" });
  const group = control.getByRole("radiogroup", { name: "Model Operations pages", exact: true });
  const profiles = group.getByRole("radio", { name: "Purpose profiles", exact: true });
  const runtime = group.getByRole("radio", { name: "Models & routing", exact: true });
  const header = control.locator('[data-teras-modal="model-operations-control"] > header');
  await expect(header.getByRole("radiogroup", { name: "Model Operations pages" })).toBeVisible();
  await expect(profiles).toBeChecked();
  await expect(group.getByRole("radio").first()).toHaveText("Purpose profiles");
  for (const width of [1200, 1440, 1700, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const radio of [profiles, runtime]) {
      await radio.hover();
      const clipped = await radio.evaluate(node => {
        const rect = node.getBoundingClientRect(), failures = [];
        for (let parent = node.parentElement; parent; parent = parent.parentElement) {
          const style = getComputedStyle(parent), box = parent.getBoundingClientRect();
          if (["hidden", "clip", "auto"].includes(style.overflowY) && (rect.top < box.top - 0.5 || rect.bottom > box.bottom + 0.5)) failures.push("vertical");
          if (["hidden", "clip", "auto"].includes(style.overflowX) && (rect.left < box.left - 0.5 || rect.right > box.right + 0.5)) failures.push("horizontal");
        }
        return failures;
      });
      expect(clipped).toEqual([]);
    }
  }
  await page.setViewportSize({ width: 1700, height: 1000 });
  await control.screenshot({ path: test.info().outputPath("purpose-default-hover.png") });
  await profiles.focus(); await page.keyboard.press("ArrowRight");
  await expect(runtime).toBeChecked();
  await expect(header.getByRole("radiogroup", { name: "Model Operations pages" })).toBeVisible();
  await page.keyboard.press("Home"); await expect(profiles).toBeChecked();
  await control.getByRole("button", { name: "Close modal", exact: true }).click();
  await page.locator('button[title="Open MODEL"]').click();
  await expect(page.getByRole("radio", { name: "Purpose profiles", exact: true })).toBeChecked();
  expect(writes).toEqual([]);
});

test("registration keeps backend status, scoped model inventory and new-model form distinct", async ({ page }) => {
  const { control, writes } = await open(page);
  await control.getByRole("button", { name: "Models & connections", exact: true }).click();
  const registrations = page.getByRole("dialog", { name: "Model registrations", exact: true });
  const backend = registrations.locator('[data-model-backend-context="true"]');
  const inventory = registrations.locator('[data-model-registrations-register="true"]');
  const selected = registrations.locator('[data-model-registration-selection="true"]');
  await expect(backend.getByText("Connection health", { exact: true })).toBeVisible();
  await expect(backend.getByText("Registered models", { exact: true })).toHaveCount(0);
  await expect(inventory.locator("tbody tr")).toHaveCount(1);
  await expect(inventory).toContainText("Sample reasoning model");
  await expect(inventory).not.toContainText("Sample local model");
  await expect(inventory.getByText("1/1 matched", { exact: true })).toBeVisible();
  await expect(selected.getByRole("heading", { name: "Sample reasoning model", exact: true })).toBeVisible();
  const technical = selected.locator("details");
  const technicalToggle = technical.locator("summary");
  await expect(technical).toHaveJSProperty("open", false);
  await expect(selected.getByRole("list", { name: "Model verification summary", exact: true })).toContainText("Last successful check");
  await technicalToggle.focus(); await page.keyboard.press("Enter");
  await expect(technical).toHaveJSProperty("open", true);
  await expect(selected.getByText("Registered runtime", { exact: true })).toBeVisible();
  await technical.getByText("Registration evidence", { exact: true }).scrollIntoViewIfNeeded();
  await expect(technical.getByText("Registration evidence", { exact: true })).toBeVisible();
  await selected.screenshot({ path: test.info().outputPath("selected-model-technical-details.png") });
  await technicalToggle.click();
  await expect(technical).toHaveJSProperty("open", false);
  await expect(selected.getByText("Registered runtime", { exact: true })).toBeVisible();
  await registrations.getByRole("button", { name: "Provider connection", exact: true }).click();
  await page.getByRole("option", { name: "Ollama", exact: true }).click();
  await expect(inventory.locator("tbody tr")).toHaveCount(1);
  await expect(inventory).toContainText("Sample local model");
  await expect(inventory).not.toContainText("Sample reasoning model");
  await expect(selected.getByRole("heading", { name: "Sample local model", exact: true })).toBeVisible();
  await expect(selected.locator("details")).toHaveJSProperty("open", false);
  await expect(backend.getByRole("button", { name: "Open account sign-in", exact: true })).toHaveCount(0);
  await registrations.getByRole("searchbox", { name: "Search registered models", exact: true }).fill("absent");
  await expect(inventory.getByText("No models match these filters on the selected connection.", { exact: true })).toBeVisible();
  await expect(selected).toHaveCount(0);
  await registrations.getByRole("searchbox", { name: "Search registered models", exact: true }).fill("");
  for (const width of [1200, 1440, 1700, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(await registrations.evaluate(n => n.scrollWidth - n.clientWidth)).toBeLessThanOrEqual(1);
    await expect(selected.getByRole("button", { name: "Remove selected registration", exact: true })).toBeDisabled();
  }
  await page.setViewportSize({ width: 1700, height: 1000 });
  await registrations.screenshot({ path: test.info().outputPath("backend-model-register.png") });
  await registrations.getByRole("button", { name: "Register model", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Register model", exact: true });
  await expect(form).toContainText("Add a model through Ollama");
  await expect(form.getByText("Design preview: edit sample selections. Discovery uses a sample catalogue; registration is disabled.", { exact: true })).toBeVisible();
  await expect(form.getByRole("button", { name: "Verify & register model", exact: true })).toBeDisabled();
  await form.screenshot({ path: test.info().outputPath("register-model-form.png") });
  await form.getByRole("button", { name: "Back to registrations", exact: true }).click();
  await expect(selected.getByRole("heading", { name: "Sample local model", exact: true })).toBeVisible();
  expect(writes).toEqual([]);
});
