// What may go into the rendered preview. The preview uses Obsidian's own math renderer, which is shared by the
// whole app: a definition inside a preview (\newcommand, \def…) would change every other formula. Those get no preview.
const DEFINES = /\\(?:re)?newcommand|\\providecommand|\\def(?![a-zA-Z])|\\let(?![a-zA-Z])|\\gdef|\\global|\\DeclareMathOperator|\\newenvironment/;

export const previewable = (text: string) => !DEFINES.test(text);

const SLOT = '<span class="tl-slot"></span>';
/**
 * Markdown for the preview box: empty table cells get a small dashed box, so an empty table still shows its rows and
 * columns (an empty cell renders as nothing at all, and the box looked empty). Other lines stay as they are.
 */
export function previewMarkdown(md: string): string {
  return md.split("\n").map(line => {
    const t = line.trim();
    if (!t.startsWith("|") || /^\|?(\s*:?-{3,}:?\s*\|)+\s*:?-*:?\s*$/.test(t)) return line;
    const cells = t.replace(/^\||\|$/g, "").split("|");
    return "| " + cells.map(c => c.trim() ? c.trim() : SLOT).join(" | ") + " |";
  }).join("\n");
}

/**
 * A table needs an empty line between it and the text around it, or Markdown joins them: a second table typed right
 * under the first one became rows of the first, its "| --- |" line showing as lines in the cells. Adds the empty
 * line(s) a table being put in needs. prevLine / nextLine: the lines around the line it goes on (null = none).
 */
export function spaceTable(insert: string, prevLine: string | null, nextLine: string | null): string {
  const body = insert.replace(/^(#{1,6} [^\n]*\n\n)/, "");
  if (!body.trimStart().startsWith("|")) return insert;
  let out = insert;
  if (prevLine !== null && prevLine.trim()) out = "\n" + out;
  if (nextLine !== null && nextLine.trim() && !out.endsWith("\n")) out = out + "\n";
  return out;
}
