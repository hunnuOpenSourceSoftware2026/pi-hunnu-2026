// #2 Pi 只负责注册工具和提供会话模型。业务代码可在不启动 Pi 的情况下测试。
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { createPiSentimentModel } from "../../../apps/consumer-insight/src/sentiment.ts";
import { ReviewWorkflow } from "../../../apps/consumer-insight/src/workflow.ts";

const dataset = Type.Object({
	datasetId: Type.String({ minLength: 1, description: "本次 load_reviews 返回的完整 datasetId" }),
});

function reply(details: object) {
	return { content: [{ type: "text" as const, text: JSON.stringify(details) }], details };
}

export default function consumerInsight(pi: ExtensionAPI) {
	let workflow = new ReviewWorkflow();
	pi.on("session_start", () => {
		workflow = new ReviewWorkflow();
	});

	pi.registerTool({
		name: "load_reviews",
		label: "导入美妆评论",
		description: "读取项目内的 CSV 或 JSON 评论，清洗、去重并返回基础统计和新的 datasetId。替换上一次导入。",
		promptSnippet: "导入美妆评论并计算评分统计",
		promptGuidelines: [
			"用户要求美妆评论分析或洞察报告时，依次调用 load_reviews、analyze_sentiment、mine_insights、generate_report。",
			"后三步复用首次返回的 datasetId。仅请求基础统计时只调用第一步。出现错误时停止并说明原因。",
			"报告中说明覆盖率和失败数。痛点不足三项时不补造。返回原样的报告路径。",
		],
		executionMode: "sequential",
		parameters: Type.Object({ path: Type.String({ minLength: 1, description: "评论文件路径，相对于当前项目" }) }),
		async execute(_call, { path }, signal, _update, ctx) {
			return reply(await workflow.load(ctx.cwd, path, signal));
		},
	});

	pi.registerTool({
		name: "analyze_sentiment",
		label: "分析属性情感",
		description: "对已导入的评论逐条调用当前 Pi 模型，提取属性、情感和原文证据。重复调用复用结果。",
		promptSnippet: "按评论提取美妆属性情感与证据",
		executionMode: "sequential",
		parameters: dataset,
		async execute(_call, { datasetId }, signal, _update, ctx) {
			if (!ctx.model) throw new Error("请先通过 /model 选择分析模型。");
			const model = createPiSentimentModel(ctx.modelRegistry, ctx.model);
			return reply(await workflow.analyze(datasetId, model, signal));
		},
	});

	pi.registerTool({
		name: "mine_insights",
		label: "校验证据并归纳痛点",
		description: "在情感分析后校验证据，统计关注度和覆盖率，按唯一评论数返回最多三个痛点。",
		promptSnippet: "统计产品属性与消费者痛点",
		executionMode: "sequential",
		parameters: dataset,
		async execute(_call, { datasetId }, signal) {
			return reply(await workflow.mine(datasetId, signal));
		},
	});

	pi.registerTool({
		name: "generate_report",
		label: "保存消费者洞察报告",
		description: "在痛点分析后保存中文 Markdown 报告和两份 JSON 到 .artifacts 下，返回报告路径。",
		promptSnippet: "保存美妆洞察报告",
		executionMode: "sequential",
		parameters: dataset,
		async execute(_call, { datasetId }, signal) {
			return reply(await workflow.report(datasetId, signal));
		},
	});
}
