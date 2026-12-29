// One second look as a request, and its reply read back (services/review.ts sends it; the comparison with real AI uses the
// very same). There are two forms of it: context/review-ask.ts says how they differ.
import { type Form, readReview, reviewPrompt } from "../context/review-ask";
import type { ReviewItem } from "../core/review";
import type { Stated } from "../tasks/review-items";
import { type Material, type Piece, givenOf, judged } from "./review-judge";

/**
 * The form that is used. The user's rule: the short one only if it finds as many faults and lets no more through. Compared
 * with real AI on 12-28 (Sonnet, 28 requests each, 14 papers): of 108 wrong statements both marked 106 and gave none a ✓;
 * the short one took 24 s instead of 45 and wrote half as much.
 */
export const FORM: Form = "short";

export interface ReviewRequest {
  prompt: string;
  /** What the reply says of each statement; more = the statements it did not get to. */
  read(reply: string): { items: ReviewItem[]; more: number };
}

export function reviewRequest(docs: readonly Material[], stated: readonly Stated[], o: { asked?: string; said?: readonly string[]; form?: Form } = {}): ReviewRequest {
  const form = o.form ?? FORM, pieces: Piece[] | undefined = form === "short" ? [] : undefined;
  const prompt = reviewPrompt({ given: docs.map((d, i) => givenOf(d, pieces, i)), stated, form, ...(o.asked ? { asked: o.asked } : {}), ...(o.said ? { said: o.said } : {}) });
  return {
    prompt,
    read: reply => {
      const said = readReview(reply);
      return { items: judged(said, stated, docs, { ...(pieces ? { pieces } : {}), own: [...(o.said ?? []), o.asked ?? ""] }), more: stated.filter(s => !said.has(s.k)).length };
    },
  };
}
