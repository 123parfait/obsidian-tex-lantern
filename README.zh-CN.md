# TeX Lantern

[English](README.md) · [下载插件](https://github.com/123parfait/obsidian-tex-lantern/releases) · [安装](#安装) · [使用指南](INSTALL.zh-CN.md) · [隐私说明](docs/privacy.zh-CN.md)

**在 Obsidian 里，用自然语言写 Markdown 和 LaTeX。** 在空行输入 `3个待办` 或 `;;求根公式`，按 <kbd>Tab</kbd> 就能插入，离线也能用。不想用这条建议，按 <kbd>Esc</kbd> 收起。

## 一篇笔记，多处并行使用 AI

在一段输入 `;;用一句话解释本影`，在另一段输入 `;;列出两种日食`。你可以继续写观测记录，也可以切到另一篇笔记。每个答案都在提问的位置等你。

![两条日食问题同时生成答案，期间继续写观测记录，随后分别接收答案。](docs/gifs/parallel-ai.gif)

开启 AI 后，用 `;;` 快速提问，用 `;;;` 结合上下文做深度分析。每条请求都要按 <kbd>Tab</kbd> 确认发送。多个任务可以并行，超出的请求自动排队。

把光标移回已就绪的请求上，先预览，再按 <kbd>Tab</kbd> 写入。中途修改或删除某条请求，就会取消对应任务。

## 在原地接着问

每条请求在它所在的位置开启一段讨论。紧挨着在下一行再打一条，比如 `;;英文版`、`;;再口语化一点`，AI 就把它当作追问。它只记得这一段讨论。按 <kbd>Tab</kbd> 之前，一行灰字会写明这次带上什么：笔记标题、所在的标题和标签。

`;;;` 还可以带上请求附近、存在仓库里的最多 3 张图片，前提是你在那一行选了带图。缺了只有你知道的信息时，AI 会先问你一个简短的问题。[讨论、图片和相关设置](INSTALL.zh-CN.md#ai-tasks)

## 用自然语言写 Markdown 和公式

在空行写下想要的内容，预览后按 <kbd>Tab</kbd>。下面这些例子都由本地规则和内置公式库完成。

| 输入 | 得到 |
| --- | --- |
| `3个待办` | 三个可以打勾的待办项 |
| `流程图` | Mermaid 流程图模板 |
| `百分之三十` | $30\%$ |
| `x平方` 或 `xpingfang` | $x^2$ |
| `根号下x加一` | $\sqrt{x+1}$ |
| `;;求根公式` | 一元二次方程的求根公式 |
| `;;克拉克变换` | 克拉克变换矩阵 |

![关闭 AI 后，依次用中文生成待办清单、根式和求根公式。](docs/gifs/plain-language.gif)

## 边打边补全 Markdown 和 LaTeX

输入 `##Ratio`，按 <kbd>Tab</kbd> 补上标题缺少的空格。在 `$…$` 里输入 `\fra`，按 <kbd>Tab</kbd> 补成 `\frac{}{}`。填完分子再按一次，光标就跳到分母。下方的公式预览会跟着输入更新。

![修正 Markdown 标题，补全分数命令，用 Tab 跳到分母并查看实时预览。](docs/gifs/typing.gif)

## 原地改写，比较不同版本

选中一句话，输入 `;;写短一点`，按 <kbd>Tab</kbd> 发出请求。原文会留在笔记里。预览答案时，再输入 `;;改成主动语态` 并按 <kbd>Tab</kbd>，就能得到下一版。

![选中实验记录，先精简，再改成主动语态，切换两版比较后才替换原文。](docs/gifs/revisions-en.gif)

按 <kbd>Alt</kbd> 加 `[` 或 `]` 切换版本，Mac 上用 Control。选好后按 <kbd>Tab</kbd> 接受，撤销一次就能恢复原文。在讨论框里还可以[只把选中的部分插入正文](INSTALL.zh-CN.md#ai-tasks)。

## 让它记住你的写法

输入 `;;labx 就是实验方法`，按 <kbd>Tab</kbd> 保存。以后打 `labx` 就能补全“实验方法”，在标题里也能用。动图展示了同一个缩写的英文用法。

![用英文口令教会插件 labx，随后在二级标题中展开为 Experimental methods。](docs/gifs/shortcuts.gif)

插件可以从你的选择和打开、编辑过的笔记中学习。精确匹配优先于学过的其他写法。到 **设置 → TeX Lantern → 我的习惯** 可以查看和删除已保存的缩写。

## 闯关练习，边写边学

首次打开时选「不会，带我练练」，或在命令面板搜索「闯关」。从创建待办到写出分数，每张卡片只教一件事。在卡片下方自己试着写，或按 <kbd>Tab</kbd> 试用灰字提示。写对后，下一关会自动展开。

![标题和编号清单已过关，第三关正在练习给“买咖啡”加上待办框。](docs/gifs/practice-zh.png)

## 安装

需要 **Obsidian 1.8.7 或更新版本**。电脑、手机和平板都能用。首次启动可以跳过 AI 设置，直接使用本地补全。

1. 在[发布页](https://github.com/123parfait/obsidian-tex-lantern/releases)下载同一版本的 `main.js`、`manifest.json` 和 `styles.css`。
2. 把三个文件放进笔记库的 `.obsidian/plugins/tex-lantern/` 文件夹。
3. 打开 **设置 → 第三方插件**，按需关闭安全模式，刷新列表并启用 **TeX Lantern**。

**可选 AI** · Claude Code、Codex、OpenAI、Claude、Gemini、OpenRouter、DeepSeek、通义千问、Kimi、智谱 GLM 和兼容 OpenAI 的服务。移动端通过 API 接入。[配置方法](INSTALL.zh-CN.md#ai-setup) · [哪些内容会发给 AI](docs/privacy.zh-CN.md)

**联网与文件访问**

- AI 默认关闭，本地补全和闯关练习无需联网。使用 API 密钥时，插件只向你配置的地址发送 AI 请求，服务商可能收费。
- 桌面端的设置向导可启动 Claude Code 或 Codex 检查登录状态。在设置里点「安装」或「登录」时，插件会打开终端，运行官方的安装或登录命令。启用后，这些程序会连接各自的服务生成答案。
- 使用 `;;;` 时，只有你在发送前的那一行选了带图（仅这一次，或从此都带），插件才会读取并发送请求附近、存在仓库里的图片。网络图片不会下载。
- 插件会在笔记库外的系统临时目录中读写命令行工具的指令和输出文件，交给 Codex 的图片如果需要缩小，也会在那里放一份副本（请求结束后删除）。使用 Codex 时，还可能读取其 `config.toml`，以便在本次请求中禁用已配置的 MCP 服务。

[闯关练习](INSTALL.zh-CN.md#第一次打开) · [快捷键](INSTALL.zh-CN.md#怎么用) · [公式与纠错](INSTALL.zh-CN.md#写公式更顺手) · [平台支持](INSTALL.zh-CN.md#平台支持) · [项目架构](ARCHITECTURE.md) · [参与开发](CONTRIBUTING.md) · [MIT 许可](LICENSE)
