// A drawn formula and its source (0.5.5 灯笺 ⑤: 看到哪里不对，就点哪里). Every number, letter and Greek letter of the LaTeX
// gets an invisible name (\cssId{mjx-tl-N}, a prefix MathJax's safe mode lets through), so that what you click in the
// drawing is found again in the source. Signs, brackets and words in \text are left out: a click there, or on anything
// not known here, opens the source as before.

export interface Part { from: number; to: number; id: string; /** Written without { } where only one sign counts (x^2, \frac12). */ bare: boolean }

const LETTER = /^\\(?:alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|pi|varpi|rho|varrho|sigma|varsigma|tau|upsilon|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega|infty|partial|hbar|ell|nabla)(?![A-Za-z])/;
/** Commands whose { } holds no formula (words, sizes, names, colors). */
const WORDS = /^\\(?:text|textbf|textit|textrm|mbox|operatorname|mathrm|hspace|vspace|kern|begin|end|tag|label|ref|eqref|color|textcolor|colorbox|href|url|cssId|class|style|unicode|newcommand|def|require)\*?(?![A-Za-z])/;
/** How many bare signs a command takes when there are no { }. */
const TAKES: Record<string, number> = { frac: 2, dfrac: 2, tfrac: 2, cfrac: 2, binom: 2, sqrt: 1, hat: 1, bar: 1, vec: 1, dot: 1, ddot: 1, tilde: 1, overline: 1, underline: 1, mathbf: 1, mathbb: 1, mathcal: 1, mathit: 1, boldsymbol: 1 };

/** The end of the {…} (or […]) that starts at `i`. */
function groupEnd(s: string, i: number): number {
  const open = s[i], close = open === "{" ? "}" : "]";
  let deep = 0;
  for (let j = i; j < s.length; j++) { if (s[j] === "\\") { j++; continue; } if (s[j] === open) deep++; else if (s[j] === close && !--deep) return j + 1; }
  return s.length;
}

export function partsOf(src: string): Part[] {
  const out: Part[] = [];
  const held: number[] = []; // what the command outside a { } still takes
  let take = 0; // bare signs still to come: "\frac12", "x^23"
  const add = (from: number, to: number) => { out.push({ from, to, id: "mjx-tl-" + out.length, bare: take > 0 }); if (take) take--; };
  for (let i = 0; i < src.length;) {
    const rest = src.slice(i), c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "%") { i += (rest.indexOf("\n") + 1 || rest.length); continue; }
    if (c === "\\") {
      const g = LETTER.exec(rest), w = WORDS.exec(rest), name = /^\\([A-Za-z]+|[\s\S])/.exec(rest)?.[1] ?? "";
      if (g) { add(i, i + g[0].length); i += g[0].length; continue; }
      i += (w?.[0] ?? "\\" + name).length || 1;
      if (w) { while (/^\s*\{/.test(src.slice(i))) i = groupEnd(src, i + src.slice(i).indexOf("{")); take = 0; continue; }
      if (name === "\\") { const l = /^\s*\[/.exec(src.slice(i)); if (l) i = groupEnd(src, i + l[0].length - 1); }
      take = TAKES[name] ?? 0;
      continue;
    }
    if (c === "^" || c === "_") { take = 1; i++; continue; }
    if (c === "{") { held.push(Math.max(0, take - 1)); take = 0; i++; continue; }
    if (c === "}") { take = held.pop() ?? 0; i++; continue; }
    const n = take ? /^\d/.exec(rest) : /^(?:\d+(?:\.\d+)?|\.\d+)/.exec(rest);
    if (n) { add(i, i + n[0].length); i += n[0].length; continue; }
    if (/[A-Za-z]/.test(c)) { add(i, i + 1); i++; continue; }
    if (take && c !== "[") take--;
    i++;
  }
  return out;
}

/** The LaTeX to draw, with the names in it. */
export function named(src: string, parts: Part[]): string {
  let out = "", at = 0;
  for (const p of parts) { const one = `\\cssId{${p.id}}{${src.slice(p.from, p.to)}}`; out += src.slice(at, p.from) + (p.bare ? `{${one}}` : one); at = p.to; }
  return out + src.slice(at);
}

/** Whole on its own: brackets closed, nothing that would end the formula. */
export function goodPiece(s: string): boolean {
  let deep = 0;
  for (let i = 0; i < s.length; i++) { if (s[i] === "\\") { if (++i >= s.length) return false; continue; } if (s[i] === "{") deep++; else if (s[i] === "}" && --deep < 0) return false; else if ("$&%#\n".includes(s[i])) return false; }
  return !deep && !!s.trim();
}

/** What is written for a part when `words` were typed over it: { } or a space only where LaTeX would read it wrong. */
export function pieceFor(src: string, p: Part, words: string): { insert: string; /** Where the words stand in it. */ at: number } {
  const one = /^(?:[^\\{}\s]|\\[A-Za-z]+)$/.test(words);
  if (p.bare && !one) return { insert: `{${words}}`, at: 1 };
  const lead = /\\[A-Za-z]+$/.test(src.slice(0, p.from)) && /^[A-Za-z]/.test(words) ? " " : "", tail = /\\[A-Za-z]+$/.test(words) && /^[A-Za-z]/.test(src.slice(p.to)) ? " " : "";
  return { insert: lead + words + tail, at: lead.length };
}
