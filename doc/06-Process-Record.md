# 实践课 6 实现过程与截图记录（接力填写）

> 配套需求文档：[06-Pi-Agent-plugin-proposal.md](06-Pi-Agent-plugin-proposal.md)
> 用途：小组 4 人按 S1–S8 接力开发时，每个人在自己负责的小节里留下**可复核的过程证据**（命令、输出、截图），最后拼成一份完整交付记录。

## 0. 填写规则

1. **一节一人**：只填自己负责的小节（见总表），不要改别人已填的内容；需要修正就在文末「修订记录」追加一行。
2. **先做后填**：每完成一个可演示的步骤就立刻补表并在本地 commit，不要攒到最后一次性补写；事后回忆的内容不算证据。
3. **截图命名**：`S<需求号>-<序号>-<要点>.png`，统一放在 `doc/pictures/`，例如 `S1-1-parallel-3-subagents.png`。截图里必须能看到**当前分支、命令或 TUI 状态**三者之一，纯结果窗口无效。
4. **"实际输出"列不许写"成功/正常"**：粘贴关键几行原文（报错要整段），或写清"退出码 0，输出共 N 行，关键行为……"。
5. **本地多提交，最后推一次**：本地按步骤 commit（`feat(subagents): …` / `docs(06): …`，正文带 `Refs #<任务 Issue>`），**全程不推送**；两条需求都自测通过后，才一次性 `git push` 并提**一个** PR（流程见 0.1）。
6. **状态图例**：☐ 未开始 · ◐ 进行中 · ☑ 本地自测通过 · ✔ 已合并 main。

### 0.1 本地做完两个需求 → 一次推送 → 一个 PR

1. 从 `origin/main` 切一条**个人分支**（如 `zhangjiayao-A`），自己负责的两条需求都在这条分支上做；
2. 本地自由 commit（每完成一步一次），**不 push、不开 PR**；
3. 两条需求都满足下方「本地完成标准」后，先 `git fetch origin` + `git rebase origin/main`；
4. 一次性 `git push -u origin <个人分支>`；
5. 在小组仓库提**一个** PR，标题覆盖两条需求，正文分两段各写演示路径与 Refs；
6. 约另一位组员 review，合并后删分支。

**本地完成标准（两条都满足才允许推送）**：

| 检查项 | 通过标准 |
|---|---|
| 功能 1 | 一句话触发 → 可见效果，截图齐全 |
| 功能 2 | 一句话触发 → 可见效果，截图齐全 |
| 过程记录 | 两节表格填完，"实际输出"有原文，截图文件名与占位一致 |
| 构建 | `npm run build` 退出码 0 |
| 回归 | 功能 2 完成后重跑功能 1 的演示，仍通过（同一进程内先测 2 再测 1） |

> 中途改坏了不要靠 push 备份，用本地 commit 或 `git stash`；确需远程备份就推到个人分支但**不开 PR**，下次推送继续用同一条分支。

## 1. 接力总表（每完成一步就更新本表）

| 需求 | 负责人 | 个人分支 | 状态 | 截图数 | 关联任务 Issue | PR（每人 1 个） |
|---|---|---|---|---|---|---|
| 基线取证 | 张家尧A | `zhangjiayao-A` | ◐ | 2（S0-1、S0-2） | #__ | — |
| S1 sub-agents | 张家尧A | `zhangjiayao-A` | ☐ | 0 | #__ | #__ |
| S2 MCP 增强 | 张家尧A | `zhangjiayao-A` | ☐ | 0 | #__ | 同 S1（合并为 1 个） |
| S3 btw 旁路对话 | 郭夏琪B | `guoxiaqi-B` | ☐ | 0 | #__ | #__ |
| S4 plan mode | 郭夏琪B | `guoxiaqi-B` | ☐ | 0 | #__ | 同 S3（合并为 1 个） |
| S5 goal 多轮目标 | 周丽C | `zhouli-C` | ☐ | 0 | #__ | #__ |
| S6 dynamic workflows | 周丽C | `zhouli-C` | ☐ | 0 | #__ | 同 S5（合并为 1 个） |
| S7 skill: playwright-cli | 阳凌杰D | `yanglingjie-D` | ☐ | 0 | #__ | #__ |
| S8 skill: markdown-converter | 阳凌杰D | `yanglingjie-D` | ☐ | 0 | #__ | 同 S7（合并为 1 个） |
| 集成验收（8 项同装） | 全员 | `main` | ☐ | 0 | #__ | — |

## 2. 基线（开工前统一填写一次）

| 项 | 值 | 取证命令 |
|---|---|---|
| 基线 commit | `c3cc91632d0a1950fb122605b190233f2aa0006e` | `git rev-parse HEAD` |
| 工作区状态 | （无输出=干净） | `git status --short` |
| 启动方式（必须用源码版） | `node packages/coding-agent/dist/cli.js` | 见附录 A |
| 扩展/ skill 初始数量 | 0 / 0 | `/reload` 后看列表 |

现状截图（已归档）：

![S0-1 启动横幅与版本](pictures/S0-1.png)

![S0-2 初始扩展与命令列表](pictures/S0-2.png)

---

## 3. S1 sub-agents 并行子代理

**元信息**：负责人 张家尧A ｜ 个人分支 `zhangjiayao-A`（S1+S2 共一条，最后 1 个 PR） ｜ 落点 `.pi/extensions/subagents/` ｜ 关联 Issue #__

**目标（一句话）**：一次任务里并行派发 3 个只读子代理，主代理汇总后继续；TUI 出现 3 条子代理状态行。

### 3.1 实现步骤

| # | 日期 | 执行人 | 命令 / 改动文件 | 预期 | 实际输出（关键行） | 截图 |
|---|---|---|---|---|---|---|
| 1 | | | 新建 `types.ts`：子任务、结果、状态字段 | 类型可编译 | | — |
| 2 | | | 注册 `spawn_subagent` / `collect_subagent` 工具 | `/reload` 后工具列表可见 | | S1-1 |
| 3 | | | 子 loop 只读工具白名单（read/grep/find/ls） | 子代理调用 write 被拒 | | S1-2 |
| 4 | | | 并发上限 3 + 排队 | 第 4 个任务排队不报错 | | S1-3 |
| 5 | | | 结果结构化 JSON + 主代理摘要注入 | 汇总报告含 3 段来源 | | S1-4 |
| 6 | | | 单代理对照计时 | 记录两次总耗时 | | S1-5 |

### 3.2 代码改动清单

| 文件 | 改动摘要 | 行数 | commit |
|---|---|---|---|
| `.pi/extensions/subagents/types.ts` | | | |
| `.pi/extensions/subagents/index.ts` | | | |

### 3.3 截图证明

![S1-1 三个子代理并行状态行](pictures/S1-1-parallel-3-subagents.png)

![S1-2 子代理写操作被拒](pictures/S1-2-subagent-write-denied.png)

![S1-3 第 4 个子代理排队](pictures/S1-3-queue-over-limit.png)

![S1-4 主代理合并报告](pictures/S1-4-merged-report.png)

![S1-5 单代理与并行耗时对照](pictures/S1-5-timing-compare.png)

### 3.4 验收

- [ ] 正常：一句话触发 3 子代理 → 3 条状态行 → 合并报告
- [ ] 边界：超过并发上限排队；子代理超时被取消且主代理收到原因
- [ ] 回归：`npm run build` 通过；9 个内置工具与 `/compact` 不受影响

**证据**：

### 3.5 交接 / 已知问题

- 给下一位的接口约定：
- 未解决：

---

## 4. S2 MCP 增强（管理面，不改协议层）

**元信息**：负责人 张家尧A ｜ 个人分支 `zhangjiayao-A`（S1+S2 共一条，最后 1 个 PR） ｜ 落点 `.pi/extensions/mcp-plus/` ｜ 关联 Issue #__

**目标**：`/mcp` 列表显示每个 server 的状态、工具数、最近一次调用耗时；支持按会话临时禁用单个工具。

### 4.1 实现步骤

| # | 日期 | 执行人 | 命令 / 改动文件 | 预期 | 实际输出（关键行） | 截图 |
|---|---|---|---|---|---|---|
| 1 | | | 复用一个官方 filesystem MCP 配置 | 连接成功 | | S2-1 |
| 2 | | | `registerCommand("mcp-plus")` 列表渲染 | 状态/工具数/耗时可见 | | S2-2 |
| 3 | | | 工具级开关（会话内） | 关闭后工具从列表消失 | | S2-3 |
| 4 | | | 健康检查与失败重试 | 断网时给明确提示 | | S2-4 |

### 4.2 代码改动清单

| 文件 | 改动摘要 | 行数 | commit |
|---|---|---|---|
| `.pi/extensions/mcp-plus/index.ts` | | | |

### 4.3 截图证明

![S2-1 接入官方 filesystem MCP](pictures/S2-1-filesystem-mcp-connected.png)

![S2-2 /mcp 状态与工具数](pictures/S2-2-mcp-status-list.png)

![S2-3 单工具临时禁用](pictures/S2-3-tool-toggle.png)

![S2-4 健康检查失败提示](pictures/S2-4-health-check-fail.png)

### 4.4 验收

- [ ] 正常：`/mcp` 能列出内置 MCP 与本插件管理的 server，且不重复注册
- [ ] 边界：server 未启动/超时，列表显示 failed 并给重试命令
- [ ] 回归：原有 `/mcp`、`docs/mcp.md` 行为不变

**证据**：

### 4.5 交接 / 已知问题

- 与内置 `src/extensions/mcp/` 的边界：
- 未解决：

---

## 5. S3 btw 旁路对话

**元信息**：负责人 郭夏琪B ｜ 个人分支 `guoxiaqi-B`（S3+S4 共一条，最后 1 个 PR） ｜ 落点 `.pi/extensions/btw/` ｜ 关联 Issue #__

**目标**：主任务运行中开隔离旁路会话，答完即走，不污染主上下文。

### 5.1 实现步骤

| # | 日期 | 执行人 | 命令 / 改动文件 | 预期 | 实际输出（关键行） | 截图 |
|---|---|---|---|---|---|---|
| 1 | | | 第二个 agent loop 实例 + 独立 JSONL | 两路互不阻塞 | | S3-1 |
| 2 | | | `/btw <问题>` 命令与快捷键 | 面板独立滚动 | | S3-2 |
| 3 | | | 独立 token 计量显示 | 主/旁 token 分开 | | S3-3 |
| 4 | | | 可选"`合并回主会话`"入口 | 不点则主历史无记录 | | S3-4 |

### 5.2 代码改动清单

| 文件 | 改动摘要 | 行数 | commit |
|---|---|---|---|
| `.pi/extensions/btw/index.ts` | | | |

### 5.3 截图证明

![S3-1 主任务运行时开启旁路](pictures/S3-1-btw-while-running.png)

![S3-2 旁路面板独立回答](pictures/S3-2-btw-panel.png)

![S3-3 主/旁 token 分别计量](pictures/S3-3-token-split.png)

![S3-4 主会话历史未被污染](pictures/S3-4-main-context-clean.png)

### 5.4 验收

- [ ] 正常：主任务不停，旁路 1 轮内给出回答
- [ ] 边界：模型限流时旁路提示"稍后再试"，主任务不受影响
- [ ] 回归：`/new`、`/fork`、`/compact` 行为不变

**证据**：

### 5.5 交接 / 已知问题

- 未解决：

---

## 6. S4 plan mode

**元信息**：负责人 郭夏琪B ｜ 个人分支 `guoxiaqi-B`（S3+S4 共一条，最后 1 个 PR） ｜ 落点 `.pi/extensions/plan/` ｜ 关联 Issue #__

**目标**：`/plan <需求>` 进入只读规划态，输出结构化计划，`/plan approve` 后才解锁写工具。

### 6.1 实现步骤

| # | 日期 | 执行人 | 命令 / 改动文件 | 预期 | 实际输出（关键行） | 截图 |
|---|---|---|---|---|---|---|
| 1 | | | `tool_execution_start` 拦截 write/edit/bash 写操作 | 被拒且给出原因 | | S4-1 |
| 2 | | | 计划结构（文件/顺序/风险）落 `appendEntry` | 进程重启后计划还在 | | S4-2 |
| 3 | | | `/plan approve` 解锁并逐步执行 | 逐步执行有回显 | | S4-3 |
| 4 | | | 与 tool-search / codemode 共存测试 | 不误拦只读工具 | | S4-4 |

### 6.2 代码改动清单

| 文件 | 改动摘要 | 行数 | commit |
|---|---|---|---|
| `.pi/extensions/plan/index.ts` | | | |

### 6.3 截图证明

![S4-1 写工具在 plan 态被拒](pictures/S4-1-write-denied.png)

![S4-2 结构化计划输出](pictures/S4-2-plan-output.png)

![S4-3 approve 后执行](pictures/S4-3-after-approve.png)

![S4-4 只读工具未被误拦](pictures/S4-4-readonly-ok.png)

### 6.4 验收

- [ ] 正常：模糊需求先出计划，未 approve 前 0 次文件写入
- [ ] 边界：approve 中途取消，状态回退且可重新 approve
- [ ] 回归：非 plan 态写工具正常

**证据**：

### 6.5 交接 / 已知问题

- 未解决：

---

## 7. S5 goal 多轮目标

**元信息**：负责人 周丽C ｜ 个人分支 `zhouli-C`（S5+S6 共一条，最后 1 个 PR） ｜ 落点 `.pi/extensions/goal/` ｜ 关联 Issue #__

**目标**：`/goal set` 后每轮自动对照目标推进，`/compact` 后目标仍可见，达成或超轮次停止并汇总。

### 7.1 实现步骤

| # | 日期 | 执行人 | 命令 / 改动文件 | 预期 | 实际输出（关键行） | 截图 |
|---|---|---|---|---|---|---|
| 1 | | | 目标写入 session entry | 重启后可读回 | | S5-1 |
| 2 | | | `before_agent_start` 注入目标与进度 | 每轮开头带目标 | | S5-2 |
| 3 | | | `turn_end` 结算"推进/剩余差距" | 状态栏常驻 | | S5-3 |
| 4 | | | `/compact` 后校验目标仍在 | 压缩后不丢 | | S5-4 |
| 5 | | | 终止条件（达成/超轮次/连续无进展） | 自动停并汇总 | | S5-5 |

### 7.2 代码改动清单

| 文件 | 改动摘要 | 行数 | commit |
|---|---|---|---|
| `.pi/extensions/goal/index.ts` | | | |

### 7.3 截图证明

![S5-1 /goal set 与状态](pictures/S5-1-goal-set.png)

![S5-2 每轮注入目标](pictures/S5-2-inject-each-turn.png)

![S5-3 状态栏进度](pictures/S5-3-status-progress.png)

![S5-4 compact 后目标仍在](pictures/S5-4-survive-compact.png)

![S5-5 超轮次自动停止](pictures/S5-5-auto-stop.png)

### 7.4 验收

- [ ] 正常：连续 3 轮围绕同一目标推进，不跑偏
- [ ] 边界：连续两轮无进展即停止并请求人工确认
- [ ] 回归：无 goal 时行为与原版一致

**证据**：

### 7.5 交接 / 已知问题

- 未解决：

---

## 8. S6 dynamic workflows

**元信息**：负责人 周丽C ｜ 个人分支 `zhouli-C`（S5+S6 共一条，最后 1 个 PR） ｜ 落点 `.pi/extensions/workflows/` ｜ 关联 Issue #__

**目标**：`/flow run fix-tests` 串行执行"读需求 → 改代码 → 跑测试 → 失败回修"，TUI 显示步骤；中断后 `/flow resume` 从断点继续。

**范围限制**：只做串行步骤 + 单条件跳转 MVP，不做并行分支/嵌套工作流。

### 8.1 实现步骤

| # | 日期 | 执行人 | 命令 / 改动文件 | 预期 | 实际输出（关键行） | 截图 |
|---|---|---|---|---|---|---|
| 1 | | | 工作流定义格式（TS 对象：steps/onFail/retry） | 可加载并校验 | | S6-1 |
| 2 | | | 步骤状态机 + `appendEntry` 持久化 | 重启后状态可读 | | S6-2 |
| 3 | | | 步骤条渲染 | 当前步骤高亮 | | S6-3 |
| 4 | | | 测试失败 → 回跳到改代码（单条件跳转） | 跳转次数受上限约束 | | S6-4 |
| 5 | | | Ctrl+C 后 `/flow resume` | 从第 N 步继续 | | S6-5 |

### 8.2 代码改动清单

| 文件 | 改动摘要 | 行数 | commit |
|---|---|---|---|
| `.pi/extensions/workflows/index.ts` | | | |
| `.pi/extensions/workflows/types.ts` | | | |

### 8.3 截图证明

![S6-1 /flow run 启动](pictures/S6-1-flow-run.png)

![S6-2 步骤状态持久化](pictures/S6-2-state-persist.png)

![S6-3 步骤条与当前步](pictures/S6-3-step-bar.png)

![S6-4 测试失败回跳](pictures/S6-4-retry-jump.png)

![S6-5 中断后 resume](pictures/S6-5-resume.png)

### 8.4 验收

- [ ] 正常：4 步流程一次跑通，产物落盘
- [ ] 边界：回跳超过 2 次自动停止并报告；步骤超时终止
- [ ] 回归：不使用 /flow 时启动、工具、会话行为不变

**证据**：

### 8.5 交接 / 已知问题

- 未解决：

---

## 9. S7 skill: playwright-cli

**元信息**：负责人 阳凌杰D ｜ 个人分支 `yanglingjie-D`（S7+S8 共一条，最后 1 个 PR） ｜ 落点 `skills/playwright-cli/` ｜ 关联 Issue #__

**目标**：自然语言"打开 localhost:3000 登录后截图结算页"能驱动浏览器并回传截图与断言结果。

### 9.1 实现步骤

| # | 日期 | 执行人 | 命令 / 改动文件 | 预期 | 实际输出（关键行） | 截图 |
|---|---|---|---|---|---|---|
| 1 | | | `SKILL.md`（name/description + 触发词 + 用法） | `/reload` 后 skill 列表出现 | | S7-1 |
| 2 | | | `scripts/cli.mjs`：open/click/fill/screenshot/assert | 每个子命令输出 JSON | | S7-2 |
| 3 | | | 浏览器二进制与依赖探测 | 缺失时提示安装命令 | | S7-3 |
| 4 | | | 有头/无头切换与登录态传入 | 无头可跑通 | | S7-4 |

### 9.2 代码改动清单

| 文件 | 改动摘要 | 行数 | commit |
|---|---|---|---|
| `skills/playwright-cli/SKILL.md` | | | |
| `skills/playwright-cli/scripts/cli.mjs` | | | |

### 9.3 截图证明

![S7-1 skill 被 /reload 发现](pictures/S7-1-skill-loaded.png)

![S7-2 浏览器截图与断言结果](pictures/S7-2-browser-shot.png)

![S7-3 缺依赖时的安装提示](pictures/S7-3-missing-binary.png)

![S7-4 登录流程完整跑通](pictures/S7-4-login-flow.png)

### 9.4 验收

- [ ] 正常：登录 → 截图 → 断言三条命令一次完成
- [ ] 边界：页面 404/超时给出可读错误，不挂死
- [ ] 回归：不触发 skill 时 `read`/`bash` 行为不变

**证据**：

### 9.5 交接 / 已知问题

- 未解决：

---

## 10. S8 skill: markdown-converter

**元信息**：负责人 阳凌杰D ｜ 个人分支 `yanglingjie-D`（S7+S8 共一条，最后 1 个 PR） ｜ 落点 `skills/markdown-converter/` ｜ 关联 Issue #__

**目标**：`.docx/.pptx/.pdf/.xlsx` 统一转 Markdown（含表格与图片引用），转不动时明确降级提示。

### 10.1 实现步骤

| # | 日期 | 执行人 | 命令 / 改动文件 | 预期 | 实际输出（关键行） | 截图 |
|---|---|---|---|---|---|---|
| 1 | | | `SKILL.md` + 格式探测与路由表 | 四类格式各有分支 | | S8-1 |
| 2 | | | `scripts/convert.mjs` 调 pandoc/pdftotext | docx→md 表格保真 | | S8-2 |
| 3 | | | 图片抽取 + 相对路径重写 | 图片可在 md 中打开 | | S8-3 |
| 4 | | | 缺二进制降级提示 | 输出安装命令而非空文件 | | S8-4 |

### 10.2 代码改动清单

| 文件 | 改动摘要 | 行数 | commit |
|---|---|---|---|
| `skills/markdown-converter/SKILL.md` | | | |
| `skills/markdown-converter/scripts/convert.mjs` | | | |

### 10.3 截图证明

![S8-1 skill 被发现](pictures/S8-1-skill-loaded.png)

![S8-2 docx 转 md 结果](pictures/S8-2-docx-to-md.png)

![S8-3 图片与表格保留](pictures/S8-3-images-tables.png)

![S8-4 缺 pandoc 的降级提示](pictures/S8-4-degrade-hint.png)

### 10.4 验收

- [ ] 正常：docx/pdf 各转一份，Pi 能直接 `read` 生成的 md
- [ ] 边界：加密/超大文件给出明确失败原因
- [ ] 回归：不触发 skill 时普通文本读取不变

**证据**：

### 10.5 交接 / 已知问题

- 未解决：

---

## 11. 集成验收（最后一人汇总时填）

| 检查项 | 命令 / 操作 | 实际结果 | 截图 |
|---|---|---|---|
| 8 项同装后 `/reload` | | 命令/工具/skill 列表共 __ 项 | S9-1 |
| 构建 | `npm run build` | exit=__ | S9-2 |
| 冒烟 | `node packages/coding-agent/dist/cli.js -p "读取 README 第一行"` | | S9-3 |
| 回归：`/compact` | | | S9-4 |
| 回归：`pi-web-access` 搜索 | | | S9-5 |
| 单项崩溃隔离 | 故意让一个插件抛错 | 其余 7 项正常 | S9-6 |

![S9-1 八项扩展全部加载](pictures/S9-1-all-loaded.png)

![S9-2 构建通过](pictures/S9-2-build-ok.png)

![S9-3 冒烟命令输出](pictures/S9-3-smoke.png)

---


## 附录 A：环境与启动（每次实验前照抄执行）

```powershell
cd C:....\pi-hunnu-2026
git status -sb
git rev-parse HEAD
node -v
npm run build
node packages/coding-agent/dist/cli.js
```

说明：

- 必须用仓库源码构建出的 `dist/cli.js`，不要用全局 `pi`，否则测的不是小组改动。
- 构建前若要联网生成模型数据，先设代理变量；启动 Pi 前再清掉，避免 DeepSeek 接口被代理中间人导致证书错误（详见 04 报告）。
- 截图时把窗口标题或 `git status -sb` 一起截进去，便于证明是哪个分支。

## 附录 B：提交与 PR 对应关系

| 动作 | 时机 | 命令 |
|---|---|---|
| 本地提交（可多次） | 每完成一个步骤 | `git add <改动文件> doc/06-实现过程与截图记录.md doc/pictures/S1-*.png` → `git commit -m "feat(subagents): 并行派发与结果汇总\n\nRefs #12"` |
| 同步主干 | 推送前 | `git fetch origin` → `git rebase origin/main` |
| 一次推送 | 两个需求都达标后 | `git push -u origin zhangjiayao-A` |
| 一个 PR | 推送后立即 | 标题 `feat: sub-agents 并行派发 + MCP 管理面`；正文两段，各写演示路径 / Refs / 截图 |

**禁止**：

- 不要做一半就 push + 开 PR；
- 不要为两条需求开两个 PR（评审看一个整体，回归也一起验）；
- 同一分支后续修复直接追加 commit 再 push，PR 自动更新，不要关掉重开。
