# Changelog

What changed for someone who uses TeX Lantern. The newest is on top; a change goes under "Unreleased" with the pull request that makes it. Earlier versions: [releases](https://github.com/123parfait/obsidian-tex-lantern/releases).

## Unreleased

## 0.5.3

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
- "Discuss" next to a `;;` answer opens it as a discussion with the cursor ready. Nothing is sent until you say something, and it stays one discussion.
- The stronger model you chose for `;;;` is used only when a question is really thought through.

**Discussions stay**
- Every discussion is kept on this device, by note, and found again after a restart, a rename or edits around it. Export, import, or keep them in a folder of your vault.
- A small lantern at the end of a line shows a discussion there: thinking, new answer, read, stopped, failed.
- One panel under the note lists them; two can stand side by side, or one can move to a tab of its own.
- `Alt+/` searches them; on an empty line it opens the lantern menu, where the search is one item.

**You decide what goes in**
- Pick sentences of an answer with the arrow keys and put only those into the note.
- A rewrite of selected text is reviewed change by change; important ones (numbers, units, formulas, references) are pointed out. The original stays until you finish.
- "Show AI traces" marks what AI wrote in, only while you look.

**Phones and tablets have their own way of working**
- One `;` is enough on a phone: the bar above the keyboard then offers "✦ Ask AI".
- One bar above the keyboard whose buttons follow what you do: use a gray text or not, go to the next place of a list, fill in a matrix cell by cell. The keyboard stays open.
- ✦ on Obsidian's toolbar (a switch in the settings) opens the request right on the keyboard.
- A discussion comes up from the bottom of a phone; on a tablet it stands beside the note or under it. Tap a sentence to keep it.

**Also new**
- The lantern on an empty line, the toolbar over selected text, "Tidy the format" for text pasted from a chat, pictures side by side.
- AI can be a program on this computer, your own API key, a local model, or off. Keys are kept in Obsidian's secret storage.
- The command "Copy diagnostic info": versions, settings that matter and recent failures, without any text of your notes.

**Safer**
- Kept discussions are written with a check: a damaged file is set aside, never overwritten; two devices are merged round by round.
- Notes in folders where AI is off are never read for a request, never searched and never kept.
- AI programs are started without a shell and in an empty folder.
- A recent Codex gets no tools at all; an older one stays in its read-only mode. MCP servers of your own are not started for a request.
