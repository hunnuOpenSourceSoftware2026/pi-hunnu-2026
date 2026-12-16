// Isolated integration entry until the team extension lands.
import { loadReviews } from "./data.ts";
import { mineInsights } from "./insights.ts";
import { saveReport } from "./report.ts";
import { analyzeSentiment } from "./sentiment.ts";

export async function runReport(input, output, model, name) {
	const data = await loadReviews(input);
	if (!data.ok) throw new Error(data.error.message);
	const analyses = await analyzeSentiment(data.reviews, model);
	const result = await mineInsights(data.reviews, analyses);
	await saveReport(output, data, result, name);
	return { result, stats: data.stats };
}

export async function mockModel(_, reviewId, excerpts) {
	if (reviewId === "demo-06") throw new Error("模拟超时");
	const rules = [
		["瓶盖松动", "包装"],
		["放包里漏液", "包装"],
		["午饭后就掉色", "持妆"],
		["价格偏高", "价格"],
		["颜色很自然", "色号"],
		["The shade looks exactly", "色号"],
	];
	const aspects = rules.flatMap(([fragment, aspect]) => {
		const i = excerpts.findIndex((s) => s.includes(fragment));
		return i < 0
			? []
			: [
					{
						aspect,
						sentiment: aspect === "色号" ? "positive" : "negative",
						evidenceId: i + 1,
					},
				];
	});
	return JSON.stringify({ reviewId, aspects });
}
