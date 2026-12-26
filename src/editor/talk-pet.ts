// The lantern bunny of the discussion box (design baseline 1.0: a quiet helper that comes out with its lantern only
// while the lantern works for you; it does not hop about and never speaks). It is only ever in an open discussion box,
// so it never shows while you write a plain note:
//   AI thinking      waits with its lantern, a light step       AI writing the answer   stands still
//   picking keys     follows the lit sentence, standing left of that line's start (never inside the sentence)
//   Space            its lantern glows                           Esc                     back to the corner, asleep
//   the answer back  a short glow                                the box closes          fades out
//   Enter            runs to the right of the cursor in the note, stays a moment, fades
//   animation off    (the setting, or the system reducing motion): a still picture in the corner, nothing moves
// It only ever follows: every key has done its work before the bunny hears of it (the "tl-pick" event, a class, the
// state of the discussion), each move replaces the one before (nothing queues), and picking and its light are the
// same with it still. The rules are petNext (no DOM: tests/pet.test.ts); the pictures are assets/bunny.
import type { EditorView } from "@codemirror/view";
import { platform } from "../platform";
import glow from "../../assets/bunny/glow.png";
import jump from "../../assets/bunny/jump.png";
import lantern from "../../assets/bunny/lantern.svg";
import runA from "../../assets/bunny/run-a.png";
import runB from "../../assets/bunny/run-b.png";
import sleep from "../../assets/bunny/sleep.png";
import stepA from "../../assets/bunny/step-a.png";
import stepB from "../../assets/bunny/step-b.png";

/** The frames the plugin carries (name → picture as a data address) and the icon of the box head (SVG text). */
export const PET_FRAMES: Readonly<Record<string, string>> = { "step-a": stepA, "step-b": stepB, jump, glow, "run-a": runA, "run-b": runB, sleep };
export const LANTERN_SVG: string = lantern;

export type PetPose = "stand" | "wait" | "jump" | "glow" | "sleep";
/** What the bunny goes by: AI is at work on this discussion (and already writing its answer), the keys are in its
 *  answers, how many answers it has. */
export interface PetFacts { busy: boolean; writing?: boolean; picking: boolean; answers: number }
export interface PetState {
  pose: PetPose;
  /** In the corner of the box, or at the lit item of the chosen answer. */
  at: "corner" | "item";
  /** How high it hops right now (px; 0 = it does not), and for how long this pose lasts before it rests (ms; 0 = it rests). */
  up: number; ms: number;
  busy: boolean; answers: number;
}
/** sync = the facts changed; step / jump / keep / drop = what a picking key did; esc = Esc in the answers;
 *  wake = any key or tap in the box; idle = nothing happened for a while; settle = a short pose is over. */
export type PetEvent = "sync" | "step" | "jump" | "keep" | "drop" | "esc" | "wake" | "idle" | "settle";

export const PET_START: PetState = { pose: "stand", at: "corner", up: 0, ms: 0, busy: false, answers: 0 };
/**
 * In its corner it sleeps (user, 12-18): whenever AI is not writing there and you are not picking, it falls asleep
 * this soon (ms): a second after its little jump for an answer that is back, or after a key woke it.
 */
export const PET_SLEEPS_AFTER = 1000;
/** No move of the bunny takes longer than this (ms). */
export const PET_MAX_MS = 300;

/** What the bunny does next. Every event gives its new state at once: a new one simply replaces a move under way. */
export function petNext(s: PetState, e: PetEvent, f: PetFacts): PetState {
  const at = f.picking ? "item" : "corner", rest: PetPose = f.busy && !f.writing && !f.picking ? "wait" : "stand";
  const to = (pose: PetPose, up = 0, ms = 0, where: PetState["at"] = at): PetState => ({ pose, at: where, up, ms, busy: f.busy, answers: f.answers });
  // Picking: it simply goes along to the lit line, no hops (baseline 1.0: "不蹦来蹦去")
  if (e === "step" || e === "jump" || e === "drop") return to("stand", 0, 0, "item");
  if (e === "keep") return to("glow", 0, 280, "item");
  if (e === "esc") return to("sleep", 0, 0, "corner");
  if (e === "idle") return s.ms || f.busy || f.picking || s.pose !== "stand" || s.at !== "corner" ? s : to("sleep");
  if (e === "wake") return s.pose === "sleep" ? to(rest) : s;
  if (e === "settle") return to(rest);
  // The answer is back: a short glow (not while you are picking, and not for a request that failed or was stopped)
  if (s.busy && !f.busy && !f.picking && f.answers > s.answers) return to("glow", 0, 300);
  if (s.pose === "sleep" && !f.busy && !f.picking) return to("sleep");
  if (s.ms && s.at === at) return { ...s, busy: f.busy, answers: f.answers }; // in the middle of a hop: it goes on
  return to(rest);
}

const SIZE = 28;

/** The lantern in the head of an open box (the mark that breathes while AI works). */
export function lanternMark(el: HTMLElement) {
  const svg = typeof DOMParser === "undefined" ? null : new DOMParser().parseFromString(LANTERN_SVG, "image/svg+xml").documentElement;
  if (svg && svg.nodeName.toLowerCase() === "svg") el.appendChild(el.ownerDocument.importNode(svg, true));
  else el.setText("✦");
}

function petEl(): HTMLElement {
  const el = createDiv({ cls: "tl-pet", attr: { "aria-hidden": "true" } });
  const hop = el.createDiv({ cls: "tl-pet-hop" });
  for (const [name, src] of Object.entries(PET_FRAMES)) hop.createEl("img", { cls: "tl-pet-f is-" + name, attr: { src, alt: "", draggable: "false" } });
  el.dataset.pose = "stand";
  return el;
}

class Pet {
  private s = PET_START;
  private settle = 0;
  private idle = 0;
  private hop?: Animation;
  /** The answer it stood at last: it glides only up and down the free strip of one answer, anywhere else it is simply there. */
  private last: HTMLElement | null = null;
  private facts: PetFacts = { busy: false, picking: false, answers: 0 };
  /** Where it stood last in the note (the scroller's own coordinates), for fading out when the box closes. */
  seen?: { sc: HTMLElement; x: number; y: number; pose: PetPose };
  constructor(readonly dom: HTMLElement, readonly el: HTMLElement) {}

  /** Something happened. The facts are read fresh; the bunny shows its new state at once. */
  on(e: PetEvent, facts?: Pick<PetFacts, "busy" | "writing" | "answers">) {
    this.facts = { ...this.facts, ...facts, picking: this.dom.hasClass("is-picking") };
    const was = this.s, to = petNext(was, e, this.facts);
    this.s = to;
    // A picking key starts its hop afresh each time; anything else only shows when the pose itself changed
    if (e === "step" || e === "jump" || e === "keep" || e === "drop" || to.pose !== was.pose || to.ms !== was.ms) this.show();
    // Asleep only after a while with nothing going on: every event starts the wait anew
    window.clearTimeout(this.idle);
    if (!to.ms && to.pose === "stand" && to.at === "corner") this.idle = window.setTimeout(() => { if (this.el.isConnected) this.on("idle"); }, PET_SLEEPS_AFTER);
    if (to !== was) this.place(); // a key that changes nothing for it (typing in the line) costs nothing
  }

  private show() {
    const { el, s } = this, hopper = el.firstElementChild;
    el.dataset.pose = s.pose;
    window.clearTimeout(this.settle);
    this.hop?.cancel();
    this.hop = s.up && hopper?.animate ? hopper.animate([{ transform: "translateY(0)" }, { transform: `translateY(-${s.up}px)` }, { transform: "translateY(0)" }], { duration: s.ms, easing: "ease-out" }) : undefined;
    if (s.ms) this.settle = window.setTimeout(() => { if (el.isConnected) this.on("settle"); }, s.ms);
  }

  /** Where it stands: left of the lit item (kept inside the part of the conversation you see), or in its corner. */
  place() {
    const { dom, el } = this, box = el.parentElement;
    if (!box || !el.isConnected) return;
    const b = box.getBoundingClientRect();
    const lit = this.s.at === "item" ? dom.querySelector<HTMLElement>(".tl-talk-round.is-picked .tl-talk-s.is-lit") : null;
    const a = lit?.closest<HTMLElement>(".tl-talk-a"), body = dom.querySelector<HTMLElement>(".tl-talk-body"), slot = dom.querySelector<HTMLElement>(".tl-talk-pet");
    let x = 0, y = 0;
    if (lit && a && body) {
      const r = lit.getClientRects()[0] ?? lit.getBoundingClientRect(), v = body.getBoundingClientRect();
      x = a.getBoundingClientRect().left - b.left + 1;
      y = Math.min(Math.max(r.top + Math.min(r.height, 26) / 2 - SIZE / 2, v.top), v.bottom - SIZE) - b.top;
    } else if (slot) {
      const r = slot.getBoundingClientRect();
      x = r.left - b.left + (r.width - SIZE) / 2;
      y = r.bottom - SIZE - b.top;
    } else return;
    const here = lit && a && body ? a : null;
    el.toggleClass("is-snap", !here || here !== this.last); // never gliding across words
    this.last = here;
    el.setCssProps({ "--tl-pet-x": `${Math.round(x)}px`, "--tl-pet-y": `${Math.round(y)}px` });
    const sc = dom.closest<HTMLElement>(".cm-scroller");
    if (sc) { const r = sc.getBoundingClientRect(); this.seen = { sc, x: b.left + x - r.left + sc.scrollLeft, y: b.top + y - r.top + sc.scrollTop, pose: this.s.pose }; }
    // Shown, and moving smoothly, only from its first place on (it never flies in from the box's corner)
    if (!el.hasClass("is-set")) window.setTimeout(() => el.addClass("is-set"), 0);
  }

  /** Out of sight for a moment (its double is running to the note), then back in its corner. */
  away(ms: number) {
    this.el.addClass("is-away");
    window.setTimeout(() => this.el.removeClass("is-away"), ms);
  }
}

const pets = new WeakMap<HTMLElement, Pet>();

/** Puts the bunny into an open box (once per box; `box` is the framed part it moves in). */
export function petIn(dom: HTMLElement, box: HTMLElement) {
  const pet = new Pet(dom, box.appendChild(petEl()));
  pets.set(dom, pet);
  dom.addClass("has-pet");
  const later = (e: PetEvent) => () => window.setTimeout(() => pet.on(e), 0);
  dom.addEventListener("focusin", later("sync"));
  dom.addEventListener("focusout", later("sync"));
  // Awake at once with any key or tap in the box (not while an input method is choosing)
  dom.addEventListener("keydown", e => { if (!e.isComposing && e.key !== "Process") pet.on("wake"); }, true);
  // (not by a finger: a tap that picks nothing leaves it asleep, one that keeps a sentence brings it there)
  if (!platform.touch) dom.addEventListener("pointerdown", () => pet.on("wake"), true);
  dom.addEventListener("tl-pick", e => { const what = (e as CustomEvent<{ what?: string }>).detail?.what; if (what === "step" || what === "jump" || what === "keep" || what === "drop" || what === "esc") pet.on(what); });
  box.querySelector(".tl-talk-body")?.addEventListener("scroll", () => pet.place(), { passive: true });
}

/** The box was drawn again: the bunny goes by what the discussion is doing now. */
export function petSync(dom: HTMLElement, busy: boolean, answers: number, writing = false) {
  const pet = pets.get(dom);
  if (!pet) return;
  if (dom.isConnected) pet.on("sync", { busy, writing, answers });
  else window.setTimeout(() => pet.on("sync", { busy, writing, answers }), 0);
  window.requestAnimationFrame(() => pet.place()); // once more when the answers are laid out and scrolled to their place
}

/**
 * The box is gone from the note (the widget was destroyed): when it closed (no box of the same discussion with a
 * bunny took its place), a double of the bunny fades out where it stood. Nothing waits for it.
 */
export function petFade(dom: HTMLElement) {
  const seen = pets.get(dom)?.seen, talk = dom.dataset.talk;
  if (!seen || !talk) return;
  window.requestAnimationFrame(() => {
    const { sc } = seen;
    if (!sc.isConnected || sc.querySelector(`.tl-talk.has-pet[data-talk="${talk}"]`)) return;
    const el = petEl();
    el.addClass("is-fade");
    el.dataset.pose = seen.pose === "wait" ? "stand" : seen.pose;
    el.setCssProps({ "--tl-pet-x": `${Math.round(seen.x)}px`, "--tl-pet-y": `${Math.round(seen.y)}px` });
    sc.appendChild(el);
    el.getBoundingClientRect();
    el.addClass("is-gone");
    window.setTimeout(() => el.remove(), 400);
  });
}

/**
 * Put into note, with the bunny: `put` does the work first (true = it went in); then a double of the bunny runs
 * from where it stood to the right of the cursor in the note, stays a moment and fades. Nothing waits for it.
 */
export function petRun(view: EditorView, dom: HTMLElement, put: () => boolean): boolean {
  const pet = pets.get(dom), from = pet?.el.getBoundingClientRect();
  const ok = put();
  if (!ok || !pet || !from || !from.width) return ok;
  pet.away(1300);
  window.setTimeout(() => {
    const sc = view.scrollDOM, to = sc?.isConnected ? view.coordsAtPos(view.state.selection.main.head) : null;
    if (!to) return;
    sc.querySelectorAll(".tl-pet.is-runner").forEach(el => el.remove());
    const s = sc.getBoundingClientRect(), el = petEl();
    const at = (x: number, y: number) => el.setCssProps({ "--tl-pet-x": `${Math.round(x - s.left + sc.scrollLeft)}px`, "--tl-pet-y": `${Math.round(y - s.top + sc.scrollTop)}px` });
    el.addClass("is-runner");
    el.dataset.pose = "run";
    at(from.left, from.top);
    sc.appendChild(el);
    el.getBoundingClientRect(); // it starts from where the bunny stood
    el.addClass("is-go");
    at(Math.min(to.right + 4, s.right - SIZE - 2), (to.top + to.bottom) / 2 - SIZE / 2);
    window.setTimeout(() => { el.dataset.pose = "stand"; }, PET_MAX_MS);
    window.setTimeout(() => el.addClass("is-gone"), PET_MAX_MS + 650);
    window.setTimeout(() => el.remove(), PET_MAX_MS + 650 + 320);
  }, 0);
  return ok;
}
