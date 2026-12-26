// T7: what a user of the last synced build (0.5.3 S1–S9) has on disk still reads the same after T1–T6.
import { eq } from "./harness";
import { History } from "../src/discuss/history";
import { fileText, readExport, readExportAdopts, readFile } from "../src/discuss/history-format";
import { migrateSettings } from "../src/settings/settings";

// A note's file as S9 wrote it: version 2, places without the note's fingerprint, no adopts, no title
const s9 = JSON.stringify({ version: 2, talks: [
  { key: "t1", mode: "deep", note: "a.md", paths: ["a.md"], source: ";;;why", boxed: true, place: { at: 40, left: "before ", right: " after", quote: "q", heads: ["# A"] },
    rounds: [{ request: "why", answer: "because", taken: false }], seen: "", unread: true, startedAt: 1, usedAt: 2 },
  { key: "t2", mode: "quick", note: "a.md", paths: ["a.md"], source: ";;why2", boxed: true, rounds: [{ request: "why2", answer: "so", taken: true }], seen: "", lost: true, startedAt: 3, usedAt: 4 },
] });
const got = readFile(s9);
eq("S9 file: read whole, nothing bad, no traces", [got.bad, got.talks.map(t => t.key), got.adopts.length], [false, ["t1", "t2"], 0]);
eq("S9 file: place, unread and lost kept as they were", [got.talks[0].place?.at, got.talks[0].place?.sum, got.talks[0].unread, got.talks[1].lost], [40, undefined, true, true]);
const back = JSON.parse(fileText(got.talks)) as { talks: { rounds: { id?: string }[] }[] }, ids = back.talks.flatMap(t => t.rounds.map(r => r.id));
for (const t of back.talks) for (const r of t.rounds) delete r.id;
eq("S9 file: written back the same (no adopts key added)", back, JSON.parse(s9));
eq("S9 file: its rounds have an id now, the same each time it is read", [ids.every(Boolean), ids], [true, readFile(s9).talks.flatMap(t => t.rounds.map(r => r.id))]);
{
  const h = new History({ now: () => 5, days: () => 36500, mayKeep: () => true });
  h.load(new Map([["n-x.json", s9]]));
  eq("S9 file: loaded into the store, no traces", [h.list().length, h.adoptsIn("a.md").length], [2, 0]);
}
// A backup made with S5's 导出讨论记录
const backup = JSON.stringify({ kind: "tex-lantern-discussions", version: 2, exportedAt: 5, talks: (JSON.parse(s9) as { talks: unknown[] }).talks }, null, 1);
eq("S5 backup: restores the discussions, no traces", [readExport(backup)?.length, readExportAdopts(backup).length], [2, 0]);
// Settings as S9 saved them (version 6, no AI-trace settings yet)
const st = migrateSettings({ version: 6, talkKeepDays: 30, lampShow: "all", talkFolder: "TeX Lantern/discussions" });
eq("S9 settings: kept; AI traces recorded by default, text before a rewrite not kept", [st.talkKeepDays, st.lampShow, st.talkFolder, st.traceKeep, st.traceBefore], [30, "all", "TeX Lantern/discussions", true, false]);
