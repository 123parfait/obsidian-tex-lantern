// The multiplication signs a keyboard gives where you meant "3x5": phones offer ✖ (often as an emoji) in the word list
// of a pinyin keyboard (user's iPhone, 12-23). All of them read as ×.
const SIGNS = /[✕✖╳⨯⨉❌](?:\uFE0E|\uFE0F)?/gu;
export const oneTimes = (s: string) => s.replace(SIGNS, "×");
