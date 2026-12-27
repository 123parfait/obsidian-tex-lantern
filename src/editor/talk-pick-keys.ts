// The key line under the answers while picking (talk-pick.ts): the keys, all of them (?), or once something is kept
// one light line 「已选 3 段 · 1 个公式 插入到 公式下方 预览」.
import { T } from "../i18n";
import type { PickItem } from "../tasks/pick";
import { type KeyGroup, keyTable, pickKeys } from "./key-table";
import { canRemove } from "./talk-remove";

const KEYS = () => T("Enter 收下 · Tab 写入 · ? 全部按键", "Enter keep · Tab put in · ? all keys");

/** The key line where no answer is picked in: its one or two keys, or all of them (?). */
export function otherHint(keys: HTMLElement, short: string, all?: readonly KeyGroup[]) {
  const on = !!all && keys.dataset.all === "1";
  keys.toggleClass("is-all", on);
  if (!on) { keys.setText(short); return; }
  keys.empty();
  keyTable(keys, all);
}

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
  if (keys.dataset.all === "1") { keys.empty(); keyTable(keys, pickKeys(canRemove())); return; }
  if (!n || !kept) { keys.setText(KEYS()); return; }
  // Picked something: one light line, 「已选 3 段 · 1 个公式 插入到 公式下方 预览」 (none while nothing is kept)
  keys.empty();
  keys.createSpan({ cls: "tl-kept-n", text: kept.words });
  keys.createSpan({ cls: "tl-kept-to", text: T(`插入到 ${kept.where}`, `goes to ${kept.where}`) });
  const look = keys.createSpan({ cls: "tl-talk-link tl-kept-look", text: T("预览", "Preview"), attr: { role: "button", tabindex: "-1" } });
  look.addEventListener("mousedown", e => e.preventDefault());
  look.addEventListener("click", () => kept.look());
}
