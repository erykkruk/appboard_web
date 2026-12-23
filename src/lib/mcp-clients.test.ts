import { describe, expect, test } from "bun:test";

import { KEY_PLACEHOLDER, mcpClients } from "@/lib/mcp-clients";

const URL_ = "https://panel.example/mcp";
const KEY = "ab_test-key_123";

const codes = (id: string, key = KEY) =>
	mcpClients(URL_, key)
		.find((client) => client.id === id)
		?.steps.flatMap((step) => step.code ?? []) ?? [];

describe("mcpClients", () => {
	test("Claude Code: the header comes last, it takes every word after it", () => {
		expect(codes("claude-code")).toEqual([
			`claude mcp add --transport http --scope user appboard ${URL_} --header "Authorization: Bearer ${KEY}"`,
			"claude mcp remove --scope user appboard",
		]);
	});

	test("Claude: the key alone for one dialog, with Bearer for the other", () => {
		expect(codes("claude")).toEqual([URL_, KEY, `Bearer ${KEY}`]);
	});

	test("Claude: the link carries the address of the panel and never the key", () => {
		const links = mcpClients(URL_, KEY).flatMap((client) =>
			client.steps.flatMap((step) => step.link?.href ?? []),
		);
		expect(links).toHaveLength(1);
		const link = new URL(links[0]);
		expect(link.origin).toBe("https://claude.ai");
		expect(link.searchParams.get("connectorUrl")).toBe(URL_);
		expect(links[0]).not.toContain(KEY);
	});

	test("Codex: a table for config.toml", () => {
		expect(codes("codex")).toEqual([
			`[mcp_servers.appboard]\nurl = "${URL_}"\nhttp_headers = { "Authorization" = "Bearer ${KEY}" }`,
		]);
	});

	test("Grok Build: a file for the app and a command for the terminal", () => {
		const [file, command] = codes("grok-build");
		expect(JSON.parse(file)).toEqual({
			mcpServers: {
				appboard: { headers: { Authorization: `Bearer ${KEY}` }, url: URL_ },
			},
		});
		expect(command).toBe(
			`grok mcp add --transport http appboard ${URL_} --header "Authorization: Bearer ${KEY}"`,
		);
	});

	test("VS Code: a file with the type and the tools", () => {
		expect(JSON.parse(codes("vscode")[0])).toEqual({
			mcpServers: {
				appboard: {
					headers: { Authorization: `Bearer ${KEY}` },
					tools: ["*"],
					type: "http",
					url: URL_,
				},
			},
		});
	});

	test("Other: the address and the header", () => {
		expect(codes("other")).toEqual([URL_, `Authorization: Bearer ${KEY}`]);
	});

	test("every client shows the placeholder when there is no key", () => {
		for (const { id } of mcpClients(URL_, KEY_PLACEHOLDER)) {
			expect(codes(id, KEY_PLACEHOLDER).join("\n")).toContain(KEY_PLACEHOLDER);
		}
	});
});
