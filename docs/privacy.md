# TeX Lantern privacy guide

[README](../README.md) · [简体中文](privacy.zh-CN.md) · [AI setup](../INSTALL.md#ai-optional)

TeX Lantern has no sign-up, telemetry or backend of its own. **AI is off by default.** Local templates, the formula library, previews and practice work without an AI account.

## Local storage

- **Learn from my notes** indexes formulas, words and notation in notes you open or edit. The index lives in `.obsidian/plugins/tex-lantern/learned/`. A full scan requires **Learn from the whole vault once**. Turning this learning option off clears its index.
- **Learn from my choices** controls habit learning. The plugin keeps preferences, accepted patterns, shortcuts and reusable answers in its settings. Review, export or delete them in **My habits**. A shortcut definition such as `;;labx means Experimental methods` is handled locally. A rule such as `;;from now on write vectors in bold` can go to AI with later requests.
- **Clipboard** access is for actions such as copying an installation command or exporting habits. Paste an export yourself to import it.
- **Discussions**: the requests and answers of a `;;;` discussion (not of `;;`), what AI read in its pictures (never the pictures), and what you kept with the keyboard are saved on this device in `.obsidian/plugins/tex-lantern/talks.json`, so a discussion can go on after Obsidian restarts while its `;;;` line is still in the note. Nothing in this file is sent to AI unless you go on with that same discussion, and it is never sent along with another discussion. Discussions in folders where AI is off are never saved. They are kept 30 days after last use by default (at most 300 discussions); change this or **Clear all** under **Advanced → Keep discussions for** (0 = none are saved).
- If you sync or share the plugin folder, check which settings, learned files and exported habits are included.

## Desktop tools and files outside the vault

The setup wizard can look for Claude Code and Codex and run them to check their versions and sign-in status. If a tool cannot report whether you are signed in, the check may send a short test prompt asking for “OK”. That check includes no note text.

TeX Lantern uses the system temporary directory as a working directory for these tools. For Codex, it can write an instructions file and read and delete a temporary answer file. A picture that goes with a `;;;` request is handed to Codex as a file: the one in your vault, or, when it had to be made smaller, a copy in the temporary directory that is deleted when the request ends. It can also read `config.toml` in `CODEX_HOME` (normally `~/.codex`) to find the names of MCP servers to disable for the session.

An **ACP program** (Advanced, desktop only: Gemini CLI, Copilot CLI and others that speak the Agent Client Protocol) is started with the launch line you enter, in a new empty folder in the system temporary directory that is deleted when it stops. TeX Lantern tells it that it can neither read nor write files nor run a terminal, refuses every permission it asks for, and gives it no MCP servers. It uses that program's own signed-in account.

## What can go to AI?

With AI enabled, the desktop CLI uses your signed-in account. The API option sends requests to the configured endpoint. Your provider's data policies and charges apply. **Check** may list models and send short test prompts that use credit.

Press Tab to send a `;;` or `;;;` request that needs AI. A desktop CLI may start warming up as you type the trigger. **Save quota** limits AI to manual requests. **Balanced** and **Smart first** also allow automatic suggestions such as formula guesses after a pause. See [AI modes](../INSTALL.md#ai-optional).

| Action | Note content that can be included |
| --- | --- |
| Completion with the AI key | Up to 1,500 characters before the cursor and the rest of the line |
| Formula guess or math rewrite | Up to 300 preceding characters for a guess, or the expression being rewritten |
| Selection with the AI key | The selection, up to 2,000 characters |
| `;;` with a request | The request and, if it refers to earlier text, up to 1,500 preceding characters |
| `;;` after text to continue writing | Up to 1,500 characters before and 300 after the cursor |
| `;;` on a selection or an answer | The selected text (up to 4,000 characters) or the version on screen, plus your instructions |
| `;;;` for deeper analysis | The request, relevant selection or version, and up to 9,000 characters before and 3,000 after the request |
| Any `;;` or `;;;` request | The note's title, the headings the request stands under and the note's tags. Each can be turned off in **AI context**. The folder path and other properties are sent only if you turn them on |
| A request that goes on with a discussion | The earlier requests and answers of that discussion only: the first round and the last five, each shortened. Other discussions and other notes are never included |
| `;;;` with pictures nearby | Up to three pictures stored in the vault near the request (PNG, JPEG, WebP; long side reduced to 1,568 px), only after you choose so on the line before sending or set **Pictures nearby** to always. Pictures from the web are never downloaded or sent. In later rounds the text AI wrote about them goes along, not the pictures |

The gray line under a request shows what will go along before you press Tab. In folders or notes listed under **AI context → No AI in these places**, nothing is sent. **Check: can it see pictures** sends one tiny test picture made by the plugin and no note content. An AI that cannot see pictures is told only how many are nearby.

Your AI rules and a short description of your preferred notation may also be included. Review sensitive text before sending. Cancelling a task cannot recall content already sent.

## Keys and connections

Obsidian's secret storage is used when available. Older installations can fall back to `data.json` in the plugin folder. Check before sharing this file. Configure keys separately on each device. Phone and desktop AI choices are stored separately.

Use HTTPS for remote services. Local or LAN endpoints may also accept HTTP. The provider can receive retries after certain errors. Disable AI or choose **Local only** to keep writing with local suggestions.
