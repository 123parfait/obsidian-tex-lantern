// The settings file changed by another device or damaged: folders where AI is off never get lost on the way (code review 12-23).
import { start } from "../kit.mjs";
const { L, eq, finish } = await start("plugin", { width: 790, height: 400 });
await L("setting", "aiOffPaths", ["Diary/"]);
const file = JSON.parse(await L("saved"));
const says = o => JSON.stringify({ ...file, ...o });
const kept = { off: ["Diary/"], fade: file.fadeAfter, asked: false, writtenOff: null };
for (const [name, text] of [["empty", ""], ["half written", says({}).slice(0, 200)], ["null", "null"], ["a list", "[]"], ["no settings in it", "{}"]])
  eq(`the file is ${name}: AI stays off in Diary/, nothing is written over it`, await L("outside", text), kept);
eq("another device adds a folder: used here, nothing to write back", await L("outside", says({ aiOffPaths: ["Diary/", "Private/"] })), { ...kept, off: ["Diary/", "Private/"] });
eq("…and one more while a save waits here: kept, and in what is written", await L("outside", says({ aiOffPaths: ["Diary/", "Private/", "Work/"], fadeAfter: 4 }), true),
  { off: ["Diary/", "Private/", "Work/"], fade: 4, asked: true, writtenOff: ["Diary/", "Private/", "Work/"] });
await L("setting", "aiOffPaths", ["Private/", "Work/"]);
eq("taken out here, not written yet: stays out", (await L("outside", says({ aiOffPaths: ["Diary/", "Private/", "Work/"], fadeAfter: 4 }))).off, ["Private/", "Work/"]);
await finish();
