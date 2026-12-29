// 「额度」: what is left at each AI that is set up here (user 12-27). Asked only when the card is open, all of them at
// once and each with its own time limit, so a slow or broken one holds nothing up; not again within five minutes, and
// by hand not faster than every 20 seconds (Claude Code's service refuses when it is asked too often). What cannot be
// asked is said, never guessed. Nothing here is written to disk, and a key never leaves for anywhere but its service.
import { aboutAi, getProvider, listProviders } from "../ai/providers";
import { API_PRESETS, apiBase, nearby } from "../ai/providers/openai";
import { stopAsking } from "../ai/quota/ask-program";
import type { Quota } from "../ai/quota/quota";
import { type AiPick, aiKey, isProgram, pickOf } from "../ai/which";
import { noteTrouble } from "../platform/trouble";
import type { CoachSettings } from "../settings/settings";

/** How long an answer is good for, how soon it may be asked again by hand, and how long a question may take (ms). */
export const FRESH = 5 * 60_000, GAP = 20_000, PROGRAM_TIME = 25_000, WEB_TIME = 12_000;

/** quota: undefined = not known (not asked yet, or it failed: `failed` says why), null = cannot be asked here. */
export interface QuotaRow { key: string; pick: AiPick; title: string; page: string | null; inUse: boolean; quota?: Quota | null; at: number; /** Asked within the last minutes. */ fresh: boolean; failed: string; busy: boolean }
interface Kept { quota?: Quota | null; at: number; failed: string; busy: boolean; tried: number; as: string }

export interface QuotaHost { settings(): CoachSettings; apiKey(base: string): string; now?(): number }

/**
 * Every AI that was set up here, the one in use first: the programs that worked (or whose models were read by a Check),
 * and the web services a key is kept for. An address of your own, or a model on this computer, once it answered.
 */
export function aisSetUp(s: CoachSettings, apiKey: (base: string) => string): AiPick[] {
  const out = new Map<string, AiPick>(), usable = new Set(listProviders().map(p => p.id));
  const add = (p: AiPick) => { const k = aiKey(p); if (usable.has(p.aiBackend) && !out.has(k)) out.set(k, p); };
  if (s.aiConsent && s.aiBackend !== "off") add(pickOf(s));
  const plain = { aiCommand: "", aiModelDeep: null, aiBaseUrl: "" };
  for (const k of s.aiKnown) if (k.ready && (isProgram(k.aiBackend) || apiKey(k.aiBaseUrl) || nearby(apiBase(k.aiBaseUrl) ?? ""))) add(pickOf(k));
  for (const id of ["claude", "codex"]) if (s.aiModels[id]) add({ ...plain, aiBackend: id, aiModel: getProvider(id)?.defaultModel ?? "" });
  for (const x of API_PRESETS) if (apiKey(x.base)) add({ ...plain, aiBackend: "openai", aiBaseUrl: x.base, aiModel: x.models[0] });
  return [...out.values()];
}

export class QuotaService {
  private kept = new Map<string, Kept>();
  /** A program that is not on this computer any more: not shown (it is asked again after a restart). */
  private gone = new Set<string>();
  private stopped = false;
  /** Something came in: the open card draws itself again. */
  changed: () => void = () => {};
  private watching = new Set<() => void>();
  /** The same for a line in another window; what it gives back ends it. */
  watch(f: () => void): () => void { this.watching.add(f); return () => { this.watching.delete(f); }; }
  private say() { this.changed(); this.watching.forEach(f => f()); }
  constructor(private host: QuotaHost) {}
  private now() { return this.host.now?.() ?? Date.now(); }
  /** What it was asked with: another key or another path is another question. */
  private as(p: AiPick) { return isProgram(p.aiBackend) ? p.aiCommand : this.host.apiKey(p.aiBaseUrl); }

  rows(): QuotaRow[] {
    const s = this.host.settings(), now = s.aiConsent ? aiKey(s) : "";
    return aisSetUp(s, b => this.host.apiKey(b)).flatMap(pick => {
      const key = aiKey(pick), inUse = key === now, k = this.kept.get(key), mine = k && k.as === this.as(pick) ? k : undefined;
      if (this.gone.has(key) && !inUse) return [];
      return [{ key, pick, inUse, ...aboutAi(key), at: mine?.at ?? 0, fresh: this.now() - (mine?.at ?? 0) < FRESH, failed: mine?.failed ?? "", busy: !!mine?.busy, ...(mine && "quota" in mine ? { quota: mine.quota } : {}) }];
    });
  }

  /** What is known of the AI in use, without asking (the menu, and pointing at the light). */
  known(): QuotaRow | null { const r = this.rows()[0]; return r?.inUse && r.quota ? r : null; }

  /** Ask all of them that are due (or only the one in use). force = you pressed ⟳. False = too soon, nothing was asked. */
  look(force = false, one = false): boolean {
    let asked = false;
    for (const r of this.rows().filter(x => !one || x.inUse)) {
      const k = this.kept.get(r.key), same = k?.as === this.as(r.pick), age = this.now() - (k?.tried ?? 0);
      if (this.stopped || (same && (k?.busy || age < (force || k?.failed ? GAP : FRESH)))) continue;
      asked = true;
      void this.ask(r.key, r.pick);
    }
    if (asked) this.say();
    return asked;
  }

  private async ask(key: string, pick: AiPick) {
    const as = this.as(pick), had = this.kept.get(key), provider = getProvider(pick.aiBackend);
    const mine: Kept = { ...(had?.as === as && "quota" in had ? { quota: had.quota } : {}), at: had?.at ?? 0, failed: "", busy: true, tried: this.now(), as };
    this.kept.set(key, mine);
    const web = !!provider?.http, timeoutMs = web ? WEB_TIME : PROGRAM_TIME;
    let quota: Quota | null | undefined, failed = "";
    try {
      quota = await provider?.quota?.({ command: web ? pick.aiBaseUrl : pick.aiCommand, model: pick.aiModel, ...(web ? { apiKey: as } : {}), timeoutMs }) ?? null;
      this.gone.delete(key);
    } catch (e) {
      failed = e instanceof Error ? e.message : String(e);
      if (failed === "NOT_INSTALLED") this.gone.add(key);
      noteTrouble("quota", e);
    }
    if (this.stopped || this.kept.get(key) !== mine) return;
    // An old number is not left standing where a new one could not be had
    this.kept.set(key, { ...(failed ? {} : { quota }), at: this.now(), failed, busy: false, tried: mine.tried, as });
    this.say();
  }

  stop() { this.stopped = true; this.changed = () => {}; this.watching.clear(); stopAsking(); }
}
