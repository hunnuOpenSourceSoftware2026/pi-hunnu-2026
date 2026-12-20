// Issue #2：使用真实的导入、情感校验、统计与报告代码，仅替换模型响应。
import assert from "node:assert/strict";
import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import type { SentimentModel } from "../src/types.ts";
import { ReviewWorkflow } from "../src/workflow.ts";

const fixture = join(import.meta.dirname, "fixtures");
const model: SentimentModel = async (_, reviewId) =>
	JSON.stringify({
		reviewId,
		aspects: [{ aspect: "持妆", sentiment: "negative", evidenceId: 1 }],
	});

test("工作流串联四个模块，保留证据，重复调用不重复计费或写报告", async (t) => {
	const dir = await mkdtemp(join(tmpdir(), "ci-workflow-"));
	t.after(() => rm(dir, { recursive: true, force: true }));
	await copyFile(join(fixture, "reviews.json"), join(dir, "input.json"));
	const flow = new ReviewWorkflow();
	const { datasetId: id, stats } = await flow.load(dir, "input.json");
	assert.equal(stats.total, 2);
	const first = await flow.analyze(id, async (request, reviewId, excerpts) =>
		reviewId === "rev_j1" ? "bad response" : model(request, reviewId, excerpts),
	);
	assert.equal(first.failed, 1);
	let calls = 0;
	await flow.analyze(id, async () => {
		calls++;
		return "{}";
	});
	assert.equal(calls, 0);
	const result = await flow.mine(id);
	assert.equal(result.coverage, 0.5);
	assert.equal(result.painPoints[0].count, 1);
	const saved = await flow.report(id);
	assert.deepEqual(await flow.report(id), saved);
	const path = join(dir, saved.report);
	assert.match(await readFile(path, "utf8"), /Fades after one coffee/);
	const rows = JSON.parse(await readFile(join(dirname(path), "sentiment.json"), "utf8"));
	assert.equal(rows[0].code, "invalid-json");
	const insights = JSON.parse(await readFile(join(dirname(path), "insights.json"), "utf8"));
	assert.deepEqual(insights.painPoints[0].evidenceIds, ["rev_j2"]);
});

test("阻止越序、跨会话、过期 ID 及错误导入后继续使用旧结果", async () => {
	const flow = new ReviewWorkflow();
	const { datasetId: id } = await flow.load(fixture, "reviews.json");
	await assert.rejects(flow.mine(id), /analyze_sentiment/);
	await assert.rejects(flow.report(id), /mine_insights/);
	await assert.rejects(new ReviewWorkflow().analyze(id, model), /load_reviews/);
	const next = await flow.load(fixture, "synthetic_reviews.csv");
	assert.equal(next.stats.total, 104);
	assert.equal(next.stats.productCount, 18);
	assert.equal(next.stats.averageRating, 3.9904);
	await assert.rejects(flow.analyze(id, model), /过期/);
	await assert.rejects(flow.load(fixture, "all-invalid.csv"), /empty-result/);
	await assert.rejects(flow.analyze(next.datasetId, model), /过期/);
	await assert.rejects(flow.load(fixture, resolve(fixture, "../../package.json")), /项目内/);
});

test("无可用分析或取消时不产生洞察，允许重新分析", async () => {
	const flow = new ReviewWorkflow();
	const { datasetId: id } = await flow.load(fixture, "reviews.json");
	await assert.rejects(
		flow.analyze(id, async () => "{}"),
		/没有成功分析/,
	);
	await assert.rejects(flow.mine(id), /analyze_sentiment/);
	const controller = new AbortController();
	let calls = 0;
	await assert.rejects(
		flow.analyze(
			id,
			async () => {
				calls++;
				controller.abort();
				return "{}";
			},
			controller.signal,
		),
		{ name: "AbortError" },
	);
	assert.equal(calls, 1);
	await assert.rejects(flow.mine(id), /analyze_sentiment/);
	assert.equal((await flow.analyze(id, model)).analyzed, 2);
});
