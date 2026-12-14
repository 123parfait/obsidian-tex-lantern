// English hints for suggestions made with details in them (sizes, selected text), by id + text.
// Every rule writes its hint in Chinese; this keeps the matching English for the same suggestion.
import type { Suggestion } from "../../core";

const EN = new Map<string, string>();
export const rememberEn = (s: Suggestion, en: string) => { if (EN.size > 300) EN.clear(); EN.set(s.id + "\n" + s.insert, en); return s; };
export const intentEn = (s: Suggestion) => EN.get(s.id + "\n" + s.insert) ?? null;
