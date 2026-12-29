// 「复核」 of an answer in a discussion (0.5.5, user 12-28): only when you click, one request, with the whole material the
// answer was written from. It runs beside your writing and can be stopped; what comes back is kept with its round
// (discuss/talks.ts) and changes nothing in the answer or the note. Asked of the everyday model unless you chose
// another one for it: the discussion's own model is not touched.
import type { AskHow } from "../ai/client";
import type { ModelChoice } from "../ai/provider";
import { getProvider } from "../ai/providers";
import { tokensTaken } from "../context/attached";
import { replyRoom, replyTokens } from "../context/review-ask";
import { type Review, type ReviewRead, mergeReview, reviewKey, reviewOf, settle } from "../core/review";
import { FREE_NOTE } from "../discuss/free-note";
import type { Round, Talks } from "../discuss/talks";
import { T } from "../i18n";
import { aiErrorText } from "../i18n/ai-errors";
import type { CoachSettings } from "../settings/settings";
import { type Stated, statedOf } from "../tasks/review-items";
import { type DocsHost, type Wanted, gather } from "./review-docs";
import { type Material, readOf } from "./review-judge";
import { type ReviewRequest, reviewRequest } from "./review-request";
import type { TaskService } from "./task-service";

export interface ReviewHostDeps extends DocsHost {
  settings(): CoachSettings;
  saveSoon(): void;
  ask(prompt: string, how: AskHow): Promise<string>;
  mayAsk(auto: boolean): boolean;
}

/** What is known of a round's second look right now. */
export interface ReviewNow { review?: Review; /** It is at work: what it does. */ run?: string; /** The last try ended so. */ error?: string }
/** What a look would go through, before it is asked for. */
export interface ReviewPlan { read: ReviewRead[]; skipped: string[]; statements: number; more: number; tokens: number; model: string }

interface Run { say: string; stopped: boolean; stop: () => void }
const TIME = 180_000;

/** Its name on screen: as the AI calls it. */
const modelName = (id: string) => id || T("默认模型", "the default model");

/** Something a second look can be taken of: a round of a discussion, or a card of 整理资料 (services/card-review.ts). */
export interface Subject {
  /** The text its statements stand in. */
  answer: string;
  stated(only?: ReadonlySet<number>): { list: Stated[]; more: number };
  /** What it was written from, the passages it names first. */
  wanted: Wanted[];
  /** What was asked, and what you said before in this discussion. */
  asked?: string;
  said?: readonly string[];
  /** What a look said of it as it stands now. */
  review?: Review;
  keep(r: Review): boolean;
  /** 使用修改建议 / 保留, or taken back (none); false = nothing was changed. */
  settle?(from: number, did?: "fix" | "keep"): boolean | Promise<boolean>;
}
/** Where the subjects are: `talk` and `id` name one (undefined = it is not there, or nothing can be looked at). */
export type Desk = (talk: number, id: string) => Subject | undefined;

/** A round of a discussion: its answer against the notes and documents it was written from. */
export function roundDesk(talks: () => Talks): Desk {
  const base = (p: string) => p.replace(/^.*\//, "").replace(/\.md$/i, "");
  return (talk, id) => {
    const t = talks().get(talk), r: Round | undefined = t?.rounds.find(x => x.id === id);
    if (!t || !r || r.asked) return undefined;
    const review = reviewOf(r.answer, r.review), at = t.rounds.indexOf(r);
    return {
      answer: r.answer, stated: only => statedOf(r.answer, only), asked: r.request, said: t.rounds.slice(0, at).map(x => x.request), ...(review ? { review } : {}),
      wanted: [...(r.sources ?? []).filter(s => s.kind === "note" && s.path && s.root === undefined).map(s => ({ path: s.path, name: s.name })), ...(r.read ?? []).map(p => ({ path: p.path, name: p.name })),
        ...(t.note && !t.note.startsWith(FREE_NOTE) ? [{ path: t.note, name: base(t.note) }] : [])],
      keep: now => talks().reviewed(talk, id, now),
    };
  };
}

export class ReviewService {
  private runs = new Map<string, Run>();
  private errors = new Map<string, string>();
  private watching = new Set<() => boolean>();
  constructor(private host: () => ReviewHostDeps, private desk: Desk, private redraw: (talk: number, id: string) => void) {}

  private told(talk: number, id = "") { this.redraw(talk, id); for (const f of [...this.watching]) if (!f()) this.watching.delete(f); }
  /** What is looked at changed by another hand: what is on screen is drawn again. */
  changed() { this.told(-1); }
  /** Called whenever something about a second look changed, until it answers false (not on screen any more). */
  watch(f: () => boolean) { this.watching.add(f); }

  of(talk: number, id: string): ReviewNow {
    const key = `${talk}:${id}`, review = this.desk(talk, id)?.review, run = this.runs.get(key)?.say, error = this.errors.get(key);
    return { ...(review ? { review } : {}), ...(run ? { run } : {}), ...(error ? { error } : {}) };
  }

  /** The model a second look asks ("" = the program's own default), and those there are. */
  model(): string { const s = this.host().settings(); return s.aiReviewModel[s.aiBackend] ?? s.aiModel; }
  async models(): Promise<ModelChoice[]> { const s = this.host().settings(); return s.aiModels[s.aiBackend]?.list ?? await getProvider(s.aiBackend)?.models(null).catch(() => []) ?? []; }
  setModel(id: string) { const s = this.host().settings(); if (id === s.aiModel) delete s.aiReviewModel[s.aiBackend]; else s.aiReviewModel[s.aiBackend] = id; this.host().saveSoon(); this.told(-1); }

  private async ready(talk: number, id: string, only: ReadonlySet<number> | undefined, stopped: () => boolean): Promise<{ of: Subject; stated: Stated[]; more: number; docs: Material[]; skipped: string[]; request: ReviewRequest | null } | null> {
    const of = this.desk(talk, id);
    if (!of) return null;
    const { list, more } = of.stated(only), { docs, skipped } = list.length ? await gather(this.host(), of.wanted, stopped) : { docs: [], skipped: [] };
    return { of, stated: list, more, docs, skipped, request: docs.length ? reviewRequest(docs, list, { ...(of.asked ? { asked: of.asked } : {}), ...(of.said ? { said: of.said } : {}) }) : null };
  }

  /** What a look at this (or only at these items of it) would read and take (null = there is nothing to look at). */
  async plan(talk: number, id: string, only?: ReadonlySet<number>): Promise<ReviewPlan | null> {
    const p = await this.ready(talk, id, only, () => false);
    if (!p) return null;
    return { read: p.docs.map(readOf), skipped: p.skipped, statements: p.stated.length, more: p.more, tokens: p.request ? tokensTaken(p.request.prompt) + replyTokens(p.stated.length) : 0, model: modelName(this.model()) };
  }

  stop(talk: number, id: string) {
    const key = `${talk}:${id}`, run = this.runs.get(key);
    if (!run) return;
    // (gone from the screen at once, whenever the AI's side lets go of the request)
    run.stopped = true; this.runs.delete(key); run.stop(); this.told(talk, id);
  }

  /** One request. Nothing is changed but what is kept of this look. */
  async start(talk: number, id: string, only?: ReadonlySet<number>): Promise<void> {
    const key = `${talk}:${id}`, h = this.host();
    if (this.runs.has(key) || !h.mayAsk(false)) return;
    const run: Run = { say: T("正在读材料……", "Reading the material…"), stopped: false, stop: () => {} }, fail = (why: string) => { this.errors.set(key, why); };
    this.runs.set(key, run);
    this.errors.delete(key);
    this.told(talk, id);
    try {
      const p = await this.ready(talk, id, only, () => run.stopped);
      if (run.stopped || !p) return;
      if (!p.stated.length) { fail(T("这里没有可以核对的陈述", "There is no statement to look up here")); return; }
      if (!p.request) { fail(T("没有可以对照的材料：没有带上能读的笔记或论文", "There is nothing to compare with: no readable note or paper went along")); return; }
      run.say = working(p.docs, p.stated.length);
      this.told(talk, id);
      const model = this.model(), raw = await h.ask(p.request.prompt, { kind: "manual", timeoutMs: TIME, parallel: true, effort: "low", ...(model ? { model } : {}), maxTokens: replyRoom(p.stated.length), onStop: f => { run.stop = f; } });
      if (run.stopped) return;
      const { items, more: left } = p.request.read(raw), more = p.more + left, now = this.desk(talk, id);
      if (!now || now.answer !== p.of.answer) return; // (it says something else by now: the reply says nothing of that)
      if (!items.length) { fail(T("AI 的回复读不出来，什么都没有改。可以再点一次", "The reply could not be read; nothing was changed. You can click again")); return; }
      const review: Review = { of: reviewKey(now.answer), at: Date.now(), model: modelName(model), items, read: p.docs.map(readOf), ...(p.skipped.length ? { skipped: p.skipped } : {}), ...(more ? { more } : {}) };
      now.keep(mergeReview(now.review, review));
    } catch (e) {
      if (!run.stopped) fail(aiErrorText((e as Error).message).replace(/^TeX Lantern[：:]\s*/, ""));
    } finally { if (this.runs.get(key) === run) { this.runs.delete(key); this.told(talk, id); } }
  }

  /** 使用修改建议 / 保留回答 for one statement, or taken back. */
  async settle(talk: number, id: string, from: number, did?: "fix" | "keep") {
    const of = this.desk(talk, id);
    if (!of?.review) return;
    if (of.settle ? await of.settle(from, did) : of.keep(settle(of.review, from, did))) this.told(talk, id);
  }
}

/** 「正在复核论文正文…… 已读取 18 页，正在核对 5 条陈述。」 */
function working(docs: readonly Material[], n: number): string {
  const pages = docs.reduce((k, d) => k + (d.pages?.length ?? 0), 0), notes = docs.filter(d => d.kind === "note").length;
  const read = [pages ? T(`${pages} 页`, `${pages} page${pages > 1 ? "s" : ""}`) : "", notes ? T(`${notes} 篇笔记`, `${notes} note${notes > 1 ? "s" : ""}`) : ""].filter(Boolean).join(T("和 ", " and "));
  return T(`正在复核${pages ? "论文正文" : "笔记"}…… 已读取 ${read}，正在核对 ${n} 条陈述。`, `Looking it up… ${read} read, checking ${n} statement${n > 1 ? "s" : ""}.`);
}

const made = new WeakMap<TaskService, ReviewService>();
/** The one of this task service (made when first asked for). */
export function reviewFor(t: TaskService): ReviewService {
  let r = made.get(t);
  if (!r) made.set(t, r = new ReviewService(() => t.host, roundDesk(() => t.talks), talk => { if (talk >= 0) t.places.redraw(talk); }));
  return r;
}
