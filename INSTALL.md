# TeX Lantern v0.5.4 install guide

[README](README.md) · [简体中文](INSTALL.zh-CN.md) · [Privacy](docs/privacy.md)

An Obsidian typing and thinking helper that lets you keep your mind on writing: write Markdown and formulas in plain words, a gray prediction appears after the cursor, and Tab takes it. The basics work fully offline; you decide when AI is used. Works on computers (Windows / Mac / Linux) and on phones and tablets. Needs Obsidian 1.8.7 or newer (Settings → About shows your version).

## First install
1. Open the folder of your Obsidian vault and go into `.obsidian/plugins/`. If you can't see `.obsidian`, turn on "show hidden items" in your file manager (on a Mac press ⌘⇧.). If you have never installed a community plugin, there is no `plugins` folder in `.obsidian` yet: create it.
2. Create `tex-lantern` here and put `main.js`, `manifest.json` and `styles.css` from the [same release](https://github.com/123parfait/obsidian-tex-lantern/releases) inside it. If you have a packaged plugin zip, extract its `tex-lantern` folder here instead. Avoid nesting two folders of that name.
3. Open Obsidian → Settings → Community plugins → turn off "Restricted mode" → click the refresh button next to "Installed plugins" (still not listed? restart Obsidian, or run "Reload app without saving" from the command palette) → turn on "TeX Lantern".
4. Make a new note, type `3 todos` on a line of its own and press Tab when the gray text shows: three checkboxes mean it works. No need to set up AI now; do it when you need it (see [AI (optional)](#ai-optional)).

## Upgrading from 0.5.x
Replace `main.js`, `manifest.json` and `styles.css` and turn the plugin off and on. Settings, habits and keys are kept. What changed in 0.5.3 is under [0.5.3](#v053): `;;` and `;;;` now open a request box, and the question is no longer written into your note. Old `;;` request lines left in your notes are never changed by themselves; they are plain text now. To tidy them up, run "Tidy up old request lines (;; / ;;;)" from the command palette: it lists them first, and one undo brings them all back. New in 0.5.1: discussions, pictures, and the "AI context" settings (see [Discussions](#ai-tasks)). New in 0.5.2: ready discussions side by side, kept discussions, more command-line AIs (ACP), and a shorter settings page (see [0.5.2](#v052)).

## Upgrading (from 0.4.x or older)
1. Turn TeX Lantern off in Obsidian first.
2. Replace the old files in `.obsidian/plugins/tex-lantern/` with the three new ones. Don't delete `data.json` in the same folder: it holds your settings and progress.
3. Back in Obsidian, turn TeX Lantern on again (or restart Obsidian).
4. If an older `.obsidian/plugins/keyboard-coach` folder is still there, delete it, or the gray text shows up twice.
5. The old "TeX Lantern beginner practice" note is no longer used (the levels now live in "TeX Lantern practice ground"). Delete it if you like.
6. After upgrading, AI does not start by itself: open "AI setup" and click "Use this", or pick one under Settings → AI completion → "Which AI". Until then AI sends nothing.
7. If you already have "TeX Lantern practice ground", it is tidied up the next time you open the levels (levels you haven't reached are folded away until you get there). Everything you wrote stays. The old level side panel closes by itself. Settings, learned habits and hidden hints are all kept.

## First start
1. A note "One-minute try" opens with three steps: type `3 todos`, `table 3x5` and `x squared`, and press Tab when the gray text shows. Each step gets a ✓; after the third it tells you that all of this happened on this computer, with no internet and no AI set up. Then click "Start writing", or "Explore more" for the practice levels. To try it again: search "One-minute try" in the command palette.
2. AI is not set up at the first start: local suggestions and practice come first. You are asked to pick an AI only later, when you type `;;` (it tells you AI is not on yet) or in the settings. The first question has only four answers:
   - "An AI already on this computer": Claude Code or Codex, your own subscription. The program picker and "Check" are on the same row; click "Install" if it is missing, "Sign in" if you are not signed in.
   - "Your own API key" (computer and phone): pick a service, get a key, paste it into the box and click "Check".
   - "A local model": Ollama or LM Studio, running on this computer. No key, and nothing leaves this computer.
   - "No AI for now": nothing is sent; formulas, tables and typing help work the same.
3. Levels: the level cards are in the note "TeX Lantern practice ground". The empty line under a card shows in gray what to type; type it or press Tab. When it's right the card turns green and the next level starts; a passed level becomes one green line "✓ Level N done". When something is wrong the card says what (for example no space after #, or the input method is still in Chinese). Cards have "Back", "Skip" and "Later".
   - Basic levels: headings, numbered lists, to-dos, bold, formulas, fractions, tables, a table from "rows and columns", note links.
   - More levels: no symbols needed, write math the way you say it, guess a whole formula, Tab out of brackets, see brackets clearly, say what you want with ;; (for example ;;3x3 matrix; what works locally needs no ;; — just type "3x3 matrix"), and two you can skip: complete your common phrases and let AI help (not on phones).
4. To practise again: open the command palette (Ctrl+P on Windows, ⌘P on a Mac) and search "levels", or click "Start / continue" in the settings.

[View a practice level](docs/gifs/practice-en.png)

## Everyday use
| What | Windows / Linux | Mac |
| --- | --- | --- |
| Take the prediction | Tab | Tab |
| Dismiss it | Esc | Esc |
| Take only the next word | Ctrl+→ | ⌥→ |
| Another prediction | Alt+] / Alt+[ | ⌃] / ⌃[ |
| Lantern key | Alt+/ | ⌃/ |

- **The lantern key does what fits the moment** (the first of these that is true): with text selected it opens the selection toolbar; with a question not sent yet it goes back to its request box; with the cursor at the place you asked it goes into that discussion; on an empty line it opens the lantern menu; otherwise it opens the discussion search. It never asks AI by itself.
- **The lantern on an empty line**: rest on an empty line and a small lantern shows at its start. Click it (or press the lantern key) for a menu: "Ask the lantern" at the top (opens the request box), then heading, to-do list, table, formula, quote and note link, and "This note's discussions" at the bottom. Point at an item and it tells you how to type it directly. On a line with text the command "Open the lantern" opens it too: a link goes in at the cursor, anything else goes on a new line below, and your line stays as it is.
- **The selection toolbar**: select text with the mouse and a row of buttons shows above it when you let go: bold, italic, strikethrough, link, ∑ to formula, ✦ Lantern; for a few lines, list, to-do, table and quote; for English text also ✦ Translate and ✦ Polish. A ✦ button only fills in the request box; nothing is sent until you press Enter. For a keyboard selection, press the lantern key, then ←→ to move, Enter to run, Esc to leave (the selection stays). The same actions are in the right-click menu (Shift+F10 or the menu key open it too).
- The empty-line lantern and the selection toolbar can each be turned off: Settings → TeX Lantern → Advanced → "While writing".
- Every key can be changed: Settings → TeX Lantern → Advanced → Keys (for example make → take the hint). Hints then show the key you picked. The lantern key is changed there too and works any time in a note; you can also give the command "Open the lantern" a key in Obsidian's hotkey settings.
- When a key could mean several things (Tab, for example), the real keyboard focus decides, in this order: an input method choosing a word → the input method; the request box, a toolbar, a menu or a discussion box has the focus → that box; a small editor such as a table cell → it handles the key; TeX Lantern gray text is showing → take it; otherwise → what Obsidian always does (indent, for example).
- In a template, Tab jumps to the next dotted box.
- No symbols to remember: start a line with words like "table", "todo" or "quote" and the matching structure is offered.
- A tip you have seen a few times hides by itself. Press Esc on the same hint 3 times in a row and it stops showing; the settings can bring it back.
- **The small TeX lantern at the bottom right**: click it for a menu with this note's discussions, search discussions, lantern marks (which small lanterns show in the text: all, only what is still open, none; all of them at first), quota, pause and settings.
  - **Quota**: what is left at your AI and what TeX Lantern used today; asking costs no quota. It can be read for Claude Code, Codex, GitHub Copilot, DeepSeek, Kimi and OpenRouter; for the others you are sent to their website, and a number is never guessed. With several AIs set up, this is also where you switch.
  - **Pause**: gray text, the small lanterns beside and at the end of lines, the toolbar and the discussion boxes all go at once, and the light goes dim; an answer being written goes on. Choose "Resume" and discussions and lanterns come back as they were, none missing; an answer that got ready meanwhile is announced then. The command "Toggle suggestions" and "Suggestions on" in the settings are the same switch.
- Code blocks, inline code and prices like `$5` or `$5/month` stay quiet.
- Turning off "Learn from my notes" in the settings works at once and clears what was learned.
- It learns how you write: what you pick often moves up, and formulas and phrases from your own notes are used for completion, all on your device, with no AI quota. Each folder keeps its own habits, and when you change something you accepted, next time it offers your version. No amount of learning puts a looser match ahead of an exact one.
- "My habits": Settings → TeX Lantern → My habits (or search "my habits" in the command palette) shows what it remembers. Delete items one by one or all at once, or export and import them to another computer.

## Writing formulas
- No `$` needed: write `3^2+4^2`, `sqrt3`, `6 divided by 3`, pause, press Tab, and the whole thing becomes a formula. Adding a `$` before math you already wrote wraps it too.
- Typos are fine: one or two wrong letters (`sqrr`, `frca`) are still recognised, and the hint shows the right spelling.
- Long, messy math goes to AI: if AI is ready, a pause brings the whole formula; without AI there is no hint, never a half-fixed one.
- Guess a whole formula: write "by the Pythagorean theorem" and type `$`; the gray text offers the whole formula, first from common formulas and your notes, then from AI if it is ready (the same text is asked only once; can be turned off).
- In a formula, when `}` `)` `]` comes right after the cursor, Tab jumps over it.
- With nothing between `$|$` or `{|}`, one Backspace deletes both sides.
- `^10` becomes `^{10}`, `a/b` can become a fraction, and `(` `)` around something tall like a fraction can become brackets that grow with it.
- While the cursor is in a formula, a preview shows below; brackets are colored, and the pair around the cursor lights up.
- All of these are under Settings → TeX Lantern → Advanced → While writing formulas, each with its own switch.

## Platforms

| Feature | Windows, macOS and Linux | Phones and tablets |
| --- | --- | --- |
| Local completion, previews and practice | Yes | Yes |
| Accept or dismiss | Tab or Esc | "✓ Use it" or "No" in the bar above the keyboard |
| API services | Yes | Yes |
| Claude Code and Codex CLI | Yes | No |
| Empty-line lantern, selection toolbar | Yes | With the command "Open the lantern" (can go on the phone's editing toolbar) |

## Phones and tablets
- Install the same way: put the `tex-lantern` folder into the vault's `.obsidian/plugins/` (you can do it on a computer and sync), then turn it on in Obsidian.
- **One bar above the keyboard.** Its buttons follow what you do: "No" and "✓ Use it" for a gray text; "‹", "Done" and "Next" while you fill in a list or a template. A matrix shows as cells you type into, one after the other. When you just write, the bar is away and Obsidian's own toolbar is there. With a real keyboard, Tab and Esc work too and the buttons say so.
- **✦ asks AI.** Settings → TeX Lantern → "✦ above the keyboard" puts it on Obsidian's toolbar. The request then stands on the keyboard: write, choose "Insert" or "Ask", send.
- **A discussion never opens inside the note.** Tap its small lantern: on a phone it comes up from the bottom (pull it down to close), on a tablet it stands at the right of the note or under it; the button in its head changes sides. Tap a sentence to keep it, then "Put into note".
- AI works on phones too, but only with an API key (Claude Code and Codex can't run there): on the phone open Settings → TeX Lantern → AI completion, choose "Your own API key", pick a service, enter the key once more (each device keeps its own key) (picking it is your yes to use it).
- Phone and computer each keep their own AI choice: picking a service on the phone doesn't change the Claude Code / Codex the computer uses.
- `;;` on a phone: `;;` works as well as ✦. After the first `;` the bar already shows "✦ Ask AI" (an iPhone goes back to letters after every `;`): tap it and the request opens, the `;` goes; or write on and it stays a plain `;`. When the answer is ready, the bar has "Close", "‹" and "›" for other versions, and "✓ Use it". A tap in the note closes a request you have not sent; its words are kept as a draft.
- On phones there is no lantern on empty lines, and selecting text doesn't pop up the toolbar (it would fight the system's own selection menu). To use them: Obsidian Settings → Mobile → editing toolbar, add "TeX Lantern: Open the lantern (the toolbar when text is selected)". Tap it for the lantern menu; with text selected it is the selection toolbar.
- Everything else (hints, levels, formula guesses, habits) works the same.

## AI (optional)
The first question under "Which AI" has only four answers; pick one:
- An AI program already signed in on this computer: Claude Code or Codex, your own subscription, no API key (steps 1–4 below).
- Your own API key: OpenAI, Claude, Gemini, OpenRouter, DeepSeek, Qwen, Kimi, Zhipu, or any other OpenAI-compatible service (see "With an API key" below).
- A local model: Ollama (address `http://localhost:11434/v1`) or LM Studio (`http://localhost:1234/v1`). Download and run a model in that program first, then click "Check" here and pick the model. No key, and nothing leaves this computer.
- No AI for now: nothing is sent.

1. Settings → TeX Lantern → AI completion → "Which AI": choose "An AI already on this computer", then pick Claude Code or Codex on the same row. Picking one is your yes to use it.
2. Click "Check" on the same row. Click "Install" if it's missing, "Sign in" if you're not signed in. A terminal window runs the official command; follow its prompts.
3. "Check" ends by asking AI for one short answer: it tells you how many seconds it took and which model answered. The model can be changed under "Advanced" (for Claude Code, haiku is the fastest and cheapest).
4. Type `;;` to open the request box, write what you want (like "turn the sentence above into a formula" or "write one more sentence") and press Enter.

**With an API key** (no Claude Code / Codex):
1. Sign up on the service's developer platform, add a little credit, and create an API key.
2. Settings → TeX Lantern → AI completion → "Which AI": choose "Your own API key".
3. Under "Service" pick one (OpenAI, Claude, Gemini, OpenRouter, DeepSeek, Qwen, Kimi, Zhipu); the address and a recommended model are filled in. For another service choose "Other (type the address)" and paste the base URL from its docs (starting with https; a model on your own computer or network may use http).
4. Paste the key into "API key" and click "Check": it tells you whether the address and key work and which models the key may use, then asks AI for one quick and one deep answer to show how long each takes. This uses a tiny bit of credit.
- The plugin then goes online: each AI request is sent straight from your device to the address you filled in, through nobody else, and billed to your balance there.
- On Linux, keys are stored encrypted only when GNOME Keyring or KWallet is running.
- Use `;;` for quick answers and `;;;` for deeper analysis. Reasoning behavior, latency and cost vary by provider and model.
- The key is kept in Obsidian's secret storage (Obsidian 1.11.4 and newer), never in the plugin's settings file. Older Obsidian has no such storage: there the key lasts only until you close Obsidian and has to be entered again; it is never written to data.json. A key an earlier version kept in data.json is moved into the secret storage at the first start and removed from data.json.
- When something fails, a plain-words note next to the cursor says why: wrong key, no credit left, no such model, too many requests, no network, or a wrong address (often a missing /v1).

**How much AI** (Settings → TeX Lantern → How much AI):

| Mode | Requests you send (`;;` `;;;`, ✦ buttons) | Formula guess at $, rewriting long math | Requests it may send by itself per day |
| --- | --- | --- | --- |
| Local only | ✗ | ✗ | 0 |
| Save quota (default) | ✓ | ✗ | 0 |
| Balanced | ✓ | ✓ | 50 |
| Smart first | ✓ | ✓ | 200 |

From 0.5.0 on, no mode continues your text just because you stop: you may be thinking.

From 0.5.1 on, Balanced and Smart first have a switch "No daily cap on requests sent by itself" (off by default). Requests you send yourself never counted towards the cap.

- Local rules and your habits work in every mode. A mode never turns AI on for you; while "Which AI" is Off nothing is sent in any mode.
- At the daily limit it quietly uses local completion only, with no pop-up.
- When the local answer is sure, AI is not asked: "by the Pythagorean theorem $" is in the common formula list, so no request is sent.
- AI answers you accepted are kept on your device. Once you took the answer for "three-phase AC voltage", writing "three-phase voltage" later gives the same formula at no cost. You can see, delete and export them in "My habits".
- "AI use today" (at the bottom of "Advanced") shows requests (including failures and retries), real tokens as reported by the AI, requests saved, acceptance rate, local solve rate and the weekly trend. Requests whose program reported no tokens are marked as rough estimates. These count only TeX Lantern's own requests and say nothing about how much of your subscription is left; for that, choose "Quota" in the menu at the bottom right.

In code blocks, `inline code` and the properties at the top of a note, AI never sends anything by itself; after turning AI off or pausing the plugin, waiting requests are not sent either.

<a name="ai-tasks"></a>

## Let AI write: `;;` and `;;;`
Two semicolons: Insert (AI writes something for the note). Three: Ask (you discuss something). From 0.5.3 on the question lives only in a temporary request box and is never written into your note.

- **Type `;;`** to open the "Insert" box. One more `;` right after makes it "Ask". "Insert" is always quick. For "Ask", Thinking starts on Auto: a change of wording, a translation or the meaning of one word is quick, everything else is thought through (slower and uses more quota); you can also choose Quick or Deep yourself. Full-width `；`, a mix of both, and an input method that types two at once are all recognised. Pasted semicolons and semicolons in code never open the box.
- **Write what you want in the box**, like `3x3 matrix` or `translate the paragraph above into Chinese`, and press Enter to send (Shift+Enter: new line; on a phone tap the round send button). Tab never sends: it moves to the row of choices under the box. What can be answered locally shows as gray text at once; only the rest goes to AI. "Reads: …" under the box says which notes are read this time; press Alt+↓ or click it to change that.
- **Changed your mind?** Esc closes the box and leaves nothing in the note. Backspace on an empty box steps "Ask" back to "Insert", and once more closes it and leaves one semicolon in your text (for when you really meant to type one). Esc with words in the box closes it and keeps the question: open the box again in this note and press ↑ to get it back.
- **Wait there, or go on writing**: after you send an "Ask", its discussion box stays open and the answer is written into it as you watch; your cursor is still in the note. To go on writing, click the empty space under the box or press ↓: the cursor goes to the next line (one is added when there is none, and goes again when you write nothing). While you write, the box stays where it is and as high as it is; when the answer is ready it only says "ready, click to read", and opens when you click that. Esc or "Fold" makes it a small lantern at that place, and the answer goes on being written. On phones and tablets it folds into the lantern right after sending.
- **The small lantern** stands at the place you asked and is not part of your text: purple while AI thinks, green when it is ready, with "ready, click to read" beside it. Once you have read it the words go and the lantern stays until you use the answer. Point at it to see which question it is. Several requests can run side by side; extra ones queue.
- **When an "Insert" is ready**, the answer shows in gray right where it goes, with "Tab use it, Esc leave it" behind it; a table or a formula appears once it is drawn whole. One undo puts things back. When all is well nothing more is said; a number not found in your notes is said in orange. Write elsewhere and the answer stays where it is; click it, or go up to it with ↑, and Tab takes it. Only Esc, or writing on in its own line, folds it into its lantern; a click on the lantern shows it again, and a click while it shows opens the discussion to ask more (nothing is sent again).
- **Changing selected text**: the changes show right in the sentence, your words struck through and the new ones in green. One Tab takes them, Esc leaves them. Click a change (or go there with ← → and press Enter) to have your words back at that one, and again for the new ones. Only a number you did not ask to change is orange; it is told, never held back.
- **To cancel**: Esc at that place while the box is folded and the answer is not ready yet, or "Stop" on an open discussion box. Cutting or deleting the place together with the text around it cancels it too.
- **Recover an answer** with "Bring back the latest AI answer" if a sync edit makes the original place uncertain. Up to five answers stay in memory for 30 minutes or until the plugin stops. Cancelled tasks are excluded.
- **Select text, then type `;;`** (or click a ✦ button on the selection toolbar): the box is about that text, and the text is not replaced. Write how to change it (like `shorter`) and press Enter. The changed text waits there; Tab puts it in, and one undo brings the original back.
- **Abbreviations and rules you teach** are written in the box too: `labx means lab method` is kept as an abbreviation (on this device only, AI is not asked), and `from now on electrical angle is θ` is kept as a rule (sent with every later request).
- **Answers stay short**: a "Insert" answer is asked to be short. If it still gets too long, only its whole pieces are kept and you're told the rest is missing. A request about text that is already there (translate, polish, summarize the paragraph above) or one that goes on with a discussion may be as long as that text.

### Discussions
Each request opens a discussion at its place. AI remembers what was said in that discussion and nothing from any other. While a discussion is short, every round goes along with your next question; of a very long one only the first and the latest rounds go, and AI is told that some were left out.

- **The discussion box.** When it is ready, click the green lantern, or press the lantern key with the cursor at the place: an "Ask" answer opens in a box with a thin frame, so it never looks like your own text. Nothing in it is in your note until you put it there. It shows the rounds so far (earlier ones folded to one line each; all of them are kept, there is no limit) and a line "↳ Ask more…". When you write somewhere else it folds into its lantern: click the lantern, or press the lantern key (Alt+/, ⌃/ on a Mac) with the cursor at the place, to open it again. While an answer is being written the box has "Stop". Questions and answers are kept on this device (see "Kept discussions" below).
- **Ask more.** Type in the "↳ Ask more…" line in the box and press Enter. A short one such as `the English version` or `a bit more spoken` is then about the last answer. Typing in the note is always your note.
- **Several at once.** Different discussions work side by side; the questions of one discussion go one after the other, so each knows the answer before it.
- **Put it into the note.** Tab (or "Put into note") puts the chosen round at the place you asked. Select part of an answer with the mouse first and only that part goes in; with the keyboard, keep single sentences first (see the keys below), and you can even change them before they go in. One undo takes it back.
- **A follow-up that was not sent** (no connection, stopped, AI off there) stays in the box as a message of its own with "Try again", "Edit" and "×". The line you are typing in is never overwritten.
- **Out of sight?** The lantern at the place you asked turns green. To see several ready discussions together, choose "This note's discussions" in the menu at the bottom right, the right-click menu or the command palette: they open side by side in a panel below. While you are in another note, TeX at the bottom right turns green for a few seconds; click it to go there.
- **Delete a discussion** in the title line of its box, with Delete on an empty "↳ Ask more…" line, or under Earlier (⋯) in "This note's discussions". You are asked first every time, and your text is not touched. Nothing else removes a discussion; Esc only closes it.
- **What goes along.** The note's title, the headings it stands under, its tags. Turn each of them on or off under Settings → TeX Lantern → Advanced → AI context. The folder path and other properties are off unless you turn them on.
- **Sources and checking.** When an answer uses your notes, what it rests on is listed under it, one row each: the note, the heading, the sentence. Click a row and that note opens with the sentence lit; if the note was changed since, the row says so and shows what it said then. The plugin does the comparing, not AI: a quote must match word for word, a number with its unit must stand in the quoted sentence or be worked out by the plugin from numbers there. What does not match is asked once more by itself; what still does not is shown in orange and goes into your note as "number?". What AI worked out itself says "inferred", common knowledge says so. "Same as in the notes" only means nothing was copied wrong: whether the note is right is for you to judge. Discussions from before 0.5.3 were never compared and show none of this.
- **Pictures.** The first question sent from the request box carries no pictures by default; only with Settings → Advanced → AI context → "Pictures nearby" on "Always send them" does `;;;` take along pictures stored in the vault near it. For AI to look at a certain picture, paste it into the "↳ Ask more…" line of the discussion box or drop it on the box (up to three; PNG, JPEG, WebP). Pictures from the web are never downloaded or sent. What AI read in the pictures is kept folded in the box ("Read in the pictures"), is never put into your note, and is used again as text in later rounds, so the pictures are not sent twice. An AI that cannot see pictures tells you before sending; Settings → Advanced → AI context → "Check: can it see pictures" finds out with a tiny test picture.
- **AI may ask first.** If a request cannot be answered without something only you know, AI asks one short question instead of guessing ("Insert" only when nothing at all can be written). The question is never put into your note: answer it in the "↳ Ask more…" line.
- **No AI in some places.** Settings → TeX Lantern → "No AI in these places": one folder or note per line (like `Diary/` or `Private/*.md`). Nothing is sent from there; local suggestions still work.
- **How many at once.** Settings → Advanced → "AI requests at the same time": 1–5 with an API key (default 3), 1–3 with Claude Code or Codex (default 2, each one at work is a program of its own). One place always stays free for "Insert".

| Key (Windows / Linux) | Mac | On an AI answer |
| --- | --- | --- |
| Tab | Tab | Take the whole answer (or retry a failed one) |
| Alt+[ / Alt+] | ⌃[ / ⌃] | Previous / next version |
| Esc | Esc | Close the answer, or cancel a task still being written |

These keys act like this only on an AI answer; elsewhere they do what they always do. On phones use the buttons in the bar above the keyboard.

In a discussion box everything can be done from the keyboard:

| Where the cursor is | Key | What it does |
| --- | --- | --- |
| Note, at the place you asked | Lantern key (Alt+/, ⌃/ on a Mac) | Open the box, cursor in the "↳ Ask more…" line |
| Note, box open | ↓ (on the line above the box) | Into the answers, first sentence lit (no answer yet: the cursor moves down as usual) |
| Note, box open | Tab | Put the chosen round into the note |
| Note, box open | Esc | Fold the box |
| Ask-more line | Enter / Shift+Enter | Send / new line |
| Ask-more line | ↑ on an empty line, or Alt+↑ | Up into the answers (the light is where you left it) |
| Ask-more line | Tab on an empty line | Put the chosen round into the note |
| Ask-more line | Alt+↓ | Choose where it reads this time |
| Ask-more line | Delete on an empty line | Delete this discussion (asks first) |
| Ask-more line | ? on an empty line | Show all the keys that work here |
| Ask-more line | Esc | Back to the note (the box stays open) |
| Answers (picking) | ← → | The sentence before / after (a formula, table, code block or list item is one item) |
| Answers (picking) | ↑ ↓ | Light the whole paragraph, again for the one before / after; Enter then keeps all of it |
| Answers (picking) | Enter | Keep the lit sentence, on to the next |
| Answers (picking) | Shift+Enter | Not this one, on to the next |
| Answers (picking) | Space | Keep the lit sentence or let it go (the light stays) |
| Answers (picking) | Shift+← / Shift+→ | Keep a stretch |
| Answers (picking) | Ctrl+A | Keep all of this round, or none |
| Answers (picking) | Tab | Put what is kept into the note, in the order of the answer (nothing kept: the lit sentence alone) |
| Answers (picking) | Ctrl+F | Find words (Enter: next, Esc: close) |
| Answers (picking) | Just type, F2 or double-click | Change the lit sentence (draft editing) |
| Answers (picking) | Ctrl+Z | Bring a changed sentence back to the original |
| Answers (picking) | Ctrl+C / Alt+Q | Copy / quote in your next question (what is kept, or the lit sentence) |
| Answers (picking) | Delete | Delete this discussion (asks first) |
| Answers (picking) | ? | Show all keys |
| Answers (picking) | Esc | Stop picking; what is kept waits where it goes (Tab puts it in, Esc again clears it) |
| Draft editing | Space, arrow keys | Plain editing, no picking |
| Draft editing | Enter or Esc | Done, back to picking; a changed sentence goes in as changed, the original answer stays as it was |

Picking and draft editing are two states: while picking, Enter keeps the sentence, and Tab puts what is kept into the note. A formula, a table, a code block, a list item, a quote or a heading counts as one item and is never cut. What you kept is shown in pale gold, nothing goes into the note before Tab, and one undo takes it out again.

A small bunny with a lantern lives in the discussion box. It shows up only while the lantern works for you; you never see it while you quietly write. While AI thinks it waits holding its lantern, while AI writes word by word it stands still, while you pick it stands at the start of the lit sentence's line, left of the text (never inside the sentence, never over words), when the answer is ready its lantern glows once, once something went into the note it runs next to the cursor and fades, after Esc it goes back to sleep in its corner, and when the box closes it fades. It is only a picture: it takes no clicks and no key ever waits for it. No animation wanted: Settings → TeX Lantern → AI completion → turn off "Bunny animation", and only a small still picture stays in the corner; the picking keys and the highlight stay exactly the same. It is the same when your system is set to reduce motion.

**With Vim keys on** (Obsidian Settings → Editor → Vim key bindings): Esc only closes things. It closes gray text, an answer or a discussion box, and it never cancels a task still being written or throws away an answer that is ready. So pressing Esc a few extra times out of habit is safe. To cancel a task, click "Stop" on its discussion box. In the answers, h j k l are the arrow keys.

**While an input method is choosing a word**: Tab, Enter and Esc belong to the input method, and TeX Lantern does not take them. They count again once the word is chosen.

<a id="v053"></a>
### 0.5.3: requests stay out of your note, the empty-line lantern, the selection toolbar, a one-minute try

- **Requests are no longer written into your note.** `;;` opens the "Insert" box; one more `;` right after makes it "Ask". The question stays in the box and Enter sends it; the answer waits at the place you asked. Copying, printing, exporting, syncing, undo: no request text ever shows up in your note. Old `;;` request lines in your notes are plain text now; the command "Tidy up old request lines (;; / ;;;)" shows them before tidying them, and one undo brings them back.
- **You can wait where you asked.** The box of an "Ask" stays open while it is written; go on writing under it and it stays as it is, and only says when the answer is ready.
- **Two kinds of request, one job each.** "Insert" is always quick, gives only the text and has nothing to choose about thinking; "Ask" starts with Thinking on Auto, quick for small things and deep for hard ones. A click on the lantern of an "Insert" answer that shows turns it into a discussion, and it stays one record.
- **Answers say what they rest on, and the plugin checks it.** See "Sources and checking" under Discussions above. If you go back to 0.5.2 the discussions of 0.5.3 are not shown there, but nothing is lost: they are all back with 0.5.3.
- **The lantern on an empty line.** Rest on an empty line and a small lantern shows at its start; click it for a heading, to-do list, table, formula, quote, link, or ✦ Ask the lantern. A one-line tip shows the first time and goes away once you used it.
- **The selection toolbar.** It shows after a mouse selection; for a keyboard selection press the lantern key; the same actions are in the right-click menu. Point at a button and it tells you how to type it directly (for example `**` on both sides).
- **A one-minute try.** Three small steps at the first start, all on your device.
- **The menu at the bottom right.** This note's discussions, search, lantern marks, quota, pause and settings are all there. Pausing puts away everything TeX Lantern shows in your text at once; resuming brings it back as it was.
- **The lantern key does what fits** (Alt+/, ⌃/ on a Mac): text selected → toolbar; a question not sent yet → back to its box; at a discussion → into it; on an empty line → the lantern menu; otherwise → the discussion search. It no longer asks AI by itself: AI is used only when you use `;;`, `;;;` or a ✦ button. What the AI key used to do (plain words into a formula) is now the command "AI complete / plain words to formula", or select and click ✦ Lantern.
- **Change sentences before you put them in.** While picking, just type (or F2, or double-click) to change the lit sentence; Enter or Esc goes back to picking. A changed sentence goes in as changed, the original answer stays, and Ctrl+Z brings the original sentence back. The letter keys for picking moved to Ctrl+A (keep all), Ctrl+F (find), Ctrl+C (copy), Alt+Q (quote) and ? (all keys), so typing means editing.
- **The AI settings start with one question of four answers**: an AI program on this computer / an API key / a local model (Ollama, LM Studio) / no AI for now.
- **Safer.** API keys live only in Obsidian's secret storage; on older Obsidian they last only until you close it and are never written to data.json. Claude Code and Codex on your computer always run in an empty temporary folder, with their tools for running commands and searching the web turned off, and they cannot change files (details in the [privacy notes](docs/privacy.md)).
- **Faster typing in long notes.** Every key used to copy the whole note before the cursor; now only a stretch before the cursor is read (a formula is never cut). In a note of tens of thousands of lines, the time the plugin adds to each key dropped to about a third in the automated tests.
- **A quieter bunny.** It shows up only while the lantern works for you and no longer hops; with "Bunny animation" off a small still picture stays in the corner.
- **Phones.** The request stands on the keyboard with its own send button; put the command "Open the lantern" on the phone's editing toolbar for the lantern menu and the selection toolbar.
- **Printing.** When you print a note from the editor, nothing TeX Lantern draws is printed.
- **Kept discussions** no longer depend on a `;;;` line in the note; they remember the place you asked. While the place can still be found, the discussion goes on after reopening Obsidian. They are kept for good by default, with any number of rounds; you can export a backup or keep them in your vault so they sync with it (Settings → Advanced → "Discussions").

<a id="v052"></a>
### 0.5.2: ready discussions side by side, kept discussions, more AIs

- **Side by side.** When a few `;;;` discussions are ready while you write elsewhere, "This note's discussions" (in the menu at the bottom right, the right-click menu or the command palette) opens a panel at the bottom. With one discussion the panel is as wide as your text; with two or more they sit side by side, half as wide again as your text and centred under it (the rest are ①②③ chips at the top), and you can drag the line between them; in a narrow window only one is shown (digits switch). Each column has one title line: number, request, ↗ Go there; it says “2 rounds” once you asked more and “writing · 12s” while an answer is written. While the panel is open the numbers stay put; new ones join at the end. Inserting puts the answer back in its own place **without moving your cursor or the scroll**; one undo takes it back. The panel is as tall as its answers: at most a quarter of the editor while you write in the note; while your cursor is in the panel (reading, picking, the Tab preview, ? for the keys) it may grow to two fifths, and goes back to a quarter when you return to the note (it never shrinks while you are in it). Drag its top edge for a height of your own (this device remembers it), double-click it for the default. In a narrow window the chips at the top show only their numbers. On a phone the screen is too small: no panel, tap the lantern.
- **Panel keys** (only while picking, never while you type; three are shown, ? shows them all): 1–9 go to that discussion, F zooms the current one, - folds it to a chip, X closes it (the answer is kept), Esc steps out one level at a time. When your cursor goes back to a request, its column leaves the panel and opens in place.
- **The lantern is the only reminder.** From 0.5.3 on no bubble shows at the edge of the editor: the lantern at the place you asked turns green, with "ready, click to read" beside it; while you are in another note, TeX at the bottom right lights up for a moment. An answer you read but did not use keeps its lantern lit. To be rid of it, open the panel with the command "This note's discussions" and delete that discussion under Earlier (⋯).
- **Kept discussions.** The questions and answers of discussions are kept in the plugin's folder on this device (from 0.5.3 on in the folder `discussions`, one file per note; `talks.json` of 0.5.2 is moved over by itself), never in a note. Nothing of it goes to AI by itself: only when you ask on in that same discussion are its earlier rounds sent with your question (no other discussion is ever sent). Reopen a note and, while the place you asked can be found, the discussion goes on; the command "Recent discussions" searches them and jumps there. Notes under "No AI in these places" are never kept. Settings → Advanced → "Keep discussions for" (always by default from 0.5.3 on; or a number of days, or not at all) and "Clear all".
- **More command-line AIs (ACP).** "Which AI" now has "Other CLI AI (ACP)": Gemini CLI, GitHub Copilot CLI, Qwen Code, OpenCode, Kimi CLI, and the ACP versions of Claude and Codex. Computers only. TeX Lantern offers it no file or command abilities, refuses every permission it asks for, and runs it in an empty temporary folder.
- **Changed your mind after taking an answer?** Ctrl+Z right after: your text is as it was and the answer is gray again, to pick again, ask more or take it with Tab (Ctrl+Y takes it again).
- **Swap one answer anywhere.** Put the cursor in that answer, press the lantern key to open its discussion box, choose another round or ask one more, and press Tab: if you did not change that answer it is **replaced**; if you did, the new one goes below it so your words stay.
- **Into the box without the mouse.** With a box open, ↓ on the line above it goes into the answers with the first sentence lit. A `;;` answer showing as gray text opens as a box too when you press the lantern key (Tab on the gray text still takes it all).
- **Deep requests are no longer cut at 3 minutes.** They stop only when nothing is written for 3 minutes, nothing new for 90 seconds once writing, or after 10 minutes in all; what is whole so far is kept and said to be cut short. Codex thinks at medium for `;;;`, so it starts writing sooner.
- **`;;` only means "AI, write this".** What works locally needs no `;;`: a formula name on a line of its own (`quadratic formula`), math in words (`x squared over 2`), `3x3 matrix`, `3 todos` — press Tab when the gray text shows. `;;quadratic formula` still works and reminds you that `;;` was not needed. With no AI set up the line under the box says so; when you send, click "Set it up" or press Enter once more to open the AI setup, and your question stays in the box. `;;` inside inline code or a web address is not a request; a request that is too long says so. `;` and `；` mixed are read the same.
- **What it did locally.** The "Suggestions on" row of the settings says how many things it wrote for you locally this week (no AI).
- **A shorter settings page.** The first screen has only the usual rows; keys, formulas, learning, AI context, model and program path and usage are under "Advanced" (click "Open"). Progress, the Esc count, learning from the whole vault and the rules you taught moved into "My habits". "Speed test" is now part of "Check"; "Pause before asking" is gone.

## FAQ

**Why did Tab indent my line?** Some suggestions appear after a short pause. Wait for the gray text before pressing Tab. If an Obsidian link or tag menu is open, dismiss it first.

**Can I format existing text without AI?** Yes. Select a few lines and use "List", "To-do", "Table" or "Quote" on the selection toolbar, or pause and press Tab when the gray text offers it. Free-form rewrites of selected text with `;;` need AI.

**My notes still have old `;;` request lines?** From 0.5.3 on they are plain text: never sent to AI and never removed by themselves. Run "Tidy up old request lines (;; / ;;;)" from the command palette: it lists each line first, lets you copy the questions, and tidies the ones you tick in one go (one with a discussion goes into the kept discussions and out of the text; a question alone only loses its semicolons by default); one undo brings them back.

## Language
It follows Obsidian's interface language: Chinese for a Chinese interface, English for all others. You can change it in the settings.
