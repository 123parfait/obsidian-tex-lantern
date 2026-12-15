// Where the cursor is: quiet zones (code blocks, `code`, money) and the pipeline.
// Run with: npm test (tests/run.ts runs every *.test.ts)
import { eq, first, none } from "../../tests/harness";
import { clearPacks, enHint, mathContext, registerPack, suggest } from ".";

eq("money is not a formula", suggest("价格 $5 和 $", "价格 $5 和 $", "").length, 0);
eq("plain prose has no hint", suggest("普通文字", "普通文字", "").length, 0);
// Places that must stay quiet (Tab keeps its normal job there)
eq("quiet: 1. inside a code block", none("```js\n1."), []);
eq("quiet: | inside a code block", none("```\nconst a = b |"), []);
eq("quiet: $ inside a code block", none("~~~\nprice = $"), []);
eq("quiet: indented code block in a list", none("- item\n  ```\n  1."), []);
eq("quiet: closing ``` line", none("```js\nx\n```"), []);
eq("after the block: rules are back", first("```js\nx\n```\n1."), " §\n2. \n3. ");
eq("``` line still offers languages", none("```py").includes("fence-lang"), true);
eq("quiet: \\fr inside `code`", none("看 `\\fr"), ["close-code"]);
eq("quiet: money $5", none("价格是 $5"), []);
eq("quiet: money $3.50 with text", none("costs $3.50 each"), []);
eq("quiet: money then formula later", mathContext("价格 $5，然后 $x^").zone, "math");
eq("$5x is still a formula", mathContext("$5x").zone, "math");
eq("$2 + 3 is still a formula", mathContext("$2 + ").zone, "math");
eq("escaped \\$ is not math", mathContext("cost \\$5 and x").zone, "text");

// One broken feature (an add-on, or a bug) never stops the others: its active(), rules and en() are each guarded
{
  const quiet = console.error;
  console.error = () => {};
  registerPack({ id: "broken-active", active: () => { throw new Error("x"); }, rules: () => ({ id: "never", from: 0, pos: 0, insert: "!", replace: false, hint: "", math: false }) });
  registerPack({ id: "broken-rules", rules: () => { throw new Error("x"); }, en: () => { throw new Error("x"); } });
  eq("broken add-on: built-in rules still answer", first("# 标题\n**粗体"), "**");
  eq("broken add-on: English hints still work", enHint({ id: "nothing-knows-me", from: 0, pos: 0, insert: "", replace: false, hint: "", math: false }), null);
  clearPacks();
  console.error = quiet;
  eq("unload: add-ons are forgotten", none("**粗体").includes("never"), false);
}


// Code fences the CommonMark way (user review, 0.5.0): a ```` block may show ``` inside it
eq("fence: ``` inside a ```` block does not close it", mathContext("````md\n```js\n$a").zone, "fence");
eq("fence: ```js inside a ``` block does not close it (something after the signs)", mathContext("```md\n```js\n$a").zone, "fence");
eq("fence: the ```` line closes it", mathContext("````md\n```js\n```\n````\n$a").zone, "math");
eq("fence: ~~~ does not close a ``` block", mathContext("```\n~~~\n$a").zone, "fence");
eq("fence: a longer run closes a shorter one", mathContext("```\nx\n`````\n$a").zone, "math");
