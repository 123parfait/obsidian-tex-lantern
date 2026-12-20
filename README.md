# TeX Lantern

[简体中文](README.zh-CN.md) · [Download](https://github.com/123parfait/obsidian-tex-lantern/releases) · [Install](#install) · [User guide](INSTALL.md) · [Privacy](docs/privacy.md)

**Write naturally in Obsidian. Let TeX Lantern handle the Markdown and LaTeX.** Type `3 todos`, `x squared over 2` or `3x3 matrix` on a blank line and press <kbd>Tab</kbd>. All of it works locally and offline, with no AI. Press <kbd>Esc</kbd> to dismiss a suggestion.

Use `;;` only when you want AI to help, see [below](#ai).

## Turn words into Markdown and LaTeX

Start a line with a phrase, check the preview and press <kbd>Tab</kbd>. These examples use local rules and the built-in formula library.

| Type | Get |
| --- | --- |
| `3 todos` | Three checkboxes |
| `flowchart` | A Mermaid flowchart template |
| `x squared` or `xpingfang` | $x^2$ |
| `根号下x加一` | $\sqrt{x+1}$ |
| `x squared over 2` | $\frac{x^2}{2}$ |
| `3x3 matrix` | A 3×3 matrix |
| `quadratic formula` or `求根公式` | The quadratic formula in a display block (the name on a line of its own) |
| `Clarke transform` | The transformation matrix |

![Chinese input creates a checklist, a square root and the quadratic formula with AI off.](docs/gifs/plain-language.gif)

## Complete the syntax as you type

Type `##Ratio` and press <kbd>Tab</kbd> to add the missing space. Inside `$…$`, type `\fra` to complete `\frac{}{}`. Fill in the numerator, then press <kbd>Tab</kbd> to jump to the denominator. The preview updates as you type.

![TeX Lantern fixes a Markdown heading and previews a fraction as its two fields are filled.](docs/gifs/typing.gif)

## Teach it your shortcuts

Type `;;labx means Experimental methods` and press <kbd>Tab</kbd>. Next time, type `labx` and press <kbd>Tab</kbd> to expand it, even inside a heading.

![A locally saved shortcut expands labx into Experimental methods in a heading.](docs/gifs/shortcuts.gif)

TeX Lantern can learn from your choices and the notes you open or edit. Exact matches take priority over learned alternatives. Review or remove saved shortcuts in **Settings → TeX Lantern → My habits**.

## Learn Markdown and LaTeX through practice

Choose **Not yet, show me** on first launch or search for **levels** in the command palette. Each card gives you one task, from making a checkbox to writing a fraction. Type below the card or press <kbd>Tab</kbd> to try the suggestion. When you get it right, the next card opens automatically.

![Two completed levels and a practice card showing how to create a checkbox for “Buy coffee”.](docs/gifs/practice-en.png)

<a id="ai"></a>
## AI (optional): `;;` and `;;;`

Nothing above needs AI or `;;`. `;;` only means "AI, write this for me" and works once AI is on; with AI off, typing `;;` says so right away, and <kbd>Tab</kbd> on it opens the AI setup.

### Run AI requests in parallel

Type `;;Define umbra in under ten words.` in one paragraph and `;;Name two types of solar eclipse.` in another. Keep writing, even in a different note. Each answer waits where you asked for it.

![Two eclipse questions run while field notes are added. Each answer is accepted separately.](docs/gifs/parallel-ai.gif)

With AI enabled, use `;;` for a quick request or `;;;` for deeper analysis with surrounding text. Press <kbd>Tab</kbd> to send each request. Multiple tasks can run at once, and extra requests queue automatically.

Return to a ready request to preview the answer. Press <kbd>Tab</kbd> to insert it. Editing or deleting a pending request cancels that task.

### Keep asking where you are

Each request opens a discussion at its place. Type the next request on the line right below, such as `;;the English version` or `;;a bit more spoken`, and AI reads it as a follow-up. It remembers that discussion only. Before you press <kbd>Tab</kbd>, a gray line shows what goes along: the note's title, its headings and tags.

`;;;` can also take up to three pictures stored in your vault near the request, after you choose so on that line. If AI needs something only you know, it asks one short question first. [Discussions, pictures and settings](INSTALL.md#ai-tasks)

Keep writing while several `;;;` discussions think. When they are ready, <kbd>Alt</kbd> + `/` opens them side by side in the lower half, and each answer goes back to its own place without moving your cursor. Discussions are kept on this device only, so a reopened note can go on with them. [What is new in 0.5.2](INSTALL.md#v052)

### Rewrite a selection and compare versions

Select a sentence, type `;;Make it shorter.` and press <kbd>Tab</kbd>. Your original stays in place. With the answer open, type `;;Use active voice` and press <kbd>Tab</kbd> to request another version.

![A sentence is shortened, rewritten in active voice and compared with the earlier version before replacement.](docs/gifs/revisions-en.gif)

Compare versions with <kbd>Alt</kbd> + `[` or `]` (Control on Mac). Press <kbd>Tab</kbd> to accept the one you prefer. One undo restores the original. In a discussion box you can also [put in only the part you selected](INSTALL.md#ai-tasks).

## Install

Requires **Obsidian 1.8.7 or later**. On desktop, phone or tablet, you can skip AI setup and start with local suggestions.

1. Download `main.js`, `manifest.json` and `styles.css` from the same [release](https://github.com/123parfait/obsidian-tex-lantern/releases).
2. Put all three in `.obsidian/plugins/tex-lantern/` inside your vault (create the `plugins` and `tex-lantern` folders if they are not there).
3. In **Settings → Community plugins**, turn off Restricted mode if needed, click reload (or restart Obsidian) and enable **TeX Lantern**.

**Optional AI** · Claude Code, Codex, OpenAI, Claude, Gemini, OpenRouter, DeepSeek, Qwen, Kimi, Zhipu GLM and OpenAI-compatible endpoints. Mobile uses an API connection. [Setup and usage](INSTALL.md#ai-optional) · [What leaves your device](docs/privacy.md)

**Network and file access**

- AI is off by default. Local suggestions and practice work offline. With an API key, the plugin sends AI requests only to the endpoint you configure. Provider charges may apply.
- On desktop, setup can launch Claude Code or Codex to check sign-in. Clicking **Install** or **Sign in** in the settings opens a terminal that runs the official install or sign-in command. When enabled, these tools contact their providers to generate answers.
- With `;;;`, pictures stored in your vault near the request are read and sent only after you choose so on the line before sending (for this time, or from then on). Pictures from the web are never downloaded.
- Outside the vault, the plugin uses the system temporary directory for CLI instructions and output, and for a smaller copy of a picture handed to Codex (deleted after the request). It may read Codex’s `config.toml` to identify MCP servers to disable for its requests.

[Practice](INSTALL.md#first-start) · [Keys](INSTALL.md#everyday-use) · [Formula editing](INSTALL.md#writing-formulas) · [Platforms](INSTALL.md#platforms) · [Architecture](ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md) · [MIT](LICENSE)
