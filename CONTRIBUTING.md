# Contributing to TeX Lantern

Thanks for helping! Start with "Where things live" below to find the file you want to change.

## Ground rules
1. **TeX Lantern fully owns Markdown and formulas, and only Obsidian's built-in syntax.** It does not detect, depend on, or hand off to any other plugin. `registerPack` is only an interface kept for later.
2. **Keep the layers clean.** Features never import each other, and OS-specific code lives only in `src/platform/`. The rules and the reasons are in [ARCHITECTURE.md](ARCHITECTURE.md); `npm test` checks them.
3. **New features go in `src/features/<name>/`**, with their own rules, both languages and tests, found by their folder (nothing to register). **New AI back ends go in `src/ai/providers/`** and implement `AiProvider`.
4. **Hints are written for beginners.** No jargon (LaTeX, inline, YAML…), one thing per hint, and say what the user gets; the preview shows the result. Chinese text lives in the rule, English in the feature's own `en.ts`. Both languages are required.
5. **Stay quiet where it matters.** Where the cursor is (text, formula, code block, inline code, money amount) is decided once, in `src/core/context.ts`. To add a "no hints here" case, change it there and add a test.
6. **Don't steal keys.** Tab, Esc and Backspace are only taken while gray text or a template box is showing; never during IME composition, with a multi-line selection, in Canvas or inside table cells (`src/editor/guard.ts`).
7. **Mobile must work.** No Node modules imported at the top of a file; no regex lookbehind `(?<=…)` `(?<!…)` (older iPhones fail to load the plugin).
8. **Stay light.** No big dependencies, no popup lists.
9. **Before you commit, run:**
   ```
   npm run check
   npm run lint
   npm test
   npm run test:ui   # when you changed something you can see or click
   npm run build
   npm run smoke
   ```
   If you change a rule, add a matching check in that feature's `*.test.ts`.
10. **Say it in the changelog.** One line under "Unreleased" in [CHANGELOG.md](CHANGELOG.md), from the user's side.
11. **License.** TeX Lantern is under [AGPL-3.0](LICENSE) from release 0.5.3 on (code up to commit `52ad864`: MIT). What you contribute is under the same license.

## No Mac or Linux to test on?
If you change `mac.ts`, `unix.ts` or `linux.ts` and can't test it yourself, say so in the pull request so someone with that machine can try it.

## Where things live
Layers and rules are in [ARCHITECTURE.md](ARCHITECTURE.md). By what you want to change:

| You want to change | Go here |
| --- | --- |
| Markdown hints and templates (headings, lists, tables, callouts, links…) | `src/features/markdown/` |
| Formula hints, plain words to formulas, `^{}`, fractions, brackets | `src/features/math/` (word list in `words.ts`, commands in `commands.ts`) |
| Tab out of brackets, Backspace deletes empty pairs, bracket colors | `src/features/math/edit.ts`; editor wiring in `src/editor/math-assist.ts` |
| Fixing a formula after the closing `$` | `src/features/fix/` |
| "Just say what you want" (a line starting with "table", "todo") | `src/features/intents/` (synonyms in `words.ts`) |
| Guessing a whole formula (formula library, matching by name) | `src/features/formula-guess/` (library in `library.ts`) |
| Practice levels: levels, checks, the card | `src/features/practice/` |
| Where the cursor is, where to stay quiet | `src/core/context.ts` |
| Feature order | `order` in each feature's `index.ts` |
| Styles | `src/styles/` (never `styles.css`: it is made from these and not in git) |
| Habit ranking, learning from notes | `src/learning/` |
| Gray text, hint box, keys | `src/editor/` |
| Settings page, custom keys | `src/settings/` |
| AI prompts, AI back ends | `src/ai/` |
| OS differences (keys, install commands, terminal, mobile) | `src/platform/` |
| Language switch, key names | `src/i18n/` |

## Adding an AI back end (e.g. Gemini CLI, Ollama, an API)
1. Create a file in `src/ai/providers/`, e.g. `ollama.ts`, exporting an object that implements `AiProvider` (see `src/ai/provider.ts`):
   - `id`, `name`: the name saved in settings and the one shown in the dropdown
   - `defaultModel`, `modelHint`: the default model and the help text under the model box
   - `installCommand`, `command(action, exe)`: the commands run in a terminal to install / sign in / update
   - `inspect(path)`: is it installed, which version, is it signed in
   - `ask({ command, model, prompt, timeoutMs })`: send one request and return text; throw `Error("NOT_SIGNED_IN")` when not signed in
   - `stop()`: stop a long-running process (leave empty if there is none)
2. Add it to the list in `src/ai/providers/index.ts`.

The settings dropdown, the check / install / sign-in buttons and the request box all pick it up; no other file needs to change.

## Mac, Windows, Linux and mobile
All OS-specific code is in `src/platform/`, one file per system. Everything else uses `platform.xxx` and never checks the OS itself. So:
- Changing Mac keys or install steps only touches `mac.ts` (shared Mac/Linux code is in `unix.ts`), and never affects Windows, and the other way round.
- To add a new OS difference, add it to the interface in `types.ts` first, then to every system file; TypeScript tells you which one is missing.

Current differences:
| | Windows | Mac | Linux | Phone / tablet |
| --- | --- | --- | --- | --- |
| Use it | Tab | Tab | Tab | Tap "✓ Use it" (Tab on an external keyboard) |
| Next / previous guess | Alt+] / Alt+[ | ⌃] / ⌃[ | Alt+] / Alt+[ | External keyboard Alt+] / Alt+[ |
| Take one word | Ctrl+→ | ⌥→ | Ctrl+→ | External keyboard Ctrl+→ |
| Lantern key (toolbar / discussion / lantern menu, changeable in settings) | Alt+/ | ⌃/ | Alt+/ | No key: the command "Open the lantern" on the editing toolbar; `;;` box has "Send ↵" / "✕" |
| On an AI answer: one piece / piece back | Ctrl+→ / Ctrl+← | ⌥→ / ⌥← | Ctrl+→ / Ctrl+← | Buttons "↓ One piece" / "↶ Piece back" |
| On an AI answer: version before / after | Alt+[ / Alt+] | ⌃[ / ⌃] | Alt+[ / Alt+] | Buttons "‹ Older" / "Newer ›" |
| Which AI can run | Claude Code, Codex, API key | Same | Same | API key only (kept apart from the computer's choice) |
| Install command | PowerShell `irm … \| iex` | `curl … \| bash` | Same as Mac | — |
| Install / sign-in window | PowerShell window | Terminal app | Default terminal | — |
| Where claude / codex is looked for | `~/.local/bin`, `%APPDATA%\npm` + PATH | `~/.local/bin`, Homebrew, npm global + login shell PATH | Same as Mac | — |

## Building it yourself (optional, needs Node.js)
```
npm install
npm test         # structure check + all behavior tests
npm run test:ui  # browser tests (needs Chrome)
npm run build    # builds main.js (whitespace removed, names kept for readable errors)
npm run smoke    # checks that main.js loads on desktop and mobile
npm run dev      # unminified main.js for debugging
npm run check    # type check
npm run lint     # Obsidian's official plugin review rules
```
