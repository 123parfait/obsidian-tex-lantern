// "再短一点", "翻译成英文", "这句读着有点绕": said of the answer right before, of how it is written. Nothing said long ago
// is needed for it, so nothing is looked up and no more goes to AI than without a long memory (0.5.5). Anything asked
// ("标题是什么"), and any word of the matter itself, and it is not one of these. Pure.
const ASKED = /[?？]|什么|多少|几|哪|怎么|为何|吗|呢|\b(?:what|which|when|where|why|how|who)\b/i;
/** Parts of a text, and what is done to one. */
const FORM = /语气|口吻|文风|风格|说法|版本|版|句子?|段落?|开头|结尾|标题|语病|错别?字|标点|过渡|列表|翻译|译|[中英日法德]文|英语|中文|精简|简洁|简短|啰嗦|客气|详细|具体|润色|改写|重写|重来|展开|继续|接着|往下|口语|书面|学术|正式|通俗|检查|短|长|读|绕|顺|通|删|掉|去|换|改|加|减|砍|半|给|看|挑|写|说|讲|来|拆|合|并|成|太|句/g;
const FILLER = /[\s\d，。、,.!！；;：:「」“”"'一二两三四五六七八九十第个下点些次遍份种的了是在我你他它这那不有没和与就都也还再把被吧啊么要能可以到从为对上里中让很更最得着过请帮别用]/g;
const ENGLISH = /\b(?:make|it|this|that|the|a|an|more|less|much|shorter|longer|simpler|formal|casual|clearer|translate|into|in|to|english|chinese|rewrite|rephrase|polish|again|go|on|continue|expand|shorten|please|sentence|paragraph|title|word|words|list|bullet|points?|another|version|tone|keep|going|try)\b/gi;

export const onlyForm = (question: string): boolean => !ASKED.test(question) && !question.replace(ENGLISH, "").replace(FORM, "").replace(FILLER, "").trim();
