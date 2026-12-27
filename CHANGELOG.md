# Changelog

What changed for someone who uses TeX Lantern. The newest is on top; a change goes under "Unreleased" with the pull request that makes it. Earlier versions: [releases](https://github.com/123parfait/obsidian-tex-lantern/releases).

## Unreleased

## 0.5.4

Nothing works or looks different from 0.5.3. A few places in the code are written the way the automatic scan of the Obsidian community directory asks for (0.5.3 did not pass it), and `npm run lint` now checks the same.

## 0.5.3

**License**
- TeX Lantern is under AGPL-3.0 from this release on. What was published before stays under MIT: releases up to 0.5.2, and the code up to commit `52ad864`. The name, the icon and the bunny pictures are not covered.

**A request never goes into your note**
- `;;` (insert) and `;;;` (discuss) open a small request box. What you ask, the answer being written and every hint are only drawn: the note holds your text and what you took, nothing else.
- The row under the request says what goes along; "Preview" shows the exact text. "Reads" can look for passages in this folder or the whole vault; they are found on this computer and listed before anything is sent.

**Answers say what they rest on, and the plugin checks it**
- An answer about your notes lists its sources under it: note, heading, and the sentence itself. A press goes to that sentence and lights it up; if the note was changed since, the row says so and shows what stood there.
- TeX Lantern compares, not AI: a quoted sentence must be in the note word for word, a number with its unit must be in a source or be worked out from numbers there (the plugin does the sum again). What does not match is asked once more; what still does not is shown in orange and goes into your note as "number?".
- A note changed after the answer came? The answer says so at once, and does not go in before you choose: ask again on the new text, or put the old answer in. AI is never asked again by itself.
- What AI wrote into a note earlier is no proof: it is shown as such until you mark it checked, and your other notes are looked in again for the same question.
- What AI worked out itself says "inferred", what it calls common knowledge says so. Same as in the note does not mean true: the note itself may be wrong.

**Two kinds of request, each with one meaning**
- `;;` writes for you: always quick, straight to the text, nothing to choose about thinking.
- `;;;` thinks with you. "Thinking" starts on Auto: small things (wording, a translation, one word) are quick, everything else is thought through. You can still pick Quick or Deep.
- The answer of `;;` shows in gray right where it goes, its keys behind it, no box over your text. It stays there while you write elsewhere; only Esc, or writing on in its line, folds it into its lantern. A click on that lantern opens it as a discussion. Nothing is sent until you say something, and it stays one discussion.
- The stronger model you chose for `;;;` is used only when a question is really thought through.

**Discussions stay**
- Every discussion is kept on this device, by note, and found again after a restart, a rename or edits around it. Asking again at the same place leaves the earlier one there; Esc only closes, only "Delete" removes, and it asks first. Export, import, or keep them in a folder of your vault.
- The box of a `;;;` stays open while it is written, for whoever waits there; go on writing under it and it stays where it is, at the same height, and only says when the answer is ready.
- A small lantern at the end of a line shows a discussion there: thinking, new answer, read, stopped, failed.
- One panel under the note lists them; two can stand side by side, or one can move to a tab of its own.
- `Alt+/` searches them; on an empty line it opens the lantern menu, where the search is one item.

**You decide what goes in**
- Pick sentences of an answer with the arrow keys and put only those into the note.
- A rewrite of selected text shows its changes right in the sentence: one Tab takes them, Esc leaves them, a click puts your words back at one of them. A number you did not ask to change is orange. Your text stays as it is until Tab.
- "Show AI traces" marks what AI wrote in, only while you look.

**Phones and tablets have their own way of working**
- One `;` is enough on a phone: the bar above the keyboard then offers "✦ Ask AI".
- One bar above the keyboard whose buttons follow what you do: use a gray text or not, go to the next place of a list, fill in a matrix cell by cell. The keyboard stays open.
- ✦ on Obsidian's toolbar (a switch in the settings) opens the request right on the keyboard.
- A discussion comes up from the bottom of a phone; on a tablet it stands beside the note or under it. Tap a sentence to keep it.

**Also new**
- The lantern on an empty line, the toolbar over selected text, "Tidy the format" for text pasted from a chat, pictures side by side.
- AI can be a program on this computer, your own API key, a local model, or off. Keys are kept in Obsidian's secret storage.
- "Quota" in the menu at the bottom right: what is left at Claude Code, Codex, GitHub Copilot, DeepSeek, Kimi and OpenRouter, what TeX Lantern used today, and one press to switch to another AI you set up. Asking costs no quota; a number that was not found out is never guessed.
- Pausing (menu at the bottom right, command or setting) puts away at once everything TeX Lantern shows in the text, lanterns too; resuming brings it back as it was.
- English sentences ("If a = b", "We use a/b") and names with a slash ("TCP/IP", "I/O") are no longer read as formulas; no second `}` after `\begin{cases` when Obsidian pairs brackets.
- The command "Copy diagnostic info": versions, settings that matter and recent failures, without any text of your notes.

**Safer**
- Kept discussions are written with a check: a damaged file is set aside, never overwritten; two devices are merged round by round.
- Notes in folders where AI is off are never read for a request, never searched and never kept.
- AI programs are started without a shell and in an empty folder.
- A recent Codex gets no tools at all; an older one stays in its read-only mode. MCP servers of your own are not started for a request.
