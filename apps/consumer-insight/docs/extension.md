# ConsumerInsight 扩展与联调（Issue #2）

在仓库根目录运行课程版 Pi。首次使用需按仓库说明安装依赖并准备模型目录。项目被信任后，Pi 会自动发现 `.pi/extensions/consumer-insight/index.ts`。若当前会话已经打开，可用 `/reload` 重新加载。

## 两条评论的演示

在 PowerShell 中执行 `.\pi-test.ps1`。也可以在仓库根目录显式加载扩展。

```powershell
.\pi-test.ps1 -ne -e .pi/extensions/consumer-insight/index.ts
```

显式加载时，`-ne` 关闭自动发现，`-e` 指定本次使用的入口。用 `/model` 选择可用模型。先用仓库自带的合成样本。

> 请分析 apps/consumer-insight/test/fixtures/reviews.json 的美妆评论，使用 ConsumerInsight 的四个工具生成中文洞察报告，告诉我分析覆盖率、痛点和报告路径。

导入结果应为 2 条有效评论、1 款商品、平均 4 星。真实模型的属性判断可不同。打开报告核对引文、完整评论 ID 和覆盖率，再输入以下两条请求。

> 用 read 工具读取 apps/consumer-insight/test/fixtures/read-check.md 的前三行。

> 你好，请只用一句话介绍一下自己，不调用工具。

read 应返回“中文读取校验 · 42”，不含第四行。普通会话应直接回复。再请另一位组员独立运行并在 PR 记录提交号、模型、工具执行顺序和结果。

## 代码与调用约定

课程版 `packages/coding-agent/src/core/extensions/loader.ts` 在扩展加载时登记工具，`types.ts` 中的 ToolDefinition 定义执行参数。入口读取当前工作目录、模型和模型注册表。业务层位于 `apps/consumer-insight/src/workflow.ts`，不改 Pi 核心。三个模块从 `src/types.ts` 共享评论与情感类型，原有模块继续导出对应类型。

| 工具 | 输入 | 结果 |
| --- | --- | --- |
| load_reviews | path | 仅接受项目内 CSV 或 JSON。返回 datasetId、评分统计和警告数 |
| analyze_sentiment | datasetId | 逐条调用当前模型，返回成功数和失败数 |
| mine_insights | datasetId | 验证引文，按唯一评论数排名，返回覆盖率、属性提及数和至多三个痛点 |
| generate_report | datasetId | 保存 report.md、sentiment.json、insights.json，返回报告相对路径 |

一次会话只维护一个数据集。重新导入、切换会话或重载扩展后旧 ID 失效。已成功的步骤可复用，需换模型或重试失败行时重新导入。取消在相邻评论之间生效。全部分析失败会阻止报告生成，部分失败会在报告中注明。分母为清洗后的有效评论数。

分析会向当前模型提供方发送对应评论的 ID、原文和分段，可能产生费用。只使用允许发送的数据。结果写入项目已有忽略规则覆盖的 `.artifacts/consumer-insight-*/`，可能含原文，请勿提交。仅做基础统计时可明确要求只调用 load_reviews。

## 离线测试

在仓库根目录执行。CLI 测试用临时目录和本机模拟服务，不需要真实密钥。

```powershell
node --conditions=source --test --test-reporter=spec apps/consumer-insight/test/workflow.test.ts apps/consumer-insight/test/extension.test.ts
npm run check -w @consumer-insight/core
```

CLI 测试检查工具注册、调用顺序、模型适配、报告证据、中文读取和普通回复。模拟服务固定了工具选择，真实模型能否根据自然语言自行选对工具需要另行实测。原有 integration/extension.mjs 只供旧测试使用，不要与正式入口同时加载。
