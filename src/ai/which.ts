// Which AI is meant, as one word: "claude", "codex", "acp|copilot", "openai|https://api.deepseek.com". Several places
// keep something for each AI apart (its program and models in the settings, today's usage, its quota); they all use this
// word. A web service is told apart by its address, a command-line AI behind ACP by its program. No Obsidian here.
import { apiBase } from "./providers/openai-services";

/** Everything that says which AI answers, and how: the fields of the settings with the same names. */
export interface AiPick { aiBackend: string; aiCommand: string; aiModel: string; aiModelDeep: string | null; aiBaseUrl: string }
export const pickOf = (s: AiPick): AiPick => ({ aiBackend: s.aiBackend, aiCommand: s.aiCommand, aiModel: s.aiModel, aiModelDeep: s.aiModelDeep, aiBaseUrl: s.aiBaseUrl });

/** A program on this computer (not a web service, and not "off"). */
export const isProgram = (id: string) => !!id && id !== "off" && id !== "openai";

/** The name of the program a launch line starts, without folder and ending ("C:\tools\gemini.cmd --acp" → "gemini"). */
export function programIn(line: string): string {
  const exe = line.trim().match(/^"([^"]*)"|^\S+/);
  return (exe?.[1] ?? exe?.[0] ?? "").replace(/^.*[\\/]/, "").replace(/\.(exe|cmd|bat|ps1|js)$/i, "").toLowerCase();
}

export function aiKey(p: Pick<AiPick, "aiBackend" | "aiModel" | "aiBaseUrl" | "aiCommand">): string {
  if (p.aiBackend === "openai") return "openai|" + (apiBase(p.aiBaseUrl) ?? "");
  // ACP: the model box names the program, unless a launch line of your own is given
  if (p.aiBackend === "acp") return "acp|" + (programIn(p.aiCommand) || p.aiModel || "gemini");
  return p.aiBackend;
}
