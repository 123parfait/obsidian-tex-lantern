// Draft editing in an AI answer: an edited sentence goes into the note as edited, the answer never changes,
// and dropping the edit brings the original back (design baseline 1.0 "摘选和编辑是两种状态").
import { eq } from "./harness";
import { draftOf, editsOf, setEdit, withEdits } from "../src/editor/talk-draft";
import { joinPicked, pickItems } from "../src/tasks/pick";

const A = "第一句很长。第二句也在。\n\n另一段的话。";
const items = pickItems(A);
eq("no edits: the same items", withEdits(items, editsOf(901, A)) === items, true);
setEdit(901, A, 1, "第二句改过了。");
const ed = withEdits(items, editsOf(901, A));
eq("edited sentence goes in as edited, its neighbours untouched", joinPicked(ed, [0, 1]), joinPicked(items, [0]) + "第二句改过了。");
eq("spaces and line breaks around an edited item stay", ed[1].src.replace("第二句改过了。", ""), items[1].src.replace(items[1].src.trim(), ""));
eq("the original items never change", items[1].src.trim(), "第二句也在。");
eq("edits are per answer", editsOf(901, A + "x").size, 0);
eq("edits are per discussion", editsOf(902, A).size, 0);
setEdit(901, A, 1, null);
eq("dropping the edit brings the original back", joinPicked(withEdits(items, editsOf(901, A)), [1]), "第二句也在。");
for (let t = 0; t < 45; t++) setEdit(1000 + t, "a", 0, "x");
eq("only the last 40 discussions keep edits", [editsOf(1000, "a").size, editsOf(1044, "a").get(0)], [0, "x"]);

// "Ignore" on the answer bar (design baseline 1.0 选中就地改): an item edited down to nothing is left out of what goes
// into the note, the answer itself stays; a whole round goes in as you edited it.
{
  const ans = "One here. Two there. Three at last.";
  eq("ignore: no edits = no draft (the answer goes in as it came)", draftOf(9101, ans), "");
  setEdit(9101, ans, 1, "");
  eq("ignore: the whole round without the ignored sentence", draftOf(9101, ans), "One here. Three at last.");
  eq("ignore: picked items skip it too", joinPicked(withEdits(pickItems(ans), editsOf(9101, ans)), [0, 1, 2]), "One here. Three at last.");
  setEdit(9101, ans, 0, "First here.");
  eq("ignore + an edited sentence: both as you left them", draftOf(9101, ans), "First here. Three at last.");
  setEdit(9101, ans, 1, null); setEdit(9101, ans, 0, null);
  eq("ignore: brought back = the answer as it came", draftOf(9101, ans), "");
}
