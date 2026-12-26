// The lantern bunny (editor/talk-pet.ts): its rules, what the plugin carries of it, and that picking does not
// depend on it. The moves themselves are checked in a real editor by hand (they are pictures, not behaviour).
import { existsSync, readFileSync, readdirSync, statSync } from "fs";
import { join } from "path";
import { LANTERN_SVG, PET_FRAMES, PET_MAX_MS, PET_START, PetEvent, PetFacts, PetState, petNext } from "../src/editor/talk-pet";
import { migrateSettings } from "../src/settings/settings";
import { eq } from "./harness";

const ok = (name: string, got: boolean) => eq(name, got, true);

const root = process.cwd();
const calm: PetFacts = { busy: false, picking: false, answers: 1 }, picking: PetFacts = { ...calm, picking: true }, busy: PetFacts = { ...calm, busy: true };
const run = (events: [PetEvent, PetFacts][], from: PetState = PET_START) => events.reduce((s, [e, f]) => petNext(s, e, f), from);
const short = (s: PetState) => `${s.pose}@${s.at}`;

{
  {
    eq("pet: it starts awake in its corner", short(PET_START), "stand@corner");
    eq("pet: AI thinking: it waits with its lantern in its corner; the answer back: a short glow, then it stands",
      [short(run([["sync", busy]])), short(run([["sync", busy], ["sync", { ...calm, answers: 2 }]])), short(run([["sync", busy], ["sync", { ...calm, answers: 2 }], ["settle", { ...calm, answers: 2 }]]))],
      ["wait@corner", "glow@corner", "stand@corner"]);
    eq("pet: AI writing its answer: it stands still", short(run([["sync", busy], ["sync", { ...busy, writing: true }]])), "stand@corner");
    eq("pet: a request that failed or was stopped gets no glow", short(run([["sync", busy], ["sync", calm]])), "stand@corner");
    eq("pet: the keys come into the answers: it stands at the lit item; they leave: back to the corner",
      [short(run([["sync", picking]])), short(run([["sync", picking], ["sync", calm]]))], ["stand@item", "stand@corner"]);
    eq("pet: picking keys move it along without a hop; Space makes its lantern glow",
      (["step", "jump", "keep", "drop"] as const).map(e => { const s = petNext(run([["sync", picking]]), e, picking); return `${s.pose}@${s.at} ${s.up}`; }), ["stand@item 0", "stand@item 0", "glow@item 0", "stand@item 0"]);
    ok("pet: it never hops at all", (["step", "jump", "keep", "drop", "esc", "wake", "idle", "settle", "sync"] as const).every(e => [calm, picking, busy, { ...calm, answers: 5 }].every(f => petNext(run([["sync", busy]]), e, f).up === 0)));
    eq("pet: after the glow it stands again at the item", short(run([["sync", picking], ["keep", picking], ["settle", picking]])), "stand@item");
    // Fast keys: each one gives the new state at once, whatever the bunny was doing; nothing piles up
    let s = run([["sync", picking]]);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) { s = petNext(s, i % 7 === 3 ? "keep" : i % 5 === 2 ? "jump" : "step", picking); seen.add(short(s)); }
    eq("pet: 200 keys in a row: always at the item, at most one short pose, none waiting", [[...seen].sort(), s.ms <= PET_MAX_MS, short(petNext(s, "settle", picking))], [["glow@item", "stand@item"], true, "stand@item"]);
    ok("pet: no move takes longer than 0.3 s", (["step", "jump", "keep", "drop", "esc", "wake", "idle", "settle", "sync"] as const).every(e => [calm, picking, busy, { ...calm, answers: 5 }].every(f => petNext(run([["sync", busy]]), e, f).ms <= PET_MAX_MS)) && PET_MAX_MS <= 300);
    eq("pet: Esc in the answers: asleep in the corner, and it stays asleep when the keys have left",
      [short(run([["sync", picking], ["esc", picking]])), short(run([["sync", picking], ["esc", picking], ["sync", calm]]))], ["sleep@corner", "sleep@corner"]);
    eq("pet: asleep, any key wakes it at once (to its steps when AI works)",
      [short(run([["sync", picking], ["esc", picking], ["sync", calm], ["wake", calm]])), short(run([["idle", calm], ["wake", busy]])), short(run([["idle", calm], ["step", picking]]))], ["stand@corner", "wait@corner", "stand@item"]);
    eq("pet: it falls asleep only with nothing going on", [short(run([["idle", calm]])), short(run([["sync", busy], ["idle", busy]])), short(run([["sync", picking], ["idle", picking]])), short(run([["sync", picking], ["step", picking], ["idle", calm]]))],
      ["sleep@corner", "wait@corner", "stand@item", "stand@item"]);
    eq("pet: a new request wakes it, and you picking while AI writes keeps it at the item", [short(run([["idle", calm], ["sync", busy]])), short(run([["sync", busy], ["sync", { ...busy, picking: true }]]))], ["wait@corner", "stand@item"]);
  }

  {
    const dir = join(root, "assets", "bunny"), files = readdirSync(dir).sort();
    eq("pet: seven frames and two icons (the lantern, the small lantern of 灯痕), nothing else", files, ["glow.png", "jump.png", "lamp-mark.svg", "lantern.svg", "run-a.png", "run-b.png", "sleep.png", "step-a.png", "step-b.png"]);
    eq("pet: every frame is built in under its name", Object.keys(PET_FRAMES).sort(), files.filter(f => f.endsWith(".png")).map(f => f.slice(0, -4)));
    const pngs = files.filter(f => f.endsWith(".png")).map(f => readFileSync(join(dir, f)));
    ok("pet: each frame is a 64 × 64 px PNG", pngs.every(b => b.subarray(1, 4).toString() === "PNG" && b.readUInt32BE(16) === 64 && b.readUInt32BE(20) === 64));
    const total = files.reduce((n, f) => n + statSync(join(dir, f)).size, 0);
    ok(`pet: all of it stays small (${total} bytes, at most 60 KB)`, total <= 60 * 1024);
    ok("pet: the frames go in as pictures, the icon as plain SVG without scripts or links", Object.values(PET_FRAMES).every(s => s.startsWith("data:image/png;base64,")) && LANTERN_SVG.trimStart().startsWith("<svg") && !/script|href|https?:\/\/(?!www\.w3\.org)/i.test(LANTERN_SVG));
    ok("pet: no metadata rides along in the frames", pngs.every(b => !/tEXt|iTXt|zTXt|eXIf|caBX/.test(b.toString("latin1"))));
    // The originals stay out of the plugin: nothing in the code reaches into assets/source, and a release is three files
    const src = (d: string): string[] => readdirSync(d).flatMap(n => (statSync(join(d, n)).isDirectory() ? src(join(d, n)) : n.endsWith(".ts") ? [join(d, n)] : []));
    ok("pet: the code takes pictures from assets/bunny only", src(join(root, "src")).every(f => { const t = readFileSync(f, "utf8"); return !t.includes("assets/source") && (t.match(/assets\/[a-z-]+\//g) ?? []).every(m => m === "assets/bunny/"); }));
    const flows = join(root, ".github", "workflows");
    ok("pet: the release steps name no asset folder", !existsSync(flows) || readdirSync(flows).every(f => !/assets\//.test(readFileSync(join(flows, f), "utf8"))));
    const built = join(root, "main.js");
    ok("pet: a built main.js holds the seven frames and not one picture more", !existsSync(built) || !readFileSync(built, "utf8").includes("assets/bunny") || (readFileSync(built, "utf8").match(/data:image\/png;base64,/g) ?? []).length === 7);
  }

  {
    const text = (f: string) => readFileSync(join(root, "src", f), "utf8");
    ok("pet: the picking rules and keys never ask about the bunny", !/talk-pet/.test(text("tasks/pick.ts")) && !/talk-pet/.test(text("editor/talk-pick.ts")));
    ok("pet: the bunny reads the editor only where it runs to the cursor, and changes nothing", !/\.dispatch\(|changes:/.test(text("editor/talk-pet.ts").replace(/dispatchEvent/g, "")));
    eq("pet: on unless switched off; anything odd in the file counts as on", [migrateSettings({ version: 5 }).aiPet, migrateSettings({ version: 5, aiPet: false }).aiPet, migrateSettings({ version: 5, aiPet: "no" }).aiPet], [true, false, true]);
  }
}
