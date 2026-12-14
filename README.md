# TeX Lantern

[English](#english) · [中文](#中文)

---

## English

**Learn Markdown and LaTeX while you type.** As you write in Obsidian, a gray guess appears after the cursor. Press Tab to use it. A small box below says in plain words what it is and what you get. No syntax to memorize, no toolbar to click.

### What it looks like

**Gray text + Tab.** Type `#`, or the word “table”, and press Tab. Tab then jumps between the empty cells.

![Gray text and Tab: a heading and a table](docs/gifs/ghost-en.gif)

**Write math the way you say it.** `3 squared + 4 squared` becomes a real formula. After “By the Pythagorean theorem $” it guesses the whole formula.

![Plain math becomes a formula](docs/gifs/plain-en.gif)

**Writing formulas.** `\fr` + Tab gives a fraction with boxes to fill, Tab moves to the next box, and the box below shows the formula as you type.

![Writing a formula with Tab and a live preview](docs/gifs/formula-en.gif)

**Practice levels.** A practice note on the left, the level card on the right. Do it right and the level passes by itself.

![Practice levels](docs/gifs/practice-en.gif)

### Install

**From Community plugins (once it is listed):** Settings → Community plugins → Browse → search “TeX Lantern” → Install → Enable.

**By hand:**
1. Download `main.js`, `manifest.json` and `styles.css` from the latest [release](https://github.com/123parfait/obsidian-tex-lantern/releases).
2. Put them in a folder named `tex-lantern` inside your vault’s `.obsidian/plugins/` folder.
3. Obsidian → Settings → Community plugins → turn off Restricted mode → reload the list → enable “TeX Lantern”.

Works on desktop (Windows, macOS, Linux) and on phones and tablets. Needs Obsidian 1.8.7 or newer.

### How to use it
- Just type. When gray text shows up, **Tab** uses it, **Esc** hides it, **Alt+]** / **Alt+[** (⌃] / ⌃[ on Mac) show another guess.
- Start a line with `#`, `-`, `1.`, `>`, or a word like “table” or “todo”, and press Tab for the whole structure.
- Inside `$…$`, type `\fr` or `x^` and press Tab. Tab also jumps out of brackets and boxes.
- Write plain math such as `3 squared + 4 squared` or `sqrt3` without `$`, and Tab turns it into a formula.
- The first time, a practice note opens with levels: Basics first (headings, lists, formulas…), then Advanced. You can reopen it from the command palette.
- Optional AI on desktop: press **Alt+/** (⌃/ on Mac) to have the Claude Code or Codex command line tool already signed in on your computer turn plain words into a formula. No API key. Change the key under Settings → TeX Lantern → Keys.
- Every part can be turned off in the settings. The plugin follows Obsidian’s language (English or Chinese).

### Privacy
- **Everything stays on your device.** The plugin itself makes no network requests and has no telemetry.
- **Reading your notes:** if “Learn from my notes” is on (it is by default), the plugin lists and reads the Markdown files in your vault to remember formulas and long words you wrote, so it can complete them later. This stays in memory and in the plugin’s own data file. Turn it off in the settings and nothing is read.
- **Clipboard:** the plugin only writes to the clipboard when you press a Copy button (exporting your habits, or copying an install command in the AI setup). It never reads the clipboard; to import habits you paste the text yourself.
- **AI is off until you say yes.** When you allow it, the plugin starts the Claude Code or Codex command line tool on your computer and gives it only the text just before the cursor (at most a few hundred characters). That tool then talks to its own service under your own account and its own privacy terms. Turn AI off in the settings and nothing is sent.

### Contributing
See [CONTRIBUTING.md](CONTRIBUTING.md) and [ARCHITECTURE.md](ARCHITECTURE.md).

---

## 中文

**边打字边学会 Markdown 和公式。** 在 Obsidian 里打字时，光标后面会出现灰色的预测，按 Tab 就用它，下面的小框用大白话告诉你这是什么、会变成什么样。不用背语法，也不用点工具栏。

### 看看效果

**灰字 + Tab**：打 `#`，或者写“表格”，按 Tab。之后 Tab 在空格子之间跳。

![灰字和 Tab：标题和表格](docs/gifs/ghost-zh.gif)

**像平时一样写算式**：`3平方+4平方` 直接变成公式；写“由勾股定理可得 $”会猜出整条公式。

![白话算式变成公式](docs/gifs/plain-zh.gif)

**写公式**：`\fr` 按 Tab 出来带空格子的分数，Tab 跳到下一格，下面的小框边写边显示公式的样子。

![用 Tab 写公式，边写边看](docs/gifs/formula-zh.gif)

**闯关练习**：左边练习笔记，右边关卡卡片，打对了自动过关。

![闯关练习](docs/gifs/practice-zh.gif)

### 安装
1. 下载最新的安装包，解压后得到 `tex-lantern` 文件夹（里面是 `main.js`、`manifest.json`、`styles.css`）。
2. 放进你的库里的 `.obsidian/plugins/` 文件夹。
3. Obsidian → 设置 → 第三方插件 → 关闭“安全模式” → 刷新 → 打开 “TeX Lantern”。

第一次打开会先帮你把 AI 准备好（可以跳过），然后开始闯关：先是基础关（标题、清单、公式……），再是进阶关（不打符号、像平时一样写算式、猜整条公式……）。左边练习笔记，右边关卡卡片，打对了自动过关。详细说明见 [安装说明](安装说明.md)。

电脑（Windows / Mac / Linux）和手机、平板都能用。手机上没有 AI，灰字旁边有个「✓ 用它」按钮，点一下就收下。需要 Obsidian 1.8.7 或更新。

### 它能做什么
- **一键变结构**：一行开头写“表格”“待办”“引用”，或者打 `#`、`-`、`1.`、`>`，按 Tab 就给出完整的模板，Tab 在空格子之间跳。
- **公式也有提示**：`$` 里打 `\fr`、`x^`，或者直接写“阿尔法”“x 平方”，都会变成正确的写法，下面实时显示公式长什么样。
- **像平时一样写算式**：不打 `$`，直接写 `3平方+4平方`、`根号2`、`sqrt3`，整段一起变成公式。
- **打错也能懂**：`sqrr3`、`pingfnag`、“3平放”这类小错会被认出来，并告诉你正确写法；太长太乱的算式交给 AI，不会只改一半。
- **猜整条公式**：写“由勾股定理可得”再打 `$`，直接给出 `a^2+b^2=c^2`。来源是常见公式、你笔记里写过的，以及 AI（可以关）。
- **公式里更顺手**：Tab 跳出括号，退格一次删掉一对空括号，`^10` 自动变 `^{10}`，`a/b` 变分数，括号分颜色、光标所在的那对会亮起来。每一项都能在设置里关。
- **打错会帮你改**：写完一个公式，发现全角符号、少了括号这类问题会提示修正。
- **越用越懂你**：像输入法一样，常用的排前面；不同文件夹记不同的习惯；你改过的写法（比如习惯 `\dfrac`、`\le`）下次直接按你的来；你笔记里写过的公式和常用的话也会拿来补全。会了的说明会慢慢隐藏。设置里的「我的习惯」能看到它都记住了什么，可以删、导出、导入。
- **可选的 AI**（电脑上）：按 Alt+/（Mac 上按 ⌃/），用你电脑上已登录的 Claude Code 或 Codex 把白话变成公式，不需要 API key。这个键可以在设置 → 按键里改。设置里能看到大概用了多少额度。
- **该安静时安静**：代码块里、`行内代码`里、写金额（`$5`）时不打扰你。
- 中文和英文都支持，跟着 Obsidian 的界面语言自动切换。

### 隐私
- **所有东西都留在你的电脑上。** 插件自己不联网，也不收集任何使用数据。
- **读你的笔记**：打开「从我的笔记里学」（默认打开）时，插件会列出并读取库里的 Markdown 文件，记住你写过的公式和长单词，之后用来补全。这些只放在内存和插件自己的数据文件里。在设置里关掉，就一篇也不读。
- **剪贴板**：只有你按「复制」按钮时才会写入剪贴板（导出习惯，或在 AI 准备页复制安装命令）。插件从不读取剪贴板，导入习惯要你自己粘贴。
- **AI 默认不用，你同意了才用。** 同意后，插件会在你电脑上启动 Claude Code 或 Codex 命令行，只把光标前面的一小段文字（最多几百个字）交给它。之后由这个工具用你自己的账号连到它自己的服务，遵守它自己的隐私条款。在设置里关掉 AI，就什么都不会发出去。

### 参与开发
源码怎么分层见 [ARCHITECTURE.md](ARCHITECTURE.md)，约定和编译方法在 [CONTRIBUTING.md](CONTRIBUTING.md)。

## License
[MIT](LICENSE) © 2026 123parfait.
