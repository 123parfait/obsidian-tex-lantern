// An answer while it is written: only whole pieces are rendered (editor/talk-stream.ts).
import { eq } from "./harness";
import { wholePart } from "../src/editor/talk-stream";

const w = (t: string) => t.slice(0, wholePart(t));
eq("stream: the paragraph being written is not whole", w("第一段。\n\n第二段还在写"), "第一段。\n\n");
eq("stream: no blank line yet → nothing whole", w("还在写第一段\n第二行"), "");
eq("stream: a closed $$ block is whole", w("解释。\n\n$$\na=b\n$$\n接着"), "解释。\n\n$$\na=b\n$$\n");
eq("stream: an open $$ block is not, even with blank lines in it", w("解释。\n\n$$\na=b\n\nc=d\n"), "解释。\n\n");
eq("stream: $$ on one line", w("$$a=b$$\n后面"), "$$a=b$$\n");
eq("stream: $$ opened with content, closed later", w("$$a=\nb$$\n后"), "$$a=\nb$$\n");
eq("stream: an open code block is not, a closed one is", [w("```\nx\n\ny\n"), w("```\nx\n```\nz")], ["", "```\nx\n```\n"]);
eq("stream: the last line without a line break never counts", w("a\n\nb\n\n"), "a\n\nb\n\n");
