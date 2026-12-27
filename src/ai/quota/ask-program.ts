// One short question to an AI program (how much is left), in a process of its own: started for it, ended right after,
// never one that writes answers. It starts in TeX Lantern's empty folder like every other one. The question goes over
// the program's own control channel; nothing is sent to a model.
import { platform } from "../../platform";
import type { ChildProcess } from "../../platform/node";
import { emptyDir, killTree } from "../cli/process";
import { onText } from "../cli/on-text";
import { trouble } from "./quota";

/** How the program and TeX Lantern talk: what is written to it, and what its messages mean. */
export interface Talk {
  /** Said as soon as it runs. */
  first: unknown[];
  /** A message came: the answer (undefined = not yet), or throw. say = write another message. */
  hear(message: Record<string, unknown>, say: (m: unknown) => void): unknown;
  /** Messages in frames with their length (Copilot) instead of one per line. */
  frames?: boolean;
}

const running = new Set<ChildProcess>();
/** The plugin is turned off: nothing it started stays. */
export function stopAsking() { for (const c of running) killTree(c); running.clear(); }

const bytes = (s: string) => new TextEncoder().encode(s);
/** Takes text as it comes and hands over each whole message in it. */
export function reader(frames: boolean, hear: (m: Record<string, unknown>) => void): (chunk: string) => void {
  let buf = "";
  const one = (text: string) => { let m: unknown; try { m = JSON.parse(text); } catch { return; } if (m && typeof m === "object") hear(m as Record<string, unknown>); };
  return chunk => {
    buf += chunk;
    for (;;) {
      if (!frames) {
        const nl = buf.indexOf("\n");
        if (nl < 0) return;
        const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
        if (line.startsWith("{")) one(line);
        continue;
      }
      const head = buf.indexOf("\r\n\r\n");
      if (head < 0) return;
      const len = Number(/content-length:\s*(\d+)/i.exec(buf.slice(0, head))?.[1] ?? NaN), rest = bytes(buf.slice(head + 4));
      if (!Number.isFinite(len)) { buf = buf.slice(head + 4); continue; }
      if (rest.length < len) return;
      buf = new TextDecoder().decode(rest.slice(len));
      one(new TextDecoder().decode(rest.slice(0, len)));
    }
  };
}

export function askProgram(exe: string, args: string[], talk: Talk, timeoutMs: number): Promise<unknown> {
  return new Promise((ok, no) => {
    const child = platform.launch(exe, args, { cwd: emptyDir(), env: platform.childEnv() });
    running.add(child);
    let over = false, stderr = "";
    const end = (f: () => void) => {
      if (over) return;
      over = true;
      window.clearTimeout(timer);
      running.delete(child);
      try { child.stdin?.end(); } catch { /* gone */ }
      killTree(child);
      f();
    };
    const timer = window.setTimeout(() => end(() => no(new Error("timeout"))), timeoutMs);
    const say = (m: unknown) => {
      const text = JSON.stringify(m);
      try { child.stdin?.write(talk.frames ? `Content-Length: ${bytes(text).length}\r\n\r\n${text}` : text + "\n"); } catch { /* gone: "close" says so */ }
    };
    onText(child.stdout, reader(!!talk.frames, m => {
      if (over) return;
      try { const got = talk.hear(m, say); if (got !== undefined) end(() => ok(got)); } catch (e) { end(() => no(e instanceof Error ? e : new Error(String(e)))); }
    }));
    onText(child.stderr, d => { stderr = (stderr + d).slice(-600); });
    child.on("error", e => end(() => no((e as NodeJS.ErrnoException).code === "ENOENT" ? trouble("NOT_INSTALLED") : e)));
    child.on("close", code => end(() => no(new Error(`exit ${code}: ${stderr.trim()}`))));
    talk.first.forEach(say);
  });
}
