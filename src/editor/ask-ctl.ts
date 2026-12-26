// The light row of words under a request (spec v0.9, T1.4 + T2): 插入内容 · 讨论问题 | 会读：这一篇 ⌄ · 思考 · 快 ⌄ ·
// 发送预览 · ··· …… 发送 ↵ ×. No frame, no buttons drawn as boxes: words you can click.
// Keys (the cursor is in the row after Tab from the question):
//   ← →     the word before / after
//   ↑ ↓     change its value right here: 插入内容 ↔ 讨论问题, the next 会读 range, 思考 自动 / 快 / 深入
//   Enter   open its menu (an Obsidian menu: ↑ ↓ Enter in it, Esc closes it), or do it (发送, ×, 发送预览)
//   Esc     back into the question (a menu open: the menu closes first)
//   Tab     back into the question
// While the cursor is in the question, the arrows only move the text cursor; Alt+↓ opens the 会读 menu.
import { Menu, setTooltip } from "obsidian";
import { T } from "../i18n";
import type { RefScope } from "../context/scope";
import type { ThinkPick } from "../tasks/types";

export interface CtlOpts {
  deep(): boolean;
  setDeep(deep: boolean): void;
  choices(): { scope: RefScope; label: string; hint: string }[];
  current(): RefScope;
  pick(scope: RefScope): void;
  /** "会读：这一篇 + 2 段\n这一篇 1200 字\n会带上：…" (the first line is shown, the rest on hover). */
  refText(): string;
  /** 思考 ▾, for a question only (";;" is always quick: nothing to choose, nothing shown). */
  think(): ThinkPick;
  setThink(t: ThinkPick): void;
  /** 发送预览 (none = not offered). */
  sent?(): void;
  /** The question kept from last time ("" = none): offered under ···. */
  draft(): string;
  useDraft(): void;
  send(): void;
  close(): void;
  /** The keyboard goes back into the question. */
  toInput(): void;
  /** Phones and tablets: a note of the vault goes along (none = not offered); nothing is written yet. */
  clip?(): void;
  empty?(): boolean;
}

export interface CtlRow {
  el: HTMLElement;
  /** The keyboard into the row: on its first word, or its last. */
  enter(last?: boolean): void;
  redraw(): void;
  /** Open the 参考 menu (Alt+↓ in the question). */
  openRef(): void;
  /** A menu of the row is open, or was closed by this very key: the key is the menu's. */
  menuHas(e?: KeyboardEvent): boolean;
}

const PICKS: readonly ThinkPick[] = ["auto", "low", "high"];
export const thinkWord = (t: ThinkPick) => (t === "auto" ? T("自动", "Auto") : t === "high" ? T("深入", "Deep") : T("快", "Quick"));
/** The three choices of 思考 in a menu (under the box, under ··· on a phone, under a discussion in a tab). */
export function thinkItems(m: Menu, now: ThinkPick, pick: (t: ThinkPick) => void, lead = "") {
  const hint = (t: ThinkPick) => (t === "auto" ? T("改几个字、翻译、问一个词用快，其余深入", "quick for small wording, translation or one word; deep for the rest") : "");
  for (const t of PICKS) m.addItem(i => i.setTitle(menuTitle(lead + thinkWord(t), hint(t))).setChecked(now === t).onClick(() => pick(t)));
}

interface Words { row: HTMLElement; kind: HTMLElement; quick: HTMLElement; deepW: HTMLElement; ref: HTMLElement; think: HTMLElement; sent: HTMLElement | null; more: HTMLElement; go: HTMLElement; x: HTMLElement }

/** The words themselves, in their order. */
function rowWords(parent: HTMLElement, preview: boolean): Words {
  const row = parent.createDiv({ cls: "tl-askbox-ctl", attr: { role: "toolbar" } });
  const item = (cls: string, label: string) => row.createSpan({ cls: "tl-askbox-c " + cls, attr: { role: "button", tabindex: "-1", "aria-label": label } });
  const kind = item("tl-askbox-kind", T("插入内容还是讨论问题", "Insert or ask"));
  const quick = kind.createSpan({ cls: "tl-askbox-k", text: T("插入内容", "Insert") });
  kind.createSpan({ cls: "tl-askbox-dot", text: " · " });
  const deepW = kind.createSpan({ cls: "tl-askbox-k", text: T("讨论问题", "Ask") });
  row.createSpan({ cls: "tl-askbox-sep", text: "|" });
  const ref = item("tl-askbox-ref", T("会读哪里", "Where it reads"));
  const think = item("tl-askbox-think", T("AI 想多深", "How hard AI thinks"));
  const sent = preview ? item("tl-askbox-sent", T("看看这次会发出去什么", "See what this sends")) : null;
  sent?.setText(T("发送预览", "Preview"));
  const more = item("tl-askbox-more", T("更多", "More"));
  more.setText("···");
  row.createSpan({ cls: "tl-askbox-gap" });
  const go = item("tl-askbox-go", T("发送", "Send"));
  go.setText(T("发送 ↵", "Send ↵"));
  const x = item("tl-askbox-x", T("关掉，问题留作草稿", "Close, keep the question as a draft"));
  x.setText("×");
  return { row, kind, quick, deepW, ref, think, sent, more, go, x };
}

/** Obsidian's own menus, opened at a word; `has` = one is open, or this very key closed it. */
export interface RowMenus { at: (el: HTMLElement, fill: (m: Menu) => void) => void; has: (e?: KeyboardEvent) => boolean }
export function menuTool(): RowMenus {
  let menuOpen = false, hidAt = -1;
  const at = (el: HTMLElement, fill: (m: Menu) => void) => {
    const m = new Menu();
    fill(m);
    const back = activeDocument.activeElement as HTMLElement | null;
    m.onHide(() => { menuOpen = false; hidAt = performance.now(); if (back?.isConnected) back.focus(); });
    const r = el.getBoundingClientRect();
    menuOpen = true;
    m.showAtPosition({ x: r.left, y: r.bottom + 2 });
  };
  // the very key that closed the menu (its Enter or Esc, seen after the menu had it) is the menu's, not the row's
  return { at, has: e => menuOpen || (!!e && e.timeStamp <= hidAt + 1) };
}

/** 会读 ▾: the ranges to choose from. */
export function refMenu(m: Menu, o: CtlOpts, draw: () => void) {
  for (const c of o.choices()) m.addItem(i => i.setTitle(menuTitle(c.label, c.hint)).setChecked(c.scope === o.current()).onClick(() => { o.pick(c.scope); draw(); }));
  m.addSeparator();
  m.addItem(i => i.setTitle(T("不给 AI 看的文件夹，哪一档都不会找", "Folders where AI is off are never looked in")).setDisabled(true));
}

/** The menus of the row; `draw` after a choice. */
function rowMenus({ ref, think, more }: Words, o: CtlOpts, draw: () => void) {
  const { at: menuAt, has } = menuTool();
  const thinkMenu = () => menuAt(think, m => {
    thinkItems(m, o.think(), t => { o.setThink(t); draw(); });
  });
  const moreMenu = () => menuAt(more, m => {
    const d = o.draft();
    if (d) m.addItem(i => i.setTitle(T("找回上次没发的：", "Bring back: ") + (d.length > 24 ? d.slice(0, 24) + "…" : d)).onClick(() => o.useDraft()));
  });
  return { ref: () => menuAt(ref, m => refMenu(m, o, draw)), think: thinkMenu, more: moreMenu, has };
}

export function ctlRow(parent: HTMLElement, o: CtlOpts): CtlRow {
  const w = rowWords(parent, !!o.sent), { row, kind, quick, deepW, ref, think, sent, more, go, x } = w;
  const items = () => [kind, ref, o.deep() ? think : null, sent, o.draft() ? more : null, go, x].filter((e): e is HTMLElement => !!e);
  const draw = () => {
    const deep = o.deep();
    quick.toggleClass("is-on", !deep); deepW.toggleClass("is-on", deep);
    const [first, ...rest] = o.refText().split("\n");
    ref.setText((first ?? "") + " ⌄");
    setTooltip(ref, [first, ...rest].filter(Boolean).join("\n"), { placement: "top" });
    think.setText(T("思考 · ", "Thinking · ") + thinkWord(o.think()) + " ⌄");
    think.toggleClass("is-high", o.think() === "high");
    think.toggleClass("is-none", !deep);
    more.toggleClass("is-none", !o.draft());
  };
  const menus = rowMenus(w, o, draw);
  draw();

  /** What a word does when chosen (click, Enter, Space). */
  const act = (el: HTMLElement) => {
    if (el === kind) o.setDeep(!o.deep());
    else if (el === ref) menus.ref();
    else if (el === think) menus.think();
    else if (el === sent) o.sent?.();
    else if (el === more) menus.more();
    else if (el === go) o.send();
    else if (el === x) o.close();
    draw();
  };
  /** ↑ ↓ on a word: its value changes right here. */
  const turn = (el: HTMLElement, by: 1 | -1) => {
    if (el === kind) o.setDeep(!o.deep());
    else if (el === think) o.setThink(PICKS[(PICKS.indexOf(o.think()) + by + PICKS.length) % PICKS.length]);
    else if (el === ref) {
      const all = o.choices(), i = all.findIndex(c => c.scope === o.current());
      const next = all[(i + by + all.length) % all.length];
      if (next) o.pick(next.scope);
    } else return;
    draw();
  };

  for (const el of [kind, ref, think, sent, more, go, x]) {
    if (!el) continue;
    // a click never takes the keyboard away from where it is (the question keeps its cursor)
    el.addEventListener("mousedown", e => e.preventDefault());
    el.addEventListener("click", e => {
      e.preventDefault(); e.stopPropagation();
      if (el === kind) { const t = e.target as HTMLElement; if (t === quick || t === deepW) { o.setDeep(t === deepW); draw(); return; } }
      act(el);
    });
  }

  row.addEventListener("keydown", e => {
    if (menus.has(e) || e.isComposing) return;
    const a = activeDocument.activeElement, all = items(), at = all.findIndex(el => el === a);
    if (at < 0) return;
    const cur = all[at];
    const key = e.key;
    if (key === "ArrowLeft" || key === "ArrowRight") all[Math.max(0, Math.min(all.length - 1, at + (key === "ArrowLeft" ? -1 : 1)))]?.focus();
    else if (key === "ArrowUp" || key === "ArrowDown") turn(cur, key === "ArrowUp" ? -1 : 1);
    else if (key === "Enter" || key === " ") act(cur);
    else if (key === "Escape" || key === "Tab") o.toInput();
    else if (key === "Home" || key === "End") all[key === "Home" ? 0 : all.length - 1]?.focus();
    else return;
    e.preventDefault(); e.stopPropagation();
  });

  return {
    el: row,
    enter(last) { const all = items(); (last ? all[all.length - 1] : all[0])?.focus(); },
    redraw: draw,
    openRef: menus.ref,
    menuHas: menus.has,
  };
}

/** A menu line: the choice, and a light word on what it does after it. */
function menuTitle(label: string, hint: string): DocumentFragment | string {
  if (!hint) return label;
  const f = createFragment();
  f.append(createSpan({ text: label }), createSpan({ cls: "tl-menu-hint", text: hint }));
  return f;
}
