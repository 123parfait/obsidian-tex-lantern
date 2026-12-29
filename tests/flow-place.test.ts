// Boxes of a flowchart put somewhere by hand (0.5.5 灯笺 ⑧): the line in the code, and the lines between moved boxes.
import { eq } from "./harness";
import { mergeFlow, readFlow, removeNode, setLabel } from "../src/core/flow";
import { pathOf, readPlaces, routeOf, writePlaces } from "../src/core/flow-place";

const F = "flowchart TD\n  A[倒入热水] --> B[记温度]\n  B --> C[画出曲线]", P = writePlaces(F, { B: [190.4, -96], C: [0, 0], X: [5, 5] });
eq("one comment line, only what was moved and is there", P, F + "\n  %% lantern-places: B 190,-96");
eq("read back", readPlaces(P), { B: [190, -96] });
eq("moved again: still one line; all back: none", [writePlaces(P, { B: [1, 2], C: [3, 4] }).split("\n").slice(3), writePlaces(P, {})], [["  %% lantern-places: B 1,2; C 3,4"], F]);
eq("it is no box and no line of the chart", [[...readFlow(P)!.nodes.keys()], readFlow(P)!.edges.length], [["A", "B", "C"], 2]);
eq("new words: the place stays", readPlaces(setLabel(P, "B", "每 2 分钟记")), { B: [190, -96] });
eq("a box removed: its place too", writePlaces(removeNode(P, "B"), readPlaces(P)).includes("lantern-places"), false);
const ai = "flowchart TD\n  A[倒入热水] --> B[记温度]\n  B --> N[核对]\n  N --> C[画出曲线]";
eq("AI drops the line, or changes it: yours stays", [mergeFlow(P, ai, ["B", "C"])!.code, mergeFlow(P, ai + "\n%% lantern-places: B 1,1", ["B", "C"])!.code], [ai + "\n  %% lantern-places: B 190,-96", ai + "\n  %% lantern-places: B 190,-96"]);
const box = (x: number, y: number) => ({ x, y, w: 100, h: 48 });
eq("below: bottom to top", routeOf(box(0, 0), box(30, 100)), { s: [0, 24], t: [30, 76], sd: [0, 1], td: [0, 1] });
eq("beside: side to side, also to the left", [routeOf(box(0, 0), box(200, 10)).s, routeOf(box(0, 0), box(-200, 10)).s], [[50, 0], [-50, 0]]);
eq("room for the arrow head", pathOf(routeOf(box(0, 0), box(200, 0)), 0, 7), "M50,0C96.5,0 96.5,0 143,0");
