// What an answer rests on, shown in the answer itself (0.5.3): small numbers after a sentence (its sources, listed
// under the answer by editor/source-rows.ts), gray words after what AI says is its own reasoning or common knowledge,
// and a number found nowhere in orange. Drawn over the rendered answer: none of it is text of the answer, so it is
// never picked, copied or put into a note.
import type { Mark, Source, SourcesHost } from "../core/source";
import type { Stand } from "../core/stand";
import type { ReadPart, ThinkUsed } from "../discuss/round-format";
import { badNumbers, checkMe, otherNumbers, ownNumbers } from "../discuss/to-note";
import { onlySaid, whyMarked } from "./number-says";
import { T } from "../i18n";
import { platform } from "../platform";
import type { PickItem } from "../tasks/pick";
import { press, pressLast } from "./press";

/** What of a round this needs. */
export interface Rests { answer: string; /** What it leaves out because it was not there. */ lacks?: string; sources?: readonly Source[]; marks?: readonly Mark[]; stands?: readonly Stand[]; think?: ThinkUsed; /** What was read or searched for it. */ read?: readonly ReadPart[] }

/** What a part of an answer rests on: nothing said (bare), or nothing to say about it (""), a heading or a lead-in line. */
type Kind = "source" | "guess" | "known" | "lost" | "yours" | "absent" | "bare" | "";

const NO_FACT = /^\s*(?:#{1,6}\s|`{3,}|~{3,}|\$\$|([-*_])(?:\s*\1){2,}\s*$)|[:：]\s*$/;

/** Marks that are only ever of a whole answer: AI did not say what it rests on. */
const WHOLE = new Set(["none", "yours", "before"]);

/** Each part of the answer with the numbers of its sources and its kind. */
export function partsOf(r: Rests, items: readonly PickItem[]): { ids: number[]; kind: Kind; plainNumbers: boolean }[] {
  let at = 0;
  return items.map(it => {
    const from = at, to = at += it.src.length, on = (r.marks ?? []).filter(m => m.from >= from && m.from < to && !WHOLE.has(m.is) && m.is !== "plain");
    const has = (is: string) => on.some(m => m.is === is), ids = [...new Set(on.flatMap(m => (m.is === "source" || m.is === "guess" ? m.ids ?? [] : [])))];
    const kind: Kind = has("lost") ? "lost" : has("guess") && !has("source") && !has("sum") ? "guess" : ids.length || has("sum") || has("source") ? "source" : has("guess") ? "guess" : has("known") ? "known" : has("absent") ? "absent" : (r.marks ?? []).some(m => m.is === "yours" && m.from >= from && m.from < to) ? "yours" : NO_FACT.test(it.src.trimEnd()) || !it.src.trim() ? "" : "bare";
    return { ids, kind, plainNumbers: kind === "known" && /\d/.test(it.src) };
  });
}

/** What the whole answer rests on when it is all one kind: said once under it instead of after each sentence. */
export function wholeKind(r: Rests, items: readonly PickItem[]): "guess" | "known" | "none" | "yours" | "before" | undefined {
  const all = (r.marks ?? []).find(m => WHOLE.has(m.is) || m.is === "known" ? m.from === 0 && m.to >= r.answer.trimEnd().length : false);
  if (all) return all.is as "none" | "known" | "yours" | "before";
  const kinds = new Set(partsOf(r, items).map(p => p.kind).filter(Boolean)), one = kinds.size === 1 ? [...kinds][0] : undefined;
  return one === "guess" || one === "known" ? one : undefined;
}

/** How many documents were searched in full for this answer. */
const searched = (r: Rests) => new Set((r.read ?? []).filter(p => (p.bits ?? -1) >= 0).map(p => p.path)).size;
const words = (kind: Kind, numbers: boolean, n: number) => (kind === "absent" ? (n ? T(`查过 ${n} 篇，没找到`, `not found in ${n} paper${n > 1 ? "s" : ""}`) : T("读过的部分里没有", "not in what was read")) : kind === "guess" ? T("推断", "inferred") : kind === "known" ? (numbers ? T("常识，没对照", "common knowledge, not compared") : T("常识", "common knowledge"))
  : kind === "lost" ? T("没找到原句", "sentence not found") : kind === "yours" ? T("你说过的", "your own words") : T("没有依据", "no source given"));
const why = (kind: Kind) => (kind === "absent" ? T("AI 说读过的段落里没有。原文是在这台电脑上按词查的，不等于资料里一定没有", "AI says it is not in the passages it read. The documents were searched by words on this computer: that does not prove they do not have it") : kind === "guess" ? T("AI 自己推的，笔记里没有直接这样写", "AI worked this out itself; your notes do not say it") : kind === "known" ? T("AI 说这是常识，没有和笔记对照过", "AI calls this common knowledge; it was not compared with your notes")
  : kind === "lost" ? T("AI 引用的那句话，在读过的笔记里找不到", "The sentence AI quoted is in none of the notes it read") : kind === "yours" ? T("你在这次讨论里这样说过", "You said so yourself in this discussion") : T("AI 没说这一句从哪来", "AI did not say where this comes from"));

/** A thing in an answer or a row under it to press. A finger that starts there can still scroll: it acts on the lift. */
export function pressable(el: HTMLElement, run: () => void) {
  el.setAttribute("role", "button");
  if (platform.touch) el.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); run(); });
  else press(el, run);
}

/** Numbers and words after the parts of a drawn answer. Called again when the parts were drawn anew. */
export function markAnswer(a: HTMLElement, items: readonly PickItem[], r: Rests, open: (s: Source) => void, h?: SourcesHost) {
  a.querySelectorAll(".tl-src-n, .tl-src-chip, .tl-src-under").forEach(x => x.remove());
  if (!r.marks) return; // never compared (before 0.5.3): nothing is claimed
  const parts = partsOf(r, items), whole = wholeKind(r, items), els = new Map(Array.from(a.querySelectorAll<HTMLElement>(".tl-talk-s")).map(el => [Number(el.dataset.k), el]));
  parts.forEach((p, k) => {
    const el = els.get(k), next = parts.slice(k + 1).findIndex(x => x.kind) + k + 1, more = next > k && items[next]?.para === items[k].para && parts[next].kind === p.kind;
    // Said once after a run of them, and not at all when it holds for the whole answer. "No source" only where AI was asked for one for every sentence
    const chip = !whole && !more && (p.kind === "guess" || p.kind === "known" || p.kind === "lost" || p.kind === "yours" || p.kind === "absent" || (p.kind === "bare" && !!r.think));
    if (!el || (!p.ids.length && !chip)) return;
    const put = placeAfter(el);
    for (const id of p.ids) {
      const s = r.sources?.find(x => x.id === id);
      if (!s) continue;
      const n = createSpan({ cls: "tl-src-n", text: String(id), attr: { "aria-label": s.name ? `《${s.name}》` + (s.heading ? ` › ${s.heading}` : "") : T("出处", "Source") } });
      pressable(n, () => open(s));
      put(n);
    }
    if (chip) put(createSpan({ cls: "tl-src-chip" + (p.kind === "lost" ? " is-warn" : ""), text: words(p.kind, p.plainNumbers, searched(r)), attr: { "aria-label": why(p.kind) } }));
  });
  paintBad(a, r, h);
}

/** Where something said after a part goes: after its last word; for a table or a formula on a line of its own under it. */
function placeAfter(el: HTMLElement): (x: HTMLElement) => void {
  if (!el.hasClass("is-whole")) { let last: HTMLElement = el; return x => { last.after(x); last = x; }; }
  if (!el.querySelector("table, pre, .math-block, mjx-container[display='true']")) {
    const ends = el.querySelectorAll<HTMLElement>("li, p"), end = ends[ends.length - 1] ?? el;
    return x => end.append(x);
  }
  const line = el.createDiv({ cls: "tl-src-under" });
  return x => line.append(x);
}

/** (In a drawing: the words beside the answer say it, the picture stays whole.) */
const drawnNot = (b: { drawn?: boolean }) => !b.drawn;
const bare = (s: string) => s.replace(/\*\*|==|~~/g, "");

/**
 * The numbers found nowhere, or not in what AI quoted for them, in orange, wherever the answer is drawn (its box, the
 * preview of a quick answer); gray dots under words nobody gave ("每周"). What you took in place of one stands after it.
 */
export function paintBad(root: HTMLElement, r: Rests, h?: SourcesHost) {
  unpaint(root);
  for (const b of [...badNumbers(r), ...otherNumbers(r), ...ownNumbers(r, "new"), ...ownNumbers(r, "half")].filter(drawnNot)) {
    const use = b.mark.use;
    if (!use) { paintWord(root, bare(b.text), b.nth, whyMarked(r, b.mark)); continue; }
    for (const el of paintWord(root, bare(b.text), b.nth, T(`AI 写的是 ${bare(b.text)}，点一下换回去`, `AI wrote ${bare(b.text)}: click to put it back`), "tl-num-used", use)) press(el, () => h?.use?.(r.marks!, [{ mark: b.mark }]));
  }
  paintSoft(root, r, h);
}

/** The same for an answer drawn as it goes into the note: there "〔待查〕" stands after a number found nowhere. */
export function paintNote(root: HTMLElement, r: Rests, h?: SourcesHost) {
  unpaint(root);
  const seen = new Map<string, number>(), again = (s: string) => { const n = seen.get(s) ?? 0; seen.set(s, n + 1); return n; };
  for (const b of [...badNumbers(r), ...otherNumbers(r)].filter(b => drawnNot(b) && !b.mark.use).sort((x, y) => x.mark.from - y.mark.from)) { const word = bare(b.text) + checkMe(); paintWord(root, word, again(word), whyMarked(r, b.mark)); }
  for (const b of [...ownNumbers(r, "new"), ...ownNumbers(r, "half")].filter(drawnNot)) paintWord(root, bare(b.text), b.nth, b.mark.is === "half" ? whyMarked(r, b.mark) : "");
  paintSoft(root, r, h);
}

function paintSoft(root: HTMLElement, r: Rests, h?: SourcesHost) {
  for (const b of ownNumbers(r, "soft").filter(drawnNot)) {
    if (b.mark.use) continue;
    const { text, fix } = onlySaid(r, b.mark), go = !!fix && !!h?.use;
    for (const el of paintWord(root, bare(b.text), b.nth, text + (go ? T(`。点一下${fix.label}`, `. Click: ${fix.label}`) : ""), "tl-num-soft")) if (go) pressLast(el, () => h?.use?.(r.marks!, fix.these));
  }
}

function unpaint(root: HTMLElement) {
  root.querySelectorAll(".tl-num-bad, .tl-num-soft, .tl-num-used").forEach(x => x.replaceWith(...Array.from(x.childNodes)));
  root.normalize();
}

function paintWord(root: HTMLElement, word: string, nth: number, why: string, cls = "tl-num-bad", use?: string): HTMLElement[] {
  const nodes = textsIn(root), all = nodes.map(n => n.data).join("");
  let at = all.indexOf(word);
  for (let i = 0; i < nth && at >= 0; i++) at = all.indexOf(word, at + 1);
  if (at < 0) return []; // drawn as a formula: the words beside the answer say it
  const out: HTMLElement[] = [];
  let from = 0;
  for (const n of nodes) {
    const a = Math.max(at, from) - from, z = Math.min(at + word.length, from + n.data.length) - from;
    from += n.data.length;
    if (a >= z) continue;
    const mid = n.splitText(a);
    mid.splitText(z - a);
    const mark = createSpan({ cls, ...(why ? { attr: { "aria-label": why } } : {}) });
    mid.replaceWith(mark);
    mark.append(mid);
    out.push(mark);
  }
  // (drawn after it by the style sheet: it is no text of the answer, and is not copied with it)
  if (use) out[out.length - 1]?.setAttribute("data-use", use);
  return out;
}

function textsIn(root: HTMLElement): Text[] {
  const walk = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT), out: Text[] = [];
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (!n.parentElement?.closest(".tl-src-n, .tl-src-chip, .katex-mathml, mjx-assistive-mml, svg")) out.push(n as Text);
  return out;
}
