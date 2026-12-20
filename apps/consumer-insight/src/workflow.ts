// #2 只保留当前数据集。工具返回统计摘要，原文留在本次流程中用于证据校验。
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, realpath, rm, stat } from "node:fs/promises";
import { basename, isAbsolute, join, relative, resolve, sep } from "node:path";
import { loadReviews } from "./data.ts";
import { mineInsights, saveInsights } from "./insights.ts";
import { saveReport } from "./report.ts";
import { analyzeSentiment, saveSentimentResults } from "./sentiment.ts";
import type { ImportResult, InsightResult, ReviewAnalysis, SentimentModel } from "./types.ts";

interface Dataset {
	id: string;
	root: string;
	name: string;
	data: Extract<ImportResult, { ok: true }>;
}

type Stage =
	| { step: "loaded" }
	| { step: "analyzed"; analyses: ReviewAnalysis[] }
	| { step: "mined"; analyses: ReviewAnalysis[]; insights: InsightResult; report?: string };

function inside(root: string, file: string) {
	const path = relative(root, file);
	if (!path || isAbsolute(path) || path === ".." || path.startsWith(`..${sep}`)) {
		throw new Error("仅支持当前项目内的文件。");
	}
}

export class ReviewWorkflow {
	private dataset?: Dataset;
	private stage: Stage = { step: "loaded" };

	async load(cwd: string, path: string, signal?: AbortSignal) {
		// 切换失败也不可沿用上一次的数据。
		this.dataset = undefined;
		this.stage = { step: "loaded" };
		signal?.throwIfAborted();
		const root = await realpath(cwd);
		const file = await realpath(resolve(root, path));
		inside(root, file);
		if (!(await stat(file)).isFile()) throw new Error("请输入 CSV 或 JSON 文件路径。");
		const data = await loadReviews(file);
		signal?.throwIfAborted();
		if (!data.ok) {
			const line = data.error.line ? `（第 ${data.error.line} 行）` : "";
			throw new Error(`${data.error.code}${line} ${data.error.message}`);
		}
		const id = randomUUID();
		this.dataset = { id, root, name: basename(file), data };
		return { datasetId: id, stats: data.stats, warningCount: data.warnings.length };
	}

	private current(id: string) {
		if (!this.dataset || id !== this.dataset.id) throw new Error("数据集不存在或已过期，请先调用 load_reviews。");
		return this.dataset;
	}

	async analyze(id: string, model: SentimentModel, signal?: AbortSignal) {
		const { data } = this.current(id);
		signal?.throwIfAborted();
		if (this.stage.step === "loaded") {
			const rows: ReviewAnalysis[] = [];
			for (const review of data.reviews) {
				signal?.throwIfAborted();
				const [row] = await analyzeSentiment([review], model);
				signal?.throwIfAborted();
				rows.push(row);
			}
			this.current(id);
			if (!rows.some((r) => r.status === "ok")) {
				throw new Error("没有成功分析的评论，请检查模型配置或输出格式。");
			}
			this.stage = { step: "analyzed", analyses: rows };
		}
		const failed = this.stage.analyses.filter((row) => row.status === "failed").length;
		return { datasetId: id, analyzed: data.stats.total - failed, failed };
	}

	async mine(id: string, signal?: AbortSignal) {
		const { data } = this.current(id);
		signal?.throwIfAborted();
		if (this.stage.step === "loaded") throw new Error("请先调用 analyze_sentiment。");
		if (this.stage.step === "analyzed") {
			const { analyses } = this.stage;
			const insights = await mineInsights(data.reviews, analyses);
			signal?.throwIfAborted();
			this.current(id);
			this.stage = { step: "mined", analyses, insights };
		}
		const result = this.stage.insights;
		return {
			datasetId: id,
			total: result.totalReviews,
			analyzed: result.analyzedReviews,
			failed: result.failedReviews,
			coverage: result.coverageRate,
			excluded: result.validationErrors.length,
			aspects: result.aspectStats.map(({ aspect, mentionCount }) => ({ aspect, mentionCount })),
			painPoints: result.painPoints.map(({ rank, topic, count, rate }) => ({ rank, topic, count, rate })),
		};
	}

	async report(id: string, signal?: AbortSignal) {
		const { root, name, data } = this.current(id);
		const stage = this.stage;
		if (stage.step !== "mined") throw new Error("请先调用 mine_insights。");
		signal?.throwIfAborted();
		if (stage.report) return { datasetId: id, report: stage.report };
		// .artifacts 已被仓库忽略。独立目录避免覆盖已有报告或提交真实引文。
		const base = join(root, ".artifacts");
		await mkdir(base, { recursive: true });
		const parent = await realpath(base);
		inside(root, parent);
		const dir = await mkdtemp(join(parent, "consumer-insight-"));
		try {
			const path = join(dir, "report.md");
			await saveSentimentResults(join(dir, "sentiment.json"), stage.analyses);
			await saveInsights(join(dir, "insights.json"), stage.insights);
			await saveReport(path, data, stage.insights, name);
			signal?.throwIfAborted();
			this.current(id);
			stage.report = relative(root, path);
			return { datasetId: id, report: stage.report };
		} catch (error) {
			await rm(dir, { recursive: true, force: true });
			throw error;
		}
	}
}
