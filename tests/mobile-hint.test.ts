// Phones (2026-12-14, user's iPhone screenshot): the hint box sits at a zero-width spot at the cursor, so with
// wrapping on and no width of its own it shrank to one letter per line. It must keep the width its words need.
// Checked in headless Chrome at phone width: 330 px wide box instead of one letter; near the right edge it moves left.
import { readFileSync } from "fs";
import { eq } from "./harness";

const css = readFileSync("styles.css", "utf8");
const rule = css.match(/\.is-mobile \.tl-hint \{([^}]*)\}/)?.[1] ?? "";
eq("mobile hint: words wrap", /white-space:\s*normal/.test(rule), true);
eq("mobile hint: keeps the width its words need", /width:\s*max-content/.test(rule), true);
eq("mobile hint: never wider than the screen", /max-width:\s*min\(80vw/.test(rule), true);
eq("hint: can move left to stay inside the note", /\.tl-hint \{\s*margin-left:\s*var\(--tl-shift/.test(css), true);
