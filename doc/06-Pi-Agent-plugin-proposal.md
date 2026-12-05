# 实践课 6 需求设计草案：把 Pi 扩展成「易开发、易操作」的 Agent
## 1. 基线与现状（任务一前半段）

| 项 | 值 | 取证方式 |
|---|---|---|
| 小组仓库 | `https://github.com/superheror/pi-hunnu-2026/`| GitHub仓库 |
| 基线 commit | c3cc91632d0a1950fb122605b190233f2aa0006e| `git rev-parse HEAD` |
| 工作区状态 | 没有任何输出，表示工作区干净 | `git status --short` |
| 已加载的第三方扩展 | `pi-web-access@0.47.0`、`pi-subagents@0.90.0`、`pi-mcp-adapter@7.0.1`（`~/.pi/agent/settings.json` 的 `packages`） | `cat ~/.pi/agent/settings.json` |
| 内置功能模块 | `codemode`、`llama`、`mcp`、`tool-search`（产品自带，非用户插件） | `packages/coding-agent/src/extensions/` |
| 用户级扩展 / skill / 提示词模板 | 0 / 0 / 0（无 `~/.pi/agent/extensions/`、`skills/`、`prompts/`） | 目录列举 |
| 内置工具 | 9 个：`bash`、`powershell`、`read`、`write`、`edit`、`edit-diff`、`find`、`grep`、`ls` | `src/core/tools/` |

**覆盖度判断**：

| 需求 | 现状 | 覆盖度 |
|---|---|---|
| sub-agents 并行子代理 | 原版无；装 `pi-subagents@0.90.0` 后 3 个 reviewer 并行约 1.4 min 完成，5 个 2.5 min，超 3 个排队 | 生态已有，团队编排仍空白 |
| MCP 能力 | **已内置**（`src/extensions/mcp/` + `/mcp`）；另装 `pi-mcp-adapter@7.0.1` 后由 `/mcp`、`/mcp-adapter` 接管，内置以 `-builtin:mcp` 关闭 | 已有且可管理 |
| btw 旁路对话 | 无并发旁路；`/new`、`/fork` 是切换/分叉，不是“一边跑一边问” | 空白 |
| plan mode | 同上，官方明确不做 | 空白 |
| goal 多轮目标 | 无目标概念；`/compact` 只压缩，不保目标 | 空白 |
| dynamic workflows | 扩展 API 有 `registerTool`/`sendMessage`/`setActiveTools`，但没有工作流编排 | 半空白（能力齐、产品缺） |
| skill: playwright-cli | skill 机制完整（`docs/skills.md`），但无浏览器自动化 skill；`pi-web-access` 只有 HTTP 抓取 | 空白 |
| skill: markdown converter | 无；`read` 只读文本，PDF/Office 需外部工具 | 空白 |

## 2. 需求场景表（任务一核心，三列）

| 用户想完成什么（具体场景与目标） | 原版如何操作、实际结果是什么（命令/输入/实测输出） | 哪些需求还无法完成、遇到什么问题 |
|---|---|---|
| **S1 sub-agents**：让 Pi 在一次任务里并行派发 3 个只读子代理（分别 grep 鉴权代码、读文档、查测试），主代理汇总后继续改代码。目标：把“一个人顺序读全部文件”变成“并行侦查 + 单点决策”。触发：自然语言“并行分析这三个目录”；可见效果：TUI 出现 3 条子代理状态行，结束时一份合并报告。 | 原版只能单个代理顺序执行：`pi -p "分析 src/core 与 src/extensions 的结构差异"`，代理逐个 `grep`/`read`，线性耗时；想“并行”只能人工开 3 个终端各跑一次 `pi -p`，三份输出还要手工拼接，且子代理看不到主会话上下文。实测（`pi-subagents` 生态方案）：3 个 reviewer 并行总墙钟约 1.4 min（单个 0.9 / 1.1 / 1.4 min）；5 个并行 2.5 min，顺序跑约 14 min。 | 缺少：①派生子代理的 API（`spawn`/`registerTool` 里起一个新 agent loop）；②子代理只读沙箱与结果回传协议；③并发写文件冲突无仲裁。需要额外做：子代理工具白名单、结果结构化（JSON）+ 主代理摘要注入、最大并发数与超时。 |
| **S2 MCP 增强**：让团队里的 MCP server（如公司内网检索、数据库）能“一条命令装上、按项目启用、工具可按需开关”。目标：把 MCP 从“手写 config JSON”变成“可发现、可管理”。触发：`/mcp add <server>` 或 `pi install` 一个 MCP 包；可见效果：`/mcp` 列表显示状态、工具数、最近一次调用耗时。 | 原版已内置 MCP：在 `settings.json` 或项目配置写 `mcpServers`，重启或 `/reload`，`/mcp` 查看连接。实测：项目 `.mcp.json` 接官方 `@modelcontextprotocol/server-filesystem`（`npx`，lazy），`/mcp` 显示 connected 与工具列表；错误配置时 `pi mcp list` 打印错误并以 1 退出。`pi-mcp-adapter@7.0.1` 已提供列表、工具收窄、审批与 `doctor`。结论是**能力已有，缺团队级默认配置与审计**。 | 缺少：①一键安装/健康检查/失败重试的可视化；②按会话临时禁用某个 MCP 工具（现只能整体开关或改配置）；③多 server 工具重名冲突提示。若只做“再实现一遍 MCP”，会与内置重复，必须在 06 写清差异化：**只做管理面，不改协议层**。 |
| **S3 btw 旁路对话**：AI 正在跑一个长任务（如全仓重构）时，用户想问一句“这个函数干嘛的”，不希望打断主任务、也不希望污染主上下文。目标：开一个隔离的旁路会话，答完即走。触发：`/btw 这个文件里的 retry 逻辑是什么` 或快捷键；可见效果：主任务状态栏继续转，旁路面板独立滚动，回答不进入主会话历史。 | 原版只能 `/new`（丢掉当前上下文）或 `/fork`（分叉后主任务停在那条分支）或另开终端 `pi -p`；都会打断心流。实测【待实测：主任务运行中按 `/new`，记录主会话是否仍在跑、上下文是否丢失】。 | 缺少：①同一进程内双 agent loop 并行；②旁路会话独立存储与独立 token 计量；③旁路回答“可选合并回主会话”的入口。风险：token 翻倍、模型并发限流、UI 焦点抢占。 |
| **S4 plan mode**：给一个模糊需求（“给这个 CLI 加个 `--dry-run`”），先让 AI 产出可编辑的计划（改哪些文件、顺序、风险），用户确认后再执行。目标：把“边想边改”改成“先审后改”。触发：`/plan <需求>` 或 `Shift+Tab` 切模式；可见效果：进入只读规划态，输出结构化计划，`/plan approve` 才解锁写工具。 | 原版没有 plan mode（README 明示跳过）。替代做法：在提示词里手写“先给计划再动手”，但模型仍可能直接改文件；或人工要求“只输出计划”，再复制到新会话执行，上下文断裂。实测【待实测：用同一需求跑两次，统计“未确认即修改文件”的次数】。 | 缺少：①模式状态机与工具级拦截（写类工具在 plan 态直接拒绝）；②计划的结构化存储与“批准后按步骤执行”；③与 `tool-search`/`codemode` 的兼容。需要小改：`tool_execution_start` 钩子里拦截，比改核心安全。 |
| **S5 goal 多轮目标**：用户给出“把测试覆盖率提到 60%”这类跨多轮的目标，Pi 每轮结束自动对照目标决定下一步，直到达成或超轮次上限。目标：从“一问一答”升级为“带目标的持续工作”。触发：`/goal set <目标>`、`/goal status`；可见效果：状态栏常驻目标与进度，每轮末尾输出“本轮推进/剩余差距”。 | 原版无目标概念，只有会话与压缩：`/compact` 会把历史压掉，目标容易在压缩后丢失；用户只能每轮手打“继续，还差 XX”。实测【待实测：连续 5 轮手动提醒，记录第几轮模型开始偏离目标】。 | 缺少：①目标的结构化存储（写进 session entry，压缩后仍可见）；②每轮 `before_agent_start` 注入目标与进度；③终止条件（达成/超预算/连续无进展）与人工确认。生态若有 `pi-goal` 包，先 `pi install npm:pi-goal` 验证，避免重复造。 |
| **S6 dynamic workflows**：把“读需求 → 改代码 → 跑测试 → 失败回修”固化成可复用工作流，步骤可条件跳转（测试失败回到改代码），并在 TUI 显示当前步骤。目标：长时间任务不跑偏、可中断可恢复。触发：`/flow run fix-tests`；可见效果：步骤条 + 每步产物落盘，重启后 `/flow resume`。 | 原版只能靠提示词约定流程，步骤状态全在模型脑子里；中断后只能 `/resume` 整段对话重来，无法“从第 3 步继续”。实测【待实测：跑到一半 Ctrl+C，再 `/resume`，记录是否能说清停在哪一步】。 | 缺少：①工作流定义格式（YAML/TS）；②步骤状态持久化（`appendEntry`）；③条件跳转与重试上限；④与子代理/plan mode 的组合语义。工作量最大的一项，建议只做“串行 + 单条件跳转”的 MVP。 |
| **S7 skill: playwright-cli**：用户说“打开本地 3000 端口，登录后截图结算页”，Pi 自动驱动浏览器完成并回传截图与断言结果。目标：让 Pi 具备真实浏览器操作能力（点击、填表、截图、取 DOM 文本）。触发：自然语言含“打开网页/点击/截图”；可见效果：调用 `playwright-cli` 脚本，输出步骤日志 + 截图路径。 | 原版 `pi-web-access` 只能 HTTP 抓取静态 HTML，遇到登录态、JS 渲染、点击流程全部失效；`bash` 里手写 `npx playwright` 脚本可以，但每次都要现写，且模型不熟悉选择器。实测【待实测：对同一登录页，`fetch` 与 `playwright` 各跑一次，记录成功/失败】。 | 缺少：①稳定的 CLI 封装（`open/click/fill/screenshot/assert` 子命令，输出 JSON）；②浏览器二进制与依赖的首次安装探测；③登录态/凭据的安全传入方式；④无头与有头模式切换。风险：沙箱内 Chromium 启动失败、下载体积大。 |
| **S8 skill: markdown converter**：把 `report.docx`、`slides.pptx`、`paper.pdf`、`data.xlsx` 统一转成 Markdown 再让 Pi 阅读/改写成文档。目标：打通“任意格式 → 可编辑文本”的入口。触发：用户给非文本文件路径；可见效果：生成同名 `.md`（含表格/图片引用），后续 `read` 直接可用。 | 原版 `read` 对二进制只给元信息或报错；用户需自己装 pandoc/markitdown 并手敲命令，转换质量与参数不可控。实测【待实测：分别用 pandoc 与 markitdown 转同一 docx，比较表格与标题保真度】。 | 缺少：①格式探测与工具路由（docx→pandoc，pdf→pdftotext/markitdown，xlsx→表格化）；②图片抽取与相对路径重写；③失败降级（转不出表格时提示而非静默丢内容）；④大文件分块。风险：外部二进制依赖（pandoc、python、java），需在 SKILL.md 写清安装与降级。 |

## 3. 初步实现思路（扩展接口 vs 小改现有功能）

优先全部走扩展接口，**不改 `packages/agent/src/agent-loop.ts` 与 `packages/ai/`**，避免与课程 04/05 的基线冲突。

| 需求 | 落点 | 关键 API / 钩子 | 是否改核心 |
|---|---|---|---|
| S1 sub-agents | `npm:pi-subagents` + `~/.pi/agent/settings.json` | 现成 `/subagents-fleet`；只读 reviewer、默认并发 3；不改核心 | 否 |
| S2 MCP 增强 | `npm:pi-mcp-adapter` + 项目 `.mcp.json` | 现成 `/mcp`、`/mcp-adapter tools`、`includeTools`、`approveTools` | 否 |
| S3 btw | `.pi/extensions/btw/` | 第二个 agent loop 实例、`ctx.ui.custom()` 面板、独立 JSONL | 否 |
| S4 plan mode | `.pi/extensions/plan/` | `tool_execution_start` 拦截写工具；`/plan` 命令；状态存 `appendEntry` | 否 |
| S5 goal | `.pi/extensions/goal/` | `before_agent_start` 注入；`turn_end` 结算；`/goal` 命令 | 否 |
| S6 workflows | `.pi/extensions/workflows/` | 步骤状态机 + `appendEntry` + `sendMessage` | 否 |
| S7 playwright skill | `skills/playwright-cli/` | `SKILL.md` + `scripts/*.mjs`（playwright 库调用） | 否 |
| S8 converter skill | `skills/markdown-converter/` | `SKILL.md` + `scripts/convert.mjs`（探测 → 路由 → 降级） | 否 |

## 4. 四人分工（每人都有代码产出，按文件/接口切，不按阶段切）

| 成员 | 负责需求 | 主要文件 | 分支前缀 | 自测重点 |
|---|---|---|---|---|
| 张家尧A | **S1 sub-agents + S2 MCP 增强** | `~/.pi/agent/settings.json`、`.mcp.json`、`doc/*`（先验证 npm 包，不写扩展代码） | `feat/subagents`、`feat/mcp-plus` | 3 子代理并行不串结果；超过 3 个排队；内置 MCP 让位后仍可用 |
| 郭夏琪B | **S3 btw + S4 plan mode** | `.pi/extensions/btw/*`、`.pi/extensions/plan/*` | `feat/btw`、`feat/plan-mode` | 旁路不污染主上下文；plan 态写工具被拒 |
| 周丽C | **S5 goal + S6 workflows + 扩展入口 `index.ts`** | `.pi/extensions/goal/*`、`.pi/extensions/workflows/*`、`.pi/extensions/index.ts` | `feat/goal`、`feat/workflows` | 目标在 `/compact` 后仍可见；流程中断可恢复 |
| 阳凌杰D | S7/S8 两个 skill + 测试与文档 | `skills/playwright-cli/*`、`skills/markdown-converter/*`、`test/`、`docs/` | `feat/skills` | 两个 skill 能被 `/reload` 发现并触发；转换失败有降级提示 |

**节奏**：D1 全体定契约（`types.ts` + 事件约定 + `index.ts` 骨架，先让 `/reload` 能列出 6 个空插件）；D2–D5 各自 MVP（每人每 2 天一次可演示提交）；D6 集成联调（`/reload` 一次装 8 项）；D7–D8 边界（超时、并发上限、无网络、无二进制）；D9 回归（内置 9 工具 + `/compact` + `pi-web-access` 搜索）；D10 文档与 Issue。

**协作约定**：`index.ts` 只由 C 改，其他人提 PR 前先 rebase；共享类型只加不改；每个插件独立目录、独立开关，任一崩溃不影响其他（捕获注册异常）。

**负载提示**：C 的 S5+S6 合计最重（S6 本身是八项里工作量最大的），因此 S6 只做「串行步骤 + 单条件跳转」的 MVP，其回归测试由 D 承担；若 C 仍吃紧，把 `index.ts` 的合并职责临时交给 D，但接口变更仍需 C 评审。

## 5. 验收标准（正常 / 边界 / 回归）

| 类型 | 验收点 |
|---|---|
| 正常 | 8 个需求各有 1 条“一句话触发 → 可见效果”的演示路径；`/reload` 后全部出现在命令/工具列表 |
| 边界 | 子代理超并发上限要排队而非报错；btw 在模型限流时给提示；plan 态被拒的写操作要有明确原因；skill 缺二进制时提示安装命令；goal 超轮次自动停止并汇总 |
| 回归 | `npm run build` 通过；`node packages/coding-agent/dist/cli.js -p "读取 README 第一行"` 正常；`/compact`、`/session`、`pi-web-access` 搜索、9 个内置工具均不受影响 |

## 6. 主要风险与对策

| 风险 | 对策 |
|---|---|
| S2 与内置 MCP 重复，被质疑“已有功能” | 用适配器整体替换内置（`-builtin:mcp`），只做管理面；06 现状表写清内置能力与差异 |
| 子代理并发写同一文件 | 子代理默认只读；写操作由主代理串行执行 |
| btw 双 loop 导致 token 翻倍、限流 | 旁路用更小模型 + 单轮上限 + 独立计量展示 |
| goal 无限循环烧 token | 最大轮次 + 连续两轮无进展即停 + 人工确认续跑 |
| playwright 在沙箱内起不来 | 启动探测 `npx playwright --version`，失败降级为“仅静态抓取”并提示 |
| 转换 skill 依赖外部二进制 | 首次调用探测 pandoc/python，缺则给安装命令，不静默失败 |

## 7. 提交前待实测清单（必须补真实输出与截图）

| 编号 | 场景 | 命令/操作 | 期望观测 | 截图 |
|---|---|---|---|---|
| M1 | 基线 | `git rev-parse HEAD`、`git status --short` | 记录 commit 与是否干净 | — |
| M2 | 现状 | 启动 `pi`，看横幅与 `/reload`、`/session` | 实际加载的扩展/skill 数量 | S0 |
| M3 | S1 | 装 `pi-subagents`，派 3 个只读 reviewer；再派 5 个 | 3 条状态行、runId、耗时；第 4/5 个排队 | S1 |
| M4 | S2 | 项目 `.mcp.json` 接 filesystem，`/mcp`、`pi mcp list` | connected、工具列表、错误退出码 | S2 |
| M5 | S3 | 长任务中 `/new` 或另开终端 | 证明主任务被打断/上下文丢失 | S3 |
| M6 | S4 | 模糊需求直接对话 | 统计未确认即改文件的次数 | S4 |
| M7 | S5 | 连续 5 轮手动提醒同一目标 | 记录第几轮开始偏离 | S5 |
| M8 | S6 | 流程中途 Ctrl+C 后 `/resume` | 是否说清停在哪一步 | S6 |
| M9 | S7 | `pi-web-access` 抓登录页 | 抓取失败/无 JS 渲染的证据 | S7 |
| M10 | S8 | `read report.docx` | 报错或仅元信息 | S8 |

## 7. 一句话总结

> 我们的目标不是“再造一个 Pi”，而是把 Pi 从“能聊能改代码”推到“可编排、可管控、可长跑”：6 个插件补编排与管控，2 个 skill 补外部世界入口；全部走扩展接口，不改核心，保证课程 03–05 的基线可复现。