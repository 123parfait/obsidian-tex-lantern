// The models each AI offers, for the dropdowns: the program's own list as last read, else the provider's built-in one.
import type { AiProvider, ModelChoice } from "../ai/provider";
import { listProviders } from "../ai/providers";
import { noteTrouble } from "../platform/trouble";
import type { CoachSettings } from "../settings/settings";

export class ModelLists {
  private builtIn: Record<string, ModelChoice[]> = {};
  constructor(private host: { settings: CoachSettings; saveNow(): Promise<void> }) {}

  /** Read the built-in model lists once. */
  load() { for (const pr of listProviders()) void pr.models(null).then(l => {
    this.builtIn[pr.id] = l;
    // (a list kept from an older version: what is said of each is what holds now)
    const kept = this.host.settings.aiModels[pr.id];
    if (kept) kept.list = kept.list.map(m => ({ ...m, label: l.find(x => x.id === m.id)?.label ?? m.label }));
  }); }

  /** Models for the dropdown: the last list read from the program, else the provider's built-in one. */
  of(provider: AiProvider): ModelChoice[] { return this.host.settings.aiModels[provider.id]?.list ?? this.builtIn[provider.id] ?? []; }

  /** Ask the program for its models again (after Check, or when its version changed) and remember them. */
  async refresh(provider: AiProvider, exe: string, version: string | null) {
    const models = this.host.settings.aiModels;
    try {
      const list = await provider.models(exe);
      const was = models[provider.id]; // the model "default" used stays known until a new version
      if (list.length) { this.host.settings.aiModels[provider.id] = { version, list, actual: was?.version === version ? was.actual : undefined }; await this.host.saveNow(); }
    } catch (e) { noteTrouble("model-list", e); /* keep the old list */ }
  }
}
