// A card's line stays whole when one of its numbers is not in the sentence it quotes: that number is marked, and only
// that (user 12-29: 34 right lines had been left out of the cards of six papers).
import { eq } from "./harness";
import { forAi, unmarked, withMarks } from "../src/papers/beside";

const pages = [{ n: 1, text: "Coffee was brewed at 92 °C with 15 g of beans." }, { n: 2, text: "The cups weighed 6/12 g. Water was poured for 30 s." }];
const say = (s: string) => withMarks(s, [{ page: 1, text: pages[0].text }], pages).say;
eq("all there: nothing is added", say("用 15 g 豆子，92 ℃ 冲"), "用 15 g 豆子，92 ℃ 冲");
eq("on another page: which one", say("用 15 g 豆子，注水 30 s"), "用 15 g 豆子，注水 30 s〔第 2 页〕");
eq("nowhere", say("用 17 g 豆子"), "用 17 g〔待查〕 豆子");
eq("taken off again, and what AI is given: a page is no doubt, 〔待查〕 is", [unmarked(say("用 17 g 豆子，注水 30 s")), forAi(say("用 17 g 豆子，注水 30 s"))], ["用 17 g 豆子，注水 30 s", "用 17 g〔待查〕 豆子，注水 30 s"]);
