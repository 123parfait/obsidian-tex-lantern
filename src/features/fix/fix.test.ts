// Fixing a formula after its closing $.
// Run with: npm test (tests/run.ts runs every *.test.ts)
import { eq, first } from "../../../tests/harness";
import { fixTex } from "./fix";

eq("formula fix on closing $", first("能量 $x^10$"), "$x^{10}$§");
eq("fixTex fullwidth", fixTex("f（x）＝1")?.fixed, "f(x)=1");
