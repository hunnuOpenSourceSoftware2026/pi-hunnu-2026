import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { Api, Context, Model, Models } from "@earendil-works/pi-ai";
import { beautyAspects, evidenceExcerpts, sentimentOutputSchema, sentimentPrompt } from "./prompts.ts";

// Compatible with the team contract until Issue #2 provides the shared module.
export interface Review {
	id: string;
	productId: string;
	productName: string;
	content: string;
	rating?: number;
	timestamp?: string;
	verifiedPurchase?: boolean;
}

export interface AspectSentiment {
	reviewId: string;
	aspect: string;
	sentiment: "positive" | "neutral" | "negative";
	evidence: string;
}

export type ReviewAnalysis =
	| { reviewId: string; status: "ok"; aspects: AspectSentiment[] }
	| {
			reviewId: string;
			status: "failed";
			code: "empty-content" | "model-error" | "invalid-json" | "invalid-output";
			reason: string;
	  };

export type SentimentModel = (request: Context, reviewId: string, excerpts: readonly string[]) => Promise<string>;

/** Bind to ctx.modelRegistry and ctx.model. Select json-schema on endpoints supporting OpenAI response_format. */
export function createPiSentimentModel(
	registry: Pick<Models, "complete">,
	model: Model<Api>,
	format: "prompt" | "json-schema" = "prompt",
): SentimentModel {
	return async (request, reviewId, excerpts) => {
		const responseFormat =
			format === "json-schema"
				? {
						type: "json_schema",
						json_schema: { name: "absa", strict: true, schema: sentimentOutputSchema(reviewId, excerpts) },
					}
				: undefined;
		const reply = await registry.complete(model, request, {
			maxTokens: Math.min(2048, model.maxTokens),
			...(responseFormat && { samplingParams: { response_format: responseFormat } }),
		});
		if (reply.stopReason !== "stop") {
			throw new Error(reply.errorMessage || `Pi model stopped with reason: ${reply.stopReason}`);
		}
		return reply.content
			.filter((block) => block.type === "text")
			.map((block) => block.text)
			.join("");
	};
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

const allowedAspects: ReadonlySet<string> = new Set(beautyAspects);

function validateOutput(review: Review, value: unknown): AspectSentiment[] {
	if (!isObject(value) || value.reviewId !== review.id) {
		throw new Error("reviewId must match the complete input ID");
	}
	if (!Array.isArray(value.aspects) || Object.keys(value).length !== 2) {
		throw new Error("Expected exactly reviewId and an aspects array");
	}
	return value.aspects.map((row: unknown, i: number) => {
		if (!isObject(row) || Object.keys(row).length !== 3) {
			throw new Error(`aspects[${i}] must contain exactly aspect, sentiment and evidence`);
		}
		const { aspect, sentiment, evidence } = row;
		if (typeof aspect !== "string" || !allowedAspects.has(aspect)) {
			throw new Error(`aspects[${i}].aspect is outside the allowed beauty attributes`);
		}
		if (sentiment !== "positive" && sentiment !== "neutral" && sentiment !== "negative") {
			throw new Error(`aspects[${i}].sentiment is invalid`);
		}
		if (typeof evidence !== "string" || !evidence.trim() || !review.content.includes(evidence)) {
			throw new Error(`aspects[${i}].evidence must be a nonblank exact substring of content`);
		}
		return { reviewId: review.id, aspect, sentiment, evidence };
	});
}

async function analyzeReview(review: Review, complete: SentimentModel): Promise<ReviewAnalysis> {
	const reviewId = review.id;
	const excerpts = evidenceExcerpts(review.content);
	if (!excerpts.length) return { reviewId, status: "failed", code: "empty-content", reason: "Review content is blank" };
	let response: string;
	try {
		response = await complete(
			{
				systemPrompt: sentimentPrompt,
				messages: [
					{
						role: "user",
						content: `请提取下列评论中所有产品属性各自的情感和原文证据。\n${JSON.stringify({ reviewId, content: review.content, excerpts })}`,
						timestamp: Date.now(),
					},
				],
			},
			reviewId,
			excerpts,
		);
	} catch (error) {
		return {
			reviewId,
			status: "failed",
			code: "model-error",
			reason: error instanceof Error ? error.message : "Model request failed",
		};
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(response);
	} catch {
		return { reviewId, status: "failed", code: "invalid-json", reason: "Model response is not valid JSON" };
	}
	try {
		return { reviewId, status: "ok", aspects: validateOutput(review, parsed) };
	} catch (error) {
		return {
			reviewId,
			status: "failed",
			code: "invalid-output",
			reason: error instanceof Error ? error.message : "Invalid model response",
		};
	}
}

/** Return one outcome per input, in order. A failed review contributes no assertions. */
export async function analyzeSentiment(
	reviews: readonly Review[],
	complete: SentimentModel,
): Promise<ReviewAnalysis[]> {
	const results: ReviewAnalysis[] = [];
	for (const review of reviews) {
		results.push(await analyzeReview(review, complete));
	}
	return results;
}

/** Replace the JSON file only after the entire batch has been written. */
export async function saveSentimentResults(path: string, results: readonly ReviewAnalysis[]): Promise<void> {
	await mkdir(dirname(path), { recursive: true });
	const temporary = `${path}.${randomUUID()}.tmp`;
	try {
		await writeFile(temporary, `${JSON.stringify(results, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
		await rename(temporary, path);
	} finally {
		await rm(temporary, { force: true });
	}
}
