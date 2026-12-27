// 「会读」 layer 2 (user 12-22): AI answered <need>words</need> instead of answering, saying what it lacks from the
// user's other notes. Those are looked for on this computer (never where AI is off), then:
//   found inside the range chosen under the box (整个笔记库: anywhere; 这个文件夹: that folder) → they go along and the
//     request is asked again, once, with nothing to click
//     the same with 自动 for a note your question names, and for any once 「以后都不用问」 was chosen for this vault
//   found only outside it, or 这一篇, or 自动 (asks first: user 12-26) → under the discussion: 「＋ 带上「X」再答」, which
//     asks again with it, or 「不带，直接答」, which asks AI to answer with what it has
//   nothing found → AI's words stay as its question: you can reply in the box
// Once per question: a second <need> for the same one is only shown; the next question of the discussion may lack
// something again.
import { type FoundPart, foundBlock } from "../context/find-parts";
import type { AskFirst, RangeFacts } from "../context/read-range";
import { withBlock } from "../context/prompts";
import { sentFound } from "../context/sent";
import type { TaskBoard } from "../tasks/board";
import type { Task } from "../tasks/types";
import { folderOf } from "./find-host";
import { T } from "../i18n";

/** Passages for these words anywhere in the vault but the note itself (AI-off folders never); `asked` = your question, which may name a note. */
export type FindNeeded = (note: string, words: string, asked: string) => Promise<FoundPart[]>;

/** What waits under a discussion: the passages found outside the range, to give or not. */
export interface NeedOffer { id: number; talk: number; words: string; parts: FoundPart[]; /** 「以后都不用问」 can be said here (the range is 自动). */ never?: true }

export interface NeedDeps {
  board(): TaskBoard;
  mayAsk(): boolean;
  /** AI is off where this note is (now). */
  aiOff(path: string): boolean;
  redraw(talk: number): void;
}

/** Is a passage inside the range chosen for the request? 自动 or a range not known is none: what is found is only offered. */
export function inRange(note: string, path: string, scope: string | undefined): boolean {
  if (scope === "folder") { const dir = folderOf(note); return !dir || path.startsWith(dir + "/"); }
  return scope === "vault";
}
const auto = (t: Task) => t.scope === undefined || t.scope === "auto";

const roundKey = (t: Task) => `${t.id}:${t.round}`;

export class TaskNeeds {
  readonly offers = new Map<number, NeedOffer>();
  /** The rounds looked for already: one that goes again with what was found (or without it) counts too, the next question does not. */
  private tried = new Set<string>();
  /** Set once the vault can be read (the box host does it); none = nothing is looked for. */
  finder?: FindNeeded;
  /** How many notes each range has, for the 「会读」 menu of a follow-up (set with the finder). */
  facts?: (note: string) => RangeFacts;
  /** Whether 自动 asks first (set with the finder; none = it does). */
  ask?: AskFirst;
  constructor(private d: NeedDeps) {}

  /** AI said what it lacks: look for it. Resolves once it is decided (for tests). */
  async needed(t: Task, words: string): Promise<void> {
    const find = this.finder;
    if (!find || this.tried.has(roundKey(t))) return;
    this.tried.add(roundKey(t));
    let got: FoundPart[] = [];
    try { got = await find(t.note, words, t.asking); } catch { got = []; }
    got = got.filter(p => !this.d.aiOff(p.path) && !t.read?.some(r => r.path === p.path && r.heading === p.heading));
    if (!got.length) return;
    const free = auto(t) && this.ask?.on() === false, inside = got.filter(p => inRange(t.note, p.path, t.scope) || (auto(t) && (free || p.named)));
    if (inside.length) { this.give(t, inside, words); return; }
    this.offers.set(t.talk, { id: t.id, talk: t.talk, words, parts: got.slice(0, 1), ...(this.ask && auto(t) ? { never: true as const } : {}) });
    this.d.redraw(t.talk);
  }

  /** An offer waits on this request. */
  waits(id: number): boolean { for (const o of this.offers.values()) if (o.id === id) return true; return false; }
  /** The offer under a discussion, if any (only while its request still waits on it). */
  offer(talk: number): NeedOffer | undefined {
    const o = this.offers.get(talk), t = o && this.d.board().get(o.id);
    if (o && (!t || t.state !== "ready" || !t.asked)) { this.offers.delete(talk); return undefined; }
    return o;
  }

  /** 「这个笔记库以后都不用问」, said under a discussion: this one goes too. */
  neverAsk(talk: number) { this.ask?.set(false); this.act(talk, true); }

  /** 带上 / 不带. False = it could not be asked again (AI off now, the request gone). */
  act(talk: number, give: boolean): boolean {
    const o = this.offer(talk), t = o && this.d.board().get(o.id);
    this.offers.delete(talk);
    if (!o || !t) { this.d.redraw(talk); return false; }
    return give ? this.give(t, o.parts, o.words) : this.without(t);
  }

  /** The request again, with the passages AI asked for. */
  private give(t: Task, found: FoundPart[], words: string): boolean {
    // as the settings are now (AI may have been turned off for a folder since it was found)
    const parts = found.filter(p => !this.d.aiOff(p.path));
    if (!parts.length || !this.d.mayAsk()) { this.d.redraw(t.talk); return false; }
    const prompt = withBlock(t.prompt, `You said you lacked: ${words}. The user's notes below were found for it.`) + foundBlock(parts);
    const before = t.read;
    t.read = [...(t.read ?? []), ...parts.map(p => ({ path: p.path, name: p.name, heading: p.heading }))]; // checked again right before sending
    if (!this.d.board().again(t.id, { mode: t.mode, prompt, source: t.source, request: t.asking, ...(t.quote ? { quote: t.quote } : {}), sent: [...(t.sent ?? []), ...sentFound(parts)] })) { t.read = before; return false; }
    this.tried.add(roundKey(t));
    this.d.redraw(t.talk);
    return true;
  }

  /** 不带: AI answers with what it was sent, a gap left where something is missing. */
  private without(t: Task): boolean {
    if (!this.d.mayAsk()) return false;
    const prompt = withBlock(t.prompt, "The user chose not to share more notes. Answer with only what was sent; leave a short placeholder such as [value?] where something is missing. Do not ask for more.");
    const ok = this.d.board().again(t.id, { mode: t.mode, prompt, source: t.source, request: t.asking, ...(t.quote ? { quote: t.quote } : {}) });
    if (ok) this.tried.add(roundKey(t));
    this.d.redraw(t.talk);
    return ok;
  }
}

/** 「文件夹外」 / 「文件夹「旧笔记」」: where a passage found outside the range is. */
export function whereOutside(note: string, path: string): string {
  const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "", mine = note.includes("/") ? note.slice(0, note.lastIndexOf("/")) : "";
  if (dir === mine) return T("这个文件夹里", "this folder");
  return dir ? T(`文件夹「${dir.replace(/^.*\//, "")}」`, `folder “${dir.replace(/^.*\//, "")}”`) : T("笔记库最外层", "the top of the vault");
}

