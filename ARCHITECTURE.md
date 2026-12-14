# How TeX Lantern's code is organized

This document explains the layers, what each layer may use, and where a new feature goes. Read it before changing code, then see [CONTRIBUTING.md](CONTRIBUTING.md).

## In one sentence

As you type, `editor/` hands the text around the cursor to `core/`; `core/` works out where the cursor is (text, formula, code block…) and asks each feature (`features/`) in turn for a hint; the first feature with something to say gives the gray text. `learning/` ranks by your habits, and on desktop `ai/` can add an AI guess.

## Layers

```mermaid
flowchart TD
  main["main.ts / commands.ts<br/>wires the parts together (thin)"]
  services["services/<br/>suggestions · AI · practice note · learning"]
  editor["editor/<br/>gray text, keys, hint box"]
  ui["ui/ · settings/<br/>settings page, AI setup window, preview rendering"]
  features["features/&lt;name&gt;/<br/>markdown · math · fix · intents<br/>formula-guess · practice"]
  learning["learning/<br/>habit ranking, learning from notes"]
  ai["ai/<br/>Claude Code / Codex / OpenAI-compatible API (desktop only)"]
  core["core/<br/>where the cursor is · hint format · suggestion flow · feature registry"]
  i18n["i18n/<br/>Chinese and English, key names"]
  platform["platform/<br/>Windows · Mac · Linux · mobile"]

  main --> services & editor & ui
  services --> features & learning & ai & core
  editor --> features & learning & core
  ui --> ai & learning & core
  features --> core & i18n & platform
  learning --> core & i18n
  ai --> platform & i18n
  core
  i18n --> platform
```

An arrow means "may import". Never the other way. `scripts/check-structure.mjs`, the first step of `npm test`, checks this:

| Layer | May import only | Why |
| --- | --- | --- |
| `core/` | itself | The bottom layer: everyone may use it, it depends on no feature |
| `features/<name>/` | `core/`, `i18n/`, `platform/`, its own folder, plus Obsidian / CodeMirror | **Features never import each other**: changing formulas cannot break Markdown |
| `learning/` | `core/`, `i18n/` | Learning data and algorithms never touch the UI |
| `i18n/` | `platform/` | Key names differ by OS |
| `platform/` | itself | Every OS difference is here; nothing else checks the OS |
| `services/` | anything except `main.ts`, `commands.ts` | The four parts that do the work, see "services" below |
| `editor/`, `ui/`, `settings/`, `ai/`, `main.ts` | anything except `main.ts` | These are the wiring |

More hard rules (also checked by the script):

- Nothing imports `main.ts`, not even its types. Editor parts, windows, the settings page and commands get the plugin as `PluginContext` (`src/plugin-context.ts`), which `main.ts` implements. It is split by job: `SettingsCtx` (settings + save), `GhostCtx` (gray text), `AiCtx`, `LearningCtx`, `PracticeCtx`, `ShellCtx` (Obsidian calls, status light, keys, language); each part asks only for the jobs it uses (the line checks only get `SettingsCtx`, the AI settings rows `AiCtx`), and only the settings page and the commands take all of `PluginContext`. The settings page is split too: `settings/tab.ts` (general rows, keys), `ai-rows.ts`, `api-rows.ts` (web API), `model-row.ts`, all drawn from the same `Row` list (`row.ts`).
- Files stay under 300 lines (word lists in a `data/` folder and tests may be longer). A longer file is doing two jobs: split it.
- `services/suggestion-service.ts` and `services/learning-service.ts` must not import `obsidian`, so tests can run the full pipeline without Obsidian.
- Only `platform/index.ts` may read `process.platform`.
- No file may import `child_process`, `fs`, `os` or `path` at the top, not even as types. Mobile has no such modules, and a top-level import stops the plugin from loading there. Call `node.cp()`, `node.fs()` and friends inside functions instead (see `platform/node.ts`).

## services: the four jobs main.ts hands off

`main.ts` only starts up, registers the editor extensions and the settings page, then hands work to these services (`main.ts` keeps short methods with the same names, so other files call it as before):

| File | What it does |
| --- | --- |
| `services/suggestion-service.ts` | **From the text near the cursor to gray text**: feature rules → structure words → whole-formula guess right after `$` → what was learned from notes → cached AI answers → habit ranking → your preferred style; `shown()` decides how the hint is shown (language, key names, fading once learned). No Obsidian |
| `services/learning-service.ts` | Builds the index from notes, re-reads a few seconds after edits, handles delete / rename, your habits, learning from edits right after Tab. No Obsidian (how to list and read notes is passed in by `main.ts`) |
| `services/ai-service.ts` | AI key requests, the whole-formula guess cache, the model list |
| `services/ai-gate.ts` | **The single gate for every automatic AI request**: nothing is sent while the plugin is paused, AI is not allowed or not ready, the AI mode does not allow it (`BUDGETS` in `settings.ts`), today's automatic requests hit the cap, or the cursor is in a code block / inline code / properties. Checked when the request is scheduled and again right before it is sent (`tests/auto-ai.test.ts` tests it with the real watcher and fake timers). No Obsidian |
| `services/practice-service.ts` | First run (welcome window, then AI setup), where the practice note lives, opening it (never twice), checking each level and moving on |
| `editor/practice-cards.ts` | The level card drawn in place of the current level's heading, green lines for passed levels, the gray answer, keeping the hidden headings safe |
| `ui/welcome-modal.ts` | "Do you know Markdown?" on first run |
| `services/ask.ts` | **`;;request` + Tab**: the request after the trigger, rules you taught (`;;以后…`), what is refused (translate, summarize), which requests lean on the text above (sent with it, never kept), the AI prompt and answer; `askItems` gives local answers first. No Obsidian |
| `services/selection-rewrite.ts` | **Selected text + the AI key**: the prompt with the five promises (same meaning, only the selection, only the selection sent, unchanged = nothing shown, one undo) and the check that refuses answers adding words. No Obsidian |
| `services/ai-health.ts` | The quiet start-up check of the chosen AI (version and sign-in commands only, no quota). No Obsidian |
| `services/ai-errors.ts` | Short error codes from the providers (`BAD_KEY`, `NO_CREDIT`, `TOO_FAST`…) turned into plain notices |
| `ai/providers/openai.ts` | **The only code that goes online**: one `requestUrl` POST to `{address}/chat/completions` per AI request, only to the address in the settings, the key only in the Authorization header. Ready-made services (DeepSeek, Qwen, Kimi, Zhipu) fill in the address and model. The key lives in Obsidian's secret storage (`settings/api-key.ts`, 1.11.4+), else in data.json |

`tests/fake-app.ts` builds the same pipeline from plain objects instead of Obsidian. `tests/suggestion-service.test.ts` and the writing simulation (`tests/sim.ts`) both go through it, so tests exercise the path the plugin really runs.

## AI quota

- `ai/usage.ts`: reads the tokens Claude Code (the result of `--output-format json` / stream-json) and Codex (`turn.completed` from `exec --json`) report themselves; today's requests, failures, retries, saved requests, acceptance per kind of request, and the daily local-solved rate (trend). `settings/usage-text.ts` turns it into a few lines on the settings page.
- `learning/ai-memory.ts`: AI answers you accepted. Compared by the wording left after dropping phrases like “by … we get”: enough shared characters (words in English), and about the same thing (the last two characters must match, so “three-phase current” never gets the voltage formula). No model, no vectors. Stored in the habit data, so “My habits” can show, delete and export them.
- When the local answer is sure (in the formula library, written in your notes, or a similar accepted AI answer), `watcher.ts` sends nothing and counts one saved request (`SuggestionService.sureLocally`).

## Editor parts (thin glue)

| File | What it does |
| --- | --- |
| `editor/selection.ts` | Selected text + a short pause → conversions from `features/intents/selection.ts` as gray text |
| `editor/line-check.ts` | Cursor resting on a broken line → the fix from `features/fix/line-check.ts`; the "check this note" walk |
| `editor/line-leave.ts` | Leaving a line you just wrote: counts what you typed yourself (`learning/mastery.ts`), underlines a problem |
| `editor/table-delete.ts` | Backspace that did nothing in an empty Live Preview table cell → Tab deletes the whole table |

## Words for structures

`features/intents/data/` holds the word lists (`words-zh.ts` and `words-en.ts` with the same keys, a test checks), the filler words and the detail words (callout colors, code languages). `parse.ts` peels filler words, reads sizes, counts, levels, languages and colors, then looks the rest up (also without spaces, plurals, small typos, while still typing). `format.ts` formats the text already on the line ("123加粗"). `tests/intent-corpus.ts` holds requests and ordinary lines; the test prints how many requests are understood and how many ordinary lines stay quiet.

## Math said in plain words

`core/spoken/` reads math said in words, with no AI: `二分之一`, `根号下x加一`, `x的平方除以2`, `x从0到1的积分`, `x squared plus 1`. It sits in the core so a `;;` request, the words inside a formula and the words in running text (no `$` yet) all get the same answer. `text.ts` tidies and reads Chinese numbers, `expr.ts` reads one expression, `forms.ts` the calculus phrases, `index.ts` a whole formula, `tail.ts` the math at the end of a line of text (never starting inside a word, a number, or after an operator word: never half of it). The rule that keeps it safe: all of it reads, or there is no answer (AI may give one).

## What a feature looks like

Each feature is a folder under `src/features/` with everything it needs:

```
features/math/
  index.ts       # registration: export const math: Feature = { id, zones, rules, en }
  rules.ts       # rules: text before the cursor → hints (Chinese text lives here)
  en.ts          # English text for those hints
  words.ts       # word list (阿尔法 → \alpha, squared → ^{2}…)
  commands.ts    # formula commands and their descriptions
  edit.ts        # pure functions for Tab-out, pair delete, bracket colors
  math.test.ts   # this feature's tests
```

The `Feature` interface is in `core/feature.ts`:

| Field | Purpose |
| --- | --- |
| `id`, `name` | Names |
| `zones` | Where it works: `text` body text, `math` inside a formula, `code` inline code, `fenceHead` the first line of a code block. Inside code blocks it is always quiet |
| `rules(input)` | Returns hints; return nothing to let the next feature try |
| `intents` | Synonyms for "just say what you want" (e.g. table → table template) |
| `en(s)` | English text for its own hints |
| `active()` | Optional: when it is enabled |

Features are asked in the order of `BUILT_IN` in `features/index.ts`. A future add-on could add features through the same interface: `app.plugins.plugins["tex-lantern"].api.registerPack({...})`, and they would be asked before the built-in ones. TeX Lantern itself depends on no other plugin.

### Adding a feature

1. Create a folder under `src/features/`, e.g. `features/chem/`, with `index.ts` (exporting a `Feature`), rules, English text and `chem.test.ts`.
2. Add it to `BUILT_IN` in `features/index.ts`.
3. Add `import "../src/features/chem/chem.test";` to `tests/run.ts`.
4. Run `npm test`. If you skipped step 2 or 3, the structure check tells you.

## The path of one key press

1. `editor/ghost-field.ts` sees that you typed (it waits while an IME is still composing).
2. `services/suggestion-service.ts` takes the text around the cursor and calls `suggest()` in `core/engine.ts`.
3. `core/context.ts` scans once to tell whether the cursor is in text, a formula, a code block, inline code, or a money amount like `$5`. `contextAt(doc, pos)` shares that scan with every part asking on the same keystroke, and remembers the state at a line start every ~2000 characters; `editor/context-carry.ts` hands the states before an edit to the next version of the note, so a keystroke in a long note scans only from the last remembered line (`tests/perf.test.ts` checks it against a scan from the top on random notes and edits).
4. The engine asks each feature in order. The first one with a hint gives the list; a later one only adds what it is surer of (`core/confidence.ts`: how sure each kind of suggestion is, 0–100, e.g. a formula named in the words 90, only the `$` sign 20). The list is shown surest first; how often you take a suggestion moves it up to 10 either way (`learning/mastery.ts`), and your habits order the ones that are equally sure.
5. Right after `$`, `features/formula-guess` guesses the whole formula from the library, your notes and the AI cache.
6. `learning/habits.ts` re-ranks by your habits; `editor/widget.ts` draws the gray text, the hint and the preview.
7. On Tab, `editor/keys.ts` first passes `editor/guard.ts` (not composing, one cursor, no selection, a normal note editor), then inserts the text as a single undo step.

## Phones and tablets

- `isDesktopOnly` in `manifest.json` is `false`.
- On mobile `platform` is `platform/mobile.ts`: `ai: false` (AI commands, settings and levels are hidden), `touch: true` (the hint box has a "✓ Use it" button instead of Tab).
- Mobile keyboards often don't send single key events, so on mobile hints are computed after a short pause in typing (`editor/watcher.ts`).
- `npm run smoke` loads `main.js` in an environment without Node modules to make sure it opens on mobile.

## Tests and checks

| Command | What it checks |
| --- | --- |
| `npm test` | Structure check + all behavior tests (feature tests live in their folders, the rest in `tests/`; `tests/pitfalls.test.ts` collects past mistakes, `tests/typos.test.ts` typos and messy math, `tests/suggestion-service.test.ts` the full text-to-gray-text pipeline, `tests/e2e.test.ts` types a whole ~1000-character note key by key with `tests/sim.ts`, `tests/auto-ai.test.ts` the automatic AI gate, `tests/budget.test.ts` usage, the four modes and AI answer memory) |
| `npm run check` | TypeScript types |
| `npm run lint` | Obsidian's official plugin review rules |
| `npm run build` then `npm run smoke` | The bundled plugin loads on desktop and mobile |

All of these must pass before a release; the release workflow (`.github/workflows/release.yml`) runs them again in the same order. See [docs/RELEASING.md](docs/RELEASING.md).
