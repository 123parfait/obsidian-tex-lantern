// The parts of an open discussion's conversation that are not its rounds (talk-rounds.ts draws those): the question
// at work and its answer so far, the follow-up that waits, a first request that failed, and what AI read in pictures.
import type { EditorView } from "@codemirror/view";
import { splitAsk } from "../context/ask-options";
import { T } from "../i18n";
import { platform } from "../platform";
import { keyHint } from "./ask-found";
import { aiHintText, aiShortText } from "../i18n/ai-errors";
import type { TalkView } from "../services/task-talks";
import { TalkBlockHost, tap } from "./talk-block";
import { drawStream, streamDone } from "./talk-stream";

export interface Ctx { dom: HTMLElement; body: HTMLElement; view: EditorView; talk: number; v: TalkView; host: TalkBlockHost }
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + "…" : s);
export const oneLine = (s: string, n: number) => clip(s.replace(/\s+/g, " ").trim(), n);
const copy = (text: string) => void navigator.clipboard?.writeText(text);

/** The question at work (shown the moment you ask it), its answer so far, and the follow-up that waits for it. */
export function drawLive(c: Ctx) {
  const { v, body, host, talk } = c, l = v.live;
  const follows = !!l && (l.loose || l.round > 0), busy = !!l && (l.state === "running" || l.state === "queued");
  const asked = v.rounds[v.rounds.length - 1], picked = !!l && !!asked?.asked && splitAsk(asked.answer).options.includes(l.asking); // one of the answers AI offered
  if (!busy) streamDone(talk); // the answer is whole: drawn as an answer now
  if (l && follows && busy) {
    const row = body.createDiv({ cls: "tl-talk-round is-now" });
    if (c.dom.hasClass("in-tab")) row.createDiv({ cls: "tl-tab-q", text: l.asking }); else row.createDiv({ cls: "tl-talk-q", text: "↳ " + l.asking });
    if (l.quote) row.createDiv({ cls: "tl-talk-quoted", text: "❝ " + oneLine(l.quote, 120) });
    if (l.partial) drawStream(row, talk, `${l.id}|${l.round}`, l.partial);
    else row.createDiv({ cls: "tl-talk-wait", text: l.state === "queued" ? T("● 排队中…", "● waiting…") : picked ? T(`● 正在按「${l.asking}」写……`, `● Writing with “${l.asking}”…`) : T("● 等回答…", "● waiting for the answer…") });
  } else if (l && busy && l.partial) drawStream(body, talk, `${l.id}|${l.round}`, l.partial);
  // The first request failed: said in a word, tried again from here or with Tab on its line
  if (l && !follows && l.state === "failed") {
    const row = body.createDiv({ cls: "tl-talk-held" });
    row.createSpan({ cls: "tl-talk-why", text: aiShortText(l.error), attr: { "aria-label": aiHintText(l.error).replace(/^⚠\s*/, "") } });
    tap(row.createSpan({ cls: "tl-talk-link", text: T("重试", "Try again") }), () => host.again(talk));
    if (!platform.touch) keyHint(row, "", T("Enter 重试 · Esc 回正文", "Enter: try again · Esc: back to the note"));
  }
  if (v.queued !== undefined) {
    const row = body.createDiv({ cls: "tl-talk-queued" });
    row.createSpan({ cls: "tl-talk-queued-q", text: "↳ " + oneLine(v.queued, 80) });
    row.createSpan({ cls: "tl-talk-why", text: T("排队中", "waiting") });
    tap(row.createSpan({ cls: "tl-talk-x", text: "×", attr: { "aria-label": T("不问了", "Do not ask it") } }), () => host.unqueue(talk));
  }
}

/** What AI read in the pictures: folded, to check its readings; never put into the note. */
export function drawSeen(c: Ctx) {
  if (!c.v.seen) return;
  const box = c.body.createEl("details", { cls: "tl-talk-seen" });
  const sum = box.createEl("summary", { text: T("图里读到的", "Read in the pictures") });
  tap(sum.createSpan({ cls: "tl-talk-link", text: T("复制", "Copy") }), () => copy(c.v.seen));
  // AI writes "Read:" / "Inferred:" (context/images.ts): said in your language here
  box.createDiv({ cls: "tl-talk-seen-text", text: c.v.seen.replace(/^\s*Read\s*[:：]/gim, T("读到的：", "Read:")).replace(/^\s*Inferred\s*[:：]/gim, T("推断的：", "Inferred:")) });
}

