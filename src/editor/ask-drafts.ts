// A question not sent, kept per note.
import { loadLocal, saveLocal } from "../platform/vault-local";

// Kept while Obsidian runs, and in this device's storage for this vault only (so a crash keeps it).
const DRAFT_KEY = "tex-lantern-ask-drafts";
const drafts = new Map<string, string>();
let draftsLoaded = false;
function loadDrafts() {
  if (draftsLoaded) return;
  draftsLoaded = true;
  const o = loadLocal<Record<string, unknown>>(DRAFT_KEY) ?? {};
  for (const k in o) { const v = o[k]; if (typeof v === "string") drafts.set(k, v); }
}
function saveDrafts() { saveLocal(DRAFT_KEY, drafts.size ? Object.fromEntries([...drafts].slice(-50)) : null); }
/** 清除: every question not sent goes. */
export function forgetDrafts() { drafts.clear(); draftsLoaded = true; saveLocal(DRAFT_KEY, null); }
/** Only signs (";；") and spaces: not a question, never a draft. */
export const onlySigns = (text: string) => text.replace(/[\s;；]/g, "") === "";
export function draftOf(note: string): string { loadDrafts(); return drafts.get(note) ?? ""; }
export function setDraft(note: string, text: string) { loadDrafts(); if (!onlySigns(text)) drafts.set(note, text); else drafts.delete(note); saveDrafts(); }
