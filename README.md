# TeX Lantern

[English](#english) · [中文](#中文)

---

## English

**Learn Markdown and LaTeX while you type.** As you write in Obsidian, a gray guess appears after the cursor. Press Tab to use it. A small box below says in plain words what it is and what you get. No syntax to memorize, no toolbar to click.

### What it looks like

**1. Say it in plain words.** Type `3x5 table` and press Tab: you get a table with 3 rows and 5 columns. `3 todos` gives three to-do boxes. You never type the `|` or `- [ ]` yourself.

![A table and a to-do list from plain words](docs/gifs/words-en.gif)

**2. Help while you type.** Inside `$…$`, type `\fra` and Tab finishes it to `\frac{}{}` with two boxes to fill; Tab moves to the next box. After a table's first line, Tab adds the `| --- |` line below it, which is what makes it a real table.

![Tab finishes a fraction and a table line](docs/gifs/complete-en.gif)

**3. Formulas without the symbols.** Write `so a squared + b squared = c squared` and Tab turns it into `$a^{2} + b^{2} = c^{2}$`. Type `;;3x3 matrix` and Tab writes the whole matrix.

![Plain math becomes a formula, and ;; asks for a matrix](docs/gifs/formula-en.gif)

**4. Mistakes are explained.** `##Results` has no space after `##`, so it is not a heading yet: the box says why, and Tab fixes it. `x^10` only raises the 1, so Tab makes it `x^{10}`. Once you know a fix, its explanation slowly stops showing.

![A heading and a formula fixed with Tab](docs/gifs/fix-en.gif)

**5. Tidy up old notes.** Select a few lines and pause. The gray text offers to turn them into a table (the first line becomes the header) or a list. Tab applies it.

![Selected lines become a table and a list](docs/gifs/tidy-en.gif)

**Practice levels.** New to Markdown? The practice note teaches one thing per level. The level card sits in the note, with the answer as gray text below it.

![A practice level card inside the note](docs/gifs/practice-en.png)

### Install

**From Community plugins (once it is listed):** Settings → Community plugins → Browse → search “TeX Lantern” → Install → Enable.

**By hand:**
1. Download `main.js`, `manifest.json` and `styles.css` from the latest [release](https://github.com/123parfait/obsidian-tex-lantern/releases).
2. Put them in a folder named `tex-lantern` inside your vault’s `.obsidian/plugins/` folder.
3. Obsidian → Settings → Community plugins → turn off Restricted mode → reload the list → enable “TeX Lantern”.

Works on desktop (Windows, macOS, Linux) and on phones and tablets. Needs Obsidian 1.8.7 or newer.

### How to use it
- Just type. When gray text shows up, **Tab** uses it, **Esc** hides it, and the “other guess” key shows another one (see [Keys](#keys)).
- Start a line with `#`, `-`, `1.`, `>`, or a word like “table” or “todo”, and press Tab for the whole structure.
- Inside `$…$`, type `\fr` or `x^` and press Tab. Tab also jumps out of brackets and boxes.
- Write plain math such as `3 squared + 4 squared` or `sqrt3` without `$`, and Tab turns it into a formula. Chinese math words work the same way with or without `$` (`二分之一` → ½, `根号下x加一`, `x的三次方`); scores like `70/100` after “score” stay as they are.
- The first time, TeX Lantern asks whether you know Markdown. Choose “show me” for the practice note with levels: Basics first (headings, lists, formulas…), then Advanced. Choose “let me write” for fewer hints. Both are followed by AI setup (can be skipped). You can reopen the levels from the command palette (search “levels”).
- Optional AI on desktop: press the AI key (see [Keys](#keys)) to have AI turn plain words into a formula: either the Claude Code or Codex command line tool already signed in on your computer (your subscription, no API key), or your own API key from an OpenAI-compatible service such as DeepSeek, Qwen, Kimi or Zhipu. Change the key under Settings → TeX Lantern → Keys. Four AI modes (local only / save quota / balanced / smart first; save quota by default). Write `;;` and what you want: when nothing local fits, AI starts writing after a short pause; in balanced mode, plain words describing math (like "derivative of x squared") that nothing local answers are sent after a longer pause. No AI when the local answer is sure, AI answers you accepted are reused locally later, and the settings show requests, real token counts, acceptance rate and how much was solved locally.
- Type `;;` and what you want (`;;3x3 matrix`, `;;derivative of the formula above`, `;;project plan table`), then Tab. A list or table request with a topic keeps the topic as a heading over it (`make a shopping list` → `## Shopping list` and the list). While you type fast, only suggestions TeX Lantern is sure about show at once; the others wait for a short pause, so nothing flashes in the middle of a sentence. What TeX Lantern knows locally comes right away, including math said in plain words (`;;x squared over 2`, `;;integral of x from 0 to 1`, `;;sum of a_i from i=1 to n`) and the same words typed inside a formula; the rest goes to AI if you allowed it. Requests about the text above are worked out fresh each time; others you took are reused for free. Teach it with `;;from now on …`. It writes structure only: no translating or summaries.
- Select some lines or words and pause: gray text offers to turn them into a list, table, to-dos, bold, a formula… Tab applies it. With the AI key on a selection, AI fixes only its formatting (same words, same meaning).
- Every part can be turned off in the settings. The plugin follows Obsidian’s language (English or Chinese).

### Keys
The hints in the app always show the keys for your computer, and any key you changed.

| What it does | Windows / Linux | macOS |
| --- | --- | --- |
| Use the gray text | Tab | Tab |
| Hide it | Esc | Esc |
| Take just one word | Ctrl+→ | ⌥→ (Option+→) |
| Show another guess / go back | Alt+] / Alt+[ | ⌃] / ⌃[ (Control) |
| Ask AI (desktop only) | Alt+/ | ⌃/ (Control+/) |

Every key can be changed under Settings → TeX Lantern → Keys. On a phone or tablet, tap “✓ Use it” instead of Tab.

### Privacy
- **Everything stays on your device.** No telemetry, no account, no server of our own. The plugin itself goes online only in one case: when you pick “OpenAI-compatible API” as your AI (see below), and then only to the address you filled in.
- **Reading your notes:** if “Learn from my notes” is on (it is by default), the plugin reads the notes you open or edit (never the whole vault on its own) to remember formulas, words and notation you wrote, so it can complete them later. What it learned is kept in small files in the plugin's own folder (`learned/`), so an unchanged note is not read again. “Learn from the whole vault once” in the settings reads every note, only when you click it. Turn learning off and nothing is read, and those files are deleted.
- **Your own words:** formulas you write after the same words twice, and shortcuts you teach with `;;sxgl 就是三相功率`, are kept in the plugin's data file on this device. A shortcut is never sent to AI. You can see and remove all of it in My habits, or stop it with “Learn from my choices”.
- **Clipboard:** the plugin only writes to the clipboard when you press a Copy button (exporting your habits, or copying an install command in the AI setup). It never reads the clipboard; to import habits you paste the text yourself.
- **AI is off until you say yes.** When you allow it, the plugin starts the Claude Code or Codex command line tool on your computer (or, with an API key, sends one request to the service you chose) and gives it only what that request needs:
  - writing on by itself or with the AI key: the text before the cursor (at most 1500 characters) and the rest of the current line;
  - guessing a formula after `$`: the words before it (at most 300 characters); messy plain-text math: only that math;
  - a selection with the AI key: only the selection (at most 2000 characters);
  - after `;;`: your request, plus the text above it when the request is about that text (at most 1500 characters), and the rules you taught it.
  - With “Learn from my notes” and “Suggest in my notation” (in My habits) on, a short note on your notation goes along (for example “uses `\dfrac`”), never the notes themselves.

  That tool then talks to its own service under your own account and its own privacy terms. Set the AI mode to local only, or turn AI off, and nothing is sent.
  No AI program runs when Obsidian starts or while you just write. When you type `;;`, Claude Code or Codex is started in the background so the answer does not wait for it (starting it sends nothing; the request goes out only on Tab or a pause), and it closes by itself after 15 idle minutes. TeX Lantern starts each request with its own one-line instructions and without the program's tools (commands, web search, your MCP servers): nothing that could read or change files, and fewer tokens.
- **Network use (only with “OpenAI-compatible API”):** if you choose this AI instead of Claude Code / Codex, each AI request is one HTTPS request from your computer straight to the address you filled in (for example `https://api.deepseek.com`), carrying the same text listed above. Nothing else is sent, no other address is contacted, and nothing goes through anyone else. That service bills your balance and handles the text under its own privacy policy.
- **Your API key** is kept in Obsidian's secret storage (Obsidian 1.11.4 and newer), not in the plugin's settings file; on older Obsidian it is kept in the plugin's `data.json` in your vault. It is only sent to the address you filled in, in the request's Authorization header.

### Contributing
See [CONTRIBUTING.md](CONTRIBUTING.md) and [ARCHITECTURE.md](ARCHITECTURE.md).

---

## 中文

**边打字边学会 Markdown 和公式。** 在 Obsidian 里打字时，光标后面会出现灰色的预测，按 Tab 就用它，下面的小框用大白话告诉你这是什么、会变成什么样。不用背语法，也不用点工具栏。

### 看看效果

**1. 说大白话就出格式**：写 `3x5表格` 按 Tab，就出来 3 行 5 列的表格；写 `3个待办` 就出来 3 个可以打勾的方框。`|` 和 `- [ ]` 都不用自己打。

![说大白话就出表格和待办](docs/gifs/words-zh.gif)

**2. 边打边补全**：在 `$…$` 里打 `\fra`，按 Tab 补成带两个空格子的分数，Tab 跳到下一格。写好表格的第一行，Tab 帮你补上下面的 `| --- |` 分隔线，有了它才是真正的表格。

![Tab 补全分数和表格分隔线](docs/gifs/complete-zh.gif)

**3. 公式不用背符号**：写“所以a平方+b平方=c平方”，按 Tab 变成 `$a^{2}+b^{2}=c^{2}$`。打 `;;三阶矩阵` 按 Tab，整个矩阵帮你写好。

![白话算式变成公式，;; 要一个矩阵](docs/gifs/formula-zh.gif)

**4. 打错了会教你**：`##结论` 的 `##` 后面少了空格，还不是标题，小框会告诉你为什么，按 Tab 改好。`x^10` 只会把 1 抬上去，按 Tab 变成 `x^{10}`。同一个错学会了，说明会慢慢不再出现。

![用 Tab 改好标题和公式](docs/gifs/fix-zh.gif)

**5. 旧笔记一键整理**：选中几行，停一下，灰字会建议变成表格（第一行当表头）或清单，按 Tab 就好。

![选中的几行变成表格和清单](docs/gifs/tidy-zh.gif)

**闯关练习**：刚接触 Markdown？练习笔记里一关教一件事。关卡卡片就在笔记里，答案用灰字写在下面。

![练习笔记里的关卡卡片](docs/gifs/practice-zh.png)

### 安装
1. 下载最新的安装包，解压后得到 `tex-lantern` 文件夹（里面是 `main.js`、`manifest.json`、`styles.css`）。
2. 放进你的库里的 `.obsidian/plugins/` 文件夹。
3. Obsidian → 设置 → 第三方插件 → 关闭“安全模式” → 刷新 → 打开 “TeX Lantern”。

第一次打开会先问你会不会 Markdown：选「不会，带我练练」就开始闯关，先是基础关（标题、清单、公式……），再是进阶关（不打符号、像平时一样写算式、猜整条公式……）；选「会，直接用」就少一些提示。之后是准备 AI（可以跳过）。关卡卡片就在练习笔记里，打对了自动进入下一关。想再练：命令面板搜「闯关」。详细说明见 [安装说明](安装说明.md)。

电脑（Windows / Mac / Linux）和手机、平板都能用。手机上没有 AI，灰字旁边有个「✓ 用它」按钮，点一下就收下。需要 Obsidian 1.8.7 或更新。

### 它能做什么
- **一键变结构**：一行开头写“表格”“待办”“引用”，或者打 `#`、`-`、`1.`、`>`，按 Tab 就给出完整的模板，Tab 在空格子之间跳。
- **公式也有提示**：`$` 里打 `\fr`、`x^`，或者直接写“阿尔法”“x 平方”，都会变成正确的写法，下面实时显示公式长什么样。
- **像平时一样写算式**：不打 `$`，直接写 `3平方+4平方`、`根号2`、`二分之一`、`根号下x加一`、`x的三次方`、`百分之三十`，整段一起变成公式；在 `$` 里面写一样能认。写到一半（`x的平方加`）会提示你接着写。“得分 70/100”这种分数不会被当成公式。
- **打错也能懂**：`sqrr3`、`pingfnag`、“3平放”这类小错会被认出来，并告诉你正确写法；太长太乱的算式交给 AI，不会只改一半。
- **猜整条公式**：写“由勾股定理可得”再打 `$`，直接给出 `a^2+b^2=c^2`。来源是常见公式、你笔记里写过的、以前收下过的 AI 答案，以及 AI（看你选的模式）。
- **公式里更顺手**：Tab 跳出括号，退格一次删掉一对空括号，`^10` 自动变 `^{10}`，`a/b` 变分数，括号分颜色、光标所在的那对会亮起来。每一项都能在设置里关。
- **打错会帮你改**：写完一个公式，发现全角符号、少了括号这类问题会提示修正。
- **越用越懂你**：像输入法一样，常用的排前面；不同文件夹记不同的习惯；你改过的写法（比如习惯 `\dfrac`、`\le`）下次直接按你的来；你笔记里写过的公式和常用的话也会拿来补全。会了的说明会慢慢隐藏。设置里的「我的习惯」能看到它都记住了什么，可以删、导出、导入。
- **可选的 AI**（电脑上）：按 AI 键（见下面的[按键](#按键)），让 AI 把白话变成公式：可以用你电脑上已登录的 Claude Code 或 Codex（走你的订阅，不需要 API key），也可以填你自己在 DeepSeek、通义千问、Kimi、智谱等兼容 OpenAI 接口的服务的 API key。这个键可以在设置 → 按键里改。四档模式（纯本地 / 省额度 / 均衡 / 智能优先，默认省额度）。写 `;;` 加上想要的东西，本地答不了时停一下 AI 就自己开始写；均衡档在你用白话描述数学（比如“x 的平方求导”）、本地又给不出时，停久一点也会自动问。本地有把握就不问 AI，收下过的 AI 答案以后直接在本地给；设置里能看到请求次数、真实 Token、接受率和本地解决率。
- **把编辑器当输入框**：打 `;;` 再写想要的（`;;三阶矩阵`、`;;对上式求导`、`;;项目计划表`），按 Tab。要表格、清单时写了主题，主题会留下来当标题（“电机控制表格” → `## 电机控制` 加表格）。打字快的时候只马上显示有把握的提示，其他的等你停一下再出来，打句子时不会乱闪。本地会的马上给，包括用白话说的数学（`;;x的平方除以2`、`;;x从0到1的积分`、`;;i从1到n求和`、`;;y对x求导`），在公式里直接写这些白话也行；不会的才问 AI（要你同意过）。跟上文有关的每次重新算，其他收下过的下次直接给、不花额度。打 `;;以后……` 能教它规则。只写格式，不翻译、不总结。
- **选中文字也能变**：选中几行或几个字，停一下，灰字会建议变成列表、表格、待办、粗体、公式……按 Tab 就好。选中后按 AI 键，AI 只整理格式，不改字、不改意思。
- **该安静时安静**：代码块里、`行内代码`里、写金额（`$5`）时不打扰你。
- 中文和英文都支持，跟着 Obsidian 的界面语言自动切换。

### 按键
插件里的提示永远显示你这台电脑的按键，你改过的键也会照着显示。

| 做什么 | Windows / Linux | macOS |
| --- | --- | --- |
| 用灰字 | Tab | Tab |
| 不要它 | Esc | Esc |
| 只要一个词 | Ctrl+→ | ⌥→（Option+→） |
| 换一个 / 换回上一个 | Alt+] / Alt+[ | ⌃] / ⌃[（Control） |
| 让 AI 写（只在电脑上） | Alt+/ | ⌃/（Control+/） |

每个键都能在设置 → TeX Lantern → 按键里改。手机和平板上点「✓ 用它」代替 Tab。

### 隐私
- **所有东西都留在你的电脑上。** 不收集任何使用数据，不用注册账号，也没有我们自己的服务器。插件自己只在一种情况下联网：你把 AI 选成「兼容 OpenAI 的接口」（见下面），而且只连你填的那个地址。
- **读你的笔记**：打开「从我的笔记里学」（默认打开）时，插件只读你打开过和改过的笔记（不会自己去读整个仓库），记住你写过的公式、常用词和写法，之后用来补全。学到的东西存在插件自己文件夹里的几个小文件（`learned/`）里，没变过的笔记不会再读第二遍。设置里的「从整个仓库学一次」只在你点的时候才读全部笔记。关掉学习就一篇也不读，那些文件也会删掉。
- **你自己的说法**：同一个说法后面写过两次的公式、用 `;;sxgl 就是三相功率` 教的缩写，都存在这台设备上插件的数据文件里。缩写不会发给 AI。在「我的习惯」里都能看到和删掉，也可以用「从我的选择里学」关掉。
- **剪贴板**：只有你按「复制」按钮时才会写入剪贴板（导出习惯，或在 AI 准备页复制安装命令）。插件从不读取剪贴板，导入习惯要你自己粘贴。
- **AI 默认不用，你同意了才用。** 同意后，插件会在你电脑上启动 Claude Code 或 Codex 命令行（用 API key 时，是给你选的服务发一次请求），每次只交出这次需要的内容：
  - 自己帮你写，或你按 AI 键：光标前面的文字（最多 1500 个字）和这一行光标后面的部分；
  - 打 `$` 后猜公式：前面的话（最多 300 个字）；乱写的算式：只有那段算式；
  - 选中文字再按 AI 键：只有选中的那一段（最多 2000 个字）；
  - 用 `;;`：你写的请求，请求说到上文时（比如“对上式求导”）再带上前面最多 1500 个字，还有你教过它的规则。
  - 打开「从我的笔记里学」和「按我的写法给提示」（在“我的习惯”里）时，会附上一句你的写法习惯（比如“用 `\dfrac`”），不会附上笔记本身。

  之后由这个工具用你自己的账号连到它自己的服务，遵守它自己的隐私条款。把 AI 设成纯本地，或者关掉 AI，就什么都不会发出去。
  打开 Obsidian 和平时写字都不会启动 AI 程序。你打出 `;;` 时，Claude Code 或 Codex 才在后台启动，这样回答不用等它（启动本身不发送任何内容，按 Tab 或停一下才真正发请求），空闲 15 分钟自己关掉。每次请求，TeX Lantern 都只带自己的一句说明，不带这些程序的工具（运行命令、联网搜索、你配的 MCP），既不会读写你的文件，也更省 token。
- **联网（只在选了「兼容 OpenAI 的接口」时）**：不用 Claude Code / Codex、改用这个时，每次问 AI 就是从你电脑直接发到你填的地址（比如 `https://api.deepseek.com`）的一次 HTTPS 请求，内容和上面列的一样。不发别的，不连别的地址，中间也不经过任何人。那家服务按用量扣你的余额，按它自己的隐私政策处理这些文字。
- **你的 API key** 存在 Obsidian 的密钥存储里（Obsidian 1.11.4 及以上），不写进插件的设置文件；更老的 Obsidian 存在库里插件的 `data.json` 里。它只会放在请求的 Authorization 头里，发给你填的那个地址。

### 参与开发
源码怎么分层见 [ARCHITECTURE.md](ARCHITECTURE.md)，约定和编译方法在 [CONTRIBUTING.md](CONTRIBUTING.md)。

## License
[MIT](LICENSE) © 2026 123parfait.
