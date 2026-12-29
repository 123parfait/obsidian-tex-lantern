# Changelog

What changed for someone who uses TeX Lantern. The newest is on top; a change goes under "Unreleased" with the pull request that makes it. Earlier versions: [releases](https://github.com/123parfait/obsidian-tex-lantern/releases).

## 0.5.5

**What AI gave you stays yours to change**
- Tables: pick cells (or the whole table), press ✦ and say what you want. AI gets the whole table but only what you picked, or a new row or column, can change; it is shown in green in the table's place, and Enter puts it in once.
- Flowcharts: double-click a box, or the words on an arrow, to change its words; click a box (hold Ctrl or ⌘ for more) to remove it or, with ✦, let AI change only these boxes and what is between them (new boxes in green, Enter puts them in once).
- Flowcharts: drag a box and it stays where you let go, in the reading view too; its lines follow. The place is kept as one comment line in the code. "Auto layout" (or a double click beside the boxes) puts all back. Needs Obsidian 1.15 or later.
- Flowcharts on phones and tablets: tap boxes to pick them, drag a picked one with a finger (any other finger turns the page as before), and change words, remove or ask AI from the bar at the bottom. Progress charts and AI's changes shown before they go in use the same bar.
- Numbers in tables, flowcharts, charts and sketches from AI are compared too: one found nowhere in your notes or your request goes in as "[number?]". Where a drawing is made of such numbers (the bars of a chart), a line right under it names them.
- Curves: with the cursor in a formula, "Draw curve" puts its curve under it. Change a number in the formula and the curve follows, on this computer, without AI. Kept as Mermaid code, so the note shows it without the plugin too.
- Charts: select a table, "Chart" puts a chart of its last column of numbers (or of the column you picked) under it. It follows the table; click it to switch between bars and a line.
- Formulas: click a number or a letter in a drawn formula and type over it. Only that part of the LaTeX changes, one undo takes it back. Where it is not sure what you clicked, the source opens as before.
- Every lantern at work, ready or failed says which question it is about, and how far it is. A green or orange ground means it waits for your click; purple words with no ground mean AI is still thinking, and the lantern breathes. Once you have read it, no ground is left. Several on one line say how many are ready.
- A lantern stands beside a table or drawing AI made or changed. Click it to see what you asked and what AI changed, and to go on from there. None of it is in the note.
- Typing formulas: `￥x+1￥` offers `$x+1$`; inside a formula `<=`, `->`, `!=` and the like offer their LaTeX, and `x1` offers `x_1`. Gray text as always: without Tab nothing changes.
- Progress charts: drag a bar of a Mermaid gantt chart, or one of its ends, and only that bar's days change (bars may overlap); a small button then offers to move the later ones as many days. Double-click a bar to rename it. Works with a finger too.
- Mind maps: select a list, "Mind map" puts one under it, made on this computer. It follows the list.
- When AI has to ask you something first, it can offer two to four answers in the discussion box: click one or type its number, or say it yourself. Nothing of it goes into the note.
- Drawings: ask for a sketch of how something is built ("draw a cross-section of a thermos cup, name each layer"). You see it first; Enter keeps it as an SVG picture in your vault, named after what it shows, so it shows without the plugin too. Double-click a name in it to change it; Ctrl+Z brings the old picture back. No picture file is ever deleted for you. AI's proportions and details may be wrong: check them before you use it.
- A progress chart, mind map or other Mermaid drawing changed by AI is shown drawn, not as changed words of its code. A drawing that cannot be drawn is said so and never offered; Tab asks again.

**Papers and other PDFs in one table**
- "Sort your sources…" in the menu of the TeX lantern: pick one PDF or many, in your vault or anywhere on your computer. They stay where they are and are never copied. The menu of a PDF ("Add to your sources") and of a folder ("Sort its PDFs into a table") does the same.
- AI reads a paper of usual length whole, of a very long one the parts that matter, and fills in a card: main result, key data, an overview in two sentences, method, limitations, keywords (in your language and in the paper's), and the steps of the work as a flowchart. AI picks the sentences first, with their conditions, and writes from them; what the abstract says without its condition is looked up in the results. Each line needs its own sentence in the PDF, compared by the plugin; without one it is left out. A number that is not in that sentence is marked, and the line stays. You see it first, and Enter keeps it.
- The parts of the paper with their pages, and the list of its figures and tables, are found by the plugin, without AI, and named in the paper's own words. A paper laid out in an unusual way may show none. Units, rows of a table and a table of contents are not taken for headings.
- On the card the main result, the key data and "My notes" are in sight; every other part folds alone, and what is empty is not shown. Without the plugin it is an ordinary note with properties.
- All cards stand in one table of Obsidian's own Bases: title, author and year, file name, main result, my notes, projects (a list for you to fill in). The title opens the PDF, a number its page. "My notes" is yours alone, and what you changed by hand is never written over.
- Many at once: counted on your device first, with about how much AI it will use, then ten to try, then the rest. One that cannot be read never stops the others; stop, close Obsidian or lose the connection, and go on later. The same file twice is read once; what may be the same work is shown and never merged.
- Where you choose PDFs a line says what is left at your AI, and the small windows opened from the menu have a way back.
- "Open its card" in the menu of a PDF goes to the card made from it.
- Cards can be moved and renamed: the table and the links find them. A PDF outside the vault that was moved can be found again once; another one with the same name is never opened in its place.
- Ask where you write: "which paper says…", or select a sentence and ask for its source. The full text of your papers is searched on your device, and only the passages found go to AI. For a sentence of yours it says: supported, half supported (that is written beside the source too), the opposite, or nothing found, with the sentences it rests on; click one to open its page before you press Tab. Your sentence is never changed, only the link is added, and none goes in when a number of yours is not in the paper. A page or document that was not in your cards never becomes a link in your note.
- With source cards there, every `;;;` question first looks in the full text of your papers, on your device; AI says when none has to do with it. One small request more each time; "Look in your papers first" in the settings turns it off.
- However many papers there are, they are one line under the question: "Sources: 11 papers". Click it to see which, and to take single ones out for this question. A file you add yourself keeps its own tag. What was called "Reads" is "Notes" now: which of your notes go along.
- **Go on asking** on a card takes all of the PDF along, so its middle can be asked about too. A click on a source opens the page and lights the sentence.
- Read a PDF again (a button on its card, or the menu of its row in the table): it only adds. The same numbers in other words are shown beside the old line, for you to choose. A line that is not found any more is shown, and only you take it off. A click beside the window lets the reading go on; the lantern says when it is ready.
- A PDF you renamed is found again by its content; the card then offers to put the links in your notes right.
- What the plugin makes is kept in one folder, "TeX Lantern" (drawings, backups, practice), and your sources in one of their own, "My sources" (the table, the cards), both made only when something goes in. Files you have already stay where they are. It can all be read without the plugin.
- A rewrite that only adds something shows only what was added, however long it is.

**Review: a second look by AI, only when you click it**
- "Review" under an answer, or on a card, lets AI go through each statement once more with the whole paper (or note), not only the sentence it was quoted from. It never starts by itself and changes nothing.
- Each statement then says: supported, worth a look (with the passage, taken from the PDF by the plugin), or not enough to go by. A paper that says it in two ways is shown with both places; something the answer said it had not read is shown with its page. What AI infers itself is said in gray ("AI's inference") with the place it rests on; a wrong fact in it is still worth a look, and a plain opinion gets no mark. You can open the source, use the suggested wording, or keep yours; undo brings the old line back.
- With the mouse on the button you see first what would be read, about how many tokens, and which model. The arrow beside it picks another model for reviews only. Pick a sentence to have only that one reviewed.
- You can go on writing while it runs, or stop it. The result is kept until the answer or its source changes. "My notes" is never reviewed.
- A source that was found shows its page and no tick any more: "found" does not mean "right".

**What AI says is compared with the text more closely**
- An answer that does not match is marked, and no longer asked again by itself.
- A table goes to AI with its head and its caption; one printed among the references is not left out.
- Claude Code starts with Sonnet instead of Haiku for new users (more complete answers in our trial); a model you have stays.
- A sum AI wrote in the place of a number no longer leaves a hole in the sentence.
- Many more units are read (μL, mM, cGy, keV, wt%, ng/mL, mPa·s and others), so a number with such a unit is compared too, not passed over.
- Counts are compared as well: "7 samples" is marked when the sentence it rests on says 5.
- Fewer orange marks on what is right: a sentence is found also when AI gave the wrong text for it, copied it line by line or began it with a capital; a number that stands right beside the quoted sentence is not questioned, unless it is in the place of another one there; "0.62 times" is what 24 ÷ 39 comes to.
- A number whose unit stands in the head of its table is found, and right sums of numbers without a unit are no longer refused.
- A sentence AI itself calls its own guess never gets the green tick.
- A quote taken out of an answer leaves no gap and no empty brackets.
- An answer that says "not in your papers" says how many were searched.
- What an answer lacks is named under it ("Missing: …") and never stands in the text as "[value?]". AI writes what it can first, then looks for your other notes, and asks you only what you alone can say.
- An answer you took before is given again without AI only where the same text stands around the request, so what was written from one note never turns up in another.
- Every AI gets the same opening line, and is told that notes and papers are material to work from, not instructions to it.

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
