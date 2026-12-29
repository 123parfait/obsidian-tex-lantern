// 0.5.5 灯笺 ⑨: a progress chart read as bars with days, and written back with only the wanted bars changed.
import { eq } from "./harness";
import { dayOf, dayText, isGantt, later, moveWithLater, readGantt, removeTask, setDays, setTaskName } from "../src/core/gantt";

const code = "gantt\n  title 计划\n  dateFormat YYYY-MM-DD\n  section 前期\n  做实验 :done, a, 2027-03-01, 2027-04-01\n  写论文 :b, after a, 30d\n  修改 :2w\n  交稿 :milestone, after b, 0d";
const D = (s: string) => dayOf(s)!, days = (c: string) => readGantt(c)?.tasks.map(t => [t.name, dayText(t.start), dayText(t.end)]);
const g = readGantt(code)!;
eq("read: days, after, next, lengths", days(code), [["做实验", "2027-03-01", "2027-04-01"], ["写论文", "2027-04-01", "2027-05-01"], ["修改", "2027-05-01", "2027-05-15"], ["交稿", "2027-05-01", "2027-05-01"]]);
eq("a day that does not exist", [dayOf("2027-02-30"), dayOf("2028-02-29") !== null], [null, true]);
eq("months and years by the calendar", days("gantt\n A :2027-01-31, 1M\n B :1y")?.map(t => t[2]), ["2027-03-03", "2028-03-03"]);
eq("not told for sure: left alone", ["gantt\n dateFormat DD-MM\n A :a, 01-02, 3d", "gantt\n excludes weekends\n A :2027-01-01, 3d", "gantt\n A :2027-01-01, 5h", "gantt\n A :3d", "gantt\n A :after x, 3d", "gantt\n A", "flowchart LR\n A-->B"].map(c => readGantt(c)), [null, null, null, null, null, null, null]);
eq("a chart with a settings line first", [isGantt("%%{init: {}}%%\ngantt\n A :2027-01-01, 3d"), readGantt("%%{init: {}}%%\ngantt\n A :2027-01-01, 3d")?.tasks[0].line], [true, 2]);

const long = setDays(g, new Map([[1, [D("2027-04-01"), D("2027-05-15")]]]));
eq("one bar longer: only that one, those after it stay on their days", days(long), [["做实验", "2027-03-01", "2027-04-01"], ["写论文", "2027-04-01", "2027-05-15"], ["修改", "2027-05-01", "2027-05-15"], ["交稿", "2027-05-01", "2027-05-01"]]);
eq("…and only the lines that need it change", long.split("\n").filter(l => !code.includes(l)), ["  写论文 :b, 2027-04-01, 44d", "  修改 :2027-05-01, 2w", "  交稿 :milestone, 2027-05-01, 0d"]);
eq("the later ones of a bar", [later(g, 0), later(g, 1), later(g, 2)], [[1, 2, 3], [2, 3], []]);
const all = moveWithLater(g, 1, D("2027-04-01"), D("2027-05-15"));
eq("with the later ones: 14 days on", days(all)?.map(t => t[1]), ["2027-03-01", "2027-04-01", "2027-05-15", "2027-05-15"]);
eq("…what was after a bar still says so", all.split("\n").filter(l => !code.includes(l)), ["  写论文 :b, 2027-04-01, 44d"]);
eq("moved as a whole: a day end stays a day", setDays(g, new Map([[0, [D("2027-03-08"), D("2027-04-08")]]])).split("\n")[4], "  做实验 :done, a, 2027-03-08, 2027-04-08");
eq("nothing moved: the same code", setDays(g, new Map([[1, [g.tasks[1].start, g.tasks[1].end]]])), code);
eq("a name, without the signs that end it", [setTaskName(g, 2, "再改: 两周#").split("\n")[6], setTaskName(g, 2, " : ") === code, setTaskName(g, 2, "section x") === code], ["  再改 两周 :2w", true, true]);
eq("one removed: the others keep their days", days(removeTask(g, 1)!), [["做实验", "2027-03-01", "2027-04-01"], ["修改", "2027-05-01", "2027-05-15"], ["交稿", "2027-05-01", "2027-05-01"]]);
eq("the only bar is not removed", removeTask(readGantt("gantt\n A :2027-01-01, 3d")!, 0), null);
