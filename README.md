# TeX Lantern

[简体中文](README.zh-CN.md) · [Download](https://github.com/123parfait/obsidian-tex-lantern/releases) · [Install](#install) · [User guide](INSTALL.md) · [Privacy](docs/privacy.md)

**Write formulas and papers in plain words.** No Markdown or LaTeX symbols to memorise. The basics work fully offline, and you decide when AI is used.

## Three things to remember

| Press | To |
| --- | --- |
| <kbd>Tab</kbd> | Use the suggestion |
| <kbd>Esc</kbd> | Dismiss it |
| `;;` | Ask AI to help (optional) |

There is nothing else to learn first. The rest shows up beside your text when it is useful.

## Try it

On a blank line, type what is on the left. When the gray suggestion shows, press <kbd>Tab</kbd>:

| Type | Get |
| --- | --- |
| `3 todos` | Three checkboxes |
| `x squared over 2` | $\frac{x^2}{2}$ |
| `3x3 matrix` | A 3×3 matrix |

![Chinese input creates a checklist, a square root and the quadratic formula with AI off.](docs/gifs/plain-language.gif)

All of this happens on your device, with no internet and no AI.

<a id="ai"></a>
## When you want AI to help

Type `;;`, write what you want and press <kbd>Enter</kbd>. Go on writing; a small lantern turns green when the answer is ready. Back at that place, <kbd>Tab</kbd> puts it in, and one undo takes it out again.

![The “Insert” box under a paragraph, asking to write the sentence above as a formula.](docs/gifs/request-box-en.png)

- **Your question never enters the note**, and your text stays as it is until you accept an answer.
- **Answers that use your notes say where from.** The plugin compares quotes and numbers with the notes and marks what does not match.
- To talk it through, type one more `;`, that is `;;;`.

## Install

Requires **Obsidian 1.8.7 or later**. On desktop, phone or tablet, you can skip AI setup and start with local suggestions.

1. Download `main.js`, `manifest.json` and `styles.css` from the same [release](https://github.com/123parfait/obsidian-tex-lantern/releases).
2. Put all three in `.obsidian/plugins/tex-lantern/` inside your vault (create the `plugins` and `tex-lantern` folders if they are not there).
3. In **Settings → Community plugins**, turn off Restricted mode if needed, click reload (or restart Obsidian) and enable **TeX Lantern**.

## Learn more

### Turn words into Markdown and LaTeX

Start a line with a phrase, check the preview and press <kbd>Tab</kbd>. These examples use local rules and the built-in formula library.

| Type | Get |
| --- | --- |
| `flowchart` | A Mermaid flowchart template |
| `x squared` or `xpingfang` | $x^2$ |
| `根号下x加一` | $\sqrt{x+1}$ |
| `quadratic formula` or `求根公式` | The quadratic formula in a display block (the name on a line of its own) |
| `Clarke transform` | The transformation matrix |

### Complete the syntax as you type

Type `##Ratio` and press <kbd>Tab</kbd> to add the missing space. Inside `$…$`, type `\fra` to complete `\frac{}{}`. Fill in the numerator, then press <kbd>Tab</kbd> to jump to the denominator. The preview updates as you type.

![TeX Lantern fixes a Markdown heading and previews a fraction as its two fields are filled.](docs/gifs/typing.gif)

### A lantern on every empty line

Rest on an empty line and a small lantern shows at its start. Click it, or press the lantern key (<kbd>Alt</kbd> + `/`, <kbd>Control</kbd> + `/` on Mac), for a heading, to-do list, table, formula, quote or note link. Point at an item and it shows how to type it directly next time.

![The lantern menu on an empty line, with the card teaching “table 3x5 → Tab”.](docs/gifs/lantern-menu-en.png)

### Select, then change it in place

Select text with the mouse and a small toolbar shows above it: bold, italic, link, formula, and ✦ buttons that ask the lantern. With the keyboard, select and press the lantern key. The same actions are in the right-click menu. Both can be turned off under **Settings → TeX Lantern → Advanced → While writing**.

![The selection toolbar above selected English text: B, I, Link, ✦ Translate, ✦ Polish, ✦ Lantern.](docs/gifs/selection-bar-en.png)

### Teach it your shortcuts

Type `;;`, write `labx means Experimental methods` in the box that opens and press <kbd>Enter</kbd>. Next time, type `labx` and press <kbd>Tab</kbd> to expand it, even inside a heading. This stays on your device and asks no AI.

TeX Lantern can learn from your choices and the notes you open or edit. Exact matches take priority over learned alternatives. Review or remove saved shortcuts in **Settings → TeX Lantern → My habits**.

### Try it in one minute, then practise

On first launch a **One-minute try** note opens: type `3 todos`, `table 3x5` and `x squared`, pressing <kbd>Tab</kbd> each time. All three happen on your device, with no internet and no AI set up. **Explore more** then opens the practice levels (or search **levels** in the command palette). Each card gives you one task, from making a checkbox to writing a fraction; when you get it right, the next card opens automatically.

![Two completed levels and a practice card showing how to create a checkbox for “Buy coffee”.](docs/gifs/practice-en.png)

### AI (optional): `;;` and `;;;`

None of the sections before this one needs AI. Nothing TeX Lantern draws (hints, request boxes, discussions) is ever written into your note. `;;` opens a small **Insert** box; one more `;` makes it **Ask**. **Insert** is always quick; **Ask** looks at the question, answers small things quickly and thinks longer about hard ones, or as you choose. The question stays in the box and never enters your note. Press <kbd>Enter</kbd> to send; nothing is sent before that (<kbd>Tab</kbd> moves to the row of choices under it). What TeX Lantern knows locally is answered at once without AI. To use AI, the settings ask one question: an AI program on this computer, your own API key, a local model, or no AI for now.

#### Keep writing while AI works

Ask in one paragraph, then ask again in another, and keep writing, even in a different note. A small lantern at each place, which is not part of your text, turns green when it is ready. With `;;;` the discussion box stays open at first: wait there if you like, or go on writing under it; it stays as it is and says when the answer is ready. The answer of `;;` shows in gray right where it goes: <kbd>Tab</kbd> puts it in, and one undo takes it out again. Several requests run at once, and extra ones queue.

#### Talk it through where you are

**Ask** answers open in a framed discussion box at the place you asked. Ask more in its "↳ Ask more…" line; AI remembers that discussion only. Put a whole answer into your note, or keep just the sentences you want (and change them first) from the keyboard. Paste or drop pictures into a follow-up for AI to look at. When several discussions are ready while you write elsewhere, **This note's discussions** in the TeX menu at the bottom right opens them side by side, and each answer goes back to its own place without moving your cursor. [Discussions and keys](INSTALL.md#ai-tasks) · [What is new in 0.5.3](INSTALL.md#v053)

#### Answers say which sentence they rest on

When AI uses your notes, the answer lists what it rests on: the note, the heading and the sentence. Click one and that note opens with the sentence lit. The plugin, not AI, compares every quote word for word and every number with its unit, and does the sums again; a number found nowhere is orange and goes into your note as "21%〔unverified〕", a small tag while you edit that says why when you click it. One that does not match comes with the sentence that says otherwise, and one click takes the number that stands there. What AI worked out itself, or calls common knowledge, says so. "Same as in the notes" does not mean the note is right.

#### Change a selection

Select a sentence and type `;;` (or click a ✦ button on the toolbar), write `make it shorter`, and press <kbd>Enter</kbd>. When the answer is ready, its changes show right in the sentence, your words struck through and the new ones in green, and nothing is written yet: <kbd>Tab</kbd> takes them, <kbd>Esc</kbd> leaves them, a click on a change puts your words back there. A number you did not ask to change is orange. Once it is written, one undo restores the original.

### Turn a pile of PDFs into one table

Choose **Sort your sources…** in the menu of the TeX lantern at the bottom right and pick one or more PDFs, in your vault or anywhere on your computer: they are read where they are, never copied, renamed, moved or deleted. They are counted on your device first, without AI, and you see about how much it will use. Then AI reads the whole paper (of a very long one the parts that matter: beginning, methods, results, limitations, conclusion) and fills in a card: question, main result, method, key data, limitations. Everything on it comes with the exact sentence and its page, compared by the plugin; a line without a sentence of the paper is left out, a number that is not in its sentence is marked. "My notes" is yours alone to write.

All cards stand in one Obsidian table (Bases): title, file name, main result, my notes. A click on the title opens the PDF, a click on a number opens its page. Stop whenever you like: nothing is read twice, and a cell you changed by hand is never written over.

Then ask where you write: `;;;` and "which paper says a lid keeps it warm", or select a sentence and write "add a source". You see the sentence it rests on before <kbd>Tab</kbd> puts it in. The PDFs themselves are searched on your device, not only the cards, and only the passages found go to AI. It says whether the paper supports your sentence, supports half of it or says the opposite; your sentence itself is never changed, only the link is added.

Cards, table and drawings are ordinary files in one folder, "TeX Lantern". Without the plugin you can still read all of them; only the links to PDFs outside your vault need it.

### Which AIs it works with

Claude Code, Codex, other ACP command-line AIs (Gemini CLI, GitHub Copilot CLI and more), local models (Ollama, LM Studio), OpenAI, Claude, Gemini, OpenRouter, DeepSeek, Qwen, Kimi, Zhipu GLM and OpenAI-compatible endpoints. Mobile uses an API connection. [Setup and usage](INSTALL.md#ai-optional) · [What leaves your device](docs/privacy.md)

### Network and file access

- AI is off by default. Local suggestions and practice work offline. With an API key, the plugin sends AI requests only to the endpoint you configure. Provider charges may apply.
- On desktop, setup can launch Claude Code or Codex to check sign-in. Clicking **Install** or **Sign in** in the settings opens a terminal that runs the official install or sign-in command. When enabled, these tools contact their providers to generate answers. Each request runs them in an empty temporary folder with their file, command and web-search tools turned off.
- API keys are kept in Obsidian's secret storage, never in the plugin's settings file.
- Pictures go to AI only when you paste or drop them into a discussion follow-up, or when you set **Pictures nearby** to **Always send them**. Pictures from the web are never downloaded.
- Outside the vault, the plugin uses the system temporary directory for CLI instructions and output, and for a smaller copy of a picture handed to Codex (deleted after the request). It reads a PDF outside the vault only when you picked it yourself in the system's file window, and keeps its place on this device only. It may read Codex’s `config.toml` to identify MCP servers to disable for its requests.

[Practice](INSTALL.md#first-start) · [Keys](INSTALL.md#everyday-use) · [Formula editing](INSTALL.md#writing-formulas) · [Platforms](INSTALL.md#platforms) · [Architecture](ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md) · [AGPL-3.0](LICENSE)

## License

Copyright (c) 2026 123parfait. TeX Lantern is licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only) from release 0.5.3 on. Everything published before that change stays under the MIT License: releases up to 0.5.2, and the code in this repository up to commit [`52ad864`](https://github.com/123parfait/obsidian-tex-lantern/tree/52ad864).

The name "TeX Lantern", its icon and the bunny pictures are not covered by this license. You may pass on unmodified copies of TeX Lantern with them; if you publish a changed version, use a name, an icon and pictures of your own.
