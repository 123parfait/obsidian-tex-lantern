// The versions a table or a drawing of a discussion went through, and which steps between them were yours (0.5.5):
// what AI wrote as it went into the note, how it stood when the next question was asked, how it stands now. No editor here.
import { type HandStep, type Hands, asksBack } from "../core/hand-changes";
import { type ThingText, thingText } from "../core/thing-text";
import type { KeptRound } from "./round-format";
import { stood } from "./to-note";

type Said = Pick<KeptRound, "request" | "answer" | "taken" | "marks" | "saw" | "put" | "asked">;

/** The thing as it went into the note last (undefined = none of these rounds did). */
export function lastPut(rounds: readonly Said[], kind: ThingText): string | undefined {
  for (let i = rounds.length - 1; i >= 0; i--) { const r = rounds[i], t = r.taken && !r.asked ? thingText(stood(r), kind) : undefined; if (t !== undefined) return t; }
  return undefined;
}

/** How the thing stood when this was asked, to keep with the round: only when it is not simply what went in last. */
export function sawNow(rounds: readonly Said[], kind: ThingText, text: string): string | undefined {
  const now = thingText(text, kind);
  return now === undefined || now === lastPut(rounds, kind) ? undefined : now;
}

/** What you changed by hand in it, up to `now`; the answer looked at is that of round `at`. */
export function handSteps(rounds: readonly Said[], at: number, kind: ThingText, now: string): Hands {
  const steps: HandStep[] = [], asked = rounds[at]?.request ?? "";
  let cur: string | undefined, late = false;
  const to = (text: string | undefined) => { if (text !== undefined && cur !== undefined && text !== cur) steps.push({ was: cur, is: text, ...(late ? { late: true as const } : {}) }); cur = text ?? cur; };
  rounds.forEach((r, i) => {
    to(r.saw);
    if (i === at) late = true;
    if (!r.taken || r.asked) return;
    // What went in is not what AI wrote: you had changed it meanwhile, or did not take all of it. That was your doing too
    if (r.put !== undefined) { const wrote = thingText(r.answer, kind), put = thingText(r.put, kind); if (wrote !== undefined && put !== undefined && wrote !== put) steps.push({ was: wrote, is: put }); }
    cur = thingText(stood(r), kind) ?? cur;
  });
  to(now);
  return { steps: asksBack(asked) ? steps.filter(s => s.late) : steps, asked };
}
