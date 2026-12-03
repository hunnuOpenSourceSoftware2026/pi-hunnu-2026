import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AssistantMessage } from "@earendil-works/pi-ai/compat";
import { afterEach, describe, expect, it } from "vitest";
import { type FileEntry, SessionManager } from "../src/core/session-manager.ts";
import { exportSessionToMarkdown, renderSessionMarkdown } from "../src/core/session-markdown.ts";
import { assistantMsg, userMsg } from "./utilities.ts";

describe("session markdown export", () => {
	const tempDirs: string[] = [];

	afterEach(() => {
		for (const dir of tempDirs.splice(0)) {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	function createSession(): { dir: string; manager: SessionManager } {
		const dir = mkdtempSync(join(tmpdir(), "pi-session-markdown-"));
		tempDirs.push(dir);
		return { dir, manager: SessionManager.inMemory(dir) };
	}

	function createToolCallSession(value: string): { dir: string; manager: SessionManager } {
		const { dir, manager } = createSession();
		const assistant: AssistantMessage = {
			...assistantMsg(""),
			content: [{ type: "toolCall", id: "call-1", name: "read", arguments: { path: value } }],
			stopReason: "toolUse",
		};
		manager.appendMessage(assistant);
		return { dir, manager };
	}

	it("exports only the title and metadata for an empty session", () => {
		const { dir, manager } = createSession();
		const file = exportSessionToMarkdown(manager, join(dir, "empty.md"));
		const lines = readFileSync(file, "utf8").trimEnd().split("\n");

		expect(lines[0]).toBe(`# Session ${manager.getSessionId()}`);
		expect(lines.slice(1)).toEqual([
			"",
			`- Session: ${manager.getSessionId()}`,
			`- Time: ${manager.getHeader()?.timestamp}`,
			`- Cwd: ${manager.getCwd()}`,
			"- Entries: 0",
		]);
	});

	it("skips non-message entries and uses the session name as the title", () => {
		const { dir, manager } = createSession();
		manager.appendModelChange("anthropic", "claude-sonnet-4-5");
		manager.appendThinkingLevelChange("high");
		manager.appendSessionInfo("交接测试");
		manager.appendMessage(userMsg("你好"));
		manager.appendMessage(assistantMsg("收到。"));

		const file = exportSessionToMarkdown(manager, join(dir, "notes.md"));
		const text = readFileSync(file, "utf8");

		expect(text).toContain("# 交接测试");
		expect(text).toContain("- Entries: 5");
		expect(text).toContain("## 用户\n\n你好");
		expect(text).toContain("## 助手\n\n收到。");
		expect(text).not.toContain("model_change");
		expect(text).not.toContain("thinking_level_change");
		expect(text.match(/^## /gm)).toHaveLength(2);
	});

	it("writes UTF-8 with LF and exactly one trailing newline", () => {
		const { dir, manager } = createSession();
		manager.appendMessage(userMsg("请总结：中文与标点不乱码。"));
		manager.appendMessage(assistantMsg("结论：正常显示。"));
		const file = exportSessionToMarkdown(manager, join(dir, "zh.md"));
		const text = readFileSync(file, "utf8");

		expect(text).toContain("中文与标点不乱码。");
		expect(text).toContain("结论：正常显示。");
		expect(text).not.toContain("\r");
		expect(text.endsWith("\n")).toBe(true);
		expect(text.endsWith("\n\n")).toBe(false);
	});

	it("truncates tool arguments longer than 200 characters", () => {
		const longValue = "x".repeat(300);
		const { dir, manager } = createToolCallSession(longValue);
		const file = exportSessionToMarkdown(manager, join(dir, "tool.md"));
		const serialized = JSON.stringify({ path: longValue });
		const line = readFileSync(file, "utf8")
			.split("\n")
			.find((candidate) => candidate.startsWith("- 工具调用：read "));

		expect(line).toBe(`- 工具调用：read ${serialized.slice(0, 200)}…`);
	});

	it("omits tool call lines when includeToolCalls is false", () => {
		const { manager } = createToolCallSession("short");
		const markdown = renderSessionMarkdown(manager.getBranch(), { includeToolCalls: false });

		expect(markdown).not.toContain("- 工具调用：");
	});

	it("creates missing output directories", () => {
		const { dir, manager } = createSession();
		const file = exportSessionToMarkdown(manager, join(dir, "nested", "deeper", "notes.md"));

		expect(existsSync(file)).toBe(true);
	});

	it("exports a session loaded from a JSONL fixture", () => {
		const dir = mkdtempSync(join(tmpdir(), "pi-session-markdown-"));
		tempDirs.push(dir);
		const fixtureText = readFileSync(
			new URL("./fixtures/session-markdown/sample-session.jsonl", import.meta.url),
			"utf8",
		);
		const sessionFile = join(dir, "sample-session.jsonl");
		writeFileSync(sessionFile, fixtureText);
		const manager = SessionManager.open(sessionFile);

		const file = exportSessionToMarkdown(manager, join(dir, "fixture.md"));
		const text = readFileSync(file, "utf8");

		expect(text).toContain("# Session fixture-session");
		expect(text).toContain("## 用户\n\n请总结 fixture 里的内容。");
		expect(text).toContain("## 助手\n\n我先读取 handoff.txt。");
		expect(text).toContain("- 工具调用：read ");
		expect(text).toContain("> [上下文摘要] 把前面的对话压缩成一句。");
		expect(text).not.toContain("细节省略。");
	});

	it("renders compaction summaries as blockquotes using the first line only", () => {
		const dir = mkdtempSync(join(tmpdir(), "pi-session-markdown-"));
		tempDirs.push(dir);
		const header = {
			type: "session" as const,
			version: 3,
			id: "s1",
			timestamp: new Date().toISOString(),
			cwd: dir,
		};
		const entries: FileEntry[] = [
			header,
			{
				type: "compaction",
				id: "c1",
				parentId: null,
				timestamp: new Date().toISOString(),
				summary: "第一行摘要\n第二行细节",
				firstKeptEntryId: "c1",
				tokensBefore: 10,
			},
		];
		const manager = SessionManager.inMemory(dir, { id: "s1" }, entries);

		const markdown = renderSessionMarkdown(manager.getBranch(), {
			meta: { sessionId: "s1", timestamp: header.timestamp, cwd: dir },
		});

		expect(markdown).toContain("> [上下文摘要] 第一行摘要");
		expect(markdown).not.toContain("第二行细节");
	});
});
