// The context layer: places where AI is off (settings › AI context). One rule per line: a folder ("Diary/" or
// "Diary"), a note ("Work/plan.md"), or a pattern with * (any characters in one folder name) and ** (across
// folders). A note matches when the rule names it, a folder it is in, or a pattern fits it or one of its folders.
// Lines starting with # are notes to yourself. No Obsidian here.

/** Clean rules from the settings text: trimmed, no empty lines or notes, no leading "/". */
export function readRules(text: string): string[] {
  return text.split(/\r?\n/).map(r => r.trim().replace(/^\.?\/+/, "")).filter(r => r && !r.startsWith("#"));
}

function globToRegExp(rule: string): RegExp {
  let out = "";
  for (let i = 0; i < rule.length; i++) {
    const c = rule[i];
    if (c === "*" && rule[i + 1] === "*") { out += ".*"; i++; if (rule[i + 1] === "/") i++; }
    else if (c === "*") out += "[^/]*";
    else if (c === "?") out += "[^/]";
    else out += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp("^" + out + "(?:/.*)?$", "i");
}

/** AI is off for the note at `path` (its place in the vault). */
export function aiOffFor(path: string, rules: readonly string[]): boolean {
  if (!path) return false;
  const p = path.replace(/^\/+/, "");
  for (const raw of rules) {
    const rule = raw.trim().replace(/^\.?\/+/, "");
    if (!rule || rule.startsWith("#")) continue;
    if (rule.includes("*") || rule.includes("?")) { if (globToRegExp(rule.replace(/\/+$/, "")).test(p)) return true; continue; }
    const r = rule.replace(/\/+$/, "").toLowerCase(), q = p.toLowerCase();
    if (q === r || q.startsWith(r + "/")) return true;
  }
  return false;
}

/** The folder of a note, as a rule ("" = the top of the vault, which is not offered as a rule). */
export const folderRule = (path: string) => { const i = path.lastIndexOf("/"); return i > 0 ? path.slice(0, i) + "/" : ""; };
