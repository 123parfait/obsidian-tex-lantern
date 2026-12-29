// Many documents at once (0.5.5, on a computer only): counted without AI, ten to begin with, then more or all of them. It
// never goes on by itself: every reading starts with a press of a button that says how many and about what it takes.
// Closing the window while it reads lets it go on and says when it is ready; 停下 stops it. Nothing is read twice.
import type { App } from "obsidian";
import { T } from "../i18n";
import type { Quote } from "../papers/check";
import { type Count, type Seen, roughly } from "../papers/many";
import { noteTrouble } from "../platform/trouble";
import { type ManyAct, ManyModal, type ManyState } from "../ui/papers-many-modal";
import type { QuotaLine } from "../ui/quota-line";
import type { Papers } from "./papers";
import type { Batch, Failed, ManyPapers, Row } from "./papers-many";

const TRY = 10;
export interface ManyHost { app: App; papers: Papers; many: ManyPapers; mayAsk(): boolean; /** The AI is a program you are signed in to with a plan of your own. */ plan(): boolean; why(trouble: string): string; /** The document at this sentence. */ see(path: string, id: string, at: Quote): void; quota?: QuotaLine; tell: Tell }
/** Says something while the window of 整理资料 is closed: `short` beside the light, `words` when you point at it, `go` on a click. What it gives back takes it away. */
export type Tell = (words: string, short: string, go: () => void, /** Still at work. */ busy?: boolean) => () => void;

/** One batch being worked on: its window may be closed and opened again. */
export class ManyJob {
  private state: ManyState = { is: "said", say: "", acts: [] };
  private modal: ManyModal | null = null;
  private stop: () => void = () => {};
  private stopped = false;
  private failed: Failed[] = [];
  /** What you ticked and what you did not, while more is read. */
  private ticks = new Map<string, boolean>();
  /** The window goes for a moment, the work stays. */
  private keep = false;
  /** Working while its window is closed. */
  busy = false;
  constructor(private h: ManyHost, readonly batch: Batch, private ended: () => void) {}

  /** What was said while the window was closed is over. */
  private quiet: () => void = () => {};

  open() {
    this.quiet();
    if (this.modal) return;
    this.modal = new ManyModal(this.h.app, this.batch.name, this.state, () => { this.modal = null; if (!this.busy && !this.keep) this.ended(); this.keep = false; }, { back: this.batch.back, quota: this.h.quota });
    this.modal.open();
  }
  private show(s: ManyState) {
    this.state = s;
    if (this.modal) { this.modal.show(s); return; }
    if (s.is === "busy") return;
    this.call(T(`「${this.batch.name}」整理好了，点这里看`, `“${this.batch.name}” is ready: click to see it`), T("资料整理好了", "Sources ready"));
  }
  private call(say: string, short: string, go = () => this.open()) { this.quiet(); this.quiet = this.h.tell(say, short, go); }
  /** Is there anything of it still to read or to look at? (nothing known of it yet = yes) */
  left(): boolean { const c = this.h.many.again(this.batch); return !this.counted || c.todo.length > 0 || c.waiting.length > 0; }
  private counted = false;
  /** Cards were made just now: the way to the table is offered. */
  private saved = false;
  halt() { this.stopped = true; this.stop(); }

  async start() {
    this.busy = true; this.stopped = false;
    const acts: ManyAct[] = [{ text: T("先停下", "Stop for now"), run: () => { this.busy = false; this.halt(); this.ended(); }, stay: false }];
    const at = (n: number, of: number) => this.show({ is: "busy", say: T(`先在这台电脑上数一遍：${n} / ${of}（不用 AI）`, `Counting on this computer first: ${n} / ${of} (no AI)`), done: n, of, now: [], acts });
    at(0, 0); this.open();
    let last = 0;
    const c = await this.h.many.count(this.batch, (n, of) => { if (Date.now() - last > 150) { last = Date.now(); at(n, of); } }, () => this.stopped).catch((e: unknown) => { noteTrouble("papers-many", e); return e instanceof Error && e.message === "no-reader" ? "no-reader" as const : "broken" as const; });
    this.busy = false;
    if (!c) { this.ended(); return; }
    if (typeof c === "string") { this.said(c === "no-reader" ? this.h.why(c) : T("数的时候出了问题，什么都没有改。再试一次", "Something went wrong while counting; nothing was changed. Try again")); return; }
    if (!c.total) { this.said(T("这里没有 PDF", "There is no PDF here")); return; }
    this.counted = true;
    this.plan(c);
  }
  private said(say: string) { this.show({ is: "said", say, acts: [{ text: T("知道了", "OK"), run: () => {} }] }); }

  /** What there is to read now: the ones that went wrong wait at the end. */
  private rest(c: Count): Seen[] { return c.todo.filter(s => !this.failed.some(f => f.path === s.path)); }
  private about(list: readonly Seen[]) { return T(`约 ${roughly(this.h.many.tokens(list), true)} token`, `about ${roughly(this.h.many.tokens(list), false)} tokens`); }
  /** How many can be done now, and about what that takes. */
  private more(c: Count): { text: string; takes: string; list: Seen[] }[] {
    const left = this.rest(c), n = left.length, first = !this.h.many.store.rate && !c.had.length;
    const some = n > TRY ? [{ text: first ? T(`先整理 ${TRY} 份`, `${TRY} to begin with`) : T(`再整理 ${TRY} 份`, `${TRY} more`), takes: this.about(left.slice(0, TRY)), list: left.slice(0, TRY) }] : [];
    return n ? [...some, { text: n > TRY ? T(`全部整理 ${n} 份`, `All ${n}`) : T(`整理这 ${n} 份`, n > 1 ? `These ${n}` : "This one"), takes: this.about(left), list: left }] : [];
  }
  private plan(c: Count, ...first: string[]) {
    const more = this.more(c), notes = [...first, ...(this.batch.note ? [this.batch.note] : [])], acts: ManyAct[] = more.map(m => ({ text: m.text, stay: true, run: () => void this.read(m.list) }));
    if (more.length) {
      notes.push(this.h.many.store.rate ? T("按前面真实的用量估算。", "Going by what the others really took.") : more.length > 1 ? T("整理完第一批，按真实用量重新估算。", "Worked out again from what the first ones really take.") : T("这是估计，实际会有出入。", "This is an estimate, it may take more or less."));
      if (this.h.plan()) notes.push(T("你用的是自己账号的套餐，一次很多可能碰到用量上限；碰到了会停下，整理好的都留着。", "This uses the plan of your own account: many at once may reach its limit. It then stops, and what is done is kept."));
    }
    if (c.waiting.length) acts.unshift({ text: T(`看整理好的 ${c.waiting.length} 份`, `See the ${c.waiting.length} that are ready`), stay: true, run: () => this.list(c) });
    if (!more.length && c.scans.length) acts.push({ text: T(`给 ${c.scans.length} 份扫描版建空卡片`, `Empty cards for ${c.scans.length} scans`), stay: true, run: () => void this.read(c.scans) });
    if (!more.length && this.failed.length) acts.push({ text: T(`重试没成的 ${this.failed.length} 份`, `Try the ${this.failed.length} that failed again`), stay: true, run: () => { const again = c.todo.filter(s => this.failed.some(f => f.path === s.path)); this.failed = []; void this.read(again); } });
    if ((!acts.length || this.saved) && c.had.length) acts.push({ text: T("打开资料表", "Open the table"), run: () => this.table() });
    this.saved = false;
    acts.push({ text: more.length || c.waiting.length ? T("以后再说", "Not now") : T("知道了", "OK"), run: () => {} });
    this.show({ is: "plan", c, can: this.rest(c).length, takes: more, notes, failed: this.failed.map(f => ({ path: f.path, why: this.h.why(f.why) })), acts });
  }
  private table() { void this.h.papers.openTable(); }

  private async read(todo: Seen[]) {
    if (this.busy || (todo.some(s => s.is === "text") && !this.h.mayAsk())) return;
    this.busy = true; this.stopped = false;
    const acts: ManyAct[] = [{ text: T("先去写，好了叫我", "Go on writing, tell me when it is ready"), run: () => {} }, { text: T("停下", "Stop"), stay: true, run: () => this.halt() }];
    const step = (done: number, now: string[]) => this.show({ is: "busy", say: T(`整理好 ${done} / ${todo.length}，每好一份就存下来`, `${done} / ${todo.length} done, each one kept at once`), done, of: todo.length, now, acts });
    step(0, []);
    const went = await this.h.many.read(this.batch, todo, { stopped: () => this.stopped, step, onStop: f => { this.stop = f; } });
    this.busy = false;
    this.failed.push(...went.failed);
    const c = this.h.many.again(this.batch);
    if (went.why || !c.waiting.length) this.plan(c, ...(went.why ? [T("停下了：", "It stopped: ") + (went.why === "no-ai" ? T("AI 没有打开", "AI is off") : this.h.why(went.why)) + T("。整理好的都留着。", ". What is done is kept.")] : []));
    else this.list(c);
  }

  private list(c: Count) {
    const rows = this.h.many.rows(this.batch, c), ticked = new Set(rows.filter(x => this.ticks.get(x.r.id) ?? !x.like).map(x => x.r.id)), more = this.more(c), left = this.rest(c).length;
    const go = (list: Seen[]) => { rows.forEach(x => this.ticks.set(x.r.id, ticked.has(x.r.id))); void this.read(list); };
    const on: ManyAct[] = more.length ? [{ text: T(`继续整理剩余 ${left} 份`, `Go on with the other ${left}`), stay: true, run: () => go(more[0].list), ...(more.length > 1 ? { menu: more.map(m => ({ text: T(`${m.text}，${m.takes}`, `${m.text}, ${m.takes}`), run: () => go(m.list) })) } : {}) }] : [];
    this.show({
      is: "list", rows, ticked, left, failed: this.failed.length, acts: [...on, { text: left ? T("稍后继续", "Later") : T("以后再存", "Later"), run: () => {} }],
      accept: () => void this.accept(rows, ticked),
      see: (x, at) => { this.keep = true; this.h.see(x.r.path, x.r.id, at); this.call(T("看完了点这里，回到清单", "Click here to come back to the list"), T("回到清单", "Back to the list")); },
    });
  }
  private async accept(rows: Row[], ticked: Set<string>) {
    if (this.busy) return;
    this.busy = true;
    this.show({ is: "busy", say: T("正在建卡片…", "Making the cards…"), done: 0, of: ticked.size, now: [], acts: [] });
    const { made, failed } = await this.h.many.accept(rows, id => ticked.has(id));
    this.busy = false;
    // (said in the window you are looking at, never at the top right: user 12-27)
    const said = made ? T(`保存了 ${made} 张卡片`, made > 1 ? `${made} cards saved` : "1 card saved") : "", c = this.h.many.again(this.batch);
    if (c.todo.length || c.waiting.length || this.failed.length) {
      this.saved = made > 0;
      this.plan(c, ...(said ? [said + T("。", ".")] : []), ...(failed ? [T(`${failed} 张卡片没写成，还留在清单里，可以再试。`, `${failed} cards could not be written; they are still in the list.`)] : []));
      this.open();
    } else if (!said) { if (this.modal) this.modal.close(); else this.ended(); }
    else if (this.modal) this.show({ is: "said", say: said, acts: [{ text: T("打开资料表", "Open the table"), run: () => this.table() }, { text: T("完成", "Done"), run: () => {} }] });
    else { this.ended(); this.call(said + T("，点这里打开资料表", ": click to open the table"), T("卡片存好了", "Cards saved"), () => this.table()); }
  }
}
