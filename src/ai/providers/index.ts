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

/** For add-on packs or future plugins: add a backend at runtime. */
export function registerProvider(p: AiProvider) {
  const i = providers.findIndex(x => x.id === p.id);
  if (i >= 0) providers.splice(i, 1, p); else providers.push(p);
}
