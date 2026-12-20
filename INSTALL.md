# TeX Lantern v0.5.2 install guide

Learn Markdown and formulas while you type: a gray prediction appears after the cursor, and Tab takes it. Works on computers (Windows / Mac / Linux) and on phones and tablets. Needs Obsidian 1.8.7 or newer (Settings → About shows your version).

[README](README.md) · [简体中文](INSTALL.zh-CN.md) · [Privacy](docs/privacy.md)

## First install
1. Open the folder of your Obsidian vault and go into `.obsidian/plugins/`. If you can't see `.obsidian`, turn on "show hidden items" in your file manager (on a Mac press ⌘⇧.). If you have never installed a community plugin, there is no `plugins` folder in `.obsidian` yet: create it.
2. Create `tex-lantern` here and put `main.js`, `manifest.json` and `styles.css` from the [same release](https://github.com/123parfait/obsidian-tex-lantern/releases) inside it. If you have a packaged plugin zip, extract its `tex-lantern` folder here instead. Avoid nesting two folders of that name.
3. Open Obsidian → Settings → Community plugins → turn off "Restricted mode" → click the refresh button next to "Installed plugins" (still not listed? restart Obsidian, or run "Reload app without saving" from the command palette) → turn on "TeX Lantern".
4. Make a new note, type `3 todos` on a line of its own and press Tab when the gray text shows: three checkboxes mean it works. No need to set up AI now; do it when you need it (see [AI (optional)](#ai-optional)).

## Upgrading from 0.5.0 / 0.5.1
Replace `main.js`, `manifest.json` and `styles.css` and turn the plugin off and on. Settings, habits and keys are kept. New in 0.5.1: discussions, pictures with `;;;`, and the "AI context" settings (see [Discussions](#ai-tasks)). New in 0.5.2: ready discussions side by side, kept discussions, more command-line AIs (ACP), and a shorter settings page (see [0.5.2](#v052)).

## Upgrading (from 0.4.x or older)
1. Turn TeX Lantern off in Obsidian first.
2. Replace the old files in `.obsidian/plugins/tex-lantern/` with the three new ones. Don't delete `data.json` in the same folder: it holds your settings and progress.
3. Back in Obsidian, turn TeX Lantern on again (or restart Obsidian).
4. If an older `.obsidian/plugins/keyboard-coach` folder is still there, delete it, or the gray text shows up twice.
5. The old "TeX Lantern beginner practice" note is no longer used (the levels now live in "TeX Lantern practice ground"). Delete it if you like.
6. After upgrading, AI does not start by itself: open "AI setup" and click "Use this", or pick one under Settings → AI completion → "Which AI". Until then AI sends nothing.
7. If you already have "TeX Lantern practice ground", it is tidied up the next time you open the levels (levels you haven't reached are folded away until you get there). Everything you wrote stays. The old level side panel closes by itself. Settings, learned habits and hidden hints are all kept.

## First start
1. It asks "Do you know Markdown?". "Not yet, show me" starts the levels; "Yes, let me write" skips practice, with fewer hints that fade faster. Closing the window skips everything; you can change it all later in the settings.
2. AI is not set up at the first start: local suggestions and practice come first. "Set up AI first" opens later, when you press Tab on `;;` or click "AI setup" in the settings:
   - "Use a program on this computer (your subscription)": it looks whether Claude Code and Codex are installed and signed in (it may ask one very short test question, with nothing from your notes). Click "Install" if one is missing, "Sign in" if you're not signed in, then "Use this".
   - "Use an API key (computer and phone)": pick a service, click "Get a key ↗", paste the key into the box and click "Check and use". "Other (OpenAI-compatible)" lets you type the address and model yourself.
   Click "Not now, turn it on later in settings" to keep AI off: nothing from your notes is sent.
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
| Ask AI | Alt+/ | ⌃/ |

- Every key can be changed: Settings → TeX Lantern → Keys (for example make → take the hint). Hints then show the key you picked. "Ask AI" is changed there too; it works anywhere in a note.
- In a template, Tab jumps to the next dotted box.
- No symbols to remember: start a line with words like "table", "todo" or "quote" and the matching structure is offered.
- A tip you have seen a few times hides by itself. Press Esc on the same hint 3 times in a row and it stops showing; the settings can bring it back.
- Click the small ✦ TeX light in the bottom right corner to pause.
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
- All of these are under Settings → TeX Lantern → While writing formulas, each with its own switch.

## Platforms

| Feature | Windows, macOS and Linux | Phones and tablets |
| --- | --- | --- |
| Local completion, previews and practice | Yes | Yes |
| Accept or dismiss | Tab or Esc | ✓ or ✕ in the hint |
| API services | Yes | Yes |
| Claude Code and Codex CLI | Yes | No |

## Phones and tablets
- Install the same way: put the `tex-lantern` folder into the vault's `.obsidian/plugins/` (you can do it on a computer and sync), then turn it on in Obsidian.
- There is no Tab key: a "✓ Use it" button sits next to the gray text; tap it to take it.
- AI works on phones too, but only with an API key (Claude Code and Codex can't run there): on the phone open Settings → TeX Lantern → AI completion, choose "Your own API key", pick a service, enter the key once more (each device keeps its own key) (picking it is your yes to use it).
- Phone and computer each keep their own AI choice: picking a service on the phone doesn't change the Claude Code / Codex the computer uses.
- `;;` on a phone: type `;;` and what you want, then tap "✓ Ask AI" in the hint box. When the answer is ready, the box has "✓ Use it", "‹ Older", "Newer ›" and "✕ Close".
- Everything else (hints, levels, formula guesses, habits) works the same.

## AI (optional)
There are two ways to use AI; pick one:
- Claude Code or Codex already signed in on your computer: your own subscription, no API key (steps 1–5 below).
- Your own API key: OpenAI, Claude, Gemini, OpenRouter, DeepSeek, Qwen, Kimi, Zhipu, or any other OpenAI-compatible service (see "With an API key" below). A model running on your own computer (like Ollama or LM Studio) needs no key.

1. Settings → TeX Lantern → AI completion → "Which AI": pick Claude Code or Codex. Picking one is your yes to use it; "Off" sends nothing.
2. Click "Check" on the same row. Click "Install" if it's missing, "Sign in" if you're not signed in. A terminal window runs the official command; follow its prompts.
3. "Check" ends by asking AI for one short answer: it tells you how many seconds it took and which model answered. The model can be changed under "Advanced" (for Claude Code, haiku is the fastest and cheapest).
4. Write a plain sentence, like "x squared over 2", and press Alt+/ (⌃/ on a Mac). AI turns it into a formula, or continues your sentence.

**With an API key** (no Claude Code / Codex):
1. Sign up on the service's developer platform, add a little credit, and create an API key.
2. Settings → TeX Lantern → AI completion → "Which AI": choose "Your own API key".
3. Under "Service" pick one (OpenAI, Claude, Gemini, OpenRouter, DeepSeek, Qwen, Kimi, Zhipu); the address and a recommended model are filled in. For another service choose "Other (type the address)" and paste the base URL from its docs (starting with https; a model on your own computer or network may use http).
4. Paste the key into "API key" and click "Check": it tells you whether the address and key work and which models the key may use, then asks AI for one quick and one deep answer to show how long each takes. This uses a tiny bit of credit.
- The plugin then goes online: each AI request is sent straight from your device to the address you filled in, through nobody else, and billed to your balance there.
- On Linux, keys are stored encrypted only when GNOME Keyring or KWallet is running.
- Use `;;` for quick answers and `;;;` for deeper analysis. Reasoning behavior, latency and cost vary by provider and model.
- The key is kept in Obsidian's secret storage (Obsidian 1.11.4 and newer), not in the plugin's settings file; on older Obsidian it is kept in the plugin's data.json.
- When something fails, a plain-words note next to the cursor says why: wrong key, no credit left, no such model, too many requests, no network, or a wrong address (often a missing /v1).

**How much AI** (Settings → TeX Lantern → How much AI):

| Mode | Ask AI with the key | Formula guess at $, rewriting long math | Requests it may send by itself per day |
| --- | --- | --- | --- |
| Local only | ✗ | ✗ | 0 |
| Save quota (default) | ✓ | ✗ | 0 |
| Balanced | ✓ | ✓ | 50 |
| Smart first | ✓ | ✓ | 200 |

From 0.5.0 on, no mode continues your text just because you stop: you may be thinking.

From 0.5.1 on, Balanced and Smart first have a switch "No daily cap on requests sent by itself" (off by default). Requests you send with Tab never counted towards the cap.

- Local rules and your habits work in every mode. A mode never turns AI on for you; while "Which AI" is Off nothing is sent in any mode.
- At the daily limit it quietly uses local completion only, with no pop-up.
- When the local answer is sure, AI is not asked: "by the Pythagorean theorem $" is in the common formula list, so no request is sent.
- AI answers you accepted are kept on your device. Once you took the answer for "three-phase AC voltage", writing "three-phase voltage" later gives the same formula at no cost. You can see, delete and export them in "My habits".
- "AI use today" shows requests (including failures and retries), real tokens as reported by the AI, requests saved, acceptance rate, local solve rate and the weekly trend. Requests whose program reported no tokens are marked as rough estimates. These count only TeX Lantern's own requests and say nothing about how much of your subscription is left.

In code blocks, `inline code` and the properties at the top of a note, AI never sends anything by itself; after turning AI off or pausing the plugin, waiting requests are not sent either.

<a name="ai-tasks"></a>

## Let AI write: `;;` and `;;;`
Two semicolons: AI helps you write. Three: AI helps you think.

- **`;;` plus a sentence**, like `;;3x3 matrix` or `;;translate the paragraph above into Chinese`, then Tab. What can be answered locally is answered at once; only the rest goes to AI.
- **Just `;;`**: one gray line tells you what you can do there. On an empty line, write what you want; after text, Tab continues it; in a formula, say what formula you want.
- **No waiting**: after Tab sends it, keep writing elsewhere. A small mark at the end of that line shows: writing, queued, ✓ ready, ⚠ failed. Requests can run in parallel. Extra requests queue automatically. Editing or deleting a pending request cancels its task. If the note was changed while closed and the place can't be found, the answer is not dropped somewhere random: get it back with the command "Bring back the latest AI answer". The answer shows in gray only when the cursor returns to the request text; Tab takes it, and one undo puts things back.
- **Recover an answer** with “Bring back the latest AI answer” if a sync edit makes the original position uncertain. Up to five answers stay in memory for 30 minutes or until the plugin stops. Cancelled tasks are excluded.
- **Select text, then type `;;`**: the text is not replaced. Write how to change it (like `;;shorter`) and press Tab. The changed text waits in gray; another Tab puts it in, and one undo brings the original back. Esc leaves at any time, text and selection untouched.
- **Not happy? Keep changing it**: on the answer, type `;;use per-unit values` and press Tab for the next version. Up to 10 versions are kept.
- **`;;;` is deep analysis**: AI reads the note around the request and thinks longer. It is slower and uses more quota, so it is only sent when you press Tab.
- **Answers stay short**: a `;;` answer is asked to be short. If it still gets too long, only its whole pieces are kept and you're told the rest is missing. Take it, then type `;;go on` on the next line to get the rest. A request about text that is already there (translate, polish, summarize the paragraph above) or one that goes on with a discussion may be as long as that text.

### Discussions (0.5.1)
Each request opens a discussion at its place. AI remembers what was said in that discussion and nothing from any other.

- **Keep asking on the next line.** Type another `;;` or `;;;` request on the line right below a request or right below an answer you took (no empty line between). A short one such as `;;the English version` or `;;a bit more spoken` is then about the last answer. Before you press Tab, the gray line says "↳ Goes on with the discussion above". After an empty line, a request starts a new discussion.
- **Several at once.** Different discussions work side by side; the requests of one discussion go one after the other, so each knows the answer before it.
- **The discussion box.** A `;;;` request opens a box under it, with a thin frame so it never looks like your own text. Nothing in it is in your note until you put it there. It shows the rounds so far (earlier ones folded to one line each) and a line to ask more. The box folds to one line as soon as you write or click somewhere else, and it never opens by itself: click that line, or press the AI key (Alt+/, ⌃/ on a Mac, unless you changed it) with the cursor at the discussion. A `;;` request stays small: its folded line appears from the second round on. Up to 10 rounds are kept. From 0.5.2 on, the questions and answers of `;;;` discussions are kept on this device (see "Kept discussions" below); `;;` ones are not.
- **Put it into the note.** Tab (or "Put into note") puts the chosen round in place of the request; under an answer you already took, it goes below that answer. Select part of an answer with the mouse first and only that part goes in; with the keyboard, keep single sentences first (see the keys below). One undo takes it back.
- **A follow-up that was not sent** (no connection, stopped, AI off there) stays in the box as a message of its own with "Try again", "Edit" and "×". The line you are typing in is never overwritten. One follow-up can wait while AI is still answering; a second one stays in your line until there is room.
- **Out of sight?** When an answer is ready on a line you scrolled away from, a small bubble at the edge of the editor says so. Click it to jump there, and click again to come back.
- **What goes along.** Before sending, one gray line says what the request takes with it: the note's title, the headings it stands under, its tags. Turn each of them on or off under Settings → TeX Lantern → AI context. The folder path and other properties are off unless you turn them on.
- **Pictures, with `;;;` only.** Up to three pictures stored in your vault near the request (PNG, JPEG, WebP; the ones above it first) can go along. The first time, the line offers three choices: send this time only, send and remember, or not this time. Alt+] (⌃] on a Mac, a button on phones) steps through them. Pictures from the web are never downloaded or sent. What AI read in the pictures is kept folded in the box ("Read in the pictures"), is never put into your note, and is used again as text in later rounds, so the pictures themselves are not sent twice.
- **An AI that cannot see pictures** is only told how many are nearby, and you are told before sending. Settings → AI context → "Check: can it see pictures" finds out with a tiny test picture.
- **AI may ask first.** If a request cannot be answered without something only you know, AI asks one short question instead of guessing. The question is never put into your note: type `;;` and your reply right after the request (or answer in the box).
- **No AI in some places.** Settings → AI context → "No AI in these places": one folder or note per line (like `Diary/` or `Private/*.md`). There `;;` sends nothing; local suggestions still work.
- **How many at once.** Settings → How much AI → "AI requests at the same time": 1–5 with an API key (default 3), 1–3 with Claude Code or Codex (default 2, each one at work is a program of its own). One place always stays free for a quick `;;`.

| Key (Windows / Linux) | Mac | On an AI task |
| --- | --- | --- |
| Tab | Tab | Take the whole answer (or send the request, retry a failed one) |
| Alt+[ / Alt+] | ⌃[ / ⌃] | Previous / next version |
| Esc | Esc | Close the answer, or cancel a task still being written |

These keys act like this only on an AI task; elsewhere they do what they always do. On phones use the buttons in the hint box.

In a discussion box everything can be done from the keyboard:

| Where the cursor is | Key | What it does |
| --- | --- | --- |
| Note, at the discussion | AI key (Alt+/, ⌃/ on a Mac) | Open the box, cursor in the line to ask in |
| Note, box open | Tab | Put the chosen round into the note |
| Note, box open | Alt+[ / Alt+] (⌃[ / ⌃] on a Mac) | Choose another round |
| Note, box open | Esc | Fold the box |
| Line to ask in | Enter / Shift+Enter | Send / new line |
| Line to ask in | ↑ on an empty line, or Alt+↑ | Go up into the answers (the light is where you left it) |
| Line to ask in | Tab on an empty line | Put the whole chosen round into the note |
| Line to ask in | Esc | Back to the note (the box stays open) |
| Answers | ↑ ↓ | Light the sentence before / after; on past the ends into the other rounds and the follow-ups not sent |
| Answers | ← → | The paragraph before / after (h j k l work as arrow keys too) |
| Answers | Space | Keep the lit sentence, or let it go again |
| Answers | Shift+↑ / Shift+↓ | Keep a stretch |
| Answers | A | Keep all of this round, or none |
| Answers | / | Find words (Enter: next, Esc: close) |
| Answers | Tab | Look at what is kept, as it will go into the note |
| Answers | Enter | Put what is kept into the note, in the order of the answer (nothing kept: the lit sentence alone) |
| Answers | C / Q | Copy / quote in your next question (what is kept, or the lit sentence) |
| Answers | ? | Show all keys |
| Answers | E / Delete | Edit / drop a follow-up that was not sent (Enter tries it again) |
| Answers | Esc | Back to the line to ask in; what is kept and the place are remembered |

A formula, a table, a code block, a list item, a quote or a heading counts as one item and is never cut. What you kept is shown in pale gold, and nothing goes into the note before Enter. One undo takes it out again.

A small bunny with a lantern lives in the discussion box: it steps in the bottom right corner while AI writes, stands at the start of the line of the lit sentence while you pick, runs next to the cursor in the note after Enter and fades, and goes back to sleep in its corner after Esc. It is only a picture: it takes no clicks and no key ever waits for it. To hide it: Settings → TeX Lantern → "How much AI" → turn off "Lantern bunny"; the picking keys and the highlight stay exactly the same. It also stays away when your system is set to reduce motion.

**With Vim keys on** (Obsidian Settings → Editor → Vim key bindings): Esc only closes things. It closes gray text, an answer or a discussion box, and it never cancels a task still being written or throws away an answer that is ready. So pressing Esc a few extra times out of habit is safe. To cancel a task, delete its request line (for example with `dd`). In the answers, h j k l are the arrow keys.

**While an input method is choosing a word**: Tab, Enter and Esc belong to the input method, and TeX Lantern does not take them. They count again once the word is chosen.

<a id="v052"></a>
### 0.5.2: ready discussions side by side, kept discussions, more AIs

- **Side by side.** When a few `;;;` discussions are ready while you write elsewhere, “N ready · Alt+/” (⌃/ on a Mac) shows at the edge of the editor. Press it and a panel opens at the bottom (or search “Open the panel of ready discussions” in the command palette, any time). With one discussion the panel is as wide as your text; with two or more they sit side by side, half as wide again as your text and centred under it (the rest are ①②③ chips at the top), and you can drag the line between them; in a narrow window only one is shown (digits or Alt+←→ switch). Each column has one title line: number, request, ↗ Go there; it says “2 rounds” once you asked more and “writing · 12s” while an answer is written. While the panel is open the numbers stay put; new ones join at the end. Inserting puts the answer back in its own place **without moving your cursor or the scroll**; one undo takes it back. The panel is as tall as its answers: at most a quarter of the editor while you write in the note; while your cursor is in the panel (reading, picking, the Tab preview, ? for the keys) it may grow to two fifths, and goes back to a quarter when you return to the note (it never shrinks while you are in it). Drag its top edge for a height of your own (this device remembers it), double-click it for the default. In a narrow window the chips at the top show only their numbers. On a phone the screen is too small: no panel, the reminder takes you there.
- **Panel keys** (only while picking, never while you type; three are shown, ? shows them all): 1–9 bring that one in, Alt+←/→ switch columns, F zooms the current one, - folds it to a chip, X closes it (the answer is kept), Esc steps out one level at a time. When your cursor goes back to a request, its column leaves the panel and opens in place.
- **No reminder wanted?** Settings → AI completion → "When a discussion is ready": bubble + side-by-side panel (default) / only a ✓ at the end of its line / no reminder.
- **Kept discussions.** The questions and answers of `;;;` discussions are kept in the plugin's folder on this device (`talks.json`), never in a note. Nothing of it goes to AI by itself: only when you ask on in that same discussion are its earlier rounds sent with your question (no other discussion is ever sent). Reopen a note and, while its `;;;` line is there, the discussion goes on; the command "Recent discussions" searches them and jumps there. Notes under "No AI in these places" are never kept. Settings → Advanced → "Keep discussions for" (30 days by default, 0 = not kept) and "Clear all".
- **More command-line AIs (ACP).** "Which AI" now has "Other CLI AI (ACP)": Gemini CLI, GitHub Copilot CLI, Qwen Code, OpenCode, Kimi CLI, and the ACP versions of Claude and Codex. Computers only. TeX Lantern offers it no file or command abilities, refuses every permission it asks for, and runs it in an empty temporary folder.
- **Changed your mind after taking an answer?** Ctrl+Z right after: the request comes back with its gray answer, to pick again, ask more or take it with Tab (Ctrl+Y takes it again).
- **Swap one answer anywhere.** Put the cursor in that answer, press the AI key to open its discussion box, choose another round or ask one more, and press Tab: if you did not change that answer it is **replaced**; if you did, the new one goes below it so your words stay.
- **Into the box without the mouse.** With a box open, ↓ on the line above it goes into the answers with the first sentence lit. A `;;` answer showing as gray text opens as a box too when you press the AI key (Tab on the gray text still takes it all).
- **Deep requests are no longer cut at 3 minutes.** They stop only when nothing is written for 3 minutes, or nothing new for 90 seconds once writing; what is whole so far is kept and said to be cut short. Codex thinks at medium for `;;;`, so it starts writing sooner.
- **`;;` only means "AI, write this".** What works locally needs no `;;`: a formula name on a line of its own (`quadratic formula`), math in words (`x squared over 2`), `3x3 matrix`, `3 todos` — press Tab when the gray text shows. `;;quadratic formula` still works and reminds you that `;;` was not needed. With AI off, typing `;;` says so at once, and Tab on it opens the AI setup (it no longer indents). `;;` inside inline code or a web address is not a request; a request that is too long says so. `;` and `；` mixed are read the same.
- **What it did locally.** Point at "✦ TeX" in the status bar to see how many things it wrote for you locally this week (no AI).
- **A shorter settings page.** The first screen has only the usual rows; keys, formulas, learning, AI context, model and program path and usage are under "Advanced" (click "Open"). Progress, the Esc count, learning from the whole vault and the rules you taught moved into "My habits". "Speed test" is now part of "Check"; "Pause before asking" is gone.

## FAQ

**Why did Tab indent my line?** Some suggestions appear after a short pause. Wait for the gray text before pressing Tab. If an Obsidian link or tag menu is open, dismiss it first.

**Can I format existing text without AI?** Yes. Select a few lines and pause. If a table or list is suggested, press Tab to apply it. Free-form rewrites of selected text with `;;` require AI.

## Language
It follows Obsidian's interface language: Chinese for a Chinese interface, English for all others. You can change it in the settings.
