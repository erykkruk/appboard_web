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
	/** What the copy button copies, where a client has more than one box. */
	copyLabel?: string;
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
					copyLabel: "the command",
					text: "Run this command in a terminal. Then start Claude Code again.",
				},
				{
					code: `claude mcp remove --scope user ${SERVER_NAME}`,
					copyLabel: "the command that removes the old key",
					text: "Does it say that appboard already exists? Run this command first, then the one above again.",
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
					text: 'This button opens the form "Add custom connector" in Claude. The name and the address are already filled in.',
				},
				{
					text: 'Team or Enterprise plan? An owner adds it in Organization settings > Connectors. Everyone in the organization then uses this one key, so take a "Drafts only" key.',
				},
				{
					code: url,
					copyLabel: "the address",
					text: "If the address is empty, paste this one. If you see Continue, press it.",
				},
				{
					code: key,
					copyLabel: "the key",
					text: 'Choose "API key" and paste the key. Under "Send as" choose "Authorization: Bearer". Then press Add.',
				},
				{
					code: bearer,
					copyLabel: "the value of the header",
					text: 'No "API key" there? Choose "No sign-in" and add a request header (it can be under Advanced). Its name is authorization and this is its value. Then press Add.',
				},
			],
		},
		{
			id: "codex",
			label: "Codex",
			steps: [
				{
					code: `[mcp_servers.${SERVER_NAME}]\nurl = "${url}"\nhttp_headers = { "Authorization" = "${bearer}" }`,
					text: "Add this at the end of the file ~/.codex/config.toml. If there is no such file, create it. If the file already has [mcp_servers.appboard], replace that part. Then start Codex again.",
				},
			],
		},
		{
			id: "grok-build",
			label: "Grok Build (Cursor)",
			steps: [
				{
					code: json({ mcpServers: { [SERVER_NAME]: { url, headers } } }),
					copyLabel: "the text for the file",
					text: 'Add this to the file ~/.cursor/mcp.json. If there is no such file, create it. If the file already has "mcpServers", add only the "appboard" part to it. Then start Grok Build again.',
				},
				{
					code: `grok mcp add --transport http ${SERVER_NAME} ${url} --header "Authorization: ${bearer}"`,
					copyLabel: "the command",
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
					text: 'Add this to the file ~/.copilot/mcp-config.json. If there is no such file, create it. If the file already has "mcpServers", add only the "appboard" part to it. Then start VS Code again.',
				},
			],
		},
		{
			id: "other",
			label: "Other",
			steps: [
				{
					code: url,
					copyLabel: "the address",
					text: "Any assistant that can use a remote MCP server (Streamable HTTP) with its own header works. This is the address:",
				},
				{
					code: `Authorization: ${bearer}`,
					copyLabel: "the header",
					text: "And this is the header:",
				},
			],
		},
	];
}
