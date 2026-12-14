// Tiny test helpers shared by every *.test.ts. Importing this registers the built-in features first.
import { suggest } from "../src/core";
import { registerBuiltIns } from "../src/features";

registerBuiltIns();

export const result = { failed: 0, passed: 0 };
export const eq = (name: string, got: unknown, want: unknown) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g !== w) { result.failed++; console.log(`✗ ${name}\n   got  ${g}\n   want ${w}`); } else { result.passed++; console.log(`✓ ${name}`); }
};
/** Insert text of the best suggestion after typing c (the last line of c is the current line). */
export const first = (c: string) => suggest(c, c.split("\n").pop()!, "")[0]?.insert;
/** Ids of all suggestions after typing c. */
export const none = (c: string, after = "") => suggest(c, c.split("\n").pop()!, after).map(s => s.id);
