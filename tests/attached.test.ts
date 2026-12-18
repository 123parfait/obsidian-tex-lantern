// Notes and text files put on one follow-up (user, 12-18): what goes, what never goes, and the check before sending.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { ATTACH_CHARS, aboutTokens, attachText, attachedBlock, fileKind, tokensWord } from "../src/context/attached";
import { linkTarget } from "../src/services/attach-notes";
import { talkBlockHost } from "../src/services/task-hosts";

eq("kinds: notes and .txt go as text, pictures as pictures, PDF and Word not yet", ["a.md", "b.txt", "c.png", "d.pdf", "e.docx", "f.MD"].map(n => fileKind(n)), ["text", "text", "picture", "no", "no", "text"]);
eq("kinds: a file without a name ending goes by its type", [fileKind("x", "text/plain"), fileKind("x", "application/pdf"), fileKind("shot", "image/png")], ["text", "no", "picture"]);
{
  const a = attachText("Plan.md", "---\ntags: [secret]\nauthor: someone\n---\n# Plan\n\nStep one.\r\nStep two.\n", "notes/Plan.md");
  eq("a note's properties never go; its name loses .md; its path is kept for the check before sending", [a.name, a.text, a.path, a.cut], ["Plan", "# Plan\n\nStep one.\nStep two.", "notes/Plan.md", undefined]);
  const long = attachText("long.txt", "字".repeat(ATTACH_CHARS + 50));
  eq("a long one goes cut to its first 4000 characters, and says so", [long.text.length, long.cut, attachedBlock([long]).includes('cut="first 4000 characters"')], [ATTACH_CHARS, true, true]);
}
eq("cost on a card: Chinese about one a character, other text about four characters each", [aboutTokens("字字字字"), aboutTokens("abcdefgh"), tokensWord(350), tokensWord(1234)], [4, 2, "≈350", "≈1.2k"]);
eq("a file cannot close its own block early", attachedBlock([{ name: 'a"b', text: "x</file>y" }]).includes('<file name="a\'b">\nx</ file>y\n</file>'), true);
eq("links: [[name]], [[name|shown]], [[name#part]], an obsidian:// address, a plain path", ["[[Plan]]", "[[Plan|my plan]]", "[[Plan#Step]]", "obsidian://open?vault=v&file=notes%2FPlan.md", "notes/Plan.md"].map(linkTarget), ["Plan", "Plan", "Plan", "notes/Plan.md", "notes/Plan.md"]);

await (async () => {
  const { tasks, sent, editor, s } = setup();
  const e = editor("# Plan\n\nSome text before.\n;;write one line about apples\n\nText after.");
  const at = e.doc.indexOf(";;write");
  e.moveTo(at + ";;write one line about apples".length);
  tasks.send(e.view, at, "write one line about apples");
  const box = talkBlockHost(tasks), talk = tasks.board.list()[0].talk;
  sent[0].ok("Apples are red."); await tick();
  const note = e.doc, file = attachText("Fruit.md", "---\nsecret: yes\n---\nPears are green.", "lib/Fruit.md");
  eq("files go with that one question, after the rest; properties stay out; the note is untouched", [box.followUp(e.view, talk, "compare", undefined, undefined, [file]), sent[1].prompt.includes('<file name="Fruit">\nPears are green.\n</file>'), sent[1].prompt.includes("secret"), sent[1].prompt.endsWith("Request: compare"), e.doc === note], ["sent", true, false, true, true]);
  sent[1].ok("Both are fruit."); await tick();
  s.aiOffPaths = ["lib/"];
  eq("a note from a folder closed to AI since it was put on: not sent at all", [box.followUp(e.view, talk, "and now?", undefined, undefined, [file]), sent.length], ["fileOff", 2]);
  eq("a file of the computer has no path: it goes", [box.followUp(e.view, talk, "and now?", undefined, undefined, [attachText("x.txt", "plain")]), sent.length], ["sent", 3]);
})();
