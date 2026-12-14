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
  ai["ai/<br/>Claude Code / Codex (desktop only)"]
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
| `editor/`, `ui/`, `settings/`, `ai/`, `main.ts` | anything | These are the wiring |

Three more hard rules (also checked by the script):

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
| `services/ai-gate.ts` | **The single gate for every automatic AI request**: nothing is sent while the plugin is paused, AI is not allowed or not ready, the matching switch is off, or the cursor is in a code block / inline code / properties. Checked when the request is scheduled and again right before it is sent (`tests/auto-ai.test.ts` tests it with the real watcher and fake timers). No Obsidian |
| `services/practice-service.ts` | Where the practice note lives, opening it (never twice), adding new levels to old notes, the level sidebar, the first-run order |

`tests/fake-app.ts` builds the same pipeline from plain objects instead of Obsidian. `tests/suggestion-service.test.ts` and the writing simulation (`tests/sim.ts`) both go through it, so tests exercise the path the plugin really runs.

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
3. `core/context.ts` scans once to tell whether the cursor is in text, a formula, a code block, inline code, or a money amount like `$5`.
4. The engine asks each feature in order; the first one with a hint wins.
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
| `npm test` | Structure check + all behavior tests (feature tests live in their folders, the rest in `tests/`; `tests/pitfalls.test.ts` collects past mistakes, `tests/typos.test.ts` typos and messy math, `tests/suggestion-service.test.ts` the full text-to-gray-text pipeline, `tests/e2e.test.ts` types a whole ~1000-character note key by key with `tests/sim.ts`) |
| `npm run check` | TypeScript types |
| `npm run lint` | Obsidian's official plugin review rules |
| `npm run build` then `npm run smoke` | The bundled plugin loads on desktop and mobile |

All of these must pass before a release; the release workflow (`.github/workflows/release.yml`) runs them again in the same order. See [docs/RELEASING.md](docs/RELEASING.md).
