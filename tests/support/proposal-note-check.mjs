import { expect } from "@playwright/test";

export async function checkProposalNote(dialog, name) {
  const field = dialog.getByRole("textbox", { name, exact: true });
  await field.fill("");
  await expect(field).toHaveAccessibleDescription("0 / 2,000 characters (2,000 remaining)");
  await field.fill("  café 🌱  ");
  await expect(field).toHaveAccessibleDescription("6 / 2,000 characters (1,994 remaining)");
  const base = "a".repeat(1998);
  await field.fill(base + "Z");
  await expect(field).toHaveAccessibleDescription("1,999 / 2,000 characters (1 remaining)");
  await field.press("End");
  await field.press("ArrowLeft");
  await field.pressSequentially("xy");
  await expect(field).toHaveValue(base + "xZ");
  await field.evaluate(el => el.setSelectionRange(1998, 1999));
  await field.press("Backspace");
  await field.press("End");
  await field.press("ArrowLeft");
  await field.page().keyboard.insertText("🌱é");
  await expect(field).toHaveValue(base + "🌱Z");
  await expect(field).toHaveAccessibleDescription("2,000 / 2,000 characters (0 remaining)");
  await expect(field).toHaveAccessibleName(name);
  expect(await field.evaluate(el => {
    const help = document.getElementById(el.getAttribute("aria-describedby"));
    const {top, left, height} = help.getBoundingClientRect();
    return top >= el.getBoundingClientRect().bottom &&
      help.contains(document.elementFromPoint(left + 3, top + height / 2));
  })).toBe(true);
}
