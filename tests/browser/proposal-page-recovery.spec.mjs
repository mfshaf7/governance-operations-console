import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { test, expect } from "@playwright/test";

const require = createRequire(import.meta.url);
const { lifecycleTransitionProjectionFixtures } = require("../../src/lifecycle-transitions/fixtures/lifecycle-transition-projections.fixture.ts");
const base = process.env.CONSOLE_TEST_BASE_URL ?? "http://127.0.0.1:4317";

// One full page, one remaining decision and one completed handoff.
async function openWorkspace(page, overlap = false) {
  const revision = randomUUID();
  const updatedAt = new Date().toISOString();
  const rows = Array.from({ length: 101 }, (_, i) => ({
    id: "idea-" + (i + 1), title: "Project " + (i + 1), status: "captured", version: "version-1", updatedAt,
  }));
  const handoffs = { delivery: 1, prototype: 0 };
  const counts = { review: rows.length, repository: 0, confirmation: 0 };
  const transitions = overlap ? lifecycleTransitionProjectionFixtures.filter(
    t => t.route.routeId === "proposal-to-prototype" && t.state === "applied",
  ) : [];
  let fail = true;
  await page.route("**/api/**", route => {
    const request = route.request();
    const { pathname, searchParams: params } = new URL(request.url());
    const view = params.get("view");
    const unavailable = () => route.fulfill({ status: 503, json: { error: "Temporary read failure" } });
    if (request.method() !== "GET") return route.abort();
    if (pathname === "/api/lifecycle-transitions") return route.fulfill({
      headers: { "X-Transition-Version": "test-journal" },
      json: { mode: "live", status: "current", transitions, observedAt: updatedAt, truncated: false, error: null },
    });
    if (pathname !== "/api/proposals") return unavailable();
    const reply = data => route.fulfill({ json: { schema_version: 1, view, revision, ...data } });
    if (view === "workspace") return reply({
      counts, handoffs, total: rows.length + 1,
      examples: rows.slice(0, 2).map(row => ({ proposal_id: row.id, title: row.title })),
      lifecycle: { captured: rows.length, accepted: 0, implemented: 1, triaged: 0, parked: 0, rejected: 0 },
    });
    if (params.get("revision") !== revision) return unavailable();
    const offset = Number(params.get("offset"));
    if (view === "moves") {
      if (offset && fail) return unavailable();
      return reply({ counts, rows: rows.slice(offset, offset + Number(params.get("limit"))) });
    }
    if (view === "handoffs") {
      if (fail && (overlap || params.get("query"))) return unavailable();
      return reply({ counts: handoffs, total: 1, rows: [{
        id: "idea-102", title: "Library handoff", target: "delivery", version: "version-1",
        updatedAt, packet: null, receipt: "receipt:test-102", reference: "openproject://work_packages/240",
      }] });
    }
    return unavailable();
  });
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await expect(page.getByText("101 matching priorities", { exact: true })).toBeVisible();
  return () => { fail = false; };
}

async function retry(panel, recover) {
  const alert = panel.getByRole("alert");
  const detail = alert.locator("[data-read-failure-detail]");
  const button = alert.getByRole("button", { name: "Retry", exact: true });
  await expect(detail).toBeVisible();
  const line = await detail.boundingBox();
  const gap = (await button.boundingBox()).y - line.y - line.height;
  expect(gap).toBeGreaterThan(0);
  expect(gap).toBeLessThan(32);
  recover();
  await button.press("Enter");
  await expect(alert).toHaveCount(0);
}

for (const pulse of [false, true]) {
  test((pulse ? "Pulse" : "Focus") + " keeps keyboard focus and retries the same priority page", { tag: "@smoke" }, async ({ page }) => {
    const recover = await openWorkspace(page);
    if (pulse) await page.locator('[data-pulse-signal="required-decisions"]').click();
    const panel = page.getByRole("region", { name: pulse ? "Current records" : "Priority list", exact: true });
    const number = panel.getByText("Page 1 of 2", { exact: true });
    await expect(number).toHaveCSS("color", "rgb(247, 240, 228)");
    await panel.getByRole("button", { name: "Next", exact: true }).press("Enter");
    await retry(panel, recover);
    await expect(panel.getByText("Page 2 of 2", { exact: true })).toBeVisible();
    await expect(panel).toContainText("Project 101");
    await expect(panel).toBeFocused();
  });
}

test("A failed handoff search hides paging and restores the result inside the same register", { tag: "@smoke" }, async ({ page }) => {
  const recover = await openWorkspace(page);
  await page.locator('button[title="Lifecycle Transitions"]').click();
  const panel = page.getByRole("dialog", { name: "Lifecycle Transitions" });
  await panel.getByRole("navigation").getByRole("button", { name: /Proposal.*Delivery/i }).click();
  const paging = panel.getByRole("navigation", { name: /Lifecycle transition register/ });
  const search = panel.getByRole("searchbox", { name: "Search lifecycle transitions" });
  await expect(panel.getByText("Library handoff", { exact: true }).first()).toBeVisible();
  await search.fill("Library");
  await expect(panel.getByRole("alert")).toBeVisible();
  await expect(paging).toHaveCount(0);
  await expect(panel).not.toContainText("Library handoff");
  await retry(panel, recover);
  await expect(panel.getByText("Library handoff", { exact: true }).first()).toBeVisible();
  await expect(search).toHaveValue("Library");
  await expect(paging).toBeVisible();
  await expect(panel.locator("[data-teras-register-body]")).toBeFocused();
});

test("Retrying Proposal handoff totals restores route navigation inside the dialog", { tag: "@smoke" }, async ({ page }) => {
  const recover = await openWorkspace(page, true);
  await page.locator('button[title="Lifecycle Transitions"]').click();
  const panel = page.getByRole("dialog", { name: "Lifecycle Transitions" });
  await retry(panel, recover);
  await expect(panel.getByRole("navigation", { name: "Lifecycle transition routes" })).toBeVisible();
  await expect(panel).toBeFocused();
});
