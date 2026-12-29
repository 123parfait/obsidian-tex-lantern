// The conversation inside an open discussion box: its rounds (earlier ones folded to one line each, the chosen one
// open with its answer and what you can do with it), what AI read in the pictures, the follow-ups that were not
// sent, the question at work and the one that waits. Drawn from the state of the discussion each time it changes.
// Keys, once the cursor is in here (↑ from the line to ask in): the light goes through the chosen answer item by
// item (editor/talk-pick.ts) and on into the rounds before and after it, then to the follow-ups that were not sent.
// Nothing here moves by itself or waits for an animation.
import { heldKeys } from "./key-table";
import { needCard } from "./talk-need";
import { otherHint } from "./talk-pick-keys";
import type { EditorView } from "@codemirror/view";
import { T } from "../i18n";
import { lineIcon } from "./line-icon";
import { answerBar, rewriteLine } from "./answer-bar";
import { allIgnored, ignoreTouched } from "./talk-draft";
import { platform } from "../platform";
import { aiHintText, aiShortText } from "../i18n/ai-errors";
import type { TalkView } from "../services/task-talks";
import { splitAsk } from "../context/ask-options";
import { drawOptions } from "./talk-options";
import { say } from "./talk-ask";
import { TalkBlockHost, tap } from "./talk-block";
import { talkAnchors, untouchedAnswer } from "./talk-anchors";
import { thingOver } from "./thing-over";
import { tabActions } from "./talk-tab-acts";
import { tapPick } from "./talk-pick-tap";
import { chosenItems, chosenPart, drawItems, keptCount, mousePicked, selectedIn, showHint } from "./talk-pick";
import { type ReviewCtx, reviewButton, reviewRows } from "./review-rows";

type Round = TalkView["rounds"][number];
import { oneLine } from "./talk-rounds-live";
/** The start of an answer on one line, without the signs of a table, a heading or a formula on its own lines. */
const peek = (answer: string) => oneLine(answer.replace(/^\s*\|?[\s:|-]+\|\s*$/gm, "").replace(/\$\$/g, " ").replace(/^\s*(#{1,6}|>|[-*+])\s+/gm, "").replace(/\s*\|\s*/g, " "), 80);
import { copy as copyText, heldDo, insert, onHeld, openAnswer, pickCtx, quote } from "./talk-rounds-acts";
import { markAnswer } from "./source-marks";
import { sourceRows } from "./source-rows";
import { forNote } from "../discuss/to-note";
import { onKey } from "./talk-rounds-keys";
import { drawFolding, pinButton, pinTag, roundsGo } from "./talk-fold";
import { type Ctx, drawLive, drawSeen } from "./talk-rounds-live";
import { roundNo } from "../discuss/round-count";

/**
 * Copy · Quote · Put into note, under the chosen answer. With words of it selected by the mouse they act on those
 * words; with items kept (Space), on what is kept. The words on the buttons say which.
 */
function actions(c: Ctx, row: HTMLElement, a: HTMLElement, i: number, r: Round, review?: ReviewCtx): () => void {
  const copy = (text: string) => copyText(forNote(text, r));
  if (c.dom.hasClass("in-tab")) return tabActions({ dom: c.dom, body: c.body, talk: c.talk, host: c.host, quote: t => quote(c, t), insert: t => insert(c, i, t), copy, ...(review ? { review } : {}) }, row, a, i, r);
  const parts: HTMLElement[] = [];
  const button = (cls: string, all: string, run: (sel: string, b: HTMLElement) => void) => {
    const b = row.createEl("button", { cls });
    b.createSpan({ cls: "tl-when-all", text: all });
    parts.push(b.createSpan({ cls: "tl-when-sel" }));
    tap(b, () => run(chosenPart(a, c.talk, r.answer), b));
  };
  button("tl-talk-copy", T("复制", "Copy"), (sel, b) => { copy(sel || r.answer); b.addClass("is-done"); window.setTimeout(() => b.removeClass("is-done"), 900); });
  button("tl-talk-quote", platform.touch ? T("引用", "Quote") : T("❝ 引用", "❝ Quote"), sel => quote(c, sel || r.answer));
  pinButton(c, row, i, !!r.pin);
  const looked = review ? reviewButton(row, review) : () => {};
  // Where it goes: in place of its request, in place of the answer taken before (unchanged), or below that answer
  const over = c.v.live?.state !== "ready" && !!untouchedAnswer(c.view.state, c.talk, c.v.rounds);
  const below = !over && c.v.live?.state !== "ready" && !!c.view.state.field(talkAnchors, false)?.some(x => x.talk === c.talk);
  const thing = over || below ? thingOver(c.view.state, c.talk, r.answer) : null;
  button("tl-talk-insert", thing ? thing.kind === "table" ? T("改这张表", "Change this table") : T("改这张图", "Change this drawing") : over ? T("替换这一段", "Replace that part") : below ? platform.touch ? T("插到下面", "Put below") : T("插到下面（那段你改过）", "Put below (you changed that part)") : platform.touch ? T("放进笔记", "Put into note") : T("插入正文", "Put into note"), sel => insert(c, i, sel));
  return () => {
    const sel = !!selectedIn(a), n = sel ? 0 : keptCount(c.talk, r.answer);
    row.toggleClass("has-sel", sel || n > 0);
    looked();
    const words = sel && platform.touch ? [T("复制", "Copy"), T("引用", "Quote"), T("放进选中的字", "Put words in note")]
      : sel ? [T("复制选中", "Copy selected"), T("❝ 引用追问", "❝ Ask about this"), T("插入选中", "Put selected in")]
      : platform.touch ? [T("复制", "Copy"), T("引用", "Quote"), T(`放进笔记（${n} ${a.querySelector(".is-whole.is-kept") ? "项" : "句"}）`, `Put into note (${n})`)]
      : [T(`复制已选的 ${n} 项`, `Copy the ${n} kept`), T("❝ 引用已选的", "❝ Quote what is kept"), T(`插入已选的 ${n} 项`, `Put the ${n} kept in`)];
    parts.forEach((p, k) => p.setText(words[k]));
  };
}

/** In a tab the last rounds read in full; earlier ones are one line each until you open them (drawing a hundred in full takes seconds). */
const TAB_FULL = 10;
/** Per tab: the first round that reads in full, and the earlier ones you opened (they stay open: nothing above what you read folds away). */
const tabOpen = new WeakMap<HTMLElement, { from: number; opened: Set<number> }>();
function openInTab(c: Ctx, atEnd: boolean): (i: number) => boolean {
  if (!c.dom.hasClass("in-tab")) return () => false;
  const rounds = c.v.rounds, from = Math.max(0, rounds.length - TAB_FULL), shown = rounds.findIndex(r => r.shown);
  const was = tabOpen.get(c.body) ?? { from, opened: new Set<number>() };
  // More rounds came: older ones fold only while you are at the end, never while you read further up
  if (atEnd || from < was.from) was.from = from;
  if (shown >= 0 && shown < was.from) was.opened.add(shown);
  tabOpen.set(c.body, was);
  return i => i >= was.from || was.opened.has(i);
}

function drawRound(c: Ctx, i: number, r: Round, full: boolean, into: HTMLElement, redraw: () => void) {
  const last = i === c.v.rounds.length - 1;
  // In a tab the rounds read in full, one after the other (the chosen one has the bunny and the main buttons)
  const inTab = c.dom.hasClass("in-tab"), open = r.shown || (r.asked && last) || full, tab = inTab && open;
  const row = into.createDiv({ cls: "tl-talk-round" + (open ? " is-open" : " is-folded") + (r.shown ? " is-picked" : "") + (r.asked ? " is-asked" : "") });
  row.dataset.i = String(i);
  if (tab) {
    row.createDiv({ cls: "tl-tab-q", text: r.request || T("（接着写）", "(go on writing)") });
    if (r.taken) row.createSpan({ cls: "tl-talk-tag", text: T("已在正文", "in the note") });
  }
  // The first answer of a request that still stands in the note: its question is that line, right above the box
  const first = i === 0 && r.own && !inTab;
  if (!tab && !(open && first)) {
    const q = row.createDiv({ cls: "tl-talk-q" });
    if (c.v.rounds.length > 1) q.createSpan({ cls: "tl-talk-n", text: String(roundNo(c.v.rounds, i)) });
    if (!first || c.v.rounds.length > 1) q.createSpan({ cls: "tl-talk-asks", text: (c.v.rounds.length > 1 ? "" : "↳ ") + (open ? r.request || T("（接着写）", "(go on writing)") : oneLine(r.request || T("（接着写）", "(go on writing)"), 40)) });
    if (!open) { const p = q.createSpan({ cls: "tl-talk-peek", text: peek(r.answer) }); if (r.asked) p.prepend(lineIcon("message-circle")); }
    const n = open ? 0 : keptCount(c.talk, r.answer);
    if (n) q.createSpan({ cls: "tl-talk-tag is-kept", text: T(`留了 ${n} 项`, `${n} kept`) });
    if (r.taken) q.createSpan({ cls: "tl-talk-tag", text: T("已在正文", "in the note") });
    if (r.pin && !open) pinTag(c, q, i);
  }
  if (!open) { if (!r.asked) tap(row, () => c.host.pick(c.talk, i)); return; }
  if (r.quote) row.createDiv({ cls: "tl-talk-quoted", text: "❝ " + oneLine(r.quote, 120) });
  const a = row.createDiv({ cls: "tl-talk-a" });
  // A question of AI's is plain words, never something to put into the note
  if (r.asked) { a.addClass("tl-talk-asked"); a.setText(last ? splitAsk(r.answer).q : r.answer); a.prepend(lineIcon("message-circle")); if (last) { needCard(c.host, c.talk, row, c.dom); drawOptions(c, row); } return; }
  const { items, drawn } = drawItems(a, r.answer, c.talk), marks = () => markAnswer(a, items, r, s => c.host.sources?.open(s), c.host.sources);
  marks();
  if (r.marks) void drawn.then(marks);
  // One line about the whole answer shares the row of the buttons (user 12-26); on a touch screen those have a row of their own
  row.toggleClass("says-one", sourceRows(row, r, c.host.sources, roundsGo(c, redraw)) && !platform.touch);
  // 「复核」: a second look on a click, and what it said (kept with the round)
  const review: ReviewCtx | undefined = c.host.review && r.id ? { talk: c.talk, id: r.id, answer: r.answer, host: c.host.review, ...(c.host.sources ? { sources: c.host.sources } : {}), chosen: () => chosenItems(a, c.talk, r.answer) } : undefined;
  const mark = actions(c, row.createDiv({ cls: "tl-talk-actions" }), a, i, r, review);
  mark();
  if (review) reviewRows(row, a, review);
  // where this round went into notes, one line each (found from what AI wrote in, never kept twice)
  for (const u of c.host.used?.(c.view.state, c.talk, i) ?? []) {
    const line = row.createDiv({ cls: "tl-talk-used", text: T("已插入 · ", "Put in · ") + u.where });
    tap(line.createSpan({ cls: "tl-talk-link", text: T("跳过去", "Go there") }), () => u.go(c.view));
  }
  // The buttons follow what is selected (mouse, or a long press on a phone) and what is kept (Space)
  for (const on of ["mouseup", "touchend", "pointerup"]) a.addEventListener(on, () => window.setTimeout(() => { mousePicked(a, c.talk, r.answer); mark(); if (!platform.touch) selBar(c, row, a, i); }, 0)); // (a phone shows its own menu over selected words: ours is the row under the answer)
  if (platform.touch) tapPick(c.dom, a, c.talk, r.answer);
  a.addEventListener("pointerdown", () => { a.addClass("is-dragging"); a.removeClass("has-mouse"); row.querySelector(".tl-talk-abar")?.remove(); });
  a.addEventListener("tl-pick", mark);
}

/** Words of an answer selected: the bar right above them (editor/answer-bar.ts). */
function selBar(c: Ctx, row: HTMLElement, a: HTMLElement, i: number) {
  const answer = c.v.rounds[i]?.answer ?? "", copy = (t: string) => copyText(forNote(t, c.v.rounds[i] ?? { answer }));
  answerBar(row, a, selectedIn(a), { insert: t => insert(c, i, t), quote: t => quote(c, t), copy: t => { copy(t); say(c.dom, T("已复制", "Copied")); },
    ask: (q, words) => { const went = c.host.followUp(c.view, c.talk, q, undefined, words); if (went !== "sent" && went !== "queued") say(c.dom, went === "off" ? T("这里已关闭 AI", "AI is off here") : T("现在问不了：等这一轮回答完", "Cannot ask right now: wait for this answer")); },
    rewrite: words => { quote(c, words); rewriteLine(c.dom); },
    ignore: on => { ignoreTouched(a, c.talk, answer, on); say(c.dom, on ? T("已忽略：插入正文时不带它，选中它可以恢复", "Ignored: left out when you put the answer in; select it to bring it back") : T("已恢复", "Back in")); } }, allIgnored(a, c.talk, answer));
}

/** How a follow-up that was not sent says why, in a word or two (the whole reason shows when you point at it). */
function drawHeld(c: Ctx) {
  for (const h of c.v.held) {
    const row = c.body.createDiv({ cls: "tl-talk-held" + (onHeld.get(c.talk) === h.id ? " is-cur" : "") });
    row.dataset.held = String(h.id);
    row.createSpan({ cls: "tl-talk-held-q", text: "↳ " + oneLine(h.text, 80) });
    const why = h.why === "stopped" ? T("已停止", "stopped") : h.why === "waited" ? T("没发出", "not sent") : aiShortText(h.why);
    const full = h.why === "stopped" || h.why === "waited" ? T("这一句没有发给 AI", "This one was not sent to AI") : aiHintText(h.why).replace(/^⚠\s*/, "");
    row.createSpan({ cls: "tl-talk-why", text: why, attr: { "aria-label": full } });
    tap(row.createSpan({ cls: "tl-talk-link", text: T("重试", "Try again") }), () => heldDo(c, h.id, "retry"));
    tap(row.createSpan({ cls: "tl-talk-link", text: T("编辑", "Edit") }), () => heldDo(c, h.id, "edit"));
    tap(row.createSpan({ cls: "tl-talk-x", text: "×", attr: { "aria-label": T("不问了", "Do not ask it") } }), () => heldDo(c, h.id, "drop"));
  }
}

const KEYS_ROUND = () => T("↑↓ 选一轮 · Esc 回输入行", "↑↓ choose a round · Esc back to the line");
const KEYS_HELD = () => T("Enter 再问一次 · Delete 不问了 · ? 全部按键", "Enter try again · Delete drop it · ? all keys");

function draw(dom: HTMLElement, body: HTMLElement, view: EditorView, talk: number, v: TalkView, host: TalkBlockHost, atEnd = false) {
  const c: Ctx = { dom, body, view, talk, v, host }, full = openInTab(c, atEnd);
  if (onHeld.has(talk) && !v.held.some(h => h.id === onHeld.get(talk))) onHeld.delete(talk);
  body.empty();
  const again = () => { const top = body.scrollTop; draw(dom, body, view, talk, host.view(talk), host); body.scrollTop = top; };
  drawFolding(c, (i, into) => drawRound(c, i, v.rounds[i], full(i), into, again), again);
  drawSeen(c);
  drawHeld(c);
  drawLive(c);
  body.onkeydown = e => onKey(c, e, now => draw(dom, body, view, talk, now, host));
  // The light shows, and the key line under the answers, while the cursor is in here (or in its find field)
  if (platform.touch) { const now = v.rounds.find(r => r.shown); dom.toggleClass("is-picking", !!now && keptCount(talk, now.answer) > 0); }
  else body.onfocus = () => dom.addClass("is-picking");
  if (!dom.dataset.wired && !platform.touch) {
    dom.dataset.wired = "1";
    dom.addEventListener("focusout", e => { const to = e.relatedTarget as Element | null; if (!to?.closest?.(".tl-talk-body, .tl-talk-roundkeys")) dom.removeClass("is-picking"); });
  }
  const keys = dom.querySelector<HTMLElement>(".tl-talk-roundkeys"), shown = v.rounds.find(r => r.shown);
  if (!keys || platform.touch) return;
  if (onHeld.has(talk)) otherHint(keys, KEYS_HELD(), heldKeys());
  else if (shown && !shown.asked) { const a = openAnswer(body); if (a) showHint(pickCtx(c, a, v.rounds.indexOf(shown))); }
  else otherHint(keys, KEYS_ROUND());
  // What was looked at (Tab) belongs to the answer as it was drawn before
  dom.querySelector(".tl-talk-basket")?.remove();
}

/**
 * Draws the conversation again in place. Where you were reading stays put: a new answer never pulls the view down
 * unless you were at the end; a question you just asked is scrolled into view.
 */
export function drawRounds(dom: HTMLElement, body: HTMLElement, view: EditorView, talk: number, v: TalkView, host: TalkBlockHost) {
  const first = !body.childElementCount, top = body.scrollTop, atEnd = body.scrollHeight - top - body.clientHeight < 16;
  const was = body.dataset.was ?? "", now = `${v.rounds.length}|${v.live?.asking ?? ""}|${v.live?.state ?? ""}`;
  const asked = !!v.live && v.live.state !== "ready" && now !== was, more = v.rounds.length > Number(was.split("|")[0] || 0);
  body.dataset.was = now;
  draw(dom, body, view, talk, v, host, atEnd);
  const place = () => {
    if (!body.isConnected) return;
    const chosen = body.querySelector<HTMLElement>(".tl-talk-round.is-open:last-of-type") ?? body.querySelector<HTMLElement>(".tl-talk-round.is-picked");
    if (asked || (atEnd && !first && !more)) body.scrollTop = body.scrollHeight;
    else if ((first || (more && atEnd)) && chosen) body.scrollTop = Math.max(0, chosen.offsetTop - 4);
    else body.scrollTop = top;
  };
  place();
  if (first || asked || more) window.requestAnimationFrame(place); // once more when the answers are laid out
}
