// The one-minute try (0.5.3, design baseline 1.0 "第一次打开：一分钟试写，不介绍 AI"): the first thing a new user
// sees is a note to write in right away. Three things to type, each followed by Tab; then "all of this happened on
// this computer". Nothing about AI until the first one worked. The steps are read from what is in the note, in any
// order, so writing them by hand counts too.
export const trialNames = ["TeX Lantern 一分钟试写.md", "TeX Lantern one-minute try.md"];
export const trialName = (zh: boolean) => trialNames[zh ? 0 : 1];

export interface TrialStep { id: "todo" | "table" | "square"; zh: string; en: string; typeZh: string; typeEn: string }
export const TRIAL_STEPS: TrialStep[] = [
  { id: "todo", zh: "待办清单", en: "To-do list", typeZh: "3个待办", typeEn: "3 todos" },
  { id: "table", zh: "表格", en: "Table", typeZh: "表格三行五列", typeEn: "table 3x5" },
  { id: "square", zh: "公式", en: "Formula", typeZh: "x平方", typeEn: "x squared" },
];

/** touch = a phone or tablet: no Tab key, a button takes the gray text. */
export function trialText(zh: boolean, touch = false): string {
  const take = touch ? (zh ? "点「✓ 用它」" : "tap “✓ Use it”") : zh ? "按 Tab" : "press Tab";
  const step = (n: string, s: TrialStep) => zh ? `${n} 在下面一行输入「${s.typeZh}」，看到灰字${take}：\n\n` : `${n} On the line below, type “${s.typeEn}” and ${take} when the gray text shows:\n\n`;
  return (zh ? "# 一分钟试写\n\n不用先学语法，直接写。\n\n" : "# One-minute try\n\nNo syntax to learn first: just write.\n\n")
    + TRIAL_STEPS.map((s, i) => step(["①", "②", "③"][i], s)).join("\n");
}

/** Which steps are done, read from the note. */
export function trialDone(text: string): Record<TrialStep["id"], boolean> {
  const todo = (text.match(/^\s*- \[ \] /gm) ?? []).length >= 3;
  const lines = text.split("\n");
  const table = lines.some((l, i) => /^\s*\|(\s*:?-{3,}:?\s*\|){5}\s*$/.test(l) && /^\s*\|([^|\n]*\|){5}\s*$/.test(lines[i - 1] ?? ""));
  const square = /\$\s*x\s*\^\s*\{?\s*2\s*\}?\s*\$/.test(text);
  return { todo, table, square };
}
