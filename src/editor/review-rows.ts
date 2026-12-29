// 「复核」 under an answer (0.5.5, user 12-28): the button, and what the second look said. It only runs when you press
// it; what it needs is said on hover before that (what it reads, about how many tokens, which model). The result is
// shown fact by fact: the statement, the passage of the material as it stands there (a press goes to it), AI's reason,
// and for a statement the material says otherwise three ways on: 查看原文, 使用修改建议, 保留回答. Nothing here changes
// the answer or the note: a suggestion you take goes in only when you put the answer into the note.
import { displayTooltip, setTooltip } from "obsidian";
import { tokensWord } from "../context/attached";
import { quoteToRead } from "../context/plain-note";
import { type Review, type ReviewItem, countsOf } from "../core/review";
import type { Source, SourcesHost } from "../core/source";
import { platform } from "../platform";
import { T } from "../i18n";
import { isDoc, shortOf } from "../papers/link";
import type { ReviewNow, ReviewPlan } from "../services/review";
import { statedOf } from "../tasks/review-items";
import { menuTool } from "./ask-ctl";
import { pressMenu } from "./press";
import { watchNow } from "./source-rows";
import { pressable } from "./source-marks";

export interface ReviewHost {
  of(talk: number, round: string): ReviewNow;
  plan(talk: number, round: string, only?: ReadonlySet<number>): Promise<ReviewPlan | null>;
  start(talk: number, round: string, only?: ReadonlySet<number>): unknown;
  stop(talk: number, round: string): void;
  settle(talk: number, round: string, from: number, did?: "fix" | "keep"): unknown;
  models(): Promise<readonly { id: string; label: { zh: string; en: string } }[]>;
  model(): string;
  setModel(id: string): void;
  watch(f: () => boolean): void;
}

export interface ReviewCtx {
  talk: number;
  /** The round's id (the path of a card). */
  id: string;
  answer: string;
  host: ReviewHost;
  sources?: SourcesHost;
  /** The items of the answer you selected or kept ([] = none: the whole answer). */
  chosen(): number[];
  /** This is a card of 整理资料: its lines are looked at, and a suggestion you take is written on the card. */
  card?: true;
}

const only = (x: ReviewCtx) => { const c = x.chosen(); return c.length ? new Set(c) : undefined; };
const readWords = (r: { name: string; pages?: string; count?: number }) => (r.pages ? T(`${r.name} 第 ${r.pages} 页${r.count ? `（共 ${r.count} 页）` : ""}`, `${r.name}, p. ${r.pages}${r.count ? ` of ${r.count}` : ""}`) : `《${r.name}》`);

/** What a look would take, in words (for the hover and the menu). */
function planWords(p: ReviewPlan | null): string[] {
  if (!p) return [];
  if (!p.read.length) return [T("这一轮没有带上能读的笔记或论文，没有可对照的材料", "No readable note or paper went along with this answer: nothing to compare with")];
  return [T(`会读：${p.read.map(readWords).join("、")}`, `Reads: ${p.read.map(readWords).join(", ")}`), ...(p.skipped.length ? [T(`读不到或放不下：${p.skipped.join("、")}`, `Not readable, or too much: ${p.skipped.join(", ")}`)] : []),
    T(`核对 ${p.statements} 条陈述${p.more ? `（还有 ${p.more} 条放不下）` : ""}，估计 ${tokensWord(p.tokens)} tokens，用 ${p.model}`, `${p.statements} statement${p.statements > 1 ? "s" : ""}${p.more ? ` (${p.more} more do not fit)` : ""}, an estimated ${tokensWord(p.tokens)} tokens, asked of ${p.model}`)];
}

/**
 * 「复核 ▾」 in the row of buttons. The words on it follow what is selected and whether a look was kept; called again
 * (what it returns) when that changed.
 */
export function reviewButton(row: HTMLElement, x: ReviewCtx): () => void {
  // On a touch screen nothing can be hovered and the row is short: one button, and its menu says first what a look costs
  const touch = platform.touch, wrap = row.createSpan({ cls: "tl-rev-btn" }), b = wrap.createEl("button", { cls: "tl-talk-review" }), label = b.createSpan();
  const arrow = touch ? null : wrap.createEl("button", { cls: "tl-rev-more", text: "▾", attr: { "aria-label": T("复核用哪个模型", "Which model looks") } });
  const menus = menuTool(), base = () => x.card ? T("让 AI 对照论文全文，逐条复核这张卡片上 AI 写的内容：核心结论、关键数据、文章概要、研究问题、研究方法、局限性。只在你点的时候进行，不会自己改卡片；「我的笔记」是你写的，不在其中。",
    "AI reads the whole paper once more and looks at each line AI wrote on this card: result, key data, overview, question, method, limitations. Only when you press this; the card is not changed by itself, and “My notes” is yours and not judged.") : T("让 AI 对照这一轮用到的笔记和论文全文，逐句复核这一轮的回答。只在你点的时候进行，不改回答和笔记；「我的笔记」这类你自己写的内容不在其中。",
    "AI reads the notes and papers this answer was written from once more and looks at each statement of it. Only when you press this; neither the answer nor the note is changed, and what you wrote yourself is not judged.");
  const busy = () => !!x.host.of(x.talk, x.id).run, start = () => { if (!busy()) void x.host.start(x.talk, x.id, only(x)); };
  const words = () => {
    const now = x.host.of(x.talk, x.id), some = x.chosen().length > 0;
    label.setText(now.run ? T("复核中…", "Looking…") : some ? T("复核选中", "Review selected") : now.review ? T("重新复核", "Review again") : T("复核", "Review"));
    b.toggleClass("is-busy", !!now.run);
  };
  // Said at once what it is; what it would read and take is worked out only while the mouse rests on it, and shown then
  const tip = () => {
    let over = true;
    for (const gone of ["mouseleave", "pointerdown"]) b.addEventListener(gone, () => { over = false; }, { once: true });
    void x.host.plan(x.talk, x.id, only(x)).then(p => {
      if (!b.isConnected) return;
      const text = [base(), ...planWords(p)].join("\n");
      setTooltip(b, text, { placement: "top" });
      if (over) displayTooltip(b, text, { placement: "top" });
    });
  };
  const menu = (at: HTMLElement, go: boolean) => void Promise.all([x.host.models(), x.host.plan(x.talk, x.id, only(x))]).then(([list, p]) => {
    if (!at.isConnected) return;
    menus.at(at, m => {
      if (go) { m.addItem(i => i.setTitle(T("开始复核", "Start the review")).onClick(start)); for (const w of planWords(p)) m.addItem(i => i.setTitle(w).setDisabled(true)); m.addSeparator(); }
      m.addItem(i => i.setTitle(T("复核用的模型（讨论用的模型不变）", "The model that looks (the discussion keeps its own)")).setDisabled(true));
      for (const c of list) m.addItem(i => i.setTitle(T(c.label.zh, c.label.en)).setChecked(c.id === x.host.model()).onClick(() => x.host.setModel(c.id)));
      m.addSeparator();
      if (!go) for (const w of planWords(p)) m.addItem(i => i.setTitle(w).setDisabled(true));
      m.addItem(i => i.setTitle(T("小考用 sonnet 试过，别的模型这样复核的效果还没测过", "Tried with sonnet in our trial; other models are untested")).setDisabled(true));
    });
  });
  pressable(b, () => { if (touch && !busy()) menu(b, true); else start(); });
  if (arrow) { arrow.setAttribute("role", "button"); pressMenu(arrow, () => menu(arrow, false)); setTooltip(b, base(), { placement: "top" }); b.addEventListener("mouseenter", tip); }
  words();
  x.host.watch(() => { if (b.isConnected) words(); return b.isConnected; });
  return words;
}

const TAG: Record<ReviewItem["is"], () => string> = { yes: () => T("有依据", "Shown there"), no: () => T("请看一眼原文", "Worth a look"), two: () => T("原文两处写得不同", "Said in two ways there"), there: () => T("全文里有", "It is there"), open: () => T("依据不足", "Not settled"), guess: () => T("AI 的推断", "AI's inference") };
/** 「Smith 2022，第 3 页」 or 「《手冲记录》› 三月」. */
const whereOf = (s: Source) => (isDoc(s.path) ? shortOf(s.name) + (s.heading ? T("，", ", ") + s.heading : "") : `《${s.name}》` + (s.heading ? ` › ${s.heading}` : ""));
const short = (s: string, n = 90) => { const t = quoteToRead(s); return t.length > n ? t.slice(0, n) + "…" : t; };

/** What the second look said, put under the answer `a`; drawn again by itself whenever that changes. */
export function reviewRows(under: HTMLElement, a: HTMLElement, x: ReviewCtx) {
  const box = under.createDiv({ cls: "tl-rev" });
  let watched: Review | undefined;
  const draw = () => {
    const now = x.host.of(x.talk, x.id), r = now.review;
    box.empty();
    if (now.run) { const run = box.createDiv({ cls: "tl-rev-run" }); run.createSpan({ text: now.run + " " }); pressable(run.createSpan({ cls: "tl-talk-link", text: T("取消", "Cancel") }), () => x.host.stop(x.talk, x.id)); }
    if (now.error && !now.run) box.createDiv({ cls: "tl-rev-line is-warn", text: T("复核没有完成：", "The look did not finish: ") + now.error });
    if (r) result(box, a, x, r);
    underline(a, x.answer, r, x.sources);
    box.toggleClass("is-empty", !box.childElementCount);
    // (the passages are looked up as they stand now; a changed one says so)
    const list = r?.items.flatMap(i => [i.src, i.other].filter((s): s is Source => !!s)) ?? [];
    if (r && r !== watched && x.sources && list.length) { watched = r; watchNow(box, x.sources, list, () => { if (box.isConnected && x.host.of(x.talk, x.id).review === r) draw(); }); }
  };
  draw();
  x.host.watch(() => { if (box.isConnected) draw(); return box.isConnected; });
}

/** The passage is not there any more as it was shown: what was said with it does not count now. */
const isOld = (i: ReviewItem, h?: SourcesHost) => [i.src, i.other].some(s => { const is = s && h?.now(s)?.is; return is === "changed" || is === "gone"; });

function result(box: HTMLElement, a: HTMLElement, x: ReviewCtx, r: Review) {
  const old = r.items.filter(i => isOld(i, x.sources)), live = r.items.filter(i => !old.includes(i)), n = countsOf(live);
  const head = box.createDiv({ cls: "tl-rev-head" }), list = box.createDiv({ cls: "tl-rev-list" });
  head.createSpan({ cls: "tl-rev-title", text: T("AI 复核", "AI review") });
  if (n.yes) head.createSpan({ cls: "tl-rev-n is-yes", text: T(`✓ ${n.yes} 条有依据`, `✓ ${n.yes} shown there`) });
  if (n.no) head.createSpan({ cls: "tl-rev-n is-no", text: T(`${n.no} 条请看一眼原文`, `${n.no} worth a look`) });
  if (n.two) head.createSpan({ cls: "tl-rev-n", text: T(`${n.two} 条原文两处写得不同`, `${n.two} said in two ways`) });
  if (n.there) head.createSpan({ cls: "tl-rev-n", text: T(`${n.there} 条全文里有`, `${n.there} found in the full text`) });
  if (n.open) head.createSpan({ cls: "tl-rev-n is-open", text: T(`${n.open} 条依据不足`, `${n.open} not settled`) });
  if (n.guess) head.createSpan({ cls: "tl-rev-n is-guess", text: T(`${n.guess} 条 AI 的推断`, `${n.guess} inferred by AI`) });
  if (old.length) head.createSpan({ cls: "tl-rev-n is-no", text: T(`${old.length} 条的原文改过了`, `${old.length} whose passage was changed`) });
  if (r.model) head.createSpan({ cls: "tl-rev-by", text: r.model });
  for (const i of [...live.filter(v => v.is === "no"), ...old, ...live.filter(v => v.is === "two"), ...live.filter(v => v.is === "there"), ...live.filter(v => v.is === "open"), ...live.filter(v => v.is === "guess")]) item(list, a, x, i, old.includes(i));
  const yes = live.filter(v => v.is === "yes");
  if (yes.length) {
    const more = box.createDiv({ cls: "tl-rev-line tl-rev-fold", text: T(`看有依据的 ${yes.length} 条`, `Show the ${yes.length} that are shown there`) });
    pressable(more, () => { more.remove(); for (const i of yes) item(list, a, x, i, false); });
  }
  box.createDiv({ cls: "tl-rev-line is-quiet", text: T(`查过：${r.read.map(readWords).join("、")}`, `Read: ${r.read.map(readWords).join(", ")}`) + (r.skipped?.length ? T(`。没查：${r.skipped.join("、")}`, `. Not read: ${r.skipped.join(", ")}`) : "")
    + (r.more ? T(`。还有 ${r.more} 条陈述没查`, `. ${r.more} more statements were not looked at`) : "") });
}

/** The sentence of the answer this is about lights up for a moment. */
function flash(a: HTMLElement, answer: string, i: ReviewItem) {
  const k = statedOf(answer).list.find(s => s.from === i.from)?.item, el = k === undefined ? null : a.querySelector<HTMLElement>(`.tl-talk-s[data-k="${k}"]`);
  if (!el) return;
  el.scrollIntoView({ block: "nearest" });
  el.addClass("is-rev-lit");
  window.setTimeout(() => el.removeClass("is-rev-lit"), 1400);
}

function item(list: HTMLElement, a: HTMLElement, x: ReviewCtx, i: ReviewItem, old: boolean) {
  const el = list.createDiv({ cls: `tl-rev-item is-${old ? "old" : i.is}` + (i.did ? " is-done" : "") }), said = x.answer.slice(i.from, i.to), back = () => x.host.settle(x.talk, x.id, i.from);
  const what = el.createDiv({ cls: "tl-rev-what" });
  what.createSpan({ cls: "tl-rev-tag", text: old ? T("原文改过了", "The passage was changed") : (i.is === "yes" ? "✓ " : "") + TAG[i.is]() + (!old && i.is === "there" && i.src?.page ? T(`，在第 ${i.src.page} 页`, `, on page ${i.src.page}`) : "") });
  pressable(what.createSpan({ cls: "tl-rev-said", text: short(said) }), () => flash(a, x.answer, i));
  if (i.did === "keep") { what.createSpan({ cls: "tl-rev-did", text: x.card ? T("已保留原样", "Kept as it is") : T("已保留回答", "Answer kept") }); pressable(what.createSpan({ cls: "tl-talk-link", text: T("撤回", "Undo") }), back); return; }
  const s = i.src;
  for (const s of [i.src, i.other]) if (s) {
    const src = el.createDiv({ cls: "tl-rev-src" });
    src.createSpan({ cls: "tl-rev-where", text: whereOf(s) });
    src.createSpan({ cls: "tl-rev-q", text: old ? T(`当时写的是「${quoteToRead(s.quote)}」，要重新复核`, `It said “${quoteToRead(s.quote)}” then: look again`) : quoteToRead(s.quote) });
    pressable(src, () => x.sources?.open(s));
  }
  if (i.is === "guess" && !old) el.createDiv({ cls: "tl-rev-why", text: s ? T("原文没有直接这样说，是 AI 从上面这一处推出来的", "Not said in the material: AI infers it from the place above") : T("原文没有直接这样说，是 AI 自己推的", "Not said in the material: AI infers it") });
  if (i.absent?.length) el.createDiv({ cls: "tl-rev-why", text: T(`这是一句推断，其中的 ${i.absent.join("、")} 在材料里没有找到`, `This is an inference, and ${i.absent.join(", ")} in it stands nowhere in the material`) });
  if (i.unplaced) el.createDiv({ cls: "tl-rev-why", text: T("AI 指的那一处在材料里没找到，所以不给它打勾", "The place AI named was not found in the material, so it gets no ✓") });
  if (i.why) el.createDiv({ cls: "tl-rev-why", text: (i.is === "no" ? T("AI 觉得：", "AI thinks: ") : T("AI 的说明：", "AI's reason: ")) + i.why });
  // (what you did stays to be taken back, whatever became of the passage since)
  if (i.did === "fix") { const used = el.createDiv({ cls: "tl-rev-fix", text: x.card ? T("已按修改建议改到卡片上 ", "Written on the card as suggested ") : T("放进笔记时用：", "Goes into the note as: ") + i.fix + " " }); pressable(used.createSpan({ cls: "tl-talk-link", text: T("撤回", "Undo") }), back); return; }
  if (old || i.is === "yes") return;
  if (i.fix) el.createDiv({ cls: "tl-rev-fix", text: T("修改建议：", "Suggestion: ") + i.fix });
  if (!s && !i.fix && i.is !== "no") return;
  const acts = el.createDiv({ cls: "tl-rev-acts" }), btn = (text: string, run: () => void) => pressable(acts.createEl("button", { text }), run);
  if (s) btn(T("查看原文", "Open the passage"), () => x.sources?.open(s));
  if (i.fix) btn(T("使用修改建议", "Use the suggestion"), () => x.host.settle(x.talk, x.id, i.from, "fix"));
  if (i.is === "no") btn(x.card ? T("保留原样", "Keep it as it is") : T("保留回答", "Keep the answer"), () => x.host.settle(x.talk, x.id, i.from, "keep"));
}

/** The statements the material says otherwise, or does not settle, are underlined in the answer itself. */
function underline(a: HTMLElement, answer: string, r: Review | undefined, h?: SourcesHost) {
  a.querySelectorAll(".tl-rev-no, .tl-rev-open").forEach(el => el.removeClass("tl-rev-no", "tl-rev-open"));
  if (!r) return;
  const stated = statedOf(answer).list;
  for (const i of r.items) {
    const k = stated.find(s => s.from === i.from)?.item, el = k === undefined || (i.is !== "no" && i.is !== "open") || i.did || isOld(i, h) ? null : a.querySelector<HTMLElement>(`.tl-talk-s[data-k="${k}"]`);
    el?.addClass(i.is === "no" ? "tl-rev-no" : "tl-rev-open");
  }
}
