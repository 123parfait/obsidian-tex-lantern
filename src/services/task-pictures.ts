// Pictures that go with a deep request (";;;" only). Which ones go is worked out in the context layer
// (context/images.ts); here they are decided on when the request is sent (your choice on the line under it, or the
// setting), loaded while it waits in line, and put with it when it runs. A program or service that says it cannot
// take pictures gets the request once more without them, told only how many there are (and it is remembered).
// The pictures go with the first answer of a request only: later rounds use what AI read in them ("<seen>").
import type { AskImage } from "../ai/provider";
import type { AiPick } from "../ai/which";
import { NO_IMAGES } from "../ai/provider";
import { Embed, picturesNear, picturesText } from "../context/images";
import { withBlock } from "../context/prompts";
import type { NoteText } from "../context/request";
import type { CoachSettings } from "../settings/settings";

/** What you chose on the line under a ";;;" request: send them this time, send them from now on, or not this time. */
export type PicsChoice = "once" | "always" | "none";

/** What the app gives for pictures (none of it on a phone without them: then they are only named). */
export interface PictureHost {
  settings(): CoachSettings;
  saveSoon(): void;
  /** Reads the pictures of a note that can be sent (made small enough); one that cannot be read is left out. */
  loadPictures?(note: string, embeds: readonly Embed[]): Promise<AskImage[]>;
  /** The AI in use can see pictures: true, false, or undefined = not known yet (then they are tried). */
  seesPictures?(): boolean | undefined;
  /** This AI said it cannot take pictures: remembered, so they are not sent to it again (ai = the one asked, if another is in use by now). */
  cannotSee?(ai?: AiPick): void;
  chosenAi?(): AiPick;
}

/** The pictures near a request: which go, which are only named, and that the AI in use cannot see them (blind). */
export interface PicturePlan { send: Embed[]; skip: Embed[]; blind: boolean }

const names = (e: readonly Embed[]) => e.map(x => x.link);
const PASTED = "pasted by the user with this question";

export class TaskPictures {
  /** Pictures being read for requests that have not run yet (task id → pictures). */
  private waiting = new Map<number, { plan: PicturePlan; load: Promise<AskImage[]> }>();
  /** Pictures pasted into a discussion box: they go with the next answer of that request (any round). */
  private pasted = new Map<number, AskImage[]>();
  constructor(private host: PictureHost) {}

  /** How the setting stands when nothing was chosen on the line: "ask" = they do not go until you say so. */
  private wanted(choice?: PicsChoice): boolean {
    const s = this.host.settings();
    if (choice === "always" && s.aiImages !== "always") { s.aiImages = "always"; this.host.saveSoon(); }
    return choice ? choice !== "none" : s.aiImages === "always";
  }

  /** What goes with a deep request at [at, to) (null = no pictures near it). */
  plan(doc: NoteText, at: number, to: number, choice?: PicsChoice): PicturePlan | null {
    const near = picturesNear(doc, at, to);
    if (!near.send.length && !near.skip.length) return null;
    const no = choice === "none" || (!choice && this.host.settings().aiImages === "never");
    // An AI known not to see pictures: nothing to choose, they are only named (unless you said no pictures at all)
    if (!no && this.host.seesPictures?.() === false) return { send: near.send, skip: near.skip, blind: true };
    if (!this.wanted(choice) || !this.host.loadPictures) return { send: [], skip: [...near.send, ...near.skip], blind: false };
    return { ...near, blind: false };
  }

  /** A deep request was sent: its pictures are read now, while it waits for its turn. */
  start(id: number, note: string, plan: PicturePlan | null) {
    if (!plan) return;
    const load = plan.send.length && !plan.blind && this.host.loadPictures ? this.host.loadPictures(note, plan.send).catch(() => []) : Promise.resolve([]);
    this.waiting.set(id, { plan, load });
  }

  /** Pictures pasted into a discussion box go with the next answer of request `id` (none = that round has no pictures). */
  attach(id: number, pics?: AskImage[]) { if (pics?.length) this.pasted.set(id, pics); else this.pasted.delete(id); }

  forget(id: number) { this.waiting.delete(id); this.pasted.delete(id); }
  clear() { this.waiting.clear(); this.pasted.clear(); }

  /** A round with pictures you pasted: an AI known not to see them only hears of them; a refusal resends without. */
  private async withPasted(prompt: string, pics: AskImage[], go: (prompt: string, images?: AskImage[]) => Promise<string>): Promise<string> {
    const ai = this.host.chosenAi?.(), names = pics.map(p => p.name), blind = () => go(withBlock(prompt, picturesText([], [], names, PASTED)));
    if (this.host.seesPictures?.() === false) return blind();
    try { return await go(withBlock(prompt, picturesText(names, [], [], PASTED)), pics); } catch (e) {
      if (!(e instanceof Error) || e.message !== NO_IMAGES) throw e;
      this.host.cannotSee?.(ai);
      return blind();
    }
  }

  /**
   * Runs a request with its pictures (go = send prompt and pictures). Only its first answer gets them; a retry of a
   * failed first answer gets them again.
   */
  async run(id: number, round: number, prompt: string, go: (prompt: string, images?: AskImage[]) => Promise<string>): Promise<string> {
    const pasted = this.pasted.get(id), ai = this.host.chosenAi?.();
    // They are let go once the answer is back: a round that failed is tried again with them
    if (pasted) { this.waiting.delete(id); const answer = await this.withPasted(prompt, pasted, go); this.pasted.delete(id); return answer; }
    const w = this.waiting.get(id);
    if (!w || round > 0) { this.waiting.delete(id); return go(prompt); }
    const images = await w.load, got = new Set(images.map(i => i.name));
    const unread = w.plan.blind ? [] : names(w.plan.send).filter(n => !got.has(n));
    const skipped = [...unread, ...names(w.plan.skip)], blind = w.plan.blind ? names(w.plan.send) : [];
    try {
      const answer = await go(withBlock(prompt, picturesText([...got], skipped, blind)), images.length ? images : undefined);
      this.waiting.delete(id);
      return answer;
    } catch (e) {
      if (!(e instanceof Error) || e.message !== NO_IMAGES || !images.length) throw e;
      // It said it cannot take pictures: once more without them, only named; and not sent to it again
      this.host.cannotSee?.(ai);
      this.waiting.set(id, { plan: { send: w.plan.send, skip: w.plan.skip, blind: true }, load: Promise.resolve([]) });
      const answer = await go(withBlock(prompt, picturesText([], skipped, [...got])));
      this.waiting.delete(id);
      return answer;
    }
  }
}
