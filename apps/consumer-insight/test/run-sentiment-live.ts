/** Run explicitly against a local OpenAI-compatible server after building the Pi AI workspace. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { it } from "node:test";
import { createModels, createProvider, envApiKeyAuth, type Model } from "@earendil-works/pi-ai";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { analyzeSentiment, createPiSentimentModel, type Review, saveSentimentResults } from "../src/sentiment.ts";
import samples from "./fixtures/sentiment-manual.json" with { type: "json" };

it("analyzes reviews through a live local Pi provider", { skip: process.env.ABSA_LIVE !== "1" }, async () => {
	const outputPath = process.env.ABSA_OUTPUT;
	const reviewsPath = process.env.ABSA_INPUT;
	const id = process.env.ABSA_MODEL_ID;
	if (!outputPath || !id || !process.env.ABSA_LOCAL_KEY) {
		throw new Error(
			"Set ABSA_MODEL_ID and ABSA_LOCAL_KEY, set ABSA_OUTPUT, and optionally set ABSA_INPUT to a normalized Review[] JSON path",
		);
	}
	const maxTokens = Number(process.env.ABSA_MAX_TOKENS ?? 1024);
	if (!Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > 8192)
		throw new Error("ABSA_MAX_TOKENS must be between 1 and 8192");
	const model: Model<"openai-completions"> = {
		id,
		name: id,
		provider: "local-absa",
		api: "openai-completions",
		baseUrl: process.env.ABSA_BASE_URL ?? "http://127.0.0.1:8080/v1",
		reasoning: false,
		input: ["text"],
		contextWindow: 8192,
		maxTokens,
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		samplingParams: { temperature: 0 },
		compat: { supportsDeveloperRole: false, supportsStore: false },
	};
	const registry = createModels();
	registry.setProvider(
		createProvider({
			id: model.provider,
			baseUrl: model.baseUrl,
			models: [model],
			api: openAICompletionsApi(),
			auth: { apiKey: envApiKeyAuth("Local server credential", ["ABSA_LOCAL_KEY"]) },
		}),
	);
	const reviews: Review[] = reviewsPath
		? JSON.parse(await readFile(reviewsPath, "utf8"))
		: samples.map((s) => s.review);
	const results = await analyzeSentiment(reviews, createPiSentimentModel(registry, model, "json-schema"));
	await saveSentimentResults(outputPath, results);
	const failures = results.filter((row) => row.status === "failed").length;
	console.log(
		`${id}: ${results.length - failures}/${results.length} reviews passed validation; saved to ${outputPath}`,
	);
	if (!reviewsPath) {
		const labels = (rows: { aspect: string; sentiment: string }[]) =>
			rows.map(({ aspect, sentiment }) => `${aspect}/${sentiment}`).sort();
		const mismatches = samples.filter((sample, index) => {
			const result = results[index];
			return (
				result.status !== "ok" || JSON.stringify(labels(result.aspects)) !== JSON.stringify(labels(sample.expected))
			);
		});
		console.log(`Exact human label matches: ${samples.length - mismatches.length}/${samples.length}`);
		assert.deepEqual(
			mismatches.map((sample) => sample.review.id),
			[],
			"Reviews differing from human labels",
		);
	}
	assert.equal(failures, 0, "Inspect failed reviews in the saved JSON");
});
