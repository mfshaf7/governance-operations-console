import { textLimitHint } from "../../../../teras/text-limits.ts";

export function modelTextHint(value: string, max: number) {
  return textLimitHint(value,max,"utf16");
}

export function ruleFeedback(value: string, required: boolean, reserved?: readonly string[]) {
  const lines = value.split("\n").map(line=>line.trim()).filter(Boolean);
  const available = Math.max(0,20 - new Set(reserved).size);
  const used = new Set([...(reserved ?? []), ...lines]).size - (20 - available);
  const issue = required && !lines.length ? "Enter at least one rule."
    : lines.some(line=>line.length>500) ? "Shorten each line to 500 characters."
    : used > available || lines.length > (reserved ? 19 : 20) ? "Remove extra lines."
    : !reserved && new Set(lines).size !== lines.length ? "Remove duplicate lines."
    : "";
  return { issue, hint: [modelTextHint(value,10000), used + " / " + available + " lines, up to 500 characters each.", issue].filter(Boolean).join(" · ") };
}
