// Every behaviour check (no Obsidian needed): npm test
// Feature tests live next to their feature (src/features/<name>/<name>.test.ts); the rest are in tests/.
// scripts/check-structure.mjs makes sure each feature folder has a test listed here.
import { result } from "./harness";
import "../src/core/core.test";
import "../src/features/markdown/markdown.test";
import "../src/features/math/math.test";
import "../src/features/fix/fix.test";
import "../src/features/intents/intents.test";
import "../src/features/formula-guess/formula-guess.test";
import "../src/features/practice/practice.test";
import "./learning.test";
import "./editor.test";
import "./ai.test";
import "./settings.test";
import "./pitfalls.test";
import "./typos.test";
import "./suggestion-service.test";
import "./auto-ai.test";
import "./budget.test";
import "./own-words.test";
import "./ai-health.test";
import "./settings-tab.test";
import "./selection-rewrite.test";
import "./ask.test";
import "./ai-sessions.test";
import "./ai-deadline.test";
import "./codex-server.test";
import "./warm-pool.test";
import "./openai.test";
import "./spoken.test";
import "./review-scenarios.test";
import "./mobile-hint.test";
import "./mastery.test";
import "./confidence.test";
import "./perf.test";
import "./practice-cards.test";
import "./e2e.test";
import "./scripts.test";

console.log(result.failed ? `\n${result.failed} failed, ${result.passed} passed` : `\nall ${result.passed} passed`);
if (result.failed) process.exit(1);
