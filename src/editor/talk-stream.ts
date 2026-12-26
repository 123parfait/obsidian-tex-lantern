// An answer while AI is still writing it (user 12-19: "写完一块，渲染一块"): what is whole so far (paragraphs, closed
// $$ formulas and code blocks) is drawn rendered, each piece once; the piece still being written, and a formula not
// closed yet, stay as plain text. New text is looked at every half second at most. If drawing gets slow, that answer
// goes back to plain text. Nothing here moves the cursor or scrolls.
import { canRenderPreview, renderPreviewInto } from "./widget";

/** How often the rendered part may grow, and how long one piece may take to draw before it goes back to plain text. */
export const STREAM_EVERY = 500, STREAM_SLOW = 40;

/**
 * How much of a text being written is whole: up to the end of the last blank line or closing fence line ($$, ```)
 * that is outside any $$ or ``` block. The rest (the paragraph still being written, an open block) is not.
 */
export function wholePart(text: string): number {
  let cut = 0, inMath = false, fence = "", at = 0;
  const lines = text.split("\n");
  // The last line has no line break yet: it is still being written
  for (let i = 0; i < lines.length - 1; i++) {
    const line = lines[i], t = line.trim(), end = at + line.length + 1;
    at = end;
    if (fence) { if (t.startsWith(fence)) { fence = ""; cut = end; } continue; }
    const f = /^(`{3,}|~{3,})/.exec(t);
    if (f && !inMath) { fence = f[1]; continue; }
    if (t === "$$") { inMath = !inMath; if (!inMath) cut = end; continue; }
    if (inMath) { if (t.endsWith("$$")) { inMath = false; cut = end; } continue; }
    if (t.startsWith("$$")) { if (t.length > 4 && t.endsWith("$$")) cut = end; else inMath = true; continue; }
    if (!t) cut = end;
  }
  return cut;
}

interface Kept { key: string; done: string; el: HTMLElement; at: number; plain: boolean }
const kept = new Map<number, Kept>();

/** Forget the drawn part of a discussion (its answer is in, or it went). */
export function streamDone(talk: number) { kept.delete(talk); }

/**
 * The answer so far, into `box`: the whole part rendered (kept between redraws, so each piece is drawn once), the
 * rest as text. key = which answer this is (a new round starts again).
 */
export function drawStream(box: HTMLElement, talk: number, key: string, text: string, now = Date.now()) {
  let k = kept.get(talk);
  if (!k || k.key !== key || !text.startsWith(k.done)) { k = { key, done: "", el: createDiv({ cls: "tl-talk-run-done" }), at: 0, plain: !canRenderPreview() }; kept.set(talk, k); }
  if (k.plain) { box.createDiv({ cls: "tl-talk-run", text: clip(text) }); return; }
  const whole = wholePart(text);
  if (whole > k.done.length && now - k.at >= STREAM_EVERY) {
    const piece = text.slice(k.done.length, whole);
    const t0 = performance.now();
    if (piece.trim()) void renderPreviewInto(k.el.createDiv({ cls: "tl-talk-run-piece" }), { md: piece.trim() });
    k.done = text.slice(0, whole);
    k.at = now;
    // Too slow to draw while you write: plain text from here on, for this answer
    if (performance.now() - t0 > STREAM_SLOW) { k.plain = true; box.createDiv({ cls: "tl-talk-run", text: clip(text) }); return; }
  }
  const run = box.createDiv({ cls: "tl-talk-run is-stream" });
  run.appendChild(k.el);
  const rest = text.slice(k.done.length);
  if (rest) run.createDiv({ cls: "tl-talk-run-rest", text: clip(rest) });
}

const clip = (s: string, n = 4000) => (s.length > n ? s.slice(0, n) + "…" : s);
