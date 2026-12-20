import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";

const base = process.env.CONSOLE_TEST_BASE_URL ?? "http://127.0.0.1:4317";
const chosen = "Organize the project library";
const first = "Review the onboarding guide";

async function openFocus(page, extra = 0) {
  let revision = randomUUID();
  const titles = [first, ...Array.from({ length: extra }, (_, i) => "Example " + i), chosen, "Collect design feedback"];
  let rows = titles.map((title, i) => ({
    id: "idea-" + (101 + i), title, version: "version-1",
    updatedAt: new Date().toISOString(), status: "captured",
  }));
  let failure;
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.clock.install();
  await page.route("**/api/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const params = url.searchParams;
    const view = params.get("view");
    if (request.method() !== "GET" || url.pathname !== "/api/proposals" ||
        !["workspace", "moves"].includes(view)) {
      return route.fulfill({ status: 503, json: { error: "Unavailable in this check" } });
    }
    if (failure?.view === view) {
      return route.fulfill({ status: failure.status, json: { error: "Cannot read proposals" } });
    }
    const header = { schema_version: 1, view, revision };
    const counts = { review: rows.length, repository: 0, confirmation: 0 };
    if (view === "workspace") {
      return route.fulfill({ json: {
        ...header, counts, total: rows.length, handoffs: { delivery: 0, prototype: 0 },
        examples: rows.slice(0, 2).map(row => ({ proposal_id: row.id, title: row.title })),
        lifecycle: { captured: rows.length, accepted: 0, implemented: 0, triaged: 0, parked: 0, rejected: 0 },
      } });
    }
    if (params.get("revision") !== revision) return route.fulfill({ status: 409, json: {} });
    const matches = rows.filter(row => row.title.toLowerCase().includes(params.get("query") ?? ""));
    return route.fulfill({ json: { ...header, counts: { ...counts, review: matches.length }, rows: matches } });
  });
  await page.goto(base, { waitUntil: "domcontentloaded" });
  const focus = page.getByRole("region", { name: "Operator priority", exact: true });
  const items = focus.locator("button[aria-pressed]");
  const selected = focus.locator('button[aria-pressed="true"] strong');
  const dialog = page.getByRole("dialog", { name: "Source and evidence", exact: true });
  await expect(items).toHaveCount(titles.length);
  await items.filter({ hasText: chosen }).click();
  await expect(selected).toHaveText(chosen);
  return {
    focus, items, selected, dialog, errors,
    async details() {
      await focus.getByRole("button", { name: "Source details", exact: true }).click();
      await expect(dialog).toContainText(chosen);
    },
    async refresh(deny) {
      failure = deny;
      const response = page.waitForResponse(r => {
        const url = new URL(r.url());
        return url.pathname === "/api/proposals" && url.searchParams.get("view") === (deny?.view ?? "moves");
      });
      await page.clock.fastForward(91_000);
      expect((await response).status()).toBe(deny?.status ?? 200);
    },
    recover() { failure = undefined; },
    edit() {
      revision = randomUUID();
      rows = [rows[0], rows[2], { ...rows[1], title: "Revised project library", version: "version-2" }];
    },
    remove() {
      revision = randomUUID();
      rows = rows.filter(row => row.id !== "idea-102");
    },
  };
}

test("Focus follows the selected proposal across refresh, reordering and removal", async ({ page }) => {
  const h = await openFocus(page);
  await h.refresh();
  await expect(h.selected).toHaveText(chosen);
  await h.details();
  h.edit();
  await h.refresh();
  await expect(h.dialog).toContainText("Revised project library");
  await expect(h.dialog).not.toContainText(chosen);
  await expect(h.items.last()).toHaveAttribute("aria-pressed", "true");
  h.remove();
  await h.refresh();
  await expect(h.dialog).toHaveCount(0);
  await expect(h.items).toHaveCount(2);
  await expect(h.selected).toHaveText(first);
  await expect(page.locator("body")).not.toContainText("Revised project library");
  expect(h.errors).toEqual([]);
});

for (const [view, status] of [["workspace", 403], ["moves", 401]]) {
  test("Focus clears the open source dialog and selection on " + view + " denial", { tag: "@smoke" }, async ({ page }) => {
    const h = await openFocus(page);
    await h.details();
    await h.refresh({ view, status });
    await expect(h.items).toHaveCount(0);
    await expect(h.dialog).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText(chosen);
    await h.refresh();
    await expect(h.items).toHaveCount(3);
    await expect(h.selected).toHaveText(first);
    await expect(h.dialog).toHaveCount(0);
    expect(h.errors).toEqual([]);
  });
}

test("A failed priority page hides the details and Retry reads only the filtered result", { tag: "@smoke" }, async ({ page }) => {
  const h = await openFocus(page);
  await h.focus.getByPlaceholder("Search priorities").fill("project library");
  await expect(h.items).toHaveCount(1);
  await h.details();
  await h.refresh({ view: "moves", status: 503 });
  await expect(h.dialog).toHaveCount(0);
  await expect(h.focus.getByRole("alert")).toContainText("Could not confirm these priorities");
  await expect(h.focus).not.toContainText(chosen);
  h.recover();
  await expect(h.focus.getByRole("region", { name: "Selected priority" })).toHaveCount(0);
  await h.focus.getByRole("button", { name: "Retry", exact: true }).press("Enter");
  await expect(h.focus.getByRole("region", { name: "Priority list" })).toBeFocused();
  await expect(h.items).toHaveCount(1);
  await expect(h.selected).toHaveText(chosen);
  await expect(h.dialog).toHaveCount(0);
  expect(h.errors).toEqual([]);
});

test("Refreshing the same page preserves the scroll position and keyboard focus", { tag: "@smoke" }, async ({ page }) => {
  const h = await openFocus(page, 18);
  const row = h.items.filter({ hasText: chosen });
  await row.evaluate(button => button.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect(row).toBeFocused();
  await expect(row).toBeInViewport({ ratio: 1 });
  const position = () => row.evaluate(button => button.parentElement.scrollTop);
  const before = await position();
  expect(before).toBeGreaterThan(0);
  await h.refresh();
  await expect(h.selected).toHaveText(chosen);
  await expect(row).toBeFocused();
  await expect(row).toBeInViewport({ ratio: 1 });
  expect(await position()).toBe(before);
  expect(h.errors).toEqual([]);
});
