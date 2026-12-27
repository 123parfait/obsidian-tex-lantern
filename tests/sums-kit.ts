// What the plugin says to an answer with a sum in it, for the tables of right and wrong sums (tests/sums-*.test.ts).
import { readTags } from "../src/context/cite";
import { checkAnswer, piecesWithTags } from "../src/services/answer-check";

export function look(note: string, raw: string): "right" | "marked" {
  const { text, tags } = readTags(raw), r = checkAnswer(piecesWithTags(text, tags), { sent: [{ kind: "note", here: true, path: "a.md", name: "a", text: note }], said: "", typed: "" });
  return r.wrong.length || r.marks.some(m => m.is === "number" || m.is === "other") ? "marked" : "right";
}
