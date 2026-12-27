// Questions not sent, kept per note, newest first: what you wrote, and (while Obsidian runs) what it was with it: its
// kind, where it reads, the passages you put on it. Each box keeps its own, so a second question never takes the
// place of the first one.
import type { FoundPart } from "../context/find-parts";
import type { RefScope } from "../context/scope";
import { loadLocal, saveLocal } from "../platform/vault-local";
import type { ThinkPick } from "../tasks/types";

/** One question not sent. `box` = the box it is written in (below 0: from before this start). */
export interface Draft { box: number; text: string; deep?: boolean; scope?: RefScope; think?: ThinkPick; own?: readonly FoundPart[]; /** Notes (paths) you took out of it. */ out?: readonly string[] }

// Kept while Obsidian runs, the words also in this device's storage for this vault only (so a crash keeps them).
const DRAFT_KEY = "tex-lantern-ask-drafts";
/** At most this many a note, and this many notes. */
const PER_NOTE = 5, NOTES = 50;
const drafts = new Map<string, Draft[]>();
let draftsLoaded = false, old = 0;
function loadDrafts() {
  if (draftsLoaded) return;
  draftsLoaded = true;
  const o = loadLocal<Record<string, unknown>>(DRAFT_KEY) ?? {};
  for (const k in o) {
    const texts = (Array.isArray(o[k]) ? o[k] : [o[k]]).filter((t): t is string => typeof t === "string" && !onlySigns(t)); // (one string: 0.5.2 and older)
    if (texts.length) drafts.set(k, texts.slice(0, PER_NOTE).map(text => ({ box: --old, text })));
  }
}
function saveDrafts() { saveLocal(DRAFT_KEY, drafts.size ? Object.fromEntries([...drafts].slice(-NOTES).map(([k, l]) => [k, l.map(d => d.text)])) : null); }
/** 清除: every question not sent goes. */
export function forgetDrafts() { drafts.clear(); draftsLoaded = true; saveLocal(DRAFT_KEY, null); }
/** Only signs (";；") and spaces: not a question, never a draft. */
export const onlySigns = (text: string) => text.replace(/[\s;；]/g, "") === "";
/** The newest question not sent in this note, but not the one being written in `box`. */
export function lastDraft(note: string, box = 0): Draft | undefined { loadDrafts(); return drafts.get(note)?.find(d => d.box !== box); }
export const draftOf = (note: string, box = 0): string => lastDraft(note, box)?.text ?? "";
/** What is written in a box now ("" = nothing any more: sent, or taken out). */
export function setDraft(note: string, d: Draft) {
  loadDrafts();
  const rest = (drafts.get(note) ?? []).filter(x => x.box !== d.box && x.text !== d.text), all = onlySigns(d.text) ? rest : [d, ...rest].slice(0, PER_NOTE);
  drafts.delete(note); // the note used last stands last
  if (all.length) drafts.set(note, all);
  saveDrafts();
}
