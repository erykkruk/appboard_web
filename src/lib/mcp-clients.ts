/**
 * How each assistant is connected to the MCP address of this panel with a fixed
 * key. The formats belong to the clients and change: check their documentation
 * before editing one.
 */

/** Stands in the snippets when no key is on the screen. */
export const KEY_PLACEHOLDER = "ab_YOUR_KEY";

const SERVER_NAME = "appboard";

export interface McpClientStep {
	/** Text to paste, shown in a box with a copy button. */
	code?: string;
	/** An address to open instead of something to paste. */
	link?: { href: string; label: string };
	text: string;
}

export interface McpClient {
	id: string;
	label: string;
	/** Connects from its own servers, so the address must be public. */
	needsPublicAddress?: boolean;
	steps: McpClientStep[];
}

const json = (value: unknown) => JSON.stringify(value, null, 2);

export function mcpClients(url: string, key: string): McpClient[] {
	const bearer = `Bearer ${key}`;
	const headers = { Authorization: bearer };

	return [
		{
			id: "claude-code",
			label: "Claude Code",
			steps: [
				{
					// `--header` takes everything after it, so it has to come last.
					code: `claude mcp add --transport http --scope user ${SERVER_NAME} ${url} --header "Authorization: ${bearer}"`,
					text: "Run this command in a terminal. Then start Claude Code again.",
				},
			],
		},
		{
			id: "claude",
			label: "Claude",
			needsPublicAddress: true,
			steps: [
				{
					link: {
						// The documented parameters. There is none for a key, and an
						// address is no place for one.
						href: `https://claude.ai/customize/connectors?${new URLSearchParams({
							connectorName: "AppBoard",
							connectorUrl: url,
							modal: "add-custom-connector",
						})}`,
						label: "Open Claude",
					},
					text: "Open the connectors in Claude, on the web or in the desktop app. Choose Add, then Add custom connector. On a Team or Enterprise plan an owner does this for everyone.",
				},
				{ code: url, text: "Paste this address and continue." },
				{
					code: key,
					text: 'Can you choose "API key"? Choose it, paste the key and send it as "Authorization: Bearer".',
				},
				{
					code: bearer,
					text: 'No "API key" there? Choose "No sign-in" and add a request header (it can be under Advanced). Its name is authorization. This is its value:',
				},
			],
		},
		{
			id: "codex",
			label: "Codex",
			steps: [
				{
					code: `[mcp_servers.${SERVER_NAME}]\nurl = "${url}"\nhttp_headers = { "Authorization" = "${bearer}" }`,
					text: "Add this to the file ~/.codex/config.toml. Then start Codex again.",
				},
			],
		},
		{
			id: "grok-build",
			label: "Grok Build (Cursor)",
			steps: [
				{
					code: json({ mcpServers: { [SERVER_NAME]: { url, headers } } }),
					text: 'Add this to the file ~/.cursor/mcp.json. If the file already has "mcpServers", add only the "appboard" part to it. Then start the app again.',
				},
				{
					code: `grok mcp add --transport http ${SERVER_NAME} ${url} --header "Authorization: ${bearer}"`,
					text: "Do you use Grok Build in a terminal? Run this command instead.",
				},
			],
		},
		{
			id: "vscode",
			label: "VS Code",
			steps: [
				{
					code: json({
						mcpServers: {
							[SERVER_NAME]: { type: "http", url, headers, tools: ["*"] },
						},
					}),
					text: 'Add this to the file ~/.copilot/mcp-config.json. If the file already has "mcpServers", add only the "appboard" part to it. Then start VS Code again.',
				},
			],
		},
		{
			id: "other",
			label: "Other",
			steps: [
				{
					code: url,
					text: "Any assistant that can use a remote MCP server (Streamable HTTP) with its own header works. This is the address:",
				},
				{
					code: `Authorization: ${bearer}`,
					text: "And this is the header:",
				},
			],
		},
	];
}
