/** 清洗后的有效评论。content 保留原文，供引用校验。 */
export interface Review {
	id: string;
	productId: string;
	productName: string;
	content: string;
	rating?: number;
	timestamp?: string;
	verifiedPurchase?: boolean;
}

/** 证据必须是对应评论中的非空连续原文。 */
export interface AspectSentiment {
	reviewId: string;
	aspect: string;
	sentiment: "positive" | "neutral" | "negative";
	evidence: string;
}

/** 成功分析但未提取到属性时，aspects 为空数组。 */
export type ReviewAnalysis =
	| { reviewId: string; status: "ok"; aspects: AspectSentiment[] }
	| {
			reviewId: string;
			status: "failed";
			code: "empty-content" | "model-error" | "invalid-json" | "invalid-output";
			reason: string;
	  };

export type { ImportResult, ReviewStats } from "./data.ts";
export type { AspectStats, InsightResult, PainPoint } from "./insights.ts";
export type { ReportInsights } from "./report.ts";
export type { SentimentModel } from "./sentiment.ts";
