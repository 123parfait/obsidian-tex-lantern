// Code review 12-22: the settings file changed by another device (a sync service). Its settings win, a change here
// not saved yet stays, what both learned is kept, and nothing is written when the merge adds nothing.
import { eq } from "./harness";
import { defaults } from "../src/settings/settings";
import { mergeHabits, settingsFromOutside, snapshot } from "../src/settings/external";
import { forDevice } from "../src/settings/device";
import { emptyHabits } from "../src/learning/habits";

{
  const a = emptyHabits(), b = emptyHabits();
  a.picks = { "ti": { table: 3 } }; b.picks = { "ti": { table: 5, title: 1 } };
  a.muted = ["x"]; b.muted = ["y", "x"];
  a.short = { sx: "三相" }; b.short = { sx: "other", ab: "abc" };
  a.answers = [{ intent: "i", tex: "old", name: "", kind: "formula", at: 1, uses: 1 }];
  b.answers = [{ intent: "i", tex: "new", name: "", kind: "formula", at: 2, uses: 1 }];
  const m = mergeHabits(a, b);
  eq("habits: counts = the larger of the two (not added: both started from the same file)", m.picks, { ti: { table: 5, title: 1 } });
  eq("habits: muted from both", m.muted.sort(), ["x", "y"]);
  eq("habits: shortcuts from both, this device's wins on the same one", m.short, { sx: "other", ab: "abc" });
  eq("habits: the same remembered answer once, the newer", m.answers.map(x => x.tex), ["new"]);
  a.last = { constructor: 2 }; b.last = { constructor: 5, toString: 1 };
  eq("habits: a word every object also has as a name is counted like any other", Object.entries(mergeHabits(a, b).last), [["constructor", 5], ["toString", 1]]);
}

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
{
  const before = { ...defaults(), fadeAfter: 5, aiOffPaths: ["Diary/"] }, seen = snapshot(before);
  const merge = (mine: typeof before, raw: unknown) => settingsFromOutside(mine, seen, copy(raw), false, () => true);

  const mine = copy(before); mine.habits.skips = { a: 2 };
  const file = { ...copy(before), fadeAfter: 3 }; file.habits.skips = { b: 1 };
  const r = merge(mine, file)!;
  eq("changed on another device: its setting is used here", r.next.fadeAfter, 3);
  eq("…what this device learned is kept, and written back", [r.next.habits.skips, r.writeBack], [{ b: 1, a: 2 }, true]);
  eq("…nothing new here: nothing written (two devices do not keep writing in turn)", merge(copy(before), file)!.writeBack, false);
  eq("…the file as read is what later changes are compared with", merge(copy(before), file)!.seen, snapshot(file));

  const both = merge({ ...copy(before), fadeAfter: 8 }, { ...copy(before), muteAfter: 9 })!;
  eq("changed on both: a change here not in the file yet stays, the other device's change is taken too", [both.next.fadeAfter, both.next.muteAfter, both.writeBack], [8, 9, true]);

  // Where AI is off: losing a line sends a private folder to AI
  const off = (here: string[], there: string[]) => merge({ ...copy(before), aiOffPaths: here }, { ...copy(before), aiOffPaths: there })!;
  const waiting = copy(before); waiting.habits.skips = { z: 1 }; // a habit was counted: a save is waiting here
  eq("AI-off folder added on the other device, while a save waits here: kept", merge(waiting, { ...copy(before), aiOffPaths: ["Diary/", "Private/"] })!.next.aiOffPaths, ["Diary/", "Private/"]);
  eq("AI-off folders added on both: both kept, written back", [off(["Diary/", "Here/"], ["Diary/", "There/"]).next.aiOffPaths, off(["Diary/", "Here/"], ["Diary/", "There/"]).writeBack], [["Diary/", "There/", "Here/"], true]);
  eq("AI-off folder taken out here, another added there", off([], ["Diary/", "There/"]).next.aiOffPaths, ["There/"]);
  eq("AI-off folder taken out there, nothing changed here", off(["Diary/"], []).next.aiOffPaths, []);
  const { aiOffPaths: _gone, ...without } = copy(before);
  eq("AI-off places missing from the file: the ones here stay, and are written back", [merge(copy(before), without)!.next.aiOffPaths, merge(copy(before), without)!.writeBack], [["Diary/"], true]);
  eq("…also when they are not a list", merge(copy(before), { ...copy(before), aiOffPaths: "x" })!.next.aiOffPaths, ["Diary/"]);

  eq("a file that holds no settings changes nothing (read as defaults, AI would be on again in Diary/)",
    [null, [], {}, "x", 3, { aiOffPaths: [] }].map(raw => merge(copy(before), raw)), [null, null, null, null, null, null]);
}

{
  // On a phone the plain AI fields in the file are the computer's: a missing "aiPhone" must not look like a change here
  const file = { ...defaults(), aiBackend: "claude", aiConsent: true };
  const phone = settingsFromOutside(forDevice(copy(file), true, () => true), snapshot(forDevice(copy(file), true, () => true)), { ...copy(file), aiBackend: "codex" }, true, () => true)!;
  eq("phone: the computer's new AI is kept for the computer, the phone's own choice stays off", [phone.next.aiPhone?.aiBackend, phone.next.aiBackend, phone.next.aiConsent, phone.writeBack], ["codex", "off", false, false]);
}
