// The conversation inside an open discussion box: its rounds (earlier ones folded to one line each, the chosen one
// open with its answer and what you can do with it), what AI read in the pictures, the follow-ups that were not
// sent, the question at work and the one that waits. Drawn from the state of the discussion each time it changes.
// Keys, once the cursor is in here (↑ from the line to ask in): the light goes through the chosen answer item by
// item (editor/talk-pick.ts) and on into the rounds before and after it, then to the follow-ups that were not sent.
// Nothing here moves by itself or waits for an animation.
import type { EditorView } from "@codemirror/view";
import { T } from "../i18n";
import { platform } from "../platform";
import { aiHintText, aiShortText } from "../services/ai-errors";
import { QUOTES_MAX, clipQuote } from "../services/task-follow";
import type { TalkView } from "../services/task-talks";
import { pickItems } from "../tasks/pick";
import { typedKey } from "./ime";
import { askState, say } from "./talk-ask";
import { TalkBlockHost, tap } from "./talk-block";
import { petRun } from "./talk-pet";
import { talkAnchors, untouchedAnswer } from "./talk-anchors";
import { drawStream, streamDone } from "./talk-stream";
import { PickCtx, chosenPart, clearKept, drawItems, keptCount, mousePicked, pickHint, pickKey, pickingOf, selectedIn, setPicking } from "./talk-pick";

type Round = TalkView["rounds"][number];
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + "…" : s);
const oneLine = (s: string, n: number) => clip(s.replace(/\s+/g, " ").trim(), n);
/** The start of an answer on one line, without the signs of a table, a heading or a formula on its own lines. */
const peek = (answer: string) => oneLine(answer.replace(/^\s*\|?[\s:|-]+\|\s*$/gm, "").replace(/\$\$/g, " ").replace(/^\s*(#{1,6}|>|[-*+])\s+/gm, "").replace(/\s*\|\s*/g, " "), 80);
/** Which follow-up that was not sent the keys are on, per discussion (none = they are on the chosen round). */
const onHeld = new Map<number, number>();

interface Ctx { dom: HTMLElement; body: HTMLElement; view: EditorView; talk: number; v: TalkView; host: TalkBlockHost }

/** Quote: the part goes above the line to ask in, and the cursor into that line. */
function quote(c: Ctx, text: string) {
  if (!text.trim()) return;
  const list = c.host.quotes.get(c.talk) ?? [], q = clipQuote(text);
  if (list.includes(q)) { /* already there */ } else if (list.length >= QUOTES_MAX) { say(c.dom, T(`最多引用 ${QUOTES_MAX} 段：先点 × 去掉一段`, `At most ${QUOTES_MAX} parts: remove one with × first`)); return; }
  else c.host.quotes.set(c.talk, [...list, q]);
  askState(c.dom, c.talk, c.v, c.host);
  c.dom.querySelector<HTMLElement>(".tl-talk-input")?.focus();
}
const copy = (text: string) => void navigator.clipboard?.writeText(text);

/** Put into note: round `i`, or only `text` out of it. Said in a few words when it cannot go in right now. */
function insert(c: Ctx, i: number, text?: string) {
  const answer = c.v.rounds[i]?.answer ?? "";
  if (petRun(c.view, c.dom, () => c.host.insert(c.view, c.talk, i, text || undefined))) { clearKept(c.talk, answer); return; }
  const busy = c.v.live?.state === "running" || c.v.live?.state === "queued";
  say(c.dom, busy ? T("这一轮还在回答：等它好了，或先停止，再插入", "This discussion is still being answered: wait for it, or stop it, then put in") : "");
}

/**
 * Copy · Quote · Put into note, under the chosen answer. With words of it selected by the mouse they act on those
 * words; with items kept (Space), on what is kept. The words on the buttons say which.
 */
function actions(c: Ctx, row: HTMLElement, a: HTMLElement, i: number, r: Round): () => void {
  const parts: HTMLElement[] = [];
  const button = (cls: string, all: string, run: (sel: string, b: HTMLElement) => void) => {
    const b = row.createEl("button", { cls });
    b.createSpan({ cls: "tl-when-all", text: all });
    parts.push(b.createSpan({ cls: "tl-when-sel" }));
    tap(b, () => run(chosenPart(a, c.talk, r.answer), b));
  };
  button("tl-talk-copy", T("复制", "Copy"), (sel, b) => { copy(sel || r.answer); b.addClass("is-done"); window.setTimeout(() => b.removeClass("is-done"), 900); });
  button("tl-talk-quote", T("❝ 引用", "❝ Quote"), sel => quote(c, sel || r.answer));
  // Where it goes: in place of its request, in place of the answer taken before (unchanged), or below that answer
  const over = c.v.live?.state !== "ready" && !!untouchedAnswer(c.view.state, c.talk, c.v.rounds);
  const below = !over && c.v.live?.state !== "ready" && !!c.view.state.field(talkAnchors, false)?.some(x => x.talk === c.talk);
  button("tl-talk-insert", over ? T("替换这一段", "Replace that part") : below ? T("插到下面（那段你改过）", "Put below (you changed that part)") : T("插入正文", "Put into note"), sel => insert(c, i, sel));
  return () => {
    const sel = !!selectedIn(a), n = sel ? 0 : keptCount(c.talk, r.answer);
    row.toggleClass("has-sel", sel || n > 0);
    const words = sel ? [T("复制选中", "Copy selected"), T("❝ 引用追问", "❝ Ask about this"), T("插入选中", "Put selected in")]
      : [T(`复制留下的 ${n} 项`, `Copy the ${n} kept`), T("❝ 引用留下的", "❝ Quote what is kept"), T(`插入留下的 ${n} 项`, `Put the ${n} kept in`)];
    parts.forEach((p, k) => p.setText(words[k]));
  };
}

function drawRound(c: Ctx, i: number, r: Round, last: boolean) {
  const open = r.shown || (r.asked && last);
  const row = c.body.createDiv({ cls: "tl-talk-round" + (open ? " is-open" : " is-folded") + (r.shown ? " is-picked" : "") + (r.asked ? " is-asked" : "") });
  row.dataset.i = String(i);
  // The first answer of a request that still stands in the note: its question is that line, right above the box
  const first = i === 0 && r.own;
  if (!(open && first)) {
    const q = row.createDiv({ cls: "tl-talk-q" });
    if (!first) q.createSpan({ cls: "tl-talk-asks", text: "↳ " + (open ? r.request || T("（接着写）", "(go on writing)") : oneLine(r.request || T("（接着写）", "(go on writing)"), 40)) });
    if (!open) q.createSpan({ cls: "tl-talk-peek", text: (r.asked ? "💬 " : "") + peek(r.answer) });
    const n = open ? 0 : keptCount(c.talk, r.answer);
    if (n) q.createSpan({ cls: "tl-talk-tag is-kept", text: T(`留了 ${n} 项`, `${n} kept`) });
    if (r.taken) q.createSpan({ cls: "tl-talk-tag", text: T("已在正文", "in the note") });
  }
  if (!open) { if (!r.asked) tap(row, () => c.host.pick(c.talk, i)); return; }
  if (r.quote) row.createDiv({ cls: "tl-talk-quoted", text: "❝ " + oneLine(r.quote, 120) });
  const a = row.createDiv({ cls: "tl-talk-a" });
  // A question of AI's is plain words, never something to put into the note
  if (r.asked) { a.addClass("tl-talk-asked"); a.setText("💬 " + r.answer); return; }
  drawItems(a, r.answer, c.talk);
  const mark = actions(c, row.createDiv({ cls: "tl-talk-actions" }), a, i, r);
  mark();
  // The buttons follow what is selected (mouse, or a long press on a phone) and what is kept (Space)
  for (const on of ["mouseup", "touchend", "pointerup"]) a.addEventListener(on, () => window.setTimeout(() => { mousePicked(a, c.talk, r.answer); mark(); quotePop(c, row, a); }, 0));
  a.addEventListener("pointerdown", () => { a.addClass("is-dragging"); a.removeClass("has-mouse"); row.querySelector(".tl-talk-qpop")?.remove(); });
  a.addEventListener("tl-pick", mark);
}

/** Words selected with the mouse: a small "❝ 引用" right by them puts them on a card for the next question. */
function quotePop(c: Ctx, row: HTMLElement, a: HTMLElement) {
  row.querySelector(".tl-talk-qpop")?.remove();
  const text = selectedIn(a), sel = a.ownerDocument.getSelection();
  if (!text || !sel?.rangeCount) return;
  const r = sel.getRangeAt(0).getBoundingClientRect(), box = row.getBoundingClientRect();
  const pop = row.createSpan({ cls: "tl-talk-qpop", text: T("❝ 引用", "❝ Quote") });
  pop.setCssProps({ "--tl-qpop-x": `${Math.round(r.right - box.left)}px`, "--tl-qpop-y": `${Math.round(r.bottom - box.top + 2)}px` });
  tap(pop, () => { pop.remove(); quote(c, text); });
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

function heldDo(c: Ctx, id: number, what: "retry" | "edit" | "drop") {
  const { host, talk, dom } = c;
  if (what === "drop") { host.drop(talk, id); onHeld.delete(talk); return; }
  if (what === "edit") {
    // Only into an empty line: what you are typing is never overwritten
    if (!host.edit(talk, id)) { say(dom, T("输入行里还有字：先发出或清空，再编辑这一句", "Your line is not empty: send or clear it first, then edit this one")); return; }
    onHeld.delete(talk);
    askState(dom, talk, host.view(talk), host);
    dom.querySelector<HTMLElement>(".tl-talk-input")?.focus();
    return;
  }
  const went = host.retry(c.view, talk, id);
  if (went === "sent" || went === "queued") onHeld.delete(talk);
  say(dom, went === "full" ? T("已有一条追问在排队", "One follow-up is waiting already") : went === "off" ? T("这里已关闭 AI", "AI is off here") : "");
}

/** The question at work (shown the moment you ask it), its answer so far, and the follow-up that waits for it. */
function drawLive(c: Ctx) {
  const { v, body, host, talk } = c, l = v.live;
  const follows = !!l && (l.loose || l.round > 0), busy = !!l && (l.state === "running" || l.state === "queued");
  if (!busy) streamDone(talk); // the answer is whole: drawn as an answer now
  if (l && follows && busy) {
    const row = body.createDiv({ cls: "tl-talk-round is-now" });
    row.createDiv({ cls: "tl-talk-q", text: "↳ " + l.asking });
    if (l.quote) row.createDiv({ cls: "tl-talk-quoted", text: "❝ " + oneLine(l.quote, 120) });
    if (l.partial) drawStream(row, talk, `${l.id}|${l.round}`, l.partial);
    else row.createDiv({ cls: "tl-talk-wait", text: l.state === "queued" ? T("● 排队中…", "● waiting…") : T("● 等回答…", "● waiting for the answer…") });
  } else if (l && busy && l.partial) drawStream(body, talk, `${l.id}|${l.round}`, l.partial);
  // The first request failed: said in a word, tried again from here or with Tab on its line
  if (l && !follows && l.state === "failed") {
    const row = body.createDiv({ cls: "tl-talk-held" });
    row.createSpan({ cls: "tl-talk-why", text: aiShortText(l.error), attr: { "aria-label": aiHintText(l.error).replace(/^⚠\s*/, "") } });
    tap(row.createSpan({ cls: "tl-talk-link", text: T("重试", "Try again") }), () => host.again(talk));
  }
  if (v.queued !== undefined) {
    const row = body.createDiv({ cls: "tl-talk-queued" });
    row.createSpan({ cls: "tl-talk-queued-q", text: "↳ " + oneLine(v.queued, 80) });
    row.createSpan({ cls: "tl-talk-why", text: T("排队中", "waiting") });
    tap(row.createSpan({ cls: "tl-talk-x", text: "×", attr: { "aria-label": T("不问了", "Do not ask it") } }), () => host.unqueue(talk));
  }
}

/** What AI read in the pictures: folded, to check its readings; never put into the note. */
function drawSeen(c: Ctx) {
  if (!c.v.seen) return;
  const box = c.body.createEl("details", { cls: "tl-talk-seen" });
  const sum = box.createEl("summary", { text: T("图里读到的", "Read in the pictures") });
  tap(sum.createSpan({ cls: "tl-talk-link", text: T("复制", "Copy") }), () => copy(c.v.seen));
  // AI writes "Read:" / "Inferred:" (context/images.ts): said in your language here
  box.createDiv({ cls: "tl-talk-seen-text", text: c.v.seen.replace(/^\s*Read\s*[:：]/gim, T("读到的：", "Read:")).replace(/^\s*Inferred\s*[:：]/gim, T("推断的：", "Inferred:")) });
}

const VIM_KEYS: Record<string, string> = { h: "ArrowLeft", j: "ArrowDown", k: "ArrowUp", l: "ArrowRight" };
const KEYS_ROUND = () => T("↑↓ 选一轮 · Esc 回输入行", "↑↓ choose a round · Esc back to the line");
const KEYS_HELD = () => T("Enter 重试 · E 编辑 · Delete 不问了 · Esc 回输入行", "Enter try again · E edit · Delete drop it · Esc back to the line");

/** The answer of the chosen round as it is drawn (null = none is open, or AI asked back there). */
const openAnswer = (body: HTMLElement) => body.querySelector<HTMLElement>(".tl-talk-round.is-picked .tl-talk-a:not(.tl-talk-asked)");

/** The keys of the conversation (the cursor is in it, not in a text field). */
function onKey(c: Ctx, e: KeyboardEvent) {
  if (e.isComposing) return; // an input method is still choosing: its keys are not ours
  const { host, talk, view, dom } = c, v = host.view(talk);
  const answers = v.rounds.map((r, i) => (r.asked ? -1 : i)).filter(i => i >= 0), held = v.held.map(h => h.id);
  const cur = onHeld.get(talk), hi = cur === undefined ? -1 : held.indexOf(cur), picked = v.rounds.findIndex(r => r.shown);
  const typed = typedKey(e), plain = !e.ctrlKey && !e.metaKey && !e.altKey;
  // h j k l move like the arrow keys (for hands used to Vim)
  const key = (plain && VIM_KEYS[typed]) || typed;
  const toLine = () => dom.querySelector<HTMLElement>(".tl-talk-input")?.focus();
  const eat = () => { e.preventDefault(); e.stopPropagation(); };
  // In an answer: the light goes item by item; past its first or last item the round before or after is next
  const a = hi < 0 && picked >= 0 ? openAnswer(c.body) : null;
  let leave: "up" | "down" | "" = "";
  if (a) {
    const answer = v.rounds[picked].answer;
    const pc: PickCtx = { dom, body: c.body, a, talk, answer, insert: text => insert(c, picked, text), quote: text => quote(c, text), copy, say: text => say(dom, text) };
    const did = pickKey(pc, e, key, plain);
    if (did === "done") return eat();
    if (did === "up" || did === "down") leave = did;
  }
  let done = true;
  if (leave || ((key === "ArrowUp" || key === "ArrowDown") && plain && !e.shiftKey)) {
    const up = leave ? leave === "up" : key === "ArrowUp";
    if (hi >= 0) {
      // Among the ones not sent; above the first of them are the answers again
      const to = hi + (up ? -1 : 1);
      if (to >= 0 && to < held.length) onHeld.set(talk, held[to]); else if (up) onHeld.delete(talk); else { toLine(); }
      draw(c.dom, c.body, view, talk, host.view(talk), host);
    } else {
      const at = answers.indexOf(picked), to = at + (up ? -1 : 1);
      if (to >= 0 && to < answers.length) {
        // Into the next answer at the end you came from
        const next = v.rounds[answers[to]].answer;
        setPicking(talk, next, { at: up ? Math.max(0, pickItems(next).length - 1) : 0, picked: pickingOf(talk, next).picked });
        host.pick(talk, answers[to]);
      }
      else if (!up && held.length) { onHeld.set(talk, held[0]); draw(c.dom, c.body, view, talk, v, host); }
      else if (!up) toLine();
    }
  }
  else if (key === "Escape") { c.body.dispatchEvent(new CustomEvent("tl-pick", { bubbles: true, detail: { what: "esc" } })); toLine(); }
  else if (e.altKey && (key === "[" || key === "]" || e.code === "BracketLeft" || e.code === "BracketRight")) { onHeld.delete(talk); host.pick(talk, key === "[" || e.code === "BracketLeft" ? "prev" : "next"); }
  else if (hi >= 0 && key === "Enter") heldDo(c, held[hi], "retry");
  else if (hi >= 0 && plain && key === "e") heldDo(c, held[hi], "edit");
  else if (hi >= 0 && (key === "Delete" || key === "Backspace")) heldDo(c, held[hi], "drop");
  else if (key === "Tab") toLine();
  else done = false;
  if (done) eat();
}

function draw(dom: HTMLElement, body: HTMLElement, view: EditorView, talk: number, v: TalkView, host: TalkBlockHost) {
  const c: Ctx = { dom, body, view, talk, v, host };
  if (onHeld.has(talk) && !v.held.some(h => h.id === onHeld.get(talk))) onHeld.delete(talk);
  body.empty();
  v.rounds.forEach((r, i) => drawRound(c, i, r, i === v.rounds.length - 1));
  drawSeen(c);
  drawHeld(c);
  drawLive(c);
  body.onkeydown = e => onKey(c, e);
  // The light shows, and the key line under the answers, while the cursor is in here (or in its find field)
  body.onfocus = () => dom.addClass("is-picking");
  if (!dom.dataset.wired) {
    dom.dataset.wired = "1";
    dom.addEventListener("focusout", e => { const to = e.relatedTarget as Element | null; if (!to?.closest?.(".tl-talk-body, .tl-talk-roundkeys")) dom.removeClass("is-picking"); });
  }
  const keys = dom.querySelector<HTMLElement>(".tl-talk-roundkeys"), shown = v.rounds.find(r => r.shown);
  if (!keys || platform.touch) return;
  if (onHeld.has(talk)) { keys.removeClass("is-all"); keys.setText(KEYS_HELD()); }
  else if (shown && !shown.asked) pickHint(keys, keptCount(talk, shown.answer));
  else { keys.removeClass("is-all"); keys.setText(KEYS_ROUND()); }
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
  draw(dom, body, view, talk, v, host);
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
