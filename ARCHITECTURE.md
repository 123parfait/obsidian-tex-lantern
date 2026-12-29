# How TeX Lantern's code is organized

This document explains the layers, what each layer may use, and where a new feature goes. Read it before changing code, then see [CONTRIBUTING.md](CONTRIBUTING.md).

## Principles (long-term)

**Boundary: the note you are editing.** Formulas, Markdown, completion, your own words and shortcuts, AI writing, deeper analysis and edits of an answer all happen around the note in front of you. Questions over the whole vault, agents and a separate chat workspace are left to other plugins.

**Performance: you should not feel Obsidian get heavier.**

| Part | Rule |
|---|---|
| Start-up | Only set up the editor parts that are needed. |
| Formula list | Built when first needed, never parsed twice. |
| Habits | Learned a little at a time; written to disk a moment later, not on every key. |
| AI program | Started when it is first needed; closed by itself after being idle. |
| Deeper analysis | Loaded only when you ask for it. |
| Note context | Read when needed; no scan of the whole vault at start-up. |
| Task system | Works only while there are tasks; no polling when there are none. |
| Answer versions | A fixed number kept; memory freed as soon as they are done with. |

**Unused features cost nothing, used ones are ready at once, work already done is not done again.** Start-up time must not grow with the number of notes, even with 100,000 of them. So: no AI program at start-up (it starts when `;;` is typed; starting sends nothing); notes are learned when opened or edited, what was learned is kept in small files (`learned/`, one per group of notes, at most the 1,000 learned most recently) and an unchanged note is never read twice; timers run only while there is something to check.

**Performance red lines** (checked by `npm test` where they can be measured outside Obsidian):

| Rule | Limit | Guarded by |
|---|---|---|
| Extra start-up time from the plugin | under 30 ms | nothing heavy in `onload`; notes, AI and saved learning all wait until after start-up |
| Everyday completion, per keystroke | P95 under 5 ms | `tests/perf.test.ts` (typing benchmark) |
| Background work, one stretch on the main thread | under 8 ms | `learning/slices.ts` (4 ms slices; 2 ms and only in gaps between keys while you type); `tests/perf.test.ts` |
| AI program during ordinary writing | none | started only on `;;` (`editor/watcher.ts`); `tests/auto-ai.test.ts` |
| CPU when idle | near zero | no polling: timers only while there is something to do |
| Learned data | bounded | at most 3,000 notes in memory, 1,000 on disk; words before too many formulas dropped; habit tables capped |

Later: re-read only the changed part of a note; move big work to a Web Worker.

Hold back on features: the goal is that installing it adds no weight, and uninstalling it, you find you no longer know how to write notes without it.

## 原则（长期）

**边界：你正在编辑的这篇笔记。** 公式、Markdown、补全、你自己的说法和缩写、AI 生成、深度分析、多轮修改，都围绕眼前这篇笔记。全库问答、复杂 Agent、独立的聊天工作区，留给其他插件。

**性能：装上它，感觉不到 Obsidian 变重。**

| 模块 | 原则 |
|---|---|
| 插件启动 | 只初始化必要的编辑器功能 |
| 公式词典 | 按需加载，避免重复解析 |
| 用户习惯 | 增量学习，延迟写入磁盘 |
| AI 进程 | 首次调用时启动，空闲后自动释放 |
| 深度分析 | 用户主动触发才加载 |
| 笔记上下文 | 按需读取，避免启动时扫描整个仓库 |
| 多任务系统 | 有任务才工作，无任务不轮询 |
| 历史版本 | 限制数量，及时释放内存 |

**不用的功能不占资源，用到的功能随时就绪，已经做过的计算尽量不重复。** 哪怕仓库有十万篇笔记，启动耗时也不应该随笔记数量明显增长。所以：启动时不开 AI 程序（打出 `;;` 才启动，启动不发送内容）；笔记在打开或修改时才学，学到的存进几个小文件（`learned/`，按笔记分组，最多存最近学的 1000 篇），没变的笔记不读第二遍；定时器只在有东西要查时才跑。

**性能红线**（能在 Obsidian 外测的，`npm test` 都守着）：插件启动额外耗时低于 30 ms；日常补全 P95 低于 5 ms；后台计算单次连续占用主线程低于 8 ms（学习分成 4 ms 一小段，你打字时只在按键间隙做、每段 2 ms，但不会停下来）；普通写作不启动 AI 进程；空闲时 CPU 接近零（没有轮询）；学习数据有明确上限（内存最多 3000 篇、磁盘最多 1000 篇）。以后再做：只重新分析改动的部分、把大计算放进 Web Worker。

功能上保持克制。理想状态是：用户装上它的时候，感觉不到 Obsidian 变重；卸载它的时候，却发现自己已经不会写笔记了。

## In one sentence

As you type, `editor/` hands the text around the cursor to `core/`; `core/` works out where the cursor is (text, formula, code block…) and asks every feature (`features/`) that works there for candidates; they all compete in one list, ranked by how sure each one is and by your habits (`learning/`), and the best one is the gray text. and on desktop `ai/` can add an AI guess.

## Layers

```mermaid
flowchart TD
  main["main.ts / commands.ts<br/>wires the parts together (thin)"]
  services["services/<br/>suggestions · AI · practice note · learning"]
  editor["editor/<br/>gray text, keys, hint box"]
  ui["ui/ · settings/<br/>settings page, AI setup window, preview rendering"]
  features["features/&lt;name&gt;/<br/>markdown · math · fix · intents<br/>formula-guess · practice"]
  learning["learning/<br/>habit ranking, learning from notes"]
  ai["ai/<br/>Claude Code / Codex / OpenAI-compatible API"]
  discuss["discuss/<br/>a request's discussion: its rounds and versions"]
  context["context/<br/>what goes along with a request: the part of the note, the prompt"]
  tasks["tasks/<br/>the queue: who runs when, finding a request again"]
  core["core/<br/>where the cursor is · hint format · suggestion flow · feature registry"]
  i18n["i18n/<br/>Chinese and English, key names"]
  platform["platform/<br/>Windows · Mac · Linux · mobile"]

  main --> services & editor & ui
  services --> features & learning & ai & discuss & context & tasks & core
  editor --> features & learning & core
  ui --> ai & learning & core
  features --> core & i18n & platform
  learning --> core & i18n
  discuss --> core & i18n
  context --> core & i18n
  tasks --> core & i18n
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
| `discuss/` | itself, `core/`, `i18n/` | A request's discussion (its rounds, versions, pieces taken) without Obsidian, an editor, the queue or an AI program |
| `context/` | itself, `core/`, `i18n/` | What goes along with a request (the part of the note, the prompt), built from plain text: no editor, no AI |
| `tasks/` | itself, `core/`, `i18n/` | The queue and its rules run without Obsidian, an editor or an AI program, so tests cover every order of events. It never keeps what the answers are |
| `ai/` | itself, `platform/`, `i18n/`, Obsidian | How a request is sent to each AI. It never builds a prompt and knows no task, discussion or editor |
| `i18n/` | `platform/` | Key names differ by OS |
| `platform/` | itself | Every OS difference is here; nothing else checks the OS |
| `extras/<name>/` | itself, `i18n/`, `platform/`, Obsidian / CodeMirror | Things that stand on their own (pictures side by side): the rest only registers them and shows their switch |
| `services/` | anything except `main.ts`, `commands.ts` | The parts that do the work, see "services" below |
| `editor/`, `ui/` | anything except `services/`, `main.ts` (types of a service are fine) | They draw and read keys. What they need of a service is handed to them: a host object or a function (`PluginContext`, `TalkBlockHost`, `PanelHost`…) |
| `settings/`, `main.ts` | anything except `main.ts` | These are the wiring |

The AI request layers, top to bottom (0.5.1): a request comes in (`services/task-service.ts`: what was typed → what is asked), its **discussion** keeps the answers (`discuss/`), the **context** says what goes along (`context/`), the **queue** says when it runs (`tasks/`), and **AI** sends it (`ai/`; `services/task-runner.ts` is the bridge). Each layer does its own job only: the queue keeps no answers, the context draws nothing, the discussion does not know which AI answers.

More hard rules (also checked by the script):

- Nothing imports `main.ts`, not even its types. Editor parts, windows, the settings page and commands get the plugin as `PluginContext` (`src/plugin-context.ts`), which `main.ts` implements. It is split by job: `SettingsCtx` (settings + save), `GhostCtx` (gray text), `AiCtx`, `LearningCtx`, `PracticeCtx`, `ShellCtx` (Obsidian calls, status light, keys, language); each part asks only for the jobs it uses (the line checks only get `SettingsCtx`, the AI settings rows `AiCtx`), and only the settings page and the commands take all of `PluginContext`. The settings page is split too: `settings/tab.ts` (general rows, keys), `ai-rows.ts`, `context-rows.ts` (what goes to AI, places where AI is off), `api-rows.ts` (web API), `model-row.ts`, all drawn from the same `Row` list (`row.ts`).
- Files stay under 300 lines and functions under 80 (word lists in a `data/` folder, the tables of rules in `features/*/rules.ts` and tests may be longer; a line longer than 120 characters counts as several). A longer one is doing two jobs: split it.
- A program on the computer is started without a shell, only through `platform/launch.ts`: what you typed never becomes part of a command line.
- A failure that is not shown to the user is noted with `noted()` / `noteTrouble()` (`platform/trouble.ts`; no text of a note in it), so the command "Copy diagnostic info" can tell of it. No empty `catch` without a word on why it is fine.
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
| `editor/ai-gate.ts` | **The single gate for every automatic AI request**: nothing is sent while the plugin is paused, AI is not allowed or not ready, the AI mode does not allow it (`BUDGETS` in `settings.ts`), today's automatic requests hit the cap, or the cursor is in a code block / inline code / properties. Checked when the request is scheduled and again right before it is sent (`tests/auto-ai.test.ts` tests it with the real watcher and fake timers). No Obsidian |
| `editor/on-off.ts` | Pausing, told to every open editor at once: gray text, lanterns, toolbar, discussion boxes and tinted text all listen to it, so nothing stays behind until the next keystroke |
| `services/practice-service.ts` | First run (welcome window, then AI setup), where the practice note lives, opening it (never twice), checking each level and moving on |
| `editor/practice-cards.ts` | The level card drawn in place of the current level's heading, green lines for passed levels, the gray answer, keeping the hidden headings safe |
| `services/ask.ts` | **`;;request` + Tab**: the request after the trigger (also a bare `;;`, and what it means at that place), rules you taught (`;;以后…`), which requests lean on the text above (sent with it, never kept), reading the answer; `askItems` gives local answers first. The prompts are in `context/prompts.ts`. No Obsidian |
| `services/selection-rewrite.ts` | **Selected text + the AI key**: the prompt with the five promises (same meaning, only the selection, only the selection sent, unchanged = nothing shown, one undo) and the check that refuses answers adding words. No Obsidian |
| `ai/quota/`, `services/quota-service.ts` | What is left at each AI set up here (the 「额度」 card, `ui/quota-card.ts`). How a service says it lives with its provider (`quota()`), so a new way changes one file; asking costs no quota, an odd or missing number is "not found out", never a guess. Nothing is asked before the card opens, and not again within 5 minutes |
| `ai/health.ts` | The quiet start-up check of the chosen AI (version and sign-in commands only, no quota). No Obsidian |
| `i18n/ai-errors.ts` | Short error codes from the providers (`BAD_KEY`, `NO_CREDIT`, `NO_MODEL`, `TOO_FAST`, `SERVER_BUSY`, `NO_NETWORK`, `BAD_ADDRESS`, `FILTERED`, `TOO_LONG`…) turned into plain notices and hints |
| `ai/web-check.ts` | The Check button for a web AI service: the models the key may use (a GET, free), then one quick and one deep answer, one line per step. No Obsidian |
| `ai/providers/openai.ts` | **The only code that goes online**: one `requestUrl` POST to `{address}/chat/completions` per AI request, only to the address in the settings, the key only in the Authorization header. The key lives in Obsidian's secret storage (`settings/api-key.ts`, 1.11.4+), else in data.json. A request is sent once more only where that can help, each detour once: the address without `/v1`, a form the service refuses (then the plain OpenAI form), thoughts that used up the whole length limit, a service that says too fast or busy. Works on phones too |
| `ai/providers/openai-services.ts` | The ready-made services (DeepSeek, Qwen, Kimi, Zhipu) and **how each wants a request written**: thinking off for a quick request and on for a deep one (each service has its own switch), Qwen's deep requests as a stream, Kimi's own name for the length limit. Checked against each service's API pages; when one changes, this is the file to change. No Obsidian |
| `ai/providers/openai-read.ts` | Reading what came back: the answer (JSON or a stream's lines, thoughts left out), tokens, whether it was cut at the length limit, and each service's errors (a status, a number, a word) as one set of codes. No Obsidian |
| `settings/device.ts` | **Which AI to use is kept per kind of device.** In the settings file the plain AI fields are the computer's and `aiPhone` holds the phone's; in memory the plain fields are always this device's (swapped when read and written on a phone), so no other code asks which device it is. No Obsidian |

`tests/fake-app.ts` builds the same pipeline from plain objects instead of Obsidian. `tests/suggestion-service.test.ts` and the writing simulation (`tests/sim.ts`) both go through it, so tests exercise the path the plugin really runs.

## AI quota

- `ai/usage.ts`: reads the tokens Claude Code (the result of `--output-format json` / stream-json) and Codex (`turn.completed` from `exec --json`) report themselves; today's requests, failures, retries, saved requests, acceptance per kind of request, and the daily local-solved rate (trend). `settings/usage-text.ts` turns it into a few lines on the settings page.
- Every AI request has one time limit for the whole of it (`ai/client.ts`: waiting behind another request, starting the program, a second try). A program that says its model is not open to the account (`modelProblem` in `ai/cli/process.ts`, e.g. an old Codex) is stopped at once. Codex is kept open in the background like Claude Code (`ai/cli/codex-server.ts`: `codex app-server`, JSON-RPC lines; through the same `WarmPool`), each request a fresh unsaved conversation with TeX Lantern's one-line instructions instead of Codex's agent prompt and with no tool at all (`isolatedDynamicTools` and no `environments`, checked with 0.180; older versions ignore that and get what `ai/cli/codex-settings.ts` turns off, inside the read-only sandbox): the fixed part of a request went from about 43,000 to about 3,800 characters in a measurement with a stand-in model server. A Codex that cannot stay open gets one lean `codex exec` per request (`providers/codex.ts`), stepping down once when a version refuses a flag. When a request ends without an answer, a short word appears at the cursor in place of "AI is writing…" (`say` in `services/ai-service.ts`), not a corner notice.
- `learning/ai-memory.ts`: AI answers you accepted. Compared by the wording left after dropping phrases like “by … we get”: enough shared characters (words in English), and about the same thing (the last two characters must match, so “three-phase current” never gets the voltage formula). No model, no vectors. Stored in the habit data, so “My habits” can show, delete and export them.
- When the local answer is sure (in the formula library, written in your notes, or a similar accepted AI answer), `watcher.ts` sends nothing and counts one saved request (`SuggestionService.sureLocally`).

## AI tasks (0.5.0, discussions 0.5.1)

Two semicolons let AI write for you, three let it think for you. A `;;request` (quick) or `;;;request` (deep) becomes a task that works in the background while you keep writing, and waits at its own request until you come back.

| File | What it does |
| --- | --- |
| `tasks/types.ts` | One task: quick or deep, its note, the request text, its state (queued, running, ready, failed), the answer so far, its versions (at most 10), the selected text it changes (if any), how many changes were asked for |
| `tasks/board.ts` | **Who runs when.** As many requests at a time as the settings say (`limits`: a web service 3 by default and up to 5, a program on this computer 2 and up to 3; without it 2), and one fewer deep ones, so a place always stays free for a quick one (with a single place a deep request may have it); the requests of one discussion run one after the other; the rest wait in line: quick ones first (oldest first), and a waiting deep one goes next once quick ones have passed it twice. Cancel (stops the request itself), try again (one task by itself), the next round (a change asked for on an answer: stopping that round gives the last answer back). An answer that comes back is handed to the discussion layer (`settle`). It only acts when a task is added, ends or is cancelled: no timer, no polling |
| `discuss/rounds.ts` | The answers of a request: each one that comes back is the newest version (at most 10), the version shown (Alt+[ / Alt+]), pieces taken and given back |
| `discuss/talks.ts` | What each discussion remembers: its own rounds only (what was asked, what came back, whether it went into the note). Every round stays, however many; AI gets all of them back while they are short (6000 characters together), else the first and as many of the newest as fit, at least the last 5, each cut to 3000 characters, 12000 in all; a round that only said what AI lacks before the same question went again does not count (`discuss/round-count.ts`); when something stays behind, it is told where and how much, and not to take it for never said (`withEarlier`). A round whose task ends without its answer going in is forgotten. In memory only; past a total cap (3 million characters) the discussions untouched longest go first, never one still at work or the one just used |
| `core/source.ts` | One form for where something comes from (a sentence of a note now; a page of a PDF, a picture, a web page later) and for the marks of an answer: what each part of it rests on. Neither is ever written into a note |
| `discuss/round-id.ts` | Every round has an id of its own, so the same question asked twice, or on two devices, stays two rounds when copies are put together (`discuss/round-merge.ts`). Rounds kept before there were ids get one made from their words, the same on every device |
| `discuss/round-merge.ts`, `discuss/round-order.ts` | Two copies of a discussion put together: every round of either stays (rather one too many than one lost). What came after what in either copy stays so, whatever the devices' clocks say; rounds asked on two devices, neither knowing of the other, go by the time in their ids. Every device comes to the same order, also when three or more copies meet in different ways. A place that means a round (the picked one, a record of what AI wrote in) goes by its id |
| `discuss/round-format.ts` | One round as it is kept: its id, question, answer, and what may be missing (sources and marks of `core/source.ts`, 思考 chosen and used, `steps` for what later versions do). `discuss/history-format.ts` is the discussion and the file around it, `discuss/adopt-format.ts` what AI wrote into the note (kept by `discuss/adopt-book.ts`, the part of `History` for those records) |
| `discuss/extra.ts`, `discuss/file-more.ts` | What a newer version keeps in a record and this one does not know: carried along as `extra` and written back at its own place, for the file, a discussion, a round, a source, a mark and a record of what AI wrote in (at most 100000 characters each; more is left out and counted in "Copy diagnostic info"). It is never changed here, so when two copies meet, the one in the file has the latest (`discuss/round-merge.ts`). A new part that may be missing needs no new `HISTORY_VERSION`; a new version is for a change an older one must not write over |
| `context/request.ts`, `context/where.ts` | What a request sends, built when it is sent (a snapshot): the right part of the note for its kind and the prompt |
| `context/identity.ts` | What a request says about its note: title, the headings it stands under (read upwards from it, code blocks skipped) and tags (properties + the start and end of the text); folder and other properties only when turned on (settings › AI context). Nothing else of the vault is read |
| `context/privacy.ts` | Places where AI is off: one rule per line (a folder, a note, `*` within a folder, `**` across folders). There every AI request is refused before it is built, and the ";;" line says so |
| `context/images.ts` | Pictures for a deep request (`;;;` only): the three nearest ones stored in the vault (PNG, JPEG, WebP; above the request first), never a web address; what is not sent is named. The prompt words about them, `<seen>` (what AI read in them: read / inferred / `[?]` unsure) split off the answer, the size of a picture read from its first bytes, and about how many tokens it costs |
| `tasks/think.ts` | 思考 (0.5.3): `;;` is always quick, whatever stands in the task; `;;;` goes by 自动 unless you chose 快 or 深入. 自动 is decided here from the words of the question alone (no request of its own): only wording, a translation or the meaning of one word goes quick, never when other notes, files or pictures go along; not sure = deep. Each round keeps what was chosen and what was used. What you say in a discussion's box is asked like `;;;`, also when it began with `;;` (`services/task-follow.ts`) |
| `tasks/pieces.ts` | Cuts a long answer into pieces at its empty lines (never inside a code block or a `$$` formula; a heading stays with the piece under it). Put together again the pieces are exactly the answer |
| `tasks/locate.ts` | Finds a request again by its text in a note that was closed and reopened. A request that writes something new must end its line and must not be the tail of a longer trigger (`;;x` inside `;;;x`); one about selected text may stand mid-line, with that text unchanged right before it. The 16 characters on each side, as they were when it was last seen, must be unchanged too (so a request changed while the note was closed, or the same request in another paragraph, is not taken for it). Not there any more, or two copies equally near: no place (an answer is never put somewhere by guessing; see `services/task-kept.ts`) |
| `editor/talk-anchors.ts` | Where each taken answer stands and which discussion it came from (a `StateField` mapped through edits). A request typed on the line right below it, with nothing before it on its line, goes on with that discussion; an empty line between starts a new one. Found again by its exact text when the note is opened again (only where it stands once) |
| `editor/talk-block.ts` | The discussion box drawn under a request (or under an answer you took), never written into the note: `;;;` open while AI thinks and while the answer waits, `;;` a folded line once it has two rounds, a taken answer's folded line only while the cursor is in it or right below it. Folded by you = never opens by itself. In the box: Enter asks (typed ahead while AI works, it waits for that answer), Shift+Enter new line, Esc back to the note (the draft stays), Alt+[ / Alt+] rounds, Tab in an empty box puts the answer shown in. Drawn again in place so the box keeps what you type |
| `editor/task-marks.ts` | Where each request stands in an editor, as a `StateField` mapped through every edit. Writing above or below moves it; changing or deleting the request itself removes the mark, which cancels the task. A mark may also carry: where the sent request ended (`base`; text typed after it on a finished answer is a change being asked for), where the selected text it is about starts (`sel`; changing that text removes the mark too), and the pieces already taken (`took`). Also which finished answer you closed with Esc |
| `editor/task-view.ts` | What a task looks like while the cursor is elsewhere: the request lightly underlined, a small mark at the end of its line (waiting, writing, ready, failed; a deep one counts its seconds in its own element). A click or tap on the mark goes there. `TaskWatch` tells the service when marks went away and when an editor shows another note |
| `editor/sel-guard.ts` | **Selected text is never lost to `;`.** An input handler holds the first `;` typed over a selection back, opens a request right after the text on the second one, and lets any other key go in the way the editor would have done it. `selTarget` keeps the text marked while its request is written; `exitRequest` takes the request away outside undo and selects the text again. Off when AI is off |
| `editor/task-keys.ts` | The keys of an answer, taken over only while it shows: one piece (Ctrl+→), the piece back (Ctrl+←, refused when you changed it), versions (Alt+[ / Alt+]), Esc. The phone buttons run the same handlers |
| `context/prompts.ts` | One short prompt per kind of request: quick, go on writing (`;;` alone), deep, a change to an answer, a change to selected text. Each carries only what it needs |
| `services/task-kept.ts` | Answers whose place was lost (the note changed while it was closed): kept in memory only, at most 5, for 30 minutes, tidied when looked at (no timer), cleared when the plugin stops; a task still working when its place is lost goes on and its answer is kept. Said once at the cursor; the command "Bring back the latest AI answer" shows them as gray text, Tab puts one in. A task you cancelled yourself is never kept |
| `services/task-ghost.ts` | The gray text for the task under the cursor: its state, its answer (with version and pieces), the change being typed on it, or the request being written about selected text |
| `services/task-service.ts` | Where a request comes in: `send` (a request, going on, selected text), `revise` (the next version), what you do with a task (take, cancel, versions, pieces) |
| `context/sent.ts`, `context/plain-note.ts` | The passages that go along with a request, numbered (the note itself, passages found, files put on it, sentences quoted earlier in the discussion), and a note as plain words with a map back to its Markdown: a quoted sentence is compared without its marks, and found again with them |
| `context/only-text.ts` | Only the new text goes into the note: a change to selected text is asked for between `<new>` and `</new>`; without the pair and with words of AI's own around it, AI is asked once more, and if it stays unclear nothing is written (its words are shown as a question). Everywhere else a pair such as `<content>` around an answer goes; HTML, code and your own tags stay |
| `context/cite.ts` | How AI says what each sentence rests on (`<src n="2">the sentence</src>`, `<calc>`, `<guess/>`, `<known/>`, `<plain/>`), the rules it is given for that, the tags taken out of an answer (also while it is written), and the one question about places that did not match |
| `context/gap.ts`, `core/your-words.ts` | A sentence that stops short where a tag stood ("写的是：") gets the quoted words back; words of an answer that only say again what you typed are said to be yours, in the words you typed |
| `services/number-gate.ts`, `core/number-changes.ts`, `ui/numbers-modal.ts` | **Your own text is never changed unasked.** The changes of a rewrite show in the text itself (`editor/review.ts`); one that goes in as a whole (a table, one put in from its discussion, 替换选中文字) names the numbers and units of yours it changes, and nothing is written before you say so |
| `core/chinese-number.ts` | Numbers written in Chinese (三十二, 一百五), read in one place: math in words, one-line requests, comparing numbers |
| `core/quote-check.ts`, `core/numbers.ts`, `core/compound.ts` (an amount in several parts, "2 分 30 秒", "1 kg 200 g": one rule from the table of units, no list of writings), `core/units.ts`, `core/sum-check.ts`, `core/ratio.ts` | **The plugin compares, not AI** (0.5.3): is this sentence in that text word for word (and on which page), which numbers with a unit are in a text, are two of them the same, does this sum come out from numbers that are there (own parser, no `eval`), is a ratio like 1:16 what such a division comes to. Plain text in, no note, no AI: 0.5.5 uses the same for PDF |
| `services/answer-check.ts` | An answer and the passages that were sent in, sources and marks out: which part rests on which sentence, which numbers are in neither a source nor your question, what is wrong and why |
| `services/history-disk.ts` | The files of the kept discussions, written so nothing in them is lost: read again and merged right before they are written, a file that goes is taken in first and goes last. Moving them (`copyAll`, `dropCopied`): not while a file there is not read; both places put together apart from what is open; on a failure nothing has changed; only what was copied, and only as it was copied, is deleted. **Before a file goes or is put back it is read once more**: what another device wrote there in the meantime stays |
| `services/task-check.ts`, `services/task-prompt.ts` | Between an answer coming back and you seeing it as finished: tidy, compare, ask once more for only the places that do not match (at most 12, one minute; never for selected text, never where AI is off), then find each quoted sentence's place in its note. What still does not match stays and is marked: an answer is never held back and never quietly changed. What AI said itself is no basis later: numbers it gave as general knowledge, found nowhere, or compared with nothing (`loose` of a round) have to be found or marked anew, also when you point at that answer (a quote is AI's words, not yours). When AI does not say what an answer rests on, but all its numbers are yours or were compared before, that is said (`yours`, `before`). The prompt of a round with its numbered passages is built in `task-prompt.ts` |
| `discuss/to-note.ts` | An answer the way it goes into a note: a number that was found nowhere is written as `[数字待查]` / `[number?]`, whole or in the parts you picked. Everything that puts text into a note, or looks for a taken answer in one, goes through it |
| `core/drawing-numbers.ts` | Says which numbers of a ```mermaid or ```svg block mean something (words, or the data it is drawn from). `answer-check.ts` compares them as well (never asked again: code is not put in piece by piece). In a label `to-note.ts` writes the plain words; for data, which no words can replace, a line under the drawing. Every change of AI's that is shown first (`review-host.ts`) starts from that text. Numbers in formulas on their own lines and the days of a progress chart are not compared. |
| `services/source-find.ts`, `services/source-host.ts` | Where a quoted sentence stands today: unchanged, more than once, changed, note gone, AI off there. A press opens the note with that sentence lit the way Obsidian's search does it (`eState.match`, not in Obsidian's public API: when nothing lights up it is scrolled to and lit by us), a changed one at its heading. A note where AI is off is never read Rows on screen look again when a note changes (`watchNotes`). |
| `services/fresh-gate.ts`, `gate-ways.ts`, `redo.ts`, `ui/stale-modal.ts` | Every way an answer gets into a note passes here: what it rests on is looked up again right then, in the text on screen. Changed since: nothing is written, and you choose 按新内容重算 (one more request, `redo.ts`) or 仍插入旧答案. AI is never asked again by itself |
| `services/ai-wrote.ts` | AI's own words in a note (the records of `traces.ts`, not marked 已核对) prove nothing: a sentence that stands only there is kept with `byAi`, never ticked, and what is asked is still looked for in the other notes. |
| `editor/source-marks.ts`, `editor/source-rows.ts` | What an answer rests on, drawn: small numbers and gray words in the answer (推断, 常识), numbers found nowhere in orange, a row for each source under it, one line for a quick answer. Never text of the answer: not picked, not copied, not put into a note. An answer from before 0.5.3 was never compared, so nothing is claimed about it |
| `services/task-runner.ts` | The bridge from the queue to `ai/client.ts`: how hard to think, how long it may take, the longest answer, the answer so far, an answer cut to its whole pieces |
| `services/task-talks.ts` | Discussions in the editors: which discussion a request goes on with (the line right above), taken answers found again on reopen, the send line, and what a discussion box shows |
| `services/task-hosts.ts` | What the editor parts of tasks (marks, discussion boxes) need of the task service, so `main.ts` only wires them in |
| `editor/send-line.ts` | The line under a request before it is sent: what goes along (📄 title › headings, 🏷 tags, ↳ the discussion it goes on with), or "AI is off here" |
| `services/task-pictures.ts` | The pictures of one deep request: decided when it is sent (your choice on the line, or the setting), read while it waits, put with its first answer only. A model that says it cannot take pictures gets the request once more without them (only told how many), and that is remembered |
| `services/image-load.ts` | Reads pictures from the vault (found the way Obsidian finds a link), makes one smaller when its long side is over 1568 px, never downloads or writes anything; which AI and model can see pictures, and how the AI in use counts picture tokens |
| `services/vision-check.ts` | The settings button "Check: can it see pictures": one tiny single-colour test picture, asked for its colour; the result is kept per AI and model |
| `services/task-places.ts` | Keeps each task at its request in the open editors: follows the marks, finds a request again in a reopened note (or keeps its answer when it cannot), redraws only the editors that show the task |

The rules, each with tests in `tests/tasks.test.ts`, `tests/task-service.test.ts` and `tests/task-rounds.test.ts` (the real service, gray-text field, key handlers and editor watch, with the AI answered by hand):

- **Writing is never blocked.** Sending changes nothing in the note (only a mark is added). The answer so far is drawn only under the cursor; while the cursor is elsewhere a growing answer causes no editor update at all.
- **Nothing goes into the note by itself.** An answer shows once the cursor is on its request, as gray text right where it goes, and stays there when the cursor goes on (`editor/stays.ts`; its keys work only while the cursor is on it) until Esc or writing in its line folds it (`editor/answer-view.ts`; never the box of `editor/widget.ts`, which is for suggestions made without AI). Tab takes it as one change with its own undo step, so one undo gives the request back. Changing the request (even writing on at its end) ends the task, so an answer can never land on text you changed.
- **Keys keep one meaning.** Tab takes the whole answer (or tries a failed task again, or opens an answer you closed); Esc closes a finished answer (it stays ready) and cancels one that is not finished. Both only while a task's gray text shows; everywhere else they do what they always did. On phones the same two actions are buttons in the hint box.
- **Keys are taken over only on an answer.** Alt+[ / Alt+] show the version before / after, Ctrl+→ takes one piece and Ctrl+← puts the last one back, only while the answer of a task shows at the cursor; with no task they switch ordinary candidates and move by word as always.
- **Changes in place, with little history.** `;;change` typed right after a finished answer asks for the next version: only the version on screen and the change are sent, never the earlier versions or requests. Up to 10 versions are kept and all are let go when one is taken.
- **Pieces never lost, never twice.** Taking a piece puts it right before the request, as its own undo step; what is left becomes the answer. Undo (the editor's, or Ctrl+←) takes it out and puts it back at the front of the answer; redo counts it as taken again. A piece you edited is not taken back.
- **Selected text stays until you take the new one.** The request stands after the text, the text stays marked, and the answer replaces it only on Tab: the request is removed outside undo first, so one undo gives back exactly the text as it was. Esc at any point leaves with text and selection as before. Changing the selected text while AI works ends the task.
- **A deep request is only sent by Tab** (never after a pause), carries the note around it (up to 9,000 characters before and 3,000 after, the place marked), gets more time, thinks harder when the question asks for it (`tasks/think.ts`; `--effort high` in its own Claude Code process; `effort: "high"` per turn for Codex) and may use its own model (`aiModelDeep`).
- **Not heavier.** With no tasks there is nothing to do per keystroke beyond one empty-list check, no decorations, no timer. A second AI process (`ai/cli/warm-pool.ts`; a third when the setting allows three at once) is opened only while that many tasks run at once or for a deep request on Claude Code, and closed after 2 idle minutes; other requests still share one process.
- **Discussions (0.5.1).** A request on the line right below a request or a taken answer goes on with that discussion (`services/task-talks.ts`); after an empty line it opens a new one. A discussion's memory is its own rounds only, sent back right before the new request (`withEarlier` in `context/prompts.ts`); nothing is shared between discussions except the note's text itself. The acceptance script of the plan (four sentences typed one below the other, taken or not) is `tests/acceptance-051.test.ts`.
- **Pictures go with `;;;` only, and only when you said so** (`services/task-pictures.ts`): chosen on the line before sending (three gray-text choices stepped through with the "other option" key, a button on phones) or by the setting. They go with the first answer of a request; later rounds get what AI read in them as text (`<seen>`, kept per discussion, shown folded, never put into the note). A model that says it cannot take pictures gets the request once more without them and is remembered as such (`aiVision`).
- **A click on the lantern of a ";;" answer that shows opens its discussion** (`editor/lamps.ts` `toggleLamp`; on a phone the button 「展开聊」): nothing is sent and nothing about it changes until you say something there; that is asked like `;;;`. The lantern key at the answer opens it too, to pick sentences.
- **AI may ask back** (`<ask>` as the whole reply): the question is a round of the discussion that cannot be taken (gray text id `task-ask`, Tab does nothing); your reply is typed as the next round and goes with the original request.
- **Use is counted per kind** (`ai/usage.ts`): quick and deep requests apart (sent, answered, failed, cancelled, tokens), and a request you cancelled is not a failure.
- **A quick answer is short, and a cut answer is never put in half.** The quick prompt names a length; web services get a limit in tokens (1,200 quick, 4,000 for text that comes back whole, which from 0.5.1 includes a request about text that is already there, such as translate or polish the paragraph above, and one that goes on with a discussion; none for a deep answer with thinking, because services count the thoughts into it). An answer that stops at the limit, or is longer than a quick one may be, keeps its whole pieces (`wholePieces` in `tasks/pieces.ts`) and says the rest is missing; when nothing whole is left, or the answer would replace selected text or stand in a formula, the task fails with words instead (`TOO_LONG`). Tests: `tests/answer-length.test.ts`.
- **The same on every platform.** One script of task interactions is played with the keys of Windows, Mac and Linux and with the phone's buttons (`tests/platforms.test.ts`): each platform's hints name its own keys, another platform's keys do nothing, and without a task none of the keys is taken.

## Request box, lantern and toolbar (0.5.3)

From 0.5.3 on, nothing TeX Lantern draws is ever written into the note: no request text, no marker, no hint. `tests/purity.test.ts` checks the rules that can be checked in code (no markdown post-processor, no zero-width characters, every mark class hidden or neutral in the print CSS).

| File | What it does |
| --- | --- |
| `editor/ask-box.ts`, `editor/ask-box-dom.ts` | `;;` / `;;;` typed in body text → a temporary request box (block widget with a textarea). The semicolons are taken at the keystroke (`inputHandler`, IME read after composition) and are not kept in undo history; Esc on an empty box gives them back. Drafts per note in local storage, ↑ restores. Phones: "Send ↵" and "✕" instead of Tab / Esc |
| `services/box-host.ts`, `services/box-send.ts` | Wires the box, lantern and toolbar into the plugin. Sending: taught shortcut / rule → local answer as gray text at the place → otherwise `tasks.sendAt` (a point task) |
| `services/task-box.ts`, `editor/task-view.ts`, `tasks/locate.ts` | A box request is a point mark (from = to) instead of a request line; the place line under it ("✦ Write · … · writing") is a widget, never text. Restore after reopening finds the place again (`locatePoint`) |
| `services/old-requests.ts`, `ui/old-requests-modal.ts` | Command "Clean up old request lines": lists old `;;` lines, copy, remove ticked ones in one transaction (one undo) |
| `editor/lantern.ts`, `editor/lantern-menu.ts` | The lantern on a resting empty line and its menu (items teach the typed way; ✦ Ask the lantern opens the box) |
| `editor/sel-bar.ts`, `editor/sel-bar-acts.ts`, `ui/editor-menu.ts` | The selection toolbar (a CodeMirror tooltip) and the same actions in Obsidian's right-click menu. ✦ buttons only fill the box |
| `editor/key-route.ts` | Who owns a key, by real focus: IME → own box (menu, toolbar, panel, discussion, request box) → small editor (table cell, canvas) → gray text → Obsidian. Every binding in `editor/keys.ts` passes through it |
| `editor/talk-draft.ts` | Draft editing of the lit sentence while picking in a discussion (typing / F2 / double-click; Enter or Esc back to picking) |
| `features/practice/trial.ts`, `editor/trial-card.ts` | The one-minute try note opened at the first start |
| `settings/ai-way.ts`, `settings/local-rows.ts` | The first AI question (program / API key / local model / no AI) and the local model rows |

The lantern key (`openSelBar || openLantern`, after a discussion or the ready panel) never asks AI; the old "plain words to formula" request is the command "AI complete". Long notes: `services/suggestion-service.ts` reads only `BEFORE_WINDOW` characters before the cursor (moved back to a line start, never cutting a formula) and passes the offset on (`RuleInput.offset`); `tests/long-window.test.ts` checks it gives the same answers as the whole text.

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

`core/spoken/` reads math said in words, with no AI: `二分之一`, `根号下x加一`, `x的平方除以2`, `x从0到1的积分`, `x squared plus 1`. It sits in the core so a `;;` request, the words inside a formula and the words in running text (no `$` yet) all get the same answer. `text.ts` tidies and reads Chinese numbers, `expr.ts` reads one expression, `forms.ts` the calculus phrases, `index.ts` a whole formula, `special.ts` fixed-shape requests (choose, conditional probability, 存在…使得, math already typed in symbols), `tail.ts` the math at the end of a line of text (never starting inside a word, a number, or after an operator word: never half of it). The rule that keeps it safe: all of it reads, or there is no answer (AI may give one). `english.ts` keeps English words out of it by what stands around them, with no list of words ("If a = b" is a sentence, "L di/dt" is not), and `core/names.ts` does the same for a slash between names (`TCP/IP`, `I/O`).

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
| `order` | When it is asked: smaller = earlier (default 50) |

Features are asked by their `order`, smallest first (fix 10, markdown 20, math 30, intents 40, formula-guess 50, practice 60). A future add-on could add features through the same interface: `app.plugins.plugins["tex-lantern"].api.registerPack({...})`, and they would be asked before the built-in ones. TeX Lantern itself depends on no other plugin.

### Adding a feature

1. Create a folder under `src/features/`, e.g. `features/chem/`, with `index.ts` (exporting a `Feature` named like the folder: `chem`; `formula-guess` → `formulaGuess`), rules, English text and `chem.test.ts`.
2. Run `npm test`. That is all: there is no list to edit.

### Found by folder, not by a list

So that two people adding two things never edit the same file, `scripts/generate.mjs` makes these from what is in the folders. It runs by itself before `npm test`, `npm run build` and `npm run test:ui`; commit `list.ts` when it changes (CI checks that it is up to date); `styles.css` is built for the release like `main.js` and is not in git. Nothing is looked up while the plugin runs: the result is ordinary code in the build.

| You add | It ends up in |
| --- | --- |
| a folder in `src/features/` | `src/features/list.ts` |
| a file in `src/styles/` (the number in front says the order; a later file wins) | `styles.css` |
| `anything.test.ts` in `tests/` or next to the code | the next `npm test` (each file in a process of its own) |
| a file in `tests/ui/cases/` | the next `npm run test:ui` |

## The path of one key press

1. `editor/ghost-field.ts` sees that you typed (it waits while an IME is still composing).
2. `services/suggestion-service.ts` takes the text around the cursor and calls `suggest()` in `core/engine.ts`.
3. `core/context.ts` scans once to tell whether the cursor is in text, a formula, a code block, inline code, or a money amount like `$5`. `contextAt(doc, pos)` shares that scan with every part asking on the same keystroke, and remembers the state at a line start every ~2000 characters; `editor/context-carry.ts` hands the states before an edit to the next version of the note, so a keystroke in a long note scans only from the last remembered line (`tests/perf.test.ts` checks it against a scan from the top on random notes and edits).
4. The engine asks each feature in order. The first one with a hint gives the list; a later one only adds what it is surer of (`core/confidence.ts`: how sure each kind of suggestion is, 0–100, e.g. a formula named in the words 90, only the `$` sign 20). The list is shown surest first; how often you take a suggestion moves it up to 10 either way (`learning/mastery.ts`), and your habits order the ones that are equally sure (by `habitId`: the candidate itself, e.g. which formula, where one rule offers several). While you type, `editor/ghost-field.ts` shows suggestions below 50 only after a 350 ms pause (`editor/watcher.ts`), so a bare word that may start a sentence does not flash; typing exactly the start of the gray text keeps the rest without recomputing.
5. Right after `$`, `features/formula-guess` guesses the whole formula from the library, your notes and the AI cache.
6. `learning/habits.ts` re-ranks by your habits; `editor/widget.ts` draws the gray text, the hint and the preview of what is made without AI.
7. On Tab, `editor/keys.ts` first asks `editor/key-route.ts` who owns the key (an input method, one of TeX Lantern's own boxes, a table cell, or the gray text), then passes `editor/guard.ts` (not composing, one cursor, no selection, a normal note editor), and inserts the text as a single undo step.

## Phones and tablets

- `isDesktopOnly` in `manifest.json` is `false`.
- On mobile `platform` is `platform/mobile.ts`: `cli: false` (no AI program can be started, so `ai/providers` offers only web services there; the AI setup window and the AI practice level are hidden), `touch: true` (a bar above the keyboard instead of Tab and Esc).
- AI works on phones through a web service with the user's own API key. The choice of AI, its model, its address and the yes to AI are the phone's own (`settings/device.ts`), so a settings file shared with a computer never switches one device's AI off from the other. Tests: `tests/phone-ai.test.ts`.
- **Its own hands, the same things** (decided 12-23): what a gray text, a request, a discussion or the bunny is stays the same as on a computer; only where it stands and how it is worked differs. All of it is switched on in one place, `editor-setup.ts`, when `platform.touch`.
  - `editor/touch-bar.ts` is the one bar above the keyboard; `editor/touch-acts.ts` works out its buttons from the editor's state (gray text → no / use it, task → cancel / send / versions, template → back / done / next; one `;` just typed → ✦, from `askAfterSign` in `ask-box.ts`), so they can be tested without a page. Nothing in the note has buttons.
  - `editor/over-keys.ts` is the strip all of these stand on. Obsidian's toolbar goes away meanwhile: on iPads and Android it is part of the page, on iPhones it is drawn by the app and hides while a direct child of `body` has `data-covers-native-chrome` (Obsidian's own way, internal: the one place to look at when it changes). The iPhone's round ✕ (close the keyboard) stays as long as the keyboard is up, so the strips leave that corner free (`has-corner`); the tests put a stand-in there and check that nothing is under it.
  - `editor/places.ts` holds the places of a template and the way out of it; `editor/matrix-cells.ts` draws a matrix being filled in as cells over its LaTeX. The cursor stays in the note, so typing, undo and input methods are the editor's own.
  - `editor/ask-composer.ts` holds the request box on the keyboard; `editor/talk-dock.ts` holds the discussion: a sheet on a phone, right of the note or under it on a tablet (the last choice is kept on the device). Both show the same elements as on a computer. `editor/talk-pick-tap.ts`: a tap keeps or drops a sentence.
  - `editor/press.ts`: a button acts when the finger lifts and never takes the focus, or iOS closes the keyboard.
  - Drawings by finger: what is picked in one (`partOf` in `editor/sel-bar.ts`) and a change shown before it goes in (`editor/change-review.ts`) have their buttons in the same bar (`pickedBar`), with or without a keyboard; `editor/own-bar.ts` lends the bar to words being typed over (`editor/flow-words.ts`). In `editor/flow-pick.ts` a finger drags only a box already picked, so a page with a big chart can still be turned.
  - `settings/toolbar-row.ts` puts ✦ on Obsidian's toolbar (its own list of commands).
- The empty-line lantern and the selection toolbar do not show by themselves on touch (the system selection menu stays in charge); the command "Open the lantern" (for the mobile editing toolbar) opens either one (`can()` in their hosts).
- Mobile keyboards often don't send single key events, so on mobile hints are computed after a short pause in typing (`editor/watcher.ts`).
- `npm run smoke` loads `main.js` in an environment without Node modules to make sure it opens on mobile.

## Tests and checks

| Command | What it checks |
| --- | --- |
| `npm test` | Structure check + all behavior tests (feature tests live in their folders, the rest in `tests/`; `tests/pitfalls.test.ts` collects past mistakes, `tests/typos.test.ts` typos and messy math, `tests/suggestion-service.test.ts` the full text-to-gray-text pipeline, `tests/e2e.test.ts` types a whole ~1000-character note key by key with `tests/sim.ts`, `tests/auto-ai.test.ts` the automatic AI gate, `tests/budget.test.ts` usage, the four modes and AI answer memory) |
| `npm test -- review lamps` | Only the test files with these words in their name |
| `npm run test:ui` | The browser tests: the plugin in a real Chrome with a stand-in for Obsidian (`tests/ui/pages`), real keys, mouse, an input method, the phone layout, Chinese and English, light and dark. Needs Chrome (`CHROME_PATH` if it is somewhere unusual). `npm run test:ui -- talk-tab en` runs one; `TL_SHOTS=1` saves pictures in `tests/ui/.out/shots` |
| `npm run test:perf` | Timing limits; apart, because a busy computer would fail them |
| `npm run check` | TypeScript types |
| `npm run lint` | Obsidian's official plugin review rules |
| `npm run build` then `npm run smoke` | The bundled plugin loads on desktop and mobile |

CI (`.github/workflows/ci.yml`) runs them on every push and pull request; timing and browser tests report there without blocking. All of these must pass before a release; the release workflow (`.github/workflows/release.yml`) runs them again in the same order. See [docs/RELEASING.md](docs/RELEASING.md).
