// A value given in the very first question of a discussion and put right later (user 12-27, cases 12 and 16): the old
// one, and what was worked out from it, are no basis any more, whatever AI says they rest on.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";

type Round = [asked: string, answered: string];
/** The last of these answers: what is marked as an old value in it, and whether AI was asked again (never, since 12-28). */
async function last(rounds: readonly Round[]) {
  const { tasks, sent, editor } = setup(), doc = "泡茶记录\n\n", e = editor(doc, undefined, "note.md"), wait = async () => { for (let i = 0; i < 6; i++) await tick(); };
  let talk = -1, again = false;
  for (const [asked, answered] of rounds) {
    if (talk < 0) talk = (tasks.sendAt(e.view, doc.length, asked, true) as { talk: number }).talk;
    else tasks.followUp(e.view, talk, asked);
    await wait();
    const n = sent.length;
    sent[n - 1].ok(answered); await wait();
    if ((again = sent.length > n)) { sent[n].ok("好的"); await wait(); }
  }
  const r = tasks.talks.get(talk)!.rounds.slice(-1)[0];
  return { old: r.marks?.filter(m => m.was).map(m => `${r.answer.slice(m.from, m.to)}→${m.was!.now}`), again };
}

await (async () => {
  const CUPS: Round[] = [["A 杯水温 73 ℃，B 杯水温 71 ℃，记住", "好的。"], ["更正：B 杯水温改为 75 ℃", "好的，B 杯改为 75 ℃。"]];
  eq("first question, put right later: the old value is told", await last([...CUPS, ["现在各多少", "A 杯仍为 73 ℃，B 杯现在为 71 ℃。"]]), { old: ["71 ℃→75 ℃"], again: false });
  eq("…the new one, and the old one called old, are fine", [await last([...CUPS, ["现在各多少", "A 杯仍为 73 ℃，B 杯现在为 75 ℃。"]]), await last([...CUPS, ["B 杯最初多少", "B 杯原来为 71 ℃，已更正为 75 ℃。"]])], [{ old: [], again: false }, { old: [], again: false }]);
  const TEA: Round[] = [["茶叶是 120 g，两倍是多少", "两倍是 240 g。<calc>120*2 = 240 g</calc>"], ["更正：茶叶改为 160 g", "好的，茶叶改为 160 g。"]], q = "按最新的，两倍是多少";
  eq("worked out from the old one, with or without its sum", [await last([...TEA, [q, "两倍是 240 g。<calc>120*2 = 240 g</calc>"]]), await last([...TEA, [q, "两倍是 240 g。"]])], [{ old: ["240 g→160 g"], again: false }, { old: ["240 g→160 g"], again: false }]);
  eq("…worked out from the new one: nothing is said", await last([...TEA, [q, "两倍是 320 g。<calc>160*2 = 320 g</calc>"]]), { old: [], again: false });
})();
