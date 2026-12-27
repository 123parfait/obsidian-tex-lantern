// Which notes a question names (context/named-notes.ts, user 12-26): those go along without a click; when it is not
// sure the note is only offered.
import { eq } from "./harness";
import { namedNotes } from "../src/context/named-notes";

const vault = ["咖啡记录 A.md", "咖啡记录 B.md", "咖啡记录.md", "计划.md", "实验 3.md", "日记/2026-05-01.md", "旧/手冲心得体会.md", "新/手冲心得体会.md", "Brew Log Summer.md", "Notes.md"];
const of = (q: string) => namedNotes(q, vault).paths;

eq("the whole name in the question", of("咖啡记录 B 用了多少粉？"), ["咖啡记录 B.md"]);
eq("spaces and capitals do not matter", [of("咖啡记录b用了多少粉"), of("what does brew  log summer say")], [["咖啡记录 B.md"], ["Brew Log Summer.md"]]);
eq("two of them, in the order they are named", of("咖啡记录 B 和咖啡记录 A 比呢"), ["咖啡记录 B.md", "咖啡记录 A.md"]);
eq("part of a longer word is not the name", [of("咖啡记录 Bean"), of("rebrew log summertime")], [[], []]);
eq("a short name could be ordinary words: not named", [of("帮我写个计划"), of("给我实验 3 个点子"), of("take notes"), of("咖啡记录怎么写")], [[], [], [], []]);
eq("…marked as a name it is", [of("看《计划》里写的"), of("[[计划]] 里写了什么"), of("“Notes” says?"), of("「咖啡记录」里的")], [["计划.md"], ["计划.md"], ["Notes.md"], ["咖啡记录.md"]]);
eq("a date is a name", of("2026-05-01 那天怎么冲的"), ["日记/2026-05-01.md"]);
eq("two notes of one name: not guessed, a link with its folder says which", [of("手冲心得体会里怎么说"), of("[[旧/手冲心得体会]] 里怎么说")], [[], ["旧/手冲心得体会.md"]]);
eq("what is left to look for: the question without the names", namedNotes("咖啡记录 B 的水温呢", vault).rest.trim(), "的水温呢");
eq("a name with signs of its own is taken as it is", namedNotes("C++ (draft) notes 里写了啥", ["C++ (draft) notes.md"]).paths, ["C++ (draft) notes.md"]);
eq("nothing asked, nothing named", namedNotes("", vault), { paths: [], rest: "" });
