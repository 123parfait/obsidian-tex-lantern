// Markdown: every Obsidian-native typing syntax (headings, lists, tables, callouts, links, code blocks…).
import type { Feature } from "../../core";
import { markdownEn } from "./en";
import { markdownRules } from "./rules";
export { linkTabOutSkip } from "./edit";

export const markdown: Feature = {
  id: "markdown", order: 20,
  name: "Markdown",
  // In `inline code` only "close it with `"; on the ``` line only the code block choices
  zones: ["text", "code", "fenceHead"],
  rules: ({ pos, textBefore, lineBefore, lineAfter, nextLine, ctx }) => {
    const r = markdownRules(pos, lineBefore, lineAfter, textBefore === lineBefore, nextLine, prevLineOf(textBefore, lineBefore));
    if (ctx.zone === "text" || r === null) return r;
    const list = Array.isArray(r) ? r : [r];
    return list.filter(s => ctx.zone === "code" ? s.id === "close-code" : s.id.startsWith("fence"));
  },
  en: markdownEn,
};

/** The line above the cursor line, or null on the first line. */
function prevLineOf(textBefore: string, lineBefore: string): string | null {
  if (textBefore === lineBefore) return null;
  const end = textBefore.length - lineBefore.length - 1;
  return textBefore.slice(textBefore.lastIndexOf("\n", end - 1) + 1, end);
}
