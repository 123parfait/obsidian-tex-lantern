// How well you know each piece of syntax (learning/mastery.ts).
import { eq } from "./harness";
import { KNOWN, kindOf, kindsIn, level, noteSeen, noteTyped, quietRule } from "../src/learning/mastery";

eq("kinds in a line", kindsIn("## 第一章 **重点** 和 $x^2$"), ["heading", "bold", "formula"]);
eq("kinds: to-do is not a bullet", kindsIn("- [ ] 买牛奶"), ["todo"]);
{
  const learned: Record<string, number> = {};
  for (let i = 0; i < KNOWN; i++) noteTyped(learned, "## 标题");
  eq("typed it yourself enough → known", [level(learned, "heading"), level(learned, "bold")], [2, 0]);
  noteTyped(learned, "**a**", ["bold"]);
  eq("written by the gray text: not counted", learned["self:bold"], undefined);
}
eq("kind of a suggestion", [kindOf("intent:table", "| § |"), kindOf("heading", "## §"), kindOf("close-bold", "**")], ["table", "heading", null]);
{
  const learned: Record<string, number> = {};
  for (let i = 0; i < 30; i++) noteSeen(learned, "some-rule");
  eq("seen 30 times, never taken → quiet", quietRule(learned, "some-rule"), true);
  learned["some-rule"] = 5;
  eq("taken now and then → keeps showing", quietRule(learned, "some-rule"), false);
  for (let i = 0; i < 30; i++) noteSeen(learned, "ai");
  eq("AI answers are never silenced this way", quietRule(learned, "ai"), false);
}
