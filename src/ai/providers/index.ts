// All AI backends. Add a new one here after writing its file.
import { AiProvider } from "../provider";
import { claude } from "./claude";
import { codex } from "./codex";
import { openai } from "./openai";
import { acp } from "./acp";
import { platform } from "../../platform";

const providers: AiProvider[] = [claude, codex, openai, acp];

/** The backends this device can use: on phones and tablets only web services (no program can be started there). */
export const listProviders = (): readonly AiProvider[] => platform.cli ? providers : providers.filter(p => p.http);
export const getProvider = (id: string): AiProvider | undefined => listProviders().find(p => p.id === id);

/** The name and the usage page of an AI, by its word (ai/which.ts): also of one this device cannot run (a phone shows what the computer used). */
export function aboutAi(key: string): { title: string; page: string | null } {
  const cut = key.indexOf("|"), id = cut < 0 ? key : key.slice(0, cut), p = providers.find(x => x.id === id);
  return p?.about?.(cut < 0 ? "" : key.slice(cut + 1)) ?? { title: p?.name ?? id, page: null };
}

/** For add-on packs or future plugins: add a backend at runtime. */
export function registerProvider(p: AiProvider) {
  const i = providers.findIndex(x => x.id === p.id);
  if (i >= 0) providers.splice(i, 1, p); else providers.push(p);
}
