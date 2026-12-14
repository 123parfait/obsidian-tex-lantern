// Editor helpers.
// Run with: npm test (tests/run.ts runs every *.test.ts)
import { eq } from "./harness";
import { detectSlots, leftoverItems, slotOrder } from "../src/editor/slots";

eq("slots in \\frac", slotOrder(detectSlots("\\frac{}{}"), 6), [8]);

// Enter in a template list: its own empty items below go away
{
  const t = "- [ ] 写报告\n- [ ] \n- [ ] \n- [ ] ";
  // the user pressed Enter after 写报告 (Obsidian added "- [ ] "); the template's boxes were the two old empty items
  const boxes = [t.indexOf("\n- [ ] \n") + 7, t.length];
  const cut = leftoverItems(t, boxes, 13);
  eq("leftover template items removed", cut.reduceRight((d, r) => d.slice(0, r.from) + d.slice(r.to), t), "- [ ] 写报告\n- [ ] ");
  eq("filled items are kept", leftoverItems("1. a\n2. b\n3. ", [9], 4), []);
}
