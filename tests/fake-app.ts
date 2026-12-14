// The suggestion pipeline exactly as the plugin runs it (src/services/suggestion-service.ts), with the app parts
// replaced by plain objects: fresh settings, an empty (or given) learner, empty habits, and an AI cache you fill.
import { SuggestionService } from "../src/services/suggestion-service";
import { migrateSettings, CoachSettings } from "../src/settings/settings";
import { Learner } from "../src/learning/learner";
import { Habits, emptyHabits } from "../src/learning/habits";
import { AiMemory } from "../src/learning/ai-memory";

export interface FakeApp {
  service: SuggestionService;
  settings: CoachSettings;
  learner: Learner;
  habits: Habits;
  /** AI answers "already in the cache", by key. */
  ai: Map<string, { tex: string; name: string }>;
  aiOn: boolean;
  saves: number;
}

export function fakeApp(notes: string[] = []): FakeApp {
  const app: FakeApp = { settings: migrateSettings(null), learner: new Learner(), habits: new Habits(emptyHabits()), ai: new Map(), aiOn: false, saves: 0 } as FakeApp;
  for (const n of notes) app.learner.addNote(n);
  app.service = new SuggestionService({
    settings: () => app.settings,
    learner: () => app.learner,
    habits: () => app.habits,
    aiFormulaOn: () => app.aiOn,
    aiGuess: k => app.ai.get(k),
    seen: () => { app.saves++; },
    memory: () => new AiMemory(app.habits.d.answers),
  });
  return app;
}
