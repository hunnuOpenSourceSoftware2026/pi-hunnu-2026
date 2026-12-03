# 实践 06 需求分析：会话导出 Markdown 交接记录

- 小组仓库：https://github.com/softh-dev/pi-hunnu-2026.git
- 记录时间：2026-12-03
- 说明：本文是一份可独立阅读的项目记录，包含基线信息、现状分析、需求定义、实现拆解与验收条件。实践 07、08 直接引用本文与本文对应的需求 Issue。

## 1. 基线提交号与现状分析（任务一）

### 1.1 基线信息

| 项 | 值 |
| --- | --- |
| 小组仓库 | `https://github.com/softh-dev/pi-hunnu-2026.git` |
| 当前分支 | `main` |
| 基线提交号 | `c3cc91632d0a1950fb122605b190233f2aa0006e` |
| 提交时间与主题 | 2026-11-15 01:27:34 +0100，`feat(p2): ordered file pills in the composer, files marked in place for the model` |
| 课程版 Pi 版本 | `1.5.2`（`.\pi-test.bat --version`） |
| Node.js / npm | `v24.18.0` / `11.16.0` |

记录基线时工作区并不干净，`git status --short` 输出（图 1）：

```text
 M packages/agent/src/agent-loop.ts
?? docs/
?? handoff.txt
?? p5-a-err.txt
?? p5-a-out.txt
?? practice4.txt
```

其中 `M packages/agent/src/agent-loop.ts` 是实践 04 留下的两行 `console.error("[P4] ...")` 插桩；`handoff.txt`、`p5-a-*.txt`、`practice4.txt` 是实践 04/05 的实测残留；`docs/` 是本次新增的需求文档目录。这些未提交内容都不参与本次功能实现，也不属于 06 的交付提交。结论：**08 复验必须使用干净的检出目录或另一台机器**，不能沿用当前工作区，否则基线版本与实测输出都不可复现。

![图 1 基线记录：提交号、工作区状态、分支与远端](06-images/s06-01-baseline.png)

*图 1 基线记录。`git rev-parse HEAD` 输出 `c3cc91632d0a1950fb122605b190233f2aa0006e`；`git status --short` 显示 `M packages/agent/src/agent-loop.ts` 与 5 个未跟踪项（含本次新增的 `docs/`）；分支为 `main`，远端指向小组仓库 `softh-dev/pi-hunnu-2026`。*

![图 2 pi-test.bat --version 输出 1.5.2](06-images/s06-02-version.png)

*图 2 `.\pi-test.bat --version` 输出 `1.5.2`，证明运行的是小组仓库中的本地源码版本。*

![图 3 Pi 启动界面](06-images/s06-03-startup.png)

*图 3 交互界面启动成功：标题栏为 `pi - pi-hunnu-2026`，底部工作目录为 `D:\oss-pi-work\pi-hunnu-2026 (main)`，当前模型为 `deepseek-v4-pro`。*

### 1.2 现状分析表

围绕“把一次会话整理成可提交进仓库的 Markdown 交接记录”这一场景，关键操作与实测结果如下。场景实测过程见图 4：输入“请用 read 工具读取当前目录的 handoff.txt，原样告诉我内容”，界面显示 `read handoff.txt:1` 的工具调用与助手回复。

![图 4 场景实测：用 read 工具读取 handoff.txt](06-images/s06-09-scenario-read.png)

*图 4 场景实测。底部两行 `[P4]` 输出是实践 04 的本地插桩，不属于课程版基线行为。*

| 用户想完成什么 | 原版如何操作，实际结果是什么 | 哪些需求还无法完成，遇到了什么问题 |
| --- | --- | --- |
| 把本次会话导出成 Markdown 交接记录，直接放进仓库 | 在 Pi 内输入 `/export C:\Users\a1974\notes-md-probe2.md`；斜杠命令提交后不回显命令文本，状态行提示 `Session exported to: C:\Users\a1974\notes-md-probe2.md`（图 5），该路径即命令参数。随后执行 `Get-Content C:\Users\a1974\notes-md-probe.md -TotalCount 3`，前三行实际为 `<!DOCTYPE html>`、`<html lang="en">`、`<head>`（图 6）。命令面板输入 `/ex` 时，`export` 的描述为 `Export session (HTML default, or specify path: .html/.jsonl)`（图 8）。 | `.md` 扩展名被静默当作 HTML 处理，得到的是改了后缀的 HTML，不是 Markdown。用户无法直接阅读、无法在仓库里 diff；只能手工复制对话，长会话容易漏掉工具调用与文件引用。 |
| 快速查看本次会话的消息数与工具调用数 | 在 Pi 内执行 `/session`，实际输出 `Messages: Total 11 / User 3 / Assistant 5 / Tools 2 calls, 2 results`，并列出 Tokens（Input 27,997、Output 393、Total 28,390）与 Cost（$0.003），见图 7。 | 已有等价能力，无需新增统计命令。原先设想的“会话消息计数斜杠命令”因此作废。 |
| 导出机器可读记录，供脚本二次处理 | 在 Pi 内执行 `/export out.jsonl`。源码核对：`exportSessionToJsonl` 写入 `"type":"session"` 会话头与逐条条目。 | 已具备。但 JSONL 不是人读格式，要得到 Markdown 仍需自己写转换脚本。 |
| 从文档确认 `/export` 的用法 | 根 `README.md` 与 `packages/coding-agent/README.md` 检索 `export` 均无命中；用法只出现在 `/help`、命令面板与 `--help` 中。 | 没有面向使用者的导出说明，用户不知道 `.md` 不受支持，也不知道默认输出是 HTML。 |

![图 5 /export 成功提示](06-images/s06-06-export-md.png)

*图 5 斜杠命令提交后界面不回显命令文本，状态行 `Session exported to: C:\Users\a1974\notes-md-probe2.md` 中的路径即本次输入的命令参数，说明命令确实以 `.md` 为导出目标。*

![图 6 导出的 .md 文件实际内容](06-images/s06-07-doctype.png)

*图 6 对导出的 `.md` 文件执行 `Get-Content ... -TotalCount 3`（文件为同一实验的另一份导出 `notes-md-probe.md`），前三行为 `<!DOCTYPE html>`、`<html lang="en">`、`<head>`，证明 `.md` 文件里实际是 HTML。*

![图 7 /session 输出](06-images/s06-05-session.png)

*图 7 `/session` 已提供会话统计：Total 11、User 3、Assistant 5、Tools 2 calls / 2 results，另有 Tokens 与 Cost 明细。*

### 1.3 等价能力核查（界面 / 源码 / 文档三路）

- 界面：在命令面板输入 `/ex` 过滤后共 18 条命令，`export` 一项的描述为 `Export session (HTML default, or specify path: .html/.jsonl)`（图 8）；命令清单来自 `packages/coding-agent/src/core/slash-commands.ts` 的 `BUILTIN_SLASH_COMMANDS`，其中没有任何 Markdown 导出命令。
- 源码：`packages/coding-agent/src/modes/interactive/interactive-mode.ts` 的 `handleExportCommand` 只判断 `outputPath?.endsWith(".jsonl")`，其余全部走 `exportToHtml`（图 9）。导出实现只有 `exportSessionToHtml`（`src/core/export-html/index.ts`）和 `exportSessionToJsonl`（`src/core/session-export.ts`）；`git grep` 检索 `exportToMarkdown`、`toMarkdown`、`session-markdown` 均无命中。
- 文档：`README.md` 的开发章节只有安装、构建、检查、测试命令；两个 README 都没有 `/export` 说明。
- 实际试用：见 1.2 第一行与图 5、图 6，以 `.md` 为输出路径真实执行，得到 HTML 内容。

![图 8 输入 /ex 后的命令面板](06-images/s06-04-help.png)

*图 8 在输入框键入 `/ex` 后的命令面板（`(1/18)`），`export` 一行明确只提 HTML 与 `.jsonl`，没有任何 Markdown 选项。*

![图 9 handleExportCommand 源码](06-images/s06-08-source.png)

*图 9 `interactive-mode.ts` 第 6708–6724 行的 `handleExportCommand`：仅判断 `.endsWith(".jsonl")`，其余分支调用 `exportToHtml`，没有 Markdown 分支。*

结论：Markdown 导出能力**不存在**，`.md` 被静默降级为 HTML。这是一处可复现的实测差距，需求成立。

## 2. 谁在什么场景下需要什么结果

- 谁：课程小组成员、以及后续接手该项目仓库的同学。
- 场景：一次调研或排错会话结束时，需要把“用户问过什么、助手给出的结论、调用过哪些工具”带进仓库，作为交接记录或项目文档的一部分。
- 触发方式：在 Pi 会话中输入 `/export <路径>.md`（也接受 `.markdown`）。
- 用户看到什么：仓库中出现一份 UTF-8 Markdown 文件，包含会话标题、会话元信息、按时间顺序的用户与助手文本，以及工具调用名称与参数摘要；可在 GitHub、编辑器或 Markdown 预览器中直接阅读和 diff。
- 本次交付范围：
  - 只增加 TUI `/export` 对 `.md` / `.markdown` 的支持。
  - 不改变无参数 `/export` 默认输出 HTML 的行为。
  - 不改变 CLI `--export` 只导出 HTML 的行为。
  - 不导出 thinking、工具结果全文、token/cost 明细。
  - 不做多会话合并、不做自定义模板。

## 3. 初步实现思路

实现方式：**小范围修改现有功能**，扩展现有 `/export` 命令的扩展名路由，不新增独立斜杠命令。理由：`/export` 已有参数解析和扩展名判断，新增一个 `.md` 分支的改动点集中、可回归；如果新开命令，会出现两个导出入口，行为与文档都容易不一致。

### 3.1 接口契约（实现前冻结，三个板块共同遵守）

```ts
// packages/coding-agent/src/core/session-markdown.ts
import type { SessionEntry, SessionManager } from "./session-manager.ts";

export interface SessionMarkdownOptions {
	/** 一级标题；缺省优先使用会话名，其次 Session <sessionId>。 */
	title?: string;
	/** 是否输出工具调用行，默认 true。 */
	includeToolCalls?: boolean;
}

/** 把当前分支条目渲染为 Markdown 文本；纯函数，不做文件 IO。 */
export function renderSessionMarkdown(
	entries: readonly SessionEntry[],
	options?: SessionMarkdownOptions,
): string;

/** 渲染并写入 outputPath；目录不存在时递归创建；返回写入的绝对路径。 */
export function exportSessionToMarkdown(
	sessionManager: SessionManager,
	outputPath?: string,
	options?: SessionMarkdownOptions,
): string;
```

输出格式规范（契约的一部分，板块 1 按此实现，板块 2 只负责调用）：

1. 第一行 `# <title>`；缺省 title 为会话名，没有会话名时用 `Session <sessionId>`。
2. 紧跟四行元信息：`- Session: <id>`、`- Time: <ISO 时间>`、`- Cwd: <工作目录>`、`- Entries: <条目数>`。
3. 按分支顺序输出 `type: "message"` 的条目：用户消息为 `## 用户`，助手消息为 `## 助手`；文本原样保留段落换行。
4. `includeToolCalls !== false` 时，助手消息中的每个工具调用输出一行 `- 工具调用：<name> <JSON 参数>`；参数序列化后超过 200 字符则截断并追加 `…`。
5. 跳过 thinking、工具结果、usage、model_change、thinking_level_change、label、custom、custom_message 等条目；`compaction` 与 `branch_summary` 输出为 `> [上下文摘要] <summary 首行>`。
6. 文件编码 UTF-8、换行 LF、末尾恰好一个换行；输出目录不存在时递归创建，与 `exportSessionToJsonl` 的行为保持一致。

### 3.2 三板块拆分（文件零交集，可独立合并）

| 板块 | 负责文件（与其他板块零交集） | 交付物 | 合并方式 | 07 任务 Issue 标题 | 对应验收条件 |
| --- | --- | --- | --- | --- | --- |
| 1 序列化内核 | 新建 `packages/coding-agent/src/core/session-markdown.ts`；新建 `packages/coding-agent/test/session-markdown.test.ts` 及该测试独占的 fixture | `renderSessionMarkdown` / `exportSessionToMarkdown` 纯函数实现与单元测试，不接入命令，行为零变化 | 独立 PR，可单独评审、单独回滚 | `实践课7：[任务] 实现会话 Markdown 序列化内核与单测` | 边界 |
| 2 导出路由 | 仅 `packages/coding-agent/src/modes/interactive/interactive-mode.ts` 的 `handleExportCommand`；仅 `packages/coding-agent/src/core/slash-commands.ts` 中 `export` 一行描述 | `/export *.md` 与 `*.markdown` 分支，帮助文案同步 | 独立 PR，只依赖板块 1 的类型导入，合并顺序在后 | `实践课7：[任务] 扩展 /export 支持 Markdown 输出` | 正常 |
| 3 验证与文档 | `README.md` 新增导出说明小节；新建 `docs/session-markdown-export.md`（运行说明、三类用例步骤、人工截图清单）；不改任何 `src` 或 `test` 文件 | 可让第三人照做的运行说明与验收清单 | 独立 PR，纯文档，可随时合并 | `实践课7：[任务] 编写导出功能运行说明与验收清单` | 回归 |

合并顺序固定为 1 → 2 → 3。三个板块互不修改对方文件，因此任一板块出问题只需回滚该板块的 PR，不会牵动另外两块；板块 2 可以在板块 1 合并前先在自己的分支上开发，合并前 rebase 到最新默认分支即可。

### 3.3 08 复验人与职责隔离

- 板块 3 负责人固定为 08 复验人。该角色只改文档与验证资产，不提交板块 1、2 的任何代码，因此满足“复验人不是主要实现者”的要求。
- 板块 1、2 的作者不得担任 08 复验人，且两人互为对方 PR 的评审人，满足实践 07 的交叉评审要求。
- 08 复验必须在新的检出目录或另一台机器上、以干净工作区执行；不得复用当前带 `[P4]` 插桩的工作区。

### 3.4 与实践 07 的对应关系

三个板块对应三条任务 Issue，每条指派一名组员，确保每人至少一条可追溯任务。看板流转（Todo → In progress → In review → Done）、PR 关联（`Closes #任务号`、`Refs #需求号`）与交叉评审按实践 07 执行。

## 4. 三条验收条件

| 类型 | 操作或输入 | 预期结果 | 对应板块 |
| --- | --- | --- | --- |
| 正常使用 | 打开本次实测使用的会话（`/session` 显示 Total 11、User 3、Assistant 5、Tools 2 calls / 2 results），执行 `/export notes.md` | 生成 `notes.md`；首行为 `# `；文件不含 `<!DOCTYPE html>`；按顺序出现 3 个 `## 用户`、5 个 `## 助手`；包含 2 行 `- 工具调用`；用 Markdown 预览器打开结构正确 | 板块 2 |
| 边界情况 | 执行 `/new` 后立即 `/export empty.md`；再对一份只含 `compaction`、`usage` 等非 message 条目的会话执行 `/export meta.md`；并尝试输出到不存在的子目录 `notes/a.md` | 空会话生成只含标题与元信息的合法 Markdown，不报错；非 message 条目被跳过且不产生乱码；子目录被自动创建；中文内容不乱码 | 板块 1 |
| 回归验证 | 同一版本依次执行 `/export out.jsonl`、`/export out.html`、`/session`，以及 CLI `.\pi-test.bat --export <session.jsonl> out.html` | JSONL 首行仍为 `"type":"session"`；HTML 首行仍为 `<!DOCTYPE html>`；`/session` 的统计输出不变；CLI `--export` 仍只导出 HTML | 板块 3 |

## 附录：实测命令与关键输出（可复核）

| 步骤 | 命令 | 关键输出 |
| --- | --- | --- |
| 记录基线 | `git rev-parse HEAD` / `git status --short` / `git branch --show-current` / `git remote -v` | `c3cc91632d0a1950fb122605b190233f2aa0006e`；工作区 1 个修改、5 个未跟踪文件（含 `docs/`）；分支 `main`；远端 `https://github.com/softh-dev/pi-hunnu-2026.git` |
| 本地源码版本 | `.\pi-test.bat --version` | `1.5.2` |
| 命令面板（界面路） | 输入 `/ex` | 共 18 条命令；`export  Export session (HTML default, or specify path: .html/.jsonl)` |
| 场景实测（TUI） | `/export C:\Users\a1974\notes-md-probe2.md` | 状态行 `Session exported to: C:\Users\a1974\notes-md-probe2.md`；斜杠命令提交后不回显 |
| 验证导出内容 | `Get-Content C:\Users\a1974\notes-md-probe.md -TotalCount 3` | `<!DOCTYPE html>` / `<html lang="en">` / `<head>` |
| 会话统计（TUI） | `/session` | Total 11 / User 3 / Assistant 5 / Tools 2 calls, 2 results；Tokens 27,997 in、393 out、28,390 total；Cost $0.003 |
| CLI 参数说明 | `.\pi-test.bat --help` | `--export <file> [output]  Export session file to HTML and exit` |
| 端到端可运行 | `.\pi-test.bat -p --no-tools "只回答一句话：源码和编译产物有什么区别？"` | 正常返回模型回复（stderr 中的 `[P4]` 行来自实践 04 的本地插桩） |
| 源码核查 | `git grep -n "exportToMarkdown\|toMarkdown\|session-markdown" -- packages/coding-agent/src packages/coding-agent/test` | 无命中 |
| 文档核查 | `git grep -n -i "export" -- README.md packages/coding-agent/README.md` | 无命中 |
