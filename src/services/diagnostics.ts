// 「复制诊断信息」 (code review 12-22): a few lines a user can paste into an issue when something goes wrong. Versions,
// the system, which kind of AI is chosen, how many discussions are kept, and the recent problems by code only
// (platform/trouble.ts). Never a note's text, a note's name, a path, a model name, an address or a key.
import type { Trouble } from "../platform/trouble";

export interface DiagnosticsFacts {
  version: string; obsidian: string; os: string; mobile: boolean;
  /** The chosen AI's kind (claude, codex, openai…, off) and whether its last check passed. */
  ai: string; aiReady: boolean | null;
  language: string; talks: number;
  /** Kept records whose content from a newer version was too long to carry along (discuss/extra.ts). */
  extrasLeft?: number;
  troubles: readonly Trouble[];
}

const two = (n: number) => String(n).padStart(2, "0");
const when = (t: number) => { const d = new Date(t); return `${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`; };
/** Only a short word-like name is copied (the AI's kind is one of a fixed few; anything else is not said). */
const word = (s: string) => (/^[a-z0-9-]{1,20}$/i.test(s) ? s : "other");
const ver = (s: string) => (/^[0-9A-Za-z.+-]{1,20}$/.test(s) ? s : "?");

export function diagnosticsText(f: DiagnosticsFacts): string {
  const lines = [
    `TeX Lantern ${ver(f.version)}`,
    `Obsidian ${ver(f.obsidian)} · ${word(f.os)}${f.mobile ? " (mobile)" : ""} · ${word(f.language)}`,
    `AI: ${word(f.ai)}${f.aiReady === null ? "" : f.aiReady ? " (checked)" : " (check failed)"}`,
    `Discussions kept: ${f.talks}`,
    ...(f.extrasLeft ? [`Records with too much from a newer version (that part was left out): ${f.extrasLeft}`] : []),
    f.troubles.length ? `Recent problems (${f.troubles.length}, newest last):` : "No problems noted this run.",
    ...f.troubles.map(t => `  ${when(t.at)}  ${word(t.where)}  ${t.code}`),
  ];
  return lines.join("\n");
}
