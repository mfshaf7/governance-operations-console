import { expect } from "@playwright/test";

// Use real keyboard navigation so reaching an off-screen action also tests
// the scroll container and focus restoration after the child dialog closes.
export async function checkProfileDashboardSizing(page) {
  const modal = page.locator('[data-teras-modal="model-profile-dashboard"]');
  await expect(modal).toHaveAttribute("data-height", "primary-zone");
  const left = modal.getByRole("region", { name: "Profile overview and permission checks" });
  const right = modal.getByRole("region", { name: "Workflow eligibility and profile evidence" });
  const evidence = right.getByRole("button", { name: "Inspect evidence", exact: true });
  const position = async () => ({
    modal: await modal.boundingBox(),
    left: await left.boundingBox(),
    leftScroll: await left.evaluate(el => el.scrollTop),
    bodyScroll: await modal.evaluate(el => el.children[1].scrollTop),
  });
  await page.evaluate(() => document.fonts.ready);
  const initial = await position();
  expect(initial.leftScroll).toBe(0);
  expect(initial.bodyScroll).toBe(0);
  expect(await left.evaluate(el => Math.abs(el.getBoundingClientRect().bottom -
    el.lastElementChild.getBoundingClientRect().bottom))).toBeLessThanOrEqual(1);
  expect((await right.boundingBox()).height).toBe(initial.left.height);
  expect(await right.evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0);

  await right.focus();
  await page.keyboard.press("Home");
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press("Tab");
    if (await evidence.evaluate(el => el === document.activeElement)) break;
  }
  await expect(evidence).toBeFocused();
  await expect(evidence).toBeInViewport({ ratio: 1 });
  const scrollTop = await right.evaluate(el => el.scrollTop);
  expect(scrollTop).toBeGreaterThan(0);
  expect(await position()).toEqual(initial);
  await page.keyboard.press("Enter");
  const inspector = page.getByRole("dialog", { name: "Profile change evidence", exact: true });
  await expect(inspector).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(inspector).toBeHidden();
  await expect(evidence).toBeFocused();
  expect(await right.evaluate(el => el.scrollTop)).toBe(scrollTop);
  expect(await position()).toEqual(initial);
  return initial.modal;
}
