// Small helpers the platform files share.
import { node } from "./node";
import { pathPlan, UNSAFE_ARGUMENT } from "./launch";

export function run(file: string, args: string[], timeout = 20000): Promise<{ code: number; out: string }> {
  const plan = pathPlan(file, args);
  if (!plan) return Promise.resolve({ code: 1, out: UNSAFE_ARGUMENT });
  return new Promise(resolve => {
    node.cp().execFile(plan.file, plan.args, { timeout, windowsHide: true, shell: plan.shell }, (err, stdout, stderr) =>
      resolve({ code: err ? (typeof (err as { code?: unknown }).code === "number" ? (err as { code: number }).code : 1) : 0, out: `${stdout}${stderr}`.trim() }));
  });
}

export const envPath = () => (process.env.PATH ?? "").split(node.path().delimiter);
export const unique = (dirs: string[]) => [...new Set(dirs.map(d => d.trim()).filter(Boolean))];

const KEY_NAMES: Record<string, string> = { ArrowRight: "→", ArrowLeft: "←", ArrowUp: "↑", ArrowDown: "↓", Escape: "Esc", " ": "Space", Space: "Space", Enter: "Enter", Tab: "Tab" };
/** Split "Ctrl-Shift-ArrowRight" into modifiers and the key (the key itself may be "-"). */
export function splitKey(cm: string): { mods: string[]; key: string } {
  const parts = cm.split("-");
  let key = parts.pop() ?? "";
  if (key === "" && parts.length) { parts.pop(); key = "-"; }
  return { mods: parts, key: KEY_NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key) };
}
/** Windows / Linux style: Ctrl+Shift+→ */
export const plusFormat = (cm: string) => { const { mods, key } = splitKey(cm); return [...mods.map(m => m === "Mod" ? "Ctrl" : m === "Meta" ? "Win" : m), key].join("+"); };
