// The key line under the answers while picking (talk-pick.ts): the keys, all of them (F1), or once something is kept
// one light line 「已选 3 段 · 1 个公式 插入到 公式下方 预览」.
import { T } from "../i18n";
import type { PickItem } from "../tasks/pick";

const KEYS = () => T("←→ 句 · ↑↓ 段 · Enter 收下 · Shift+Enter 跳过 · Tab 写入 · 打字就改这句 · F1 全部按键", "←→ sentence · ↑↓ paragraph · Enter keep · Shift+Enter skip · Tab put in · type to edit it · F1 all keys");
const KEYS_ALL = () => [
  T("← →  上一句 / 下一句（公式、表格、代码块、列表项整块算一项）", "← →  the sentence before / after (a formula, table, code block or list item is one item)"),
  T("↑ ↓  整段亮起，再按到上一段 / 下一段；整段时 Enter 收下整段，← → 回到一句一句", "↑ ↓  light the whole paragraph, again for the one before / after; then Enter keeps all of it, ← → go back to sentences"),
  T("Enter  收下亮着的这句，跳到下一句", "Enter  keep the lit one, on to the next"),
  T("Shift+Enter  不要这句，跳到下一句", "Shift+Enter  not this one, on to the next"),
  T("Space  收下 / 取消亮着的这句（光不动）", "Space  keep the lit one or let it go (the light stays)"),
  T("Shift+← →  连着收下一串", "Shift+← →  keep a stretch"),
  T("Ctrl+A  这一轮全收下 / 全不要", "Ctrl+A  keep all of this round / none"),
  T("Ctrl+F  查找（Enter 下一处，Esc 关掉）", "Ctrl+F  find (Enter: next, Esc: close)"),
  T("打字、F2 或双击  改亮着的这句（草稿，Enter 或 Esc 改完）；改过的按改过的插入，Ctrl+Z 恢复原句", "Typing, F2 or a double click  edit the lit one (a draft; Enter or Esc when done); it goes in as edited, Ctrl+Z brings the original back"),
  T("Tab  把收下的按原文顺序写进正文（什么都没收：只写亮着的这句）", "Tab  put what is kept into the note, in the order of the answer (nothing kept: the lit one alone)"),
  T("Ctrl+C 复制 · Alt+Q 引用追问（收下的，或亮着的这句）", "Ctrl+C copy · Alt+Q quote in your next question (what is kept, or the lit one)"),
  T("Esc  结束挑选：收下的留在插入处等着（Tab 写入，再按 Esc 清空）", "Esc  stop picking: what is kept waits where it goes (Tab puts it in, Esc again clears it)")].join("\n");

/** What is kept, said short: 「已选 3 段 · 1 个公式」. */
export function keptWords(items: readonly PickItem[], picked: ReadonlySet<number>): string {
  const ks = [...picked], math = ks.filter(k => /^\s*\$\$/.test(items[k]?.src ?? "")).length, rest = ks.length - math;
  return [rest ? T(`已选 ${rest} 段`, `${rest} kept`) : "", math ? T(`${math} 个公式`, `${math} formula${math > 1 ? "s" : ""}`) : ""].filter(Boolean).join(" · ") || T("已选 0 段", "0 kept");
}

/** What the key line under the answers says. */
export function pickHint(keys: HTMLElement, n: number, kept?: { words: string; where: string; look(): void }) {
  if (keys.querySelector(".tl-talk-find")) return;
  keys.toggleClass("is-all", keys.dataset.all === "1");
  keys.toggleClass("is-kept", !!n && !!kept && keys.dataset.all !== "1");
  if (keys.dataset.all === "1" || !n || !kept) { keys.setText(keys.dataset.all === "1" ? KEYS_ALL() : KEYS()); return; }
  // Picked something: one light line, 「已选 3 段 · 1 个公式 插入到 公式下方 预览」 (none while nothing is kept)
  keys.empty();
  keys.createSpan({ cls: "tl-kept-n", text: kept.words });
  keys.createSpan({ cls: "tl-kept-to", text: T(`插入到 ${kept.where}`, `goes to ${kept.where}`) });
  const look = keys.createSpan({ cls: "tl-talk-link tl-kept-look", text: T("预览", "Preview"), attr: { role: "button", tabindex: "-1" } });
  look.addEventListener("mousedown", e => e.preventDefault());
  look.addEventListener("click", () => kept.look());
}
