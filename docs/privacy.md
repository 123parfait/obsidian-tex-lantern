# TeX Lantern privacy guide

[README](../README.md) · [简体中文](privacy.zh-CN.md) · [AI setup](../INSTALL.md#ai-optional)

TeX Lantern has no sign-up, telemetry or backend of its own. **AI is off by default.** Local templates, the formula library, previews and practice work without an AI account.

## Local storage

- **Learn from my notes** indexes formulas, words and notation in notes you open or edit. The index lives in `.obsidian/plugins/tex-lantern/learned/`. A full scan requires **Learn from the whole vault once**. Turning this learning option off clears its index.
- **Learn from my choices** controls habit learning. The plugin keeps preferences, accepted patterns, shortcuts and reusable answers in its settings. Review, export or delete them in **My habits**. A shortcut definition such as `;;labx means Experimental methods` is handled locally. A rule such as `;;from now on write vectors in bold` can go to AI with later requests.
- **Clipboard** access is for actions such as copying an installation command or exporting habits. Paste an export yourself to import it.
- If you sync or share the plugin folder, check which settings, learned files and exported habits are included.

## Desktop tools and files outside the vault

The setup wizard can look for Claude Code and Codex and run them to check their versions and sign-in status. If a tool cannot report whether you are signed in, the check may send a short test prompt asking for “OK”. That check includes no note text.

TeX Lantern uses the system temporary directory as a working directory for these tools. For Codex, it can write an instructions file and read and delete a temporary answer file. It can also read `config.toml` in `CODEX_HOME` (normally `~/.codex`) to find the names of MCP servers to disable for the session.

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

Your AI rules and a short description of your preferred notation may also be included. Review sensitive text before sending. Cancelling a task cannot recall content already sent.

## Keys and connections

Obsidian's secret storage is used when available. Older installations can fall back to `data.json` in the plugin folder. Check before sharing this file. Configure keys separately on each device. Phone and desktop AI choices are stored separately.

Use HTTPS for remote services. Local or LAN endpoints may also accept HTTP. The provider can receive retries after certain errors. Disable AI or choose **Local only** to keep writing with local suggestions.
