import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { Model } from "@earendil-works/pi-ai";
import { evidenceExcerpts, sentimentOutputSchema } from "../src/prompts.ts";
import { analyzeSentiment, createPiSentimentModel, saveSentimentResults } from "../src/sentiment.ts";
import fixtures from "./fixtures/sentiment-manual.json" with { type: "json" };

const { review, expected } = fixtures[0];
const valid = JSON.stringify({ reviewId: review.id, aspects: expected });

describe("ABSA contract with injected model replies (offline)", () => {
	for (const { review, expected } of fixtures) {
		it(review.id, async () => {
			const results = await analyzeSentiment([review], async (request) => {
				assert.equal(request.messages.length, 1);
				const message = request.messages[0];
				assert.equal(message.role, "user");
				assert.equal(typeof message.content, "string");
				assert.ok(
					String(message.content).endsWith(
						JSON.stringify({
							reviewId: review.id,
							content: review.content,
							excerpts: evidenceExcerpts(review.content),
						}),
					),
				);
				assert.ok(request.systemPrompt?.includes("evidence"));
				return JSON.stringify({ reviewId: review.id, aspects: expected });
			});
			assert.deepEqual(results, [
				{
					reviewId: review.id,
					status: "ok",
					aspects: expected.map((row) => ({ reviewId: review.id, ...row })),
				},
			]);
		});
	}
	const cases: [string, string, string][] = [
		["invalid JSON", "not json", "invalid-json"],
		["invalid envelope", "null", "invalid-output"],
		[
			"truncated ID even when empty",
			JSON.stringify({ reviewId: review.id.slice(0, -1), aspects: [] }),
			"invalid-output",
		],
		["missing aspects", JSON.stringify({ reviewId: review.id }), "invalid-output"],
		["aspects is not an array", JSON.stringify({ reviewId: review.id, aspects: {} }), "invalid-output"],
	];
	for (const [name, row] of Object.entries({
		"non-object": null,
		"unknown aspect": { ...expected[0], aspect: "快递" },
		"invalid polarity": { ...expected[0], sentiment: "mixed" },
		"paraphrased evidence": { ...expected[0], evidence: "a gorgeous berry color" },
		"whitespace evidence": { ...expected[0], evidence: " " },
		"missing evidence": { aspect: "色号", sentiment: "positive" },
		"non-string evidence": { ...expected[0], evidence: 3 },
		"unexpected field": { ...expected[0], reviewId: "wrong" },
	})) {
		cases.push([name, JSON.stringify({ reviewId: review.id, aspects: [...expected, row] }), "invalid-output"]);
	}
	for (const [name, response, code] of cases) {
		it(name, async () => {
			const [result] = await analyzeSentiment([review], async () => response);
			assert.equal(result.status, "failed");
			assert.equal(result.reviewId, review.id);
			assert.equal(result.code, code);
			assert.ok(result.reason);
			assert.ok(!("aspects" in result));
		});
	}
	it("records a model failure and continues with the next review", async () => {
		const failedId = "review-that-times-out";
		let calls = 0;
		const [failure, success] = await analyzeSentiment([{ ...review, id: failedId }, review], async () => {
			if (++calls === 1) throw new Error("Timed out");
			return valid;
		});
		assert.deepEqual(failure, { reviewId: failedId, status: "failed", code: "model-error", reason: "Timed out" });
		assert.equal(success.status, "ok");
	});
	it("empty input makes no calls", async () => {
		assert.deepEqual(await analyzeSentiment([], async () => assert.fail("unexpected model request")), []);
	});
	it("blank review content is recorded before calling the model", async () => {
		const [result] = await analyzeSentiment([{ ...review, content: " \n " }], async () =>
			assert.fail("unexpected call"),
		);
		assert.equal(result.status, "failed");
		assert.equal(result.code, "empty-content");
	});
	it("constrains evidence choices to original clauses and keeps prices intact", () => {
		const text = "It cost $1,299.50. 颜色很好看，但是容易掉色。";
		const excerpts = evidenceExcerpts(text);
		assert.deepEqual(excerpts, ["It cost $1,299.50.", "颜色很好看，", "但是容易掉色。"]);
		assert.ok(excerpts.every((quote) => text.includes(quote)));
		assert.deepEqual(
			sentimentOutputSchema("full-id", excerpts).properties.aspects.items.properties.evidence.enum,
			excerpts,
		);
	});
	it("passes the current review ID and selected model to Pi's structured request", async () => {
		const model: Model<"openai-completions"> = {
			id: "offline",
			name: "offline",
			api: "openai-completions",
			provider: "test",
			baseUrl: "http://localhost",
			reasoning: false,
			input: ["text"],
			contextWindow: 8192,
			maxTokens: 512,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		};
		const complete = createPiSentimentModel(
			{
				async complete(selected, request, options) {
					assert.equal(selected, model);
					assert.equal(request.messages[0].role, "user");
					assert.deepEqual(options?.samplingParams?.response_format, {
						type: "json_schema",
						json_schema: {
							name: "absa",
							strict: true,
							schema: sentimentOutputSchema(review.id, evidenceExcerpts(review.content)),
						},
					});
					throw new Error("Pi connection unavailable");
				},
			},
			model,
			"json-schema",
		);
		assert.deepEqual(await analyzeSentiment([review], complete), [
			{
				status: "failed",
				reviewId: review.id,
				code: "model-error",
				reason: "Pi connection unavailable",
			},
		]);
	});
	it("saves successes and failures as JSON and replaces an earlier batch", async () => {
		const dir = await mkdtemp(join(tmpdir(), "pi-absa-"));
		try {
			const path = join(dir, "nested", "results.json");
			const batch = [
				...(await analyzeSentiment([review], async () => valid)),
				...(await analyzeSentiment([fixtures[1].review], async () => "{")),
			];
			await saveSentimentResults(path, []);
			await saveSentimentResults(path, batch);
			assert.deepEqual(JSON.parse(await readFile(path, "utf8")), batch);
			assert.deepEqual(await readdir(join(dir, "nested")), ["results.json"]);
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});
});
