// The list under an answer (0.5.3): one row for each sentence it rests on, with the note, the heading and the sentence
// itself; a press goes there. A row says it when the note was changed since, and what stood there then. Sums the
// plugin worked out, numbers it found nowhere, and what else was read come after. A quick answer has one short line.
import type { Source, SourceNow, SourcesHost } from "../core/source";
export type { SourcesHost } from "../core/source";
import { numbersIn } from "../core/numbers";
import { isCount } from "../core/units";
import { shownQuote } from "../context/plain-note";
import type { ReadPart, Step } from "../discuss/round-format";
import { badNumbers } from "../discuss/to-note";
import { T } from "../i18n";
import { pickItems } from "../tasks/pick";
import { type Rests, pressable, wholeKind } from "./source-marks";

export interface RestsRound extends Rests { read?: readonly ReadPart[]; partly?: boolean; steps?: readonly Step[] }

/** More than this many rows: the rest is folded behind one line. */
const ROWS = 5;

const nameOf = (s: { name: string; heading?: string }) => `《${s.name}》` + (s.heading ? `› ${s.heading}` : "");
/** A passage that was read, as something to go to. */
export const readSource = (p: ReadPart): Source => ({ id: 0, kind: "note", path: p.path, name: p.name, ...(p.heading ? { heading: p.heading } : {}), quote: "", check: "unable" });

export function sourceRows(under: HTMLElement, r: RestsRound, h?: SourcesHost) {
  const box = createDiv({ cls: "tl-srcs" }), open = (s: Source) => { h?.open(s); }, line = (sign: string, text: string, cls = "") => {
    const row = box.createDiv({ cls: "tl-src-row is-say " + cls });
    row.createSpan({ cls: "tl-src-sign", text: sign });
    row.createSpan({ cls: "tl-src-q", text });
    return row;
  };
  const bad = [...new Set(badNumbers(r).map(b => b.text))], list = r.sources ?? [];
  if (bad.length) line("!", badWords(bad), "is-warn");
  const rows = list.map(s => { const row = box.createDiv({ cls: "tl-src-row" }); fill(row, s, h?.now(s)); if (s.path) pressable(row, () => open(s)); return row; });
  if (rows.length > ROWS + 1) {
    rows.slice(ROWS).forEach(x => x.addClass("is-more"));
    const more = box.createDiv({ cls: "tl-src-row is-say tl-src-all", text: T(`还有 ${rows.length - ROWS} 处出处`, `${rows.length - ROWS} more`) });
    pressable(more, () => { rows.forEach(x => x.removeClass("is-more")); more.remove(); });
  }
  for (const sum of new Set((r.marks ?? []).flatMap(m => m.sums ?? []))) line("=", sum + T("，插件算的", ", worked out by the plugin"));
  const whole = r.marks && wholeKind(r, pickItems(r.answer));
  if (whole) line("", wholeWords(whole, r.answer), "is-quiet");
  const other = (r.read ?? []).filter(p => !list.some(s => s.path === p.path && (s.heading ?? "") === p.heading));
  if (other.length) {
    const row = line("", list.length ? T("还读了：", "Also read: ") : T("读了：这一篇", "Read: this note"), "is-quiet tl-talk-read").querySelector<HTMLElement>(".tl-src-q")!;
    other.forEach((p, i) => { if (i || !list.length) row.appendText(" · "); pressable(row.createSpan({ cls: "tl-talk-link", text: `《${p.name}》` + (p.heading ? ` › ${p.heading}` : "") }), () => open(readSource(p))); });
  }
  if (r.partly) line("", T("笔记较长，只读了这里前后的一部分", "Long note: only the part around here was read"), "is-quiet");
  if (r.steps?.length) line("", T("这一步要更新版才能看", "A newer version is needed to see this step"), "is-quiet");
  if (!box.childElementCount) return;
  under.append(box);
  // Notes are looked in once the rows stand there: they say how it is today a moment later, nothing moves
  if (h && list.length) stay(box, h, list, rows);
}

/** One line for an answer that is all of one kind. AI did not say where it comes from: the numbers known from this discussion are named (user 12-26). */
export function wholeWords(kind: NonNullable<ReturnType<typeof wholeKind>>, answer: string): string {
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
function watchNow(box: HTMLElement, h: SourcesHost, list: readonly Source[], told: (changed: boolean[]) => void) {
  const how = (s: Source) => { const n = h.now(s); return n && n.is + (n.at?.length ?? ""); };
  let was = list.map(how);
  const look = () => void h.look(list).then(() => { const is = list.map(how), changed = is.map((x, i) => x !== was[i]); was = is; if (changed.includes(true)) told(changed); });
  if (was.includes(undefined)) look();
  h.watch?.(() => { if (box.isConnected) look(); return box.isConnected; });
}

export const badWords = (bad: string[], quick = false) => T(`${bad.join("、")} 在读过的笔记里找不到，${quick ? "用它" : "放进笔记"}时会写成「数字待查」`, `${bad.join(", ")}: in none of the notes that were read; goes in as “number?”`);

/** One source: ✓ 1《note》› heading  the sentence. */
function fill(row: HTMLElement, s: Source, now?: SourceNow) {
  const is = now?.is, warn = is === "changed" || is === "gone", quote = shownQuote(s.quote);
  row.empty();
  row.toggleClass("is-warn", warn);
  row.toggleClass("is-dead", !s.path);
  row.createSpan({ cls: "tl-src-sign", text: warn ? "!" : (is === "same" || is === "many") && s.check === "same" && !s.byAi ? "✓" : "" });
  row.createSpan({ cls: "tl-src-name", text: String(s.id) + (s.name ? nameOf(s) : "") });
  row.createSpan({ cls: "tl-src-q", text: is === "changed" ? T(`原文改过了，当时写的是「${quote}」`, `The note was changed since; it said “${quote}”`)
    : is === "gone" ? T(`这篇笔记已经不在了，当时写的是「${quote}」`, `This note does not exist any more; it said “${quote}”`)
    : is === "off" ? T("这里现在关了 AI，不显示原句", "AI is off there now: the sentence is not shown")
    : s.kind === "image" ? T("从图里看来的，没法逐字核对", "Read from a picture: cannot be compared word for word")
    : s.byAi ? quote + T("（AI 写进笔记的，还没核对过）", " (written into the note by AI, not checked yet)")
    : is === "many" ? quote + T(`（笔记里有 ${now?.at?.length ?? 2} 处）`, ` (${now?.at?.length ?? 2} places)`) : quote });
}

/** The one line of a quick answer (";;"): what was compared and where it comes from. Nothing at all when there is nothing to say. */
export function quickLine(r: RestsRound, h?: SourcesHost): HTMLElement | null {
  const line = createDiv({ cls: "tl-src-quick" }), list = r.sources ?? [];
  fillQuick(line, r, h);
  if (!line.childElementCount) return null;
  if (h && list.length) watchNow(line, h, list, () => fillQuick(line, r, h));
  return line;
}

function fillQuick(line: HTMLElement, r: RestsRound, h?: SourcesHost) {
  const bad = [...new Set(badNumbers(r).map(b => b.text))], marks = r.marks ?? [], list = r.sources ?? [];
  line.empty();
  const say = (cls: string, sign: string, text: string) => { const x = line.createSpan({ cls: "tl-src-say " + cls }); if (sign) x.createSpan({ cls: "tl-src-sign", text: sign }); x.appendText(text); };
  const sums = marks.flatMap(m => m.sums ?? []), lost = marks.some(m => m.is === "lost"), quoted = list.some(s => s.check === "same" && !s.byAi), ours = list.some(s => s.byAi);
  // Changed since: never the ✓ (user 12-26). What you do about it is asked when it goes in (services/fresh-gate.ts)
  const old = list.some(s => { const is = h?.now(s)?.is; return is === "changed" || is === "gone"; });
  if (old) say("is-warn", "!", T("原文改过了，和这个答案对不上", "The note was changed since: this answer rests on the old text"));
  if (bad.length) say("is-warn", "!", badWords(bad, true));
  else if (lost) say("is-warn", "!", T("有一句引用没找到原文", "One quoted sentence was not found"));
  else if (old) { /* said above */ }
  else if (quoted) say("is-ok", "✓", T("和原文一致", "Same as in the notes"));
  else if (ours) say("", "", T("依据是 AI 之前写进笔记的话，还没核对过", "Rests on what AI wrote into the note before, not checked yet"));
  else if (sums.length) say("", "=", sums[0] + T("，插件算的", ", worked out by the plugin"));
  else if (marks.some(m => m.is === "known" && /\d/.test(r.answer.slice(m.from, m.to)))) say("", "", T("数字来自常识，没有对照过", "Numbers from common knowledge, not compared"));
  else if (r.read?.length) say("", "", T("读了", "Read"));
  if (quoted && ours) say("", "", T("有一句是 AI 之前写的", "one sentence was written by AI before"));
  if (quoted && marks.some(m => m.is === "guess")) say("", "", T("有一部分是推断", "part of it is inferred"));
  // Each note once: a press goes to the first sentence of it that was used
  const notes = new Map<string, Source>();
  for (const s of [...list, ...(list.length ? [] : (r.read ?? []).map(readSource))]) if (!notes.has(s.path || s.name)) notes.set(s.path || s.name, s);
  for (const s of notes.values()) { const name = line.createSpan({ cls: "tl-src-name", text: `《${s.name}》` }); if (s.path && h) pressable(name, () => { h.open(s); }); }
}
