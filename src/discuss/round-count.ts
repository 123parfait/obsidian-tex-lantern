// How many rounds a discussion has. A round in which AI only said what it lacks (「还缺：…」), after which the very same
// question went again (with the note found for it, or without), is part of that question: it is not counted, and it
// takes no place among the rounds that go back to AI (real AI, 12-26: 8 questions said 9 轮, one round more was left out).
import type { KeptRound } from "./round-format";

type R = Pick<KeptRound, "request" | "asked">;

/** Round i only led to the same question being asked again. */
export const askedAgain = (rounds: readonly R[], i: number) => !!rounds[i].asked && rounds[i + 1]?.request === rounds[i].request;
/** The rounds that count, in order. */
export const countedRounds = <T extends R>(rounds: readonly T[]): T[] => rounds.filter((_r, i) => !askedAgain(rounds, i));
export const roundCount = (rounds: readonly R[]) => countedRounds(rounds).length;
/** The number the round at place `i` goes by wherever it is named (「第 3 轮」): one that is not counted has the number of its question. */
export const roundNo = (rounds: readonly R[], i: number) => rounds.slice(0, i).filter((_r, k) => !askedAgain(rounds, k)).length + 1;
