// "Say what you want" words.
// Run with: npm test (tests/run.ts runs every *.test.ts)
import { eq } from "../../../tests/harness";
import { intentOf, intentRules } from "./rules";

eq("intent 表格", intentRules("表格", "", 2, {}).map(s => s.label), ["table"]);
eq("intent prefix 待", intentRules("待", "", 1, {}).map(s => s.label), ["todo"]);
eq("intent user word", intentRules("foo", "", 3, { foo: "table" })[0].label, "table");
eq("long line no intent", intentRules("我今天去吃饭了然后回家", "", 11, {}).length, 0);
eq("intentOf table", intentOf("| a | b |"), "table");
