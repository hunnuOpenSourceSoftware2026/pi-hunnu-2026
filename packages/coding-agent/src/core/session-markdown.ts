import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { AssistantMessage, TextContent, ToolCall, UserMessage } from "@earendil-works/pi-ai";
import { resolvePath } from "../utils/paths.ts";
import type { SessionEntry, SessionManager, SessionMessageEntry } from "./session-manager.ts";

/** Session fields rendered in the Markdown metadata block. */
export interface SessionMarkdownMeta {
	sessionId: string;
	/** ISO timestamp of the session header. */
	timestamp: string;
	cwd: string;
}

export interface SessionMarkdownOptions {
	/** Heading text; defaults to the session name, then `Session <sessionId>`. */
	title?: string;
	/** Render tool call lines for assistant messages. Defaults to true. */
	includeToolCalls?: boolean;
	/** Metadata lines. Omitted when rendering entries outside a session. */
	meta?: SessionMarkdownMeta;
}

const TOOL_ARGUMENT_LIMIT = 200;

/**
 * Render the given session branch as Markdown.
 *
 * Pure function: no file IO. Metadata lines are included only when `options.meta` is set,
 * so the same renderer can be used on a bare entry list in tests.
 */
export function renderSessionMarkdown(entries: readonly SessionEntry[], options?: SessionMarkdownOptions): string {
	const meta = options?.meta;
	const title = options?.title ?? (meta ? `Session ${meta.sessionId}` : "Session");
	const blocks: string[] = [`# ${title}`];

	if (meta) {
		blocks.push(
			[
				`- Session: ${meta.sessionId}`,
				`- Time: ${meta.timestamp}`,
				`- Cwd: ${meta.cwd}`,
				`- Entries: ${entries.length}`,
			].join("\n"),
		);
	}

	const includeToolCalls = options?.includeToolCalls !== false;
	for (const entry of entries) {
		if (entry.type === "compaction" || entry.type === "branch_summary") {
			blocks.push(`> [上下文摘要] ${firstLine(entry.summary)}`);
			continue;
		}
		if (entry.type !== "message") continue;
		const section = renderMessage(entry, includeToolCalls);
		if (section) blocks.push(section);
	}

	return `${blocks.join("\n\n")}\n`;
}

/** Render and write the current branch as Markdown; returns the resolved file path. */
export function exportSessionToMarkdown(
	sessionManager: SessionManager,
	outputPath?: string,
	options?: SessionMarkdownOptions,
): string {
	const header = sessionManager.getHeader();
	const meta: SessionMarkdownMeta = {
		sessionId: sessionManager.getSessionId(),
		timestamp: header?.timestamp ?? new Date().toISOString(),
		cwd: sessionManager.getCwd(),
	};
	const markdown = renderSessionMarkdown(sessionManager.getBranch(), {
		...options,
		title: options?.title ?? sessionManager.getSessionName() ?? `Session ${meta.sessionId}`,
		meta,
	});
	const filePath = resolvePath(
		outputPath ?? `session-${new Date().toISOString().replace(/[:.]/g, "-")}.md`,
		process.cwd(),
	);
	const dir = dirname(filePath);
	if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
	writeFileSync(filePath, markdown, "utf8");
	return filePath;
}

function renderMessage(entry: SessionMessageEntry, includeToolCalls: boolean): string | undefined {
	const message = entry.message;
	if (message.role === "user") {
		const text = extractText(message.content);
		return text ? `## 用户\n\n${text}` : undefined;
	}
	if (message.role === "assistant") {
		const text = extractText(message.content);
		const toolLines = includeToolCalls
			? message.content.filter((block): block is ToolCall => block.type === "toolCall").map(renderToolCall)
			: [];
		const parts = [text, toolLines.join("\n")].filter((part) => part.length > 0);
		return parts.length > 0 ? `## 助手\n\n${parts.join("\n\n")}` : undefined;
	}
	return undefined;
}

function extractText(content: UserMessage["content"] | AssistantMessage["content"]): string {
	if (typeof content === "string") return content;
	return content
		.filter((block): block is TextContent => block.type === "text")
		.map((block) => block.text)
		.join("\n\n");
}

function renderToolCall(call: ToolCall): string {
	const serialized = JSON.stringify(call.arguments);
	const args = serialized.length > TOOL_ARGUMENT_LIMIT ? `${serialized.slice(0, TOOL_ARGUMENT_LIMIT)}…` : serialized;
	return `- 工具调用：${call.name} ${args}`;
}

function firstLine(text: string): string {
	return text.split(/\r?\n/, 1)[0] ?? "";
}
