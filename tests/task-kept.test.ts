// Answers whose place was lost: at most 5, for 30 minutes, newest first (user review, 0.5.0).
import { eq } from "./harness";
import { KEPT_MS, KeptAnswers, MAX_KEPT, keptItems } from "../src/services/task-kept";

{
  let now = 0;
  const k = new KeptAnswers(() => now);
  for (let i = 1; i <= 7; i++) { k.keep({ answer: "a" + i, request: "r" + i, note: "n", math: false, deep: false }); now += 1000; }
  eq("kept: at most 5, newest first", k.all().map(x => x.answer), ["a7", "a6", "a5", "a4", "a3"].slice(0, MAX_KEPT));
  k.keep({ answer: "  ", request: "", note: "", math: false, deep: false });
  eq("kept: an empty answer is not kept", k.all().length, MAX_KEPT);
  now += KEPT_MS;
  eq("kept: gone after 30 minutes (tidied when looked at)", k.all().length, 0);
  k.keep({ answer: "b", request: "很长很长很长很长很长很长很长很长的请求", note: "", math: false, deep: true });
  k.keep({ answer: "c", request: "", note: "", math: true, deep: false });
  const items = keptItems(k.all(), 3);
  eq("kept: shown as gray text at the cursor, Alt+] for the next", [items.map(i => i.insert), items.map(i => i.from), /1\/2/.test(items[0].hint), items[1].math, items[1].aiKind], [["c", "b"], [3, 3], true, false, "deep"]);
  eq("kept: a long request is shortened in the hint", items[1].hint.includes("…"), true);
  k.taken(k.all()[0].id);
  eq("kept: taken → gone", k.all().map(x => x.answer), ["b"]);
  k.clear();
  eq("kept: cleared when the plugin stops", k.all().length, 0);
}
