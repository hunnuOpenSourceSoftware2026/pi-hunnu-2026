// Issue #2：启动课程版 CLI。只有模型服务由本机模拟，工具调用和文件读写均走真实路径。
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "../../..");
const tools = ["load_reviews", "analyze_sentiment", "mine_insights", "generate_report", "read"];

interface Request {
	messages: { role: string; content: string | { text: string }[] }[];
	tools?: { function: { name: string } }[];
}

test("Pi CLI 按顺序调用四个工具后仍能读取中文文件并回复", { timeout: 60000 }, async (t) => {
	const dir = await mkdtemp(join(tmpdir(), "pi-ci-"));
	t.after(() => rm(dir, { recursive: true, force: true }));
	const agent = join(dir, "agent");
	await mkdir(agent);
	for (const file of ["reviews.json", "read-check.md"]) {
		await copyFile(join(import.meta.dirname, "fixtures", file), join(dir, file));
	}

	const results: string[] = [];
	const advertised = new Set<string>();
	const analyzed: string[] = [];
	let datasetId = "";
	let step = 0;

	// 在同一端点模拟外层工具选择和内层逐条属性提取。
	function respond(request: Request) {
		const last = request.messages.at(-1)?.content ?? "";
		const text = typeof last === "string" ? last : last.map((p) => p.text).join("");
		if (!request.tools?.length) {
			const { reviewId } = JSON.parse(text);
			analyzed.push(reviewId);
			const aspects = reviewId === "rev_j2" ? [{ aspect: "wear", sentiment: "negative", evidenceId: 1 }] : [];
			return { role: "assistant", content: JSON.stringify({ reviewId, aspects }) };
		}
		for (const tool of request.tools) advertised.add(tool.function.name);
		if (step > 0) results.push(text);
		if (step === 1) datasetId = JSON.parse(text).datasetId;
		const name = tools[step++];
		if (!name) return { role: "assistant", content: "PI_CHAT_OK" };
		const args =
			name === "load_reviews"
				? { path: "reviews.json" }
				: name === "read"
					? { path: "read-check.md" }
					: { datasetId };
		return {
			role: "assistant",
			tool_calls: [
				{ index: 0, id: `call_${step}`, type: "function", function: { name, arguments: JSON.stringify(args) } },
			],
		};
	}

	const errors: string[] = [];
	const server = createServer(async (req, res) => {
		try {
			let body = "";
			req.setEncoding("utf8");
			for await (const chunk of req) body += chunk;
			const reply = respond(JSON.parse(body));
			const reason = reply.tool_calls ? "tool_calls" : "stop";
			res.writeHead(200, { "Content-Type": "text/event-stream" });
			for (const [delta, finish_reason] of [
				[reply, null],
				[{}, reason],
			]) {
				const choices = [{ index: 0, delta, finish_reason }];
				res.write(
					`data: ${JSON.stringify({ id: "local", object: "chat.completion.chunk", created: 1, model: "local", choices })}\n\n`,
				);
			}
			res.end("data: [DONE]\n\n");
		} catch (error) {
			errors.push(String(error));
			res.writeHead(400).end();
		}
	});
	server.listen(0, "127.0.0.1");
	await once(server, "listening");
	t.after(() => {
		server.close();
		server.closeAllConnections();
	});
	const address = server.address();
	assert.ok(address && typeof address !== "string");
	const offline = {
		baseUrl: `http://127.0.0.1:${address.port}/v1`,
		api: "openai-completions",
		apiKey: "fixture",
		models: [{ id: "local" }],
	};
	await writeFile(join(agent, "models.json"), JSON.stringify({ providers: { offline } }));
	const env: NodeJS.ProcessEnv = { PI_CODING_AGENT_DIR: agent, PI_SKIP_VERSION_CHECK: "1", NO_PROXY: "127.0.0.1" };
	for (const key of ["PATH", "SystemRoot", "TEMP", "TMP", "HOME", "USERPROFILE", "COMSPEC", "PATHEXT"]) {
		if (process.env[key]) env[key] = process.env[key];
	}
	const args = [
		"--import",
		pathToFileURL(join(root, "packages/coding-agent/src/experimental/source-resolver.ts")).href,
		join(root, "packages/coding-agent/src/cli.ts"),
		"-na",
		"-ne",
		"-nc",
		"-ns",
		"-np",
		"--no-session",
		"--tools",
		tools.join(","),
		"-e",
		join(root, ".pi/extensions/consumer-insight/index.ts"),
		"--provider",
		"offline",
		"--model",
		"local",
		"-p",
		"分析 reviews.json 的美妆评论，生成报告，然后读取 read-check.md 并打个招呼。",
	];
	const child = spawn(process.execPath, args, {
		cwd: dir,
		env,
		timeout: 45000,
		stdio: ["ignore", "pipe", "pipe"],
	});
	let output = "";
	for (const stream of [child.stdout, child.stderr]) {
		stream.setEncoding("utf8");
		stream.on("data", (chunk) => {
			output += chunk;
		});
	}
	const [code] = await once(child, "close");
	assert.deepEqual(errors, []);
	assert.equal(code, 0, output);
	assert.match(output, /PI_CHAT_OK/);
	for (const name of tools) assert.ok(advertised.has(name), name);
	assert.deepEqual(analyzed, ["rev_j1", "rev_j2"]);
	assert.equal(JSON.parse(results[0]).stats.total, 2);
	assert.equal(JSON.parse(results[1]).analyzed, 2);
	assert.equal(JSON.parse(results[2]).painPoints[0].count, 1);
	const report = await readFile(join(dir, JSON.parse(results[3]).report), "utf8");
	assert.match(report, /Fades after one coffee/);
	assert.match(results[4], /中文读取校验 · 42/);
});
