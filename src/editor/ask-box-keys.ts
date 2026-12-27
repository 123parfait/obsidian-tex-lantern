// Typing in the request box (ask-box-dom.ts): one more sign, an input method, and what the keys do.
import { closeBox, modeEffect } from "./ask-box";
import { type Live, keepDraft } from "./ask-box-dom";
import { draftOf } from "./ask-drafts";
import { signsOf } from "./ask-sign";
import { imeKey } from "./ime";

interface KeyActs { send: (fromKey: boolean) => void; useDraft: () => void }

export function boxKeys(live: Live, acts: KeyActs) {
  typing(live);
  keydown(live, acts);
}

/** What is typed: a sign into an empty question turns it into 讨论问题, everything else is the question. */
function typing({ view, host, c, cur, fit }: Live) {
  const { input, say } = c;
  const signs = () => signsOf(host.trigger());
  const deepSign = () => { const t = host.trigger() || ";;"; return t === ";;" ? null : t.charAt(t.length - 1); };
  /** One more sign into an empty 插入 box: it becomes 提问. */
  const toDeep = (s: string): boolean => {
    const b = cur();
    if (!b || b.deep || input.value !== "") return false;
    const ok = (host.trigger() || ";;") === ";;" ? signs()(s) : s === deepSign();
    if (!ok) return false;
    view.dispatch({ effects: modeEffect.of({ id: b.id, deep: true, typed: b.typed + s }) });
    return true;
  };
  let composing = false;
  input.addEventListener("compositionstart", () => { composing = true; });
  input.addEventListener("compositionend", () => { composing = false; window.setTimeout(() => afterInput(), 0); });
  input.addEventListener("beforeinput", e => {
    if (composing || e.isComposing) return;
    if (e.inputType === "insertText" && e.data && e.data.length === 1 && toDeep(e.data)) e.preventDefault();
  });
  const afterInput = () => {
    if (composing) return;
    const v = input.value, allSigns = v.length >= 1 && [...v].every(signs());
    // an input method committed the sign (no beforeinput we could stop): take it back out of the box
    if (v.length === 1 && toDeep(v)) input.value = "";
    else if (allSigns && !cur()?.deep && v.length <= 2) { input.value = ""; if (!toDeep(v.charAt(0))) input.value = v; }
    // more signs than ";;;" typed fast into an empty question: they were all one trigger, not words
    else if (allSigns && cur()?.deep && v.length <= 3) input.value = "";
    fit();
    say.setText("");
    keepDraft(c, cur()?.deep);
    c.found?.update(input.value, c.scope);
    c.row?.redraw();
  };
  input.addEventListener("input", () => afterInput());
}

function keydown({ view, c, cur, peek }: Live, { send, useDraft }: KeyActs) {
  const { dom, input } = c;
  // The Esc that closes 发送预览 can reach the box as well: it is not the box's
  dom.addEventListener("keydown", e => { if (peek.open || e.timeStamp <= peek.closedAt) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  input.addEventListener("keydown", e => {
    if (imeKey(e) || c.row?.menuHas(e)) return;
    const b = cur();
    if (!b) return;
    const mod = e.ctrlKey || e.metaKey || e.altKey;
    if (!mod) e.stopPropagation();
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.key === "ArrowDown") { e.preventDefault(); e.stopPropagation(); c.row?.openRef(); return; }
    if (e.key === "Escape") {
      e.preventDefault();
      closeBox(view, "keep");
    } else if (e.key === "Tab" && !mod) {
      // Tab moves to the row of words under the question; it never sends
      e.preventDefault();
      c.row?.enter(e.shiftKey);
    } else if (e.key === "Enter" && !e.shiftKey && !mod) {
      e.preventDefault();
      if (!e.repeat) send(true);
    } else if (e.key === "Backspace" && !mod && input.value === "" && input.selectionStart === 0) {
      e.preventDefault();
      if (b.quiet) return; // opened by the ✦ button: nothing typed to take back
      if (b.deep) view.dispatch({ effects: modeEffect.of({ id: b.id, deep: false, typed: b.typed.slice(0, -1) }) });
      else closeBox(view, "one");
    } else if (e.key === "ArrowUp" && !mod && input.value === "" && draftOf(c.note, c.id)) {
      e.preventDefault();
      useDraft();
    } else if (e.key === "ArrowDown" && !mod && !e.shiftKey && input.selectionStart === input.selectionEnd) {
      // ↓ at the end of the question, or where it cannot move the cursor any more: onto the notes that could go along
      const at = input.selectionStart;
      if (at === input.value.length) { if (c.row?.toNotes?.()) e.preventDefault(); return; }
      window.setTimeout(() => { if (input.selectionStart === at && input.ownerDocument.activeElement === input) c.row?.toNotes?.(); }, 0);
    }
  });
}
