// The list under an answer (0.5.3): one row for each sentence it rests on, with the note, the heading and the sentence
// itself; a press goes there. A row says it when the note was changed since, and what stood there then. Sums the
// plugin worked out, numbers it found nowhere, and what else was read come after.
import type { Source, SourceNow, SourcesHost } from "../core/source";
import { standWords } from "../papers/stand-words";
export type { SourcesHost } from "../core/source";
import { numbersIn } from "../core/numbers";
import { notUsed } from "../core/not-used";
import { isCount } from "../core/units";
import { quoteToRead } from "../context/plain-note";
import { cardsShort } from "../context/find-parts";
import { lacksWords } from "../context/missing";
import type { ReadPart, Step } from "../discuss/round-format";
import { badNumbers, otherNumbers, ownNumbers } from "../discuss/to-note";
import { type Say, newer, notMatching, onlySaid, softOf } from "./number-says";
import { T } from "../i18n";
import { isDoc, shortOf } from "../papers/link";
import { pickItems } from "../tasks/pick";
import { type RoundsGo, toRound, wentAlong } from "./source-along";
import { type Rests, pressable, wholeKind } from "./source-marks";

export interface RestsRound extends Rests { request?: string; read?: readonly ReadPart[]; partly?: boolean; steps?: readonly Step[]; along?: readonly string[]; brought?: readonly string[]; lines?: readonly string[]; rules?: number }


/** More than this many rows: the rest is folded behind one line. */
const ROWS = 5;

/** 「《手冲记录》› 3 月测试」, a document by its short name and page: 「Smith 2022，第 3 页」 (two rows of one long title looked the same). */
const nameOf = (s: { name: string; heading?: string; path?: string }) => (s.path && isDoc(s.path) ? shortOf(s.name) + (s.heading ? T("，", ", ") + s.heading : "") : `《${s.name}》` + (s.heading ? `› ${s.heading}` : ""));
/** A passage that was read, as something to go to. */
export const readSource = (p: ReadPart): Source => ({ id: 0, kind: "note", path: p.path, name: p.name, ...(p.heading ? { heading: p.heading } : {}), quote: "", check: "unable" });

/** The rows, put under the answer. True = all there is to say is one line about the whole answer. */
export function sourceRows(under: HTMLElement, r: RestsRound, h?: SourcesHost, rounds?: RoundsGo): boolean {
  const box = createDiv({ cls: "tl-srcs" }), open = (s: Source) => { h?.open(s); }, line = (sign: string, text: string, cls = "") => {
    const row = box.createDiv({ cls: "tl-src-row is-say " + cls });
    row.createSpan({ cls: "tl-src-sign", text: sign });
    row.createSpan({ cls: "tl-src-q", text });
    return row;
  };
  const { bad, old } = badOf(r), list = r.sources ?? [];
  const fixed = (row: HTMLElement, s: Pick<Say, "fix">) => { const f = s.fix; if (f && h?.use) pressable(row.querySelector<HTMLElement>(".tl-src-q")!.createSpan({ cls: "tl-src-fix", text: f.label }), () => h.use?.(r.marks!, f.these)); };
  if (r.lacks) line("", lacksWords(r.lacks));
  const stand = standWords(r.stands);
  for (const s of stand.warn) line("!", s, "is-warn");
  for (const s of stand.says) line("", s, "is-quiet");
  for (const o of old) { const row = line("!", "", "is-warn"); oldLine(row.querySelector<HTMLElement>(".tl-src-q")!, o, rounds); fixed(row, newer(r, o.text)); }
  for (const o of maybeOf(r)) maybeLine(line("?", "").querySelector<HTMLElement>(".tl-src-q")!, o, rounds);
  for (const s of notMatching(r)) fixed(line("!", s.text, "is-warn"), s);
  for (const s of otherWords(r)) line("!", s, "is-warn");
  if (bad.length) line("!", badWords(bad), "is-warn");
  for (const m of softOf(r)) { const s = onlySaid(r, m); fixed(line("", s.text, "is-quiet"), s); }
  if (r.marks && marksOut(r)) line("", T("放进笔记时，橙色的数后面会带〔待查〕", "In the note, the orange numbers have 〔unverified〕 after them"), "is-quiet");
  for (const s of leftOut(r.request ?? "", r.answer)) line("", s, "is-quiet");
  for (const warn of [true, false]) { const own = rewriteWords(r, warn); if (own) line(warn ? "!" : "", own, warn ? "is-warn" : ""); }
  const rows = list.map(s => { const row = box.createDiv({ cls: "tl-src-row" }); fill(row, s, h?.now(s)); if (s.path) pressable(row, () => open(s)); return row; });
  if (rows.length > ROWS + 1) {
    rows.slice(ROWS).forEach(x => x.addClass("is-more"));
    const more = box.createDiv({ cls: "tl-src-row is-say tl-src-all", text: T(`还有 ${rows.length - ROWS} 处出处`, `${rows.length - ROWS} more`) });
    pressable(more, () => { rows.forEach(x => x.removeClass("is-more")); more.remove(); });
  }
  for (const sum of new Set((r.marks ?? []).filter(m => m.is !== "soft").flatMap(m => m.sums ?? []))) line("=", sum + T("，插件算的", ", worked out by the plugin"));
  const whole = r.marks && wholeKind(r, pickItems(r.answer));
  if (whole) line("", wholeWords(whole, r), "is-quiet");
  let other = (r.read ?? []).filter(p => !list.some(s => s.path === p.path && (isDoc(p.path) || (s.heading ?? "") === p.heading)));
  const looked = other.filter(p => (p.bits ?? 1) <= 0); // (papers searched in full, with nothing in them that goes along)
  other = other.filter(p => (p.bits ?? 1) > 0);
  if (other.length) {
    const row = line("", list.length ? T("还读了：", "Also read: ") : T("读了：这一篇", "Read: this note"), "is-quiet tl-talk-read").querySelector<HTMLElement>(".tl-src-q")!;
    other.forEach((p, i) => { if (i || !list.length) row.appendText(" · "); pressable(row.createSpan({ cls: "tl-talk-link", text: `《${p.name}》` + (p.heading ? ` › ${p.heading}` : "") + (p.bits ? T(`里的 ${p.bits} 处`, `, ${p.bits} place${p.bits > 1 ? "s" : ""} in it`) : "") }), () => open(readSource(p))); });
  }
  for (const [none, zh, en] of [[true, "全文查过，没找到有关的段落：", "Searched in full, nothing on it: "], [false, "这次没来得及查原文：", "Not searched in time: "]] as const) {
    const l = looked.filter(p => (p.bits === 0) === none);
    if (l.length) line("", T(zh, en) + l.map(p => `《${shortOf(p.name)}》`).join(T("、", ", ")), "is-quiet");
  }
  const few = cardsShort(r.read ?? []);
  if (few) line("", T(`只看了最相关的 ${few} 篇，可能不全`, `Only the ${few} nearest were read: there may be more`), "is-quiet");
  if (r.partly) line("", T("笔记较长，只读了这里前后的一部分", "Long note: only the part around here was read"), "is-quiet");
  if (r.steps?.length) line("", T("这一步要更新版才能看", "A newer version is needed to see this step"), "is-quiet");
  if (rounds) wentAlong(r, rounds, () => line("", "", "is-quiet tl-src-went").querySelector<HTMLElement>(".tl-src-q")!);
  if (!box.childElementCount) return false;
  under.append(box);
  // Notes are looked in once the rows stand there: they say how it is today a moment later, nothing moves
  if (h && list.length) stay(box, h, list, rows);
  return !!whole && box.childElementCount === 1;
}

/** The numbers with nothing behind them: the ones you changed since, and the ones found nowhere. */
function badOf(r: RestsRound) {
  const all = badNumbers(r).filter(b => !b.mark.use), old = new Map<string, Old>();
  for (const b of all) if (b.mark.was) old.set(b.text, { text: b.text, ...b.mark.was });
  return { bad: [...new Set(all.filter(b => !old.has(b.text) && !b.mark.why).map(b => b.text))], old: [...old.values()] };
}

/** Is there one that goes in with 〔待查〕? */
const marksOut = (r: RestsRound) => [...badNumbers(r), ...otherNumbers(r)].some(b => !b.mark.use && !b.drawn);

interface Old { text: string; now: string; round?: string; calc?: string; note?: true }
/** Values you gave twice, differently: neither is called wrong. */
const maybeOf = (r: RestsRound): Old[] => [...new Map((r.marks ?? []).filter(m => m.is === "maybe" && m.was).map(m => { const text = r.answer.slice(m.from, m.to); return [text, { text, ...m.was! }] as const; })).values()];
/** 「95 ℃ 和你第 7 轮写的 90 ℃ 不一样，核对一下用哪个」 */
function maybeLine(el: HTMLElement, o: Old, rounds?: RoundsGo) {
  const r = o.round === undefined ? undefined : rounds?.(o.round);
  if (!r) { el.setText(maybeWords(o)); return; }
  el.appendText(T(`${o.text} 和你`, `${o.text}: in `));
  toRound(el, r);
  el.appendText(T(`写的 ${o.now} 不一样，核对一下用哪个`, ` you wrote ${o.now}: check which one holds`));
}
const maybeWords = (o: Old) => T(`${o.text} 和你后来写的 ${o.now} 不一样，核对一下用哪个`, `${o.text}: later you wrote ${o.now}; check which one holds`);

/** 「95 ℃ 是旧的，第 12 轮你改成了 90 ℃」 */
function oldLine(el: HTMLElement, o: Old, rounds?: RoundsGo) {
  const r = o.round === undefined ? undefined : rounds?.(o.round);
  if (!r) { el.setText(oldWords(o)); return; }
  el.appendText(o.calc ? T(`${o.text} 是用旧的 ${o.calc} 算的，`, `${o.text} was worked out from the old ${o.calc}: in `) : T(`${o.text} 是旧的，`, `${o.text} is the old value: in `));
  toRound(el, r);
  el.appendText(T(`你改成了 ${o.now}`, ` you changed it to ${o.now}`) + (o.calc ? T("，要重新算", "; work it out again") : ""));
}
export const oldWords = (o: Old) => o.note ? T(`${o.text} 是旧的，笔记里后来更正成了 ${o.now}`, `${o.text} is the old value: the note itself corrects it to ${o.now}`) : o.calc ? T(`${o.text} 是用旧的 ${o.calc} 算的，你后来改成了 ${o.now}，要重新算`, `${o.text} was worked out from the old ${o.calc}: you changed that to ${o.now}, work it out again`) : T(`${o.text} 是旧的，你后来改成了 ${o.now}`, `${o.text} is the old value: you changed it to ${o.now}`);

/** One line for an answer that is all of one kind. AI did not say where it comes from: the numbers known from this discussion are named (user 12-26). */
export function wholeWords(kind: NonNullable<ReturnType<typeof wholeKind>>, { answer, marks }: Rests): string {
  const own = marks?.find(m => m.is === "yours")?.said;
  if (kind === "yours" && own?.length) return T(`${own.map(s => `「${s}」`).join("")}是你在这次讨论里说的；别的内容 AI 没说从哪来`, `${own.map(s => `“${s}”`).join(", ")}: you said that yourself in this discussion; AI did not say where the rest comes from`);
  const n = [...new Set(numbersIn(answer).filter(x => !isCount(x.unit)).map(x => x.text))].join(T("、", ", "));
  switch (kind) {
    case "known": return T("这一条来自常识，没有对照笔记", "This one is common knowledge; it was not compared with your notes");
    case "guess": return T("这一条是 AI 的推断，笔记里没有直接这样写", "This one is AI's own reasoning; your notes do not say it");
    case "yours": return T(`${n} 是你在这次讨论里说过的；别的内容 AI 没说从哪来`, `${n}: you said that yourself in this discussion; AI did not say where the rest comes from`);
    case "before": return T(`${n} 是这次讨论里说过或核对过的；别的内容 AI 没说从哪来`, `${n}: said or checked earlier in this discussion; AI did not say where the rest comes from`);
    default: return T("没有依据：AI 没说这一条从哪来", "No source: AI did not say where this comes from");
  }
}

/** The rows say how it is today, also when a note is changed while they are on screen (in another tab, by a sync). */
function stay(box: HTMLElement, h: SourcesHost, list: readonly Source[], rows: HTMLElement[]) {
  watchNow(box, h, list, changed => list.forEach((s, i) => { if (changed[i]) fill(rows[i], s, h.now(s)); }));
}

/** Looks the sentences up, and again whenever a note may have changed while `box` is on screen: `told` = which ones stand differently now. */
export function watchNow(box: HTMLElement, h: SourcesHost, list: readonly Source[], told: (changed: boolean[]) => void) {
  const how = (s: Source) => { const n = h.now(s); return n && n.is + (n.at?.length ?? ""); };
  let was = list.map(how);
  const look = () => void h.look(list).then(() => { const is = list.map(how), changed = is.map((x, i) => x !== was[i]); was = is; if (changed.includes(true)) told(changed); });
  if (was.includes(undefined)) look();
  h.watch?.(() => { if (box.isConnected) look(); return box.isConnected; });
}

const badWords = (bad: string[]) => T(`读过的笔记里没找到 ${bad.join("、")}`, `${bad.join(", ")}: in none of the notes that were read`);

/**
 * What a rewrite did to your numbers (user test 12-27, "将g改成mg": 18 g → 18 mg). warn = AI did it by itself; else you
 * named that unit, and it is only told that nothing was converted. "" = nothing to say.
 */
export function rewriteWords(r: Rests, warn: boolean): string {
  const list = ownNumbers(r, warn ? "new" : "unit"), slips = list.filter(b => b.mark.said?.length === 2), [was, right] = slips[0]?.mark.said ?? [], others = [...new Set(list.filter(b => !slips.includes(b)).map(b => b.text))];
  return [others.length ? T(`你原文里没有 ${others.join("、")}`, `not in your text: ${others.join(", ")}`) : "", slips.length ? T(`只换了单位，数字没换算（${was} = ${right}）`, `only the unit changed, nothing was converted (${was} = ${right})`) : ""].filter(Boolean).join(T("；", "; "));
}

/** What is said of numbers that are not in the sentence AI quoted for them: one line for each place they stand in instead. */
export function otherWords(r: Rests): string[] {
  const by = new Map<string, string[]>();
  for (const x of otherNumbers(r)) {
    if (x.mark.why || x.mark.use) continue; // (number-says.ts)
    const quote = (x.mark.ids ?? []).flatMap(id => r.sources?.find(s => s.id === id)?.quote ?? []).map(q => T(`「${quoteToRead(q)}」`, `“${quoteToRead(q)}”`)).join(T("、", ", "));
    by.set(quote, [...new Set([...(by.get(quote) ?? []), x.text])]);
  }
  return [...by].map(([quote, n]) => T(`AI 引的那句里没有 ${n.join("、")}，`, `${n.join(", ")}: not in the sentence AI quoted, `) + (quote ? T(`它来自另一处：${quote}`, `it comes from somewhere else: ${quote}`) : T("它在别处出现过，可能说的不是这件事", "it was said elsewhere, maybe about something else")));
}

/** One source: 1《note》› heading  the sentence. */
function fill(row: HTMLElement, s: Source, now?: SourceNow) {
  const is = now?.is, warn = is === "changed" || is === "gone", quote = quoteToRead(s.quote);
  row.empty();
  row.toggleClass("is-warn", warn);
  row.toggleClass("is-dead", !s.path);
  // (no ✓ here: a sentence that was found says where it is from, not that it shows what the answer says. A ✓ comes with 「复核」, review-rows.ts; user 12-28)
  row.createSpan({ cls: "tl-src-sign", text: warn ? "!" : "" });
  const name = row.createSpan({ cls: "tl-src-name" });
  name.createSpan({ cls: "tl-src-no", text: String(s.id) });
  if (s.name) name.appendText(nameOf(s));
  row.createSpan({ cls: "tl-src-q", text: is === "changed" ? T(`原文改过了，当时写的是「${quote}」`, `The note was changed since; it said “${quote}”`)
    : is === "gone" ? T(`这篇笔记已经不在了，当时写的是「${quote}」`, `This note does not exist any more; it said “${quote}”`)
    : is === "off" ? T("这里现在关了 AI，不显示原句", "AI is off there now: the sentence is not shown")
    : s.kind === "image" ? T("从图里看来的，没法逐字核对", "Read from a picture: cannot be compared word for word")
    : s.byAi ? quote + T("（AI 写进笔记的，还没核对过）", " (written into the note by AI, not checked yet)")
    : s.check === "found" ? quote + T("（AI 没引这句，是插件按数字找到的）", " (AI did not quote this: the plugin found the number here)")
    : is === "many" ? quote + T(`（笔记里有 ${now?.at?.length ?? 2} 处）`, ` (${now?.at?.length ?? 2} places)`) : quote });
}

/** A value you gave that the answer does not have: said, never put right. */
const leftOut = (asked: string, answer: string) => notUsed(asked, answer).map(x => T(`你给的 ${x.said} 没有用上，这里写的是 ${x.now}`, `Your ${x.said} was not used: it says ${x.now} here`));

/** One of the sentences is not in its note any more as it was quoted. */
export const noteChanged = (h: SourcesHost, list: readonly Source[]) => list.some(s => { const is = h.now(s)?.is; return is === "changed" || is === "gone"; });

/** What is said beside an answer in the note (editor/answer-view.ts): warn = something is wrong; says = what you should know. Nothing wrong: nothing. */
export function answerWords(r: Rests, asked = ""): { warn: string[]; says: string[] } {
  const { bad, old } = badOf(r), marks = r.marks ?? [], told = rewriteWords(r, false);
  return {
    warn: [...old.map(oldWords), ...notMatching(r).map(s => s.text), ...otherWords(r), bad.length ? badWords(bad) : "", rewriteWords(r, true),
      marks.some(m => m.is === "lost") ? T("有一句引用没找到原文", "one quoted sentence was not found") : ""].filter(Boolean),
    says: [r.lacks ? lacksWords(r.lacks) : "", ...maybeOf(r).map(maybeWords), ...leftOut(asked, r.answer), told, !bad.length && marks.some(m => m.is === "known" && /\d/.test(r.answer.slice(m.from, m.to))) ? T("数字来自常识，没对照过", "numbers from common knowledge, not compared") : ""].filter(Boolean),
  };
}
