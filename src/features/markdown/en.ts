// English hints for the Markdown suggestions (the Chinese ones are written in rules.ts).
import type { Suggestion } from "../../core";

const EN: Record<string, string> = {
  "properties": "Add properties (tags, aliases) shown at the top of the note",
  "hr": "This draws a horizontal line. Leave an empty line above it",
  "fix-heading": "Add a space after # to make it a heading",
  "fix-task": "A to-do box is [ ] with a space inside",
  "fix-bold": "No space between ** and the words, or it won't work",
  "fix-highlight": "No space between == and the words, or it won't work",
  "fix-strike": "No space between ~~ and the words, or it won't work",
  "ul": "A list of bullet points",
  "ul-one": "Just one bullet",
  "ol": "A numbered 1, 2, 3 list — Enter keeps numbering",
  "ol-one": "Just one item, keep typing",
  "task": "A to-do list with boxes you can tick",
  "task-done": "A to-do that is already ticked",
  "callout": "A colored box: first line is the title, content below",
  "callout-fold": "A box you can fold open and closed",
  "quote": "Quote someone — shows a bar on the left",
  "callout-type": "Change the color: note, tip, warning, question…",
  "table": "A two-column table, just fill in the cells",
  "table3": "A three-column table",
  "table-sep": "Want a table? Add this divider line and it becomes one",
  "fence": "A block of code in a fixed-width font",
  "fence-py": "Python code, colored automatically",
  "fence-mermaid": "Draw a flowchart: A --> B is an arrow",
  "fence-query": "Show search results inside the note",
  "comment-block": "A private note to yourself, hidden when reading",
  "comment": "A private note to yourself, hidden when reading",
  "close-comment-close": "Close it with %%",
  "footnote-def": "Write this footnote's text here",
  "block-ref": "Link to one paragraph in that note",
  "heading-link": "Link to a heading in that note",
  "link-alias": "After the bar, write the text you want shown",
  "embed-size": "Change the image size? Give a width, like 300",
  "embed": "Show an image or another note right here",
  "wikilink": "Type a note's name — click it to jump there",
  "footnote": "Add a small footnote mark; the text goes at the end",
  "inline-footnote": "Write the footnote right here; it becomes a small mark",
  "md-link": "Turn it into a web link: paste the address in ()",
  "md-image": "Show an image from the web: paste its address in ()",
  "block-id": "Name this paragraph so other notes can link to it",
  "tag": "A tag, to find notes by topic later (no spaces)",
  "formula-start": "Write math between two $ to make it a formula",
  "wrap-math": "Turn it into a real formula",
  "spoken-wait": "Keep going: once it is complete it can become a formula",
  "close-bold": "Add ** to close; the text in between turns bold",
  "close-highlight": "Add == to close; the text in between gets highlighted",
  "close-strike": "Add ~~ to close; the text in between is crossed out",
  "close-italic": "Add * to close; the text in between turns italic",
  "close-italic-u": "Add _ to close; the text in between turns italic",
  "close-code": "Close it with as many ` as opened it; the text in between shows as code",
};

export function markdownEn(s: Suggestion): string | null {
  // AI answers share the "task" id with checkboxes and already have a localized hint.
  if (s.id === "task" && s.task !== undefined) return null;
  if (s.id === "heading") return `Add a space for a level-${s.label ?? 1} heading (more # = smaller text)`;
  if (s.id === "extend-math") return "This is math too — put it inside the formula";
  if (s.id === "wrap-math" && s.label) // a typo was read past: show the right spelling
    return `Turn it into a real formula (${s.label.split(" ").map(p => { const [bad, good] = p.split("→"); return `${good}, not ${bad}`; }).join("; ")})`;
  if (s.id === "fence-lang") return "Code language: " + (s.label ?? "");
  return EN[s.id] ?? null;
}
