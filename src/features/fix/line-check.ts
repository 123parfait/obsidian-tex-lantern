// Broken Markdown in a note you did not just type (pasted, imported from elsewhere): what is wrong on one line and
// the sure fix. Nothing is changed by itself: the editor offers it as gray text when the cursor rests on that line,
// and the "check this note" command walks through them one by one.
import { fixTex } from "./fix";

export interface LineFix { kind: string; from: number; to: number; insert: string; zh: string; en: string }

const FULL_MARKS: [RegExp, string, string, string][] = [
  [/^＃+(?=\s|\S)/, "#", "＃ 是中文的井号：换成英文的 #", "＃ is a full-width hash: use #"],
  [/^－(?=\s)/, "-", "－ 是中文的横线：换成英文的 -", "－ is a full-width dash: use -"],
  [/^》(?=\s)/, ">", "》 是中文书名号：引用要用英文的 >", "》 is a Chinese mark: quotes use >"],
];

/** The problem on one line (text of the line, offset of its start), or null. */
export function lineProblem(line: string, at: number, next: string | null, prev: string | null): LineFix | null {
  const fix = (kind: string, insert: string, zh: string, en: string): LineFix => ({ kind, from: at, to: at + line.length, insert, zh, en });
  // ##标题 → ## 标题 (one # stuck to a word is a tag, so only two or more)
  let m = /^(#{2,6})([^#\s].*)$/.exec(line);
  if (m) return fix("heading", `${m[1]} ${m[2]}`, "# 后面要空一格才是标题", "A heading needs a space after #");
  for (const [re, to, zh, en] of FULL_MARKS) {
    m = re.exec(line);
    if (m) return fix("full-width", to.repeat(to === "#" ? m[0].length : 1) + line.slice(m[0].length).replace(/^(?!\s)/, " "), zh, en);
  }
  // 1.第一步 → 1. 第一步 (not 1.5)
  m = /^(\s*\d+\.)([^\d\s.].*)$/.exec(line);
  if (m) return fix("list", `${m[1]} ${m[2]}`, "1. 后面要空一格才是编号", "A numbered item needs a space after 1.");
  // -[ ] / - [] → - [ ]
  m = /^(\s*)[-*]\s?\[\s?\]\s*(.*)$/.exec(line);
  if (m && !/^\s*[-*] \[ \] /.test(line)) return fix("task", `${m[1]}- [ ] ${m[2]}`, "待办要写成 - [ ] 加空格", "A to-do is - [ ] with spaces");
  // - [买咖啡] / - [买咖啡 → - [ ] 买咖啡 (the box needs a space inside)
  m = /^(\s*)[-*+] ?\[([^[\]\s][^[\]]*?)\]?$/.exec(line);
  if (m && !/^[xX]$/.test(m[2])) return fix("task", `${m[1]}- [ ] ${m[2]}`, "待办的方框要写成 [ ]，中间空一格", "A to-do box is [ ] with a space inside");
  // ** 重点** / **重点 ** → **重点** (a space inside the markers and it is not bold)
  m = /^(.*?)(\*\*|==|~~)(\s+[^*=~\n]*?\S\s*|[^*=~\s\n][^*=~\n]*?\s+)\2(.*)$/.exec(line);
  if (m && !/`/.test(line) && !/\$/.test(line))
    return fix("inline-marker", m[1] + m[2] + m[3].trim() + m[2] + m[4], `${m[2]} 和字之间不能有空格，不然不会生效`, `No space between ${m[2]} and the words, or it won't work`);
  // A table without its | --- | line
  if (/^\s*\|.*\|\s*$/.test(line) && next !== null && /^\s*\|.*\|\s*$/.test(next) && !/^\s*\|?\s*:?-{3,}/.test(next) && !(prev && /^\s*\|.*\|\s*$/.test(prev))) {
    const cols = line.trim().replace(/^\||\|$/g, "").split("|").length;
    return fix("table", line + "\n|" + " --- |".repeat(cols), "表格第二行要是 | --- |，不然画不出来", "A table needs a | --- | line as its second line");
  }
  // Formulas on the line: ^10 → ^{10}, full-width symbols, missing }. A $ inside `inline code` is an example the
  // writer wants as it is (a tutorial showing `$x^10$`): code spans are blanked out before looking.
  const scan = line.replace(/(`+)[^`]*?\1/g, c => " ".repeat(c.length));
  const re = /(^|[^$\\])\$([^$\n]+)\$(?!\$)/g;
  let f: RegExpExecArray | null;
  while ((f = re.exec(scan))) {
    const r = fixTex(f[2]);
    if (!r) continue;
    const start = f.index + f[1].length;
    const fixed = line.slice(0, start) + "$" + r.fixed + "$" + line.slice(start + f[2].length + 2);
    return fix("formula", fixed, "这个公式有点小问题：" + r.what.join("、"), "This formula has a small problem: " + r.what.map(w => EN_WHAT[w] ?? w).join(", "));
  }
  return null;
}
const EN_WHAT: Record<string, string> = {
  "中文符号换成英文符号": "full-width symbols → normal ones", "多个字的上下标加上 {}": "{} around a longer superscript", "去掉 $ 旁边的空格": "no spaces next to $",
  "补上缺的 \\right": "add the missing \\right", "补上缺的 }": "add the missing }",
};

/**
 * Every problem in a note, in order, skipping code blocks, block formulas and the properties at the top.
 * after: only lines ending after this position are checked (the lines before are only read for code blocks etc.).
 */
export function noteProblems(text: string, after = -1): LineFix[] {
  const lines = text.split("\n");
  const out: LineFix[] = [];
  let at = 0, inCode = false, inMath = false, inProps = lines[0] === "---";
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (inProps) { if (i > 0 && l === "---") inProps = false; }
    else if (/^\s*(```|~~~)/.test(l)) inCode = !inCode;
    else if (!inCode && l.trim() === "$$") inMath = !inMath;
    else if (!inCode && !inMath && at + l.length > after) {
      const p = lineProblem(l, at, lines[i + 1] ?? null, lines[i - 1] ?? null);
      if (p) out.push(p);
    }
    at += l.length + 1;
  }
  return out;
}
