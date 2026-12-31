# taobao-compare：淘宝天猫跨店商品对比工具

在多家淘宝、天猫店铺里搜索同一类商品，把结果放到一个页面并排对比，不用在店铺之间来回切换。数据只存在你自己的电脑上。

**English:** A local tool to compare products across multiple Taobao and Tmall stores side by side. Pick your stores, enter a keyword, and compare price and sales in one page. Works for any product category: your own AI agent generates the filters. Includes an agent skill for Claude Code, Codex, Cursor, GitHub Copilot, Gemini CLI, OpenCode, Trae, Qwen Code, Kimi Code, CodeBuddy, WorkBuddy, Qoder and more. The interface is in Chinese.

## 功能

- **跨店对比**：每家店一行，横向滚动，同一套筛选和排序，方便比较
- **选择店铺**：导入淘宝关注的店铺，或通过店名、店铺链接、商品链接添加
- **店名逐字核对**：只保留店名完全一致的商品，排除名字相似的店铺
- **通用筛选**：按价格、店铺、标题文字筛选，按价格或付款人数排序
- **AI 生成分类**：你的 AI 助手读取商品标题，为当前品类生成筛选项，比如电脑按内存和处理器、猫粮按口味和净含量
- **候选清单**：收藏最多 6 款并排细看，可写备注、隐藏不喜欢的商品
- **AI 对话操作**：支持 Trae、通义 Qwen Code、Kimi Code、CodeBuddy、WorkBuddy、Qoder、Claude Code、Codex、Cursor 等工具，直接说"从这几家店找 5000 以内的轻薄笔记本"

适合服装、数码、家电、食品、日用品等任何需要货比三家的商品。项目不内置品类分类，不用 AI 时也可以按价格、店铺和标题文字筛选。

## 安装

### 让 AI 帮你安装

把下面这句话发给能在你电脑上执行命令的 AI 工具，比如 Trae、CodeBuddy、WorkBuddy、Qoder、Claude Code、Codex 或 Cursor：

```text
帮我安装 https://github.com/seansongx/taobao-compare ，先阅读仓库里的 INSTALL.md（https://raw.githubusercontent.com/seansongx/taobao-compare/main/INSTALL.md），再按里面的步骤操作。
```

装好后，用 AI 工具打开 `taobao-compare` 文件夹，新开一个会话就能使用。

### 手动安装

需要 Windows、[Node.js](https://nodejs.org/) 24.2 或更高版本，以及 Google Chrome。

```powershell
git clone https://github.com/seansongx/taobao-compare.git
cd taobao-compare
npm install
```

## 使用

1. 双击 `start.cmd`，浏览器会打开 `http://127.0.0.1:5178/`。程序在后台运行，不会留下终端窗口，用完点页面右上角的"退出程序"。
2. 点"检查登录"，需要时在弹出的 Chrome 窗口里自己登录淘宝，完成后再点一次。
3. 点"从淘宝导入关注"，或手动添加店铺。
4. 输入要找的商品，勾选店铺，点"开始采集"。一次最多 10 家。
5. 点"查看采集结果"开始对比。

采集窗口用完会自动关闭。遇到登录或验证时会停下并保留窗口，由你手动处理。

### 命令行

```powershell
node cli.js shops
node cli.js add "Gap官方旗舰店"
node cli.js collect 牛仔裤 "Gap官方旗舰店"
node cli.js list 牛仔裤 --text 直筒 --max 300 --sort price
```

运行 `node cli.js help` 查看全部命令。

### 在 AI 编程工具里使用

用下面任一工具打开本项目，直接说出需求即可，比如"从优衣库和 Gap 找 300 以内的牛仔裤"。采集后它会为这类商品生成筛选分类，刷新对比页就能看到，也可以让它增删，比如"再加一个按厚薄分类"。没有自动触发时，可以点名让它使用 `taobao-compare` 这个 skill。

**国内工具**

| 工具 | 读取位置 |
|---|---|
| [Trae](https://docs.trae.cn/ide/skills)（字节跳动） | `.trae/skills/` |
| [Qwen Code](https://qwenlm.github.io/qwen-code-docs/en/users/features/skills/)（阿里通义） | `.agents/skills/` |
| [Kimi Code CLI](https://moonshotai.github.io/kimi-cli/zh/customization/skills.html)（月之暗面） | `.agents/skills/`、`.claude/skills/` |
| [CodeBuddy](https://www.codebuddy.cn/docs/cli/skills)（腾讯） | `.codebuddy/skills/` |
| [WorkBuddy](https://www.codebuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Project)（腾讯） | `.codebuddy/skills/` |
| [Qoder](https://docs.qoder.com/zh/extensions/skills) | `.qoder/skills/` |
| 通义灵码 Lingma（阿里） * | `.lingma/skills/` |
| CodeArts（华为云） * | `.codeartsdoer/skills/` |
| ZCode（智谱）、MiniMax Code * | `.agents/skills/` |

**国外工具**

| 工具 | 读取位置 |
|---|---|
| [Claude Code](https://code.claude.com/docs/en/skills) | `.claude/skills/` |
| [Codex](https://developers.openai.com/codex/skills) | `.agents/skills/` |
| [Cursor](https://cursor.com/docs/context/skills) | `.agents/skills/` |
| [GitHub Copilot](https://docs.github.com/en/copilot/concepts/agents/about-agent-skills) | `.agents/skills/` |
| [Gemini CLI](https://geminicli.com/docs/cli/skills/) | `.agents/skills/` |
| [OpenCode](https://opencode.ai/docs/skills) | `.agents/skills/` |
| 其他支持 `AGENTS.md` 的工具 | `AGENTS.md` |

目录按各工具的官方文档设置，带 * 的依据 [skills CLI 的支持列表](https://github.com/vercel-labs/skills/blob/main/docs/agents.md)。还没有逐个实测，遇到问题欢迎提 issue。Trae、CodeBuddy、WorkBuddy 等工具需要先信任本项目目录才会加载；WorkBuddy 要选择"正常打开"，并使用本机任务，不能用云端任务。只能在本机运行，云端 agent 无法打开你电脑上的 Chrome。

## 常见问题

**怎么同时对比多家淘宝店铺的商品？**
添加这几家店，输入商品关键词并采集，结果页会把每家店排成一行。

**显示的价格是到手价吗？**
不一定。这是搜索页显示的价格，可能已含优惠或淘金币抵扣，以结算页为准。

**能对比详细参数、尺码和评价吗？**
目前不能，需要点进商品页查看。分类是按商品标题的文字匹配的，标题没写的归为"未标明"。

**为什么某家店的商品不全？**
每家店只读取搜索结果第一页。

**数据会上传吗？**
本工具不会把数据上传到自己的服务器。店铺列表、采集结果、分类规则和登录状态都保存在项目目录，商品图片从淘宝的图片服务器加载。如果通过 AI 对话使用，对话中涉及的商品信息会发送给你所用的模型服务。

## 风险和限制

- 仅供个人学习和购物参考，**禁止商用**。请遵守淘宝、天猫的服务条款，不要用于批量采集。
- 自动化访问可能触发验证或账号限制，风险由使用者自行承担。
- 本项目使用 [Patchright](https://github.com/Kaliiiiiiiiii-Vinyzu/patchright) 控制浏览器，不会自动处理验证码，也不会下单或付款。
- `.browser-profile/` 保存着你的淘宝登录状态，不要分享或上传。
- 淘宝页面改版后可能无法读取，主要需要修改 `taobao.js`。

本项目与淘宝、天猫、阿里巴巴没有任何关联。

## 许可证

[PolyForm Noncommercial 1.0.0](LICENSE)：可以免费用于个人学习、研究等非商业用途，也可以修改和分享，**不得用于商业用途**。以许可证英文原文为准。

**License:** Free for noncommercial use only. Commercial use is not permitted.
