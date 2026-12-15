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

// A long preview (a whole dq derivation, user 2026-12-14): the box ended below the screen and its drag corner
// could not be reached. Now it ends above what you can see (--tl-max-h from widget.ts) and scrolls inside, without
// scrolling the note behind it. Checked in headless Chrome: 903 px bottom → 564 px in a 600 px note, scrolls inside.
const pv = css.match(/\.tl-hint\.tl-has-preview \{([^}]*)\}/)?.[1] ?? "";
eq("long preview: scrolls inside", /overflow-y:\s*auto/.test(pv), true);
eq("long preview: scrolling it leaves the note still", /overscroll-behavior:\s*contain/.test(pv), true);
eq("long preview: never below what you can see", /max-height:\s*min\(70vh, var\(--tl-max-h/.test(pv), true);
eq("long preview: a dragged size is capped the same way", /\.tl-hint\.tl-sizable \{[^}]*max-height:\s*min\(70vh, var\(--tl-max-h/.test(css), true);
