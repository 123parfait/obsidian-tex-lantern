// 「‹ 返回」 at the top left of a small window (user 12-29: from 额度 to 整理资料 and back without starting over). Only where
// there is something to go back to: opened by a command or a key, the window has none.
import { setIcon } from "obsidian";
import { T } from "../i18n";

/** Puts it first in `at`. `run` = closes this window and opens the one before. */
export function backButton(at: HTMLElement, run: () => void): HTMLElement {
  const b = createEl("button", { cls: "tl-back clickable-icon", attr: { type: "button" } });
  setIcon(b.createSpan({ cls: "tl-back-icon" }), "chevron-left");
  b.createSpan({ text: T("返回", "Back") });
  b.addEventListener("click", () => run());
  at.prepend(b);
  return b;
}
