import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast, Toaster } from "sonner";

import type { ApiKey } from "@/lib/types";

import SettingsAgentsPage from "./page";

const TOKEN = "ab_made-up-token-for-this-test";
const OLD_KEY: ApiKey = {
	access: "drafts",
	createdAt: "2026-12-01T10:00:00.000Z",
	id: "key-1",
	lastUsedAt: null,
	name: "Old laptop",
	prefix: "ab_old1234",
	revokedAt: null,
};

let keys: ApiKey[];
/** The answer of a backend that does not know limited keys. */
let knowsAccess: boolean;
let revokeStatus: number;
let listStatus: number;
let requests: { body?: unknown; method: string; path: string }[];
let originalFetch: typeof fetch;

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status });

beforeEach(() => {
	keys = [OLD_KEY];
	knowsAccess = true;
	revokeStatus = 200;
	listStatus = 200;
	requests = [];
	originalFetch = globalThis.fetch;
	globalThis.fetch = (async (path: string, init?: RequestInit) => {
		const method = init?.method ?? "GET";
		const body = init?.body ? JSON.parse(String(init.body)) : undefined;
		requests.push({ body, method, path });
		if (method === "POST") {
			const key = {
				id: "key-2",
				name: body.name,
				prefix: TOKEN.slice(0, 10),
				...(knowsAccess && { access: body.access }),
			};
			keys = [
				{ ...key, createdAt: OLD_KEY.createdAt, lastUsedAt: null, revokedAt: null },
				...keys,
			];
			return json({ ...key, token: TOKEN });
		}
		if (method === "DELETE") {
			if (revokeStatus !== 200) {
				return json({ code: "X", data: { info: "Try again later" } }, revokeStatus);
			}
			const id = path.split("/").pop();
			keys = keys.map((key) =>
				key.id === id ? { ...key, revokedAt: OLD_KEY.createdAt } : key,
			);
			return json({ revoked: true });
		}
		return listStatus === 200 ? json(keys) : json({ code: "X" }, listStatus);
	}) as typeof fetch;
});

afterEach(() => {
	toast.dismiss();
	cleanup();
	globalThis.fetch = originalFetch;
	localStorage.clear();
	sessionStorage.clear();
});

function renderPage() {
	const client = new QueryClient({
		defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
	});
	render(
		<QueryClientProvider client={client}>
			<SettingsAgentsPage />
			<Toaster />
		</QueryClientProvider>,
	);
	return { client, user: userEvent.setup() };
}

async function createKey(user: ReturnType<typeof userEvent.setup>) {
	await user.type(screen.getByLabelText("Name"), " My agent ");
	await user.click(screen.getByRole("button", { name: "Create key" }));
	await screen.findByText("Copy the key for My agent now");
}

const pageText = () => document.body.textContent ?? "";

describe("creating a key", () => {
	test("drafts only is chosen, and a name is needed", async () => {
		renderPage();
		expect(screen.getByRole("radio", { name: /Drafts only/ })).toBeChecked();
		expect(screen.getByRole("radio", { name: /Full access/ })).not.toBeChecked();
		expect(screen.getByRole("button", { name: "Create key" })).toBeDisabled();
	});

	test("shows the key once, also in the text to paste", async () => {
		const { client, user } = renderPage();
		await createKey(user);

		expect(requests.find((r) => r.method === "POST")?.body).toEqual({
			access: "drafts",
			name: "My agent",
		});
		expect(screen.getByText(TOKEN)).toBeInTheDocument();
		expect(screen.getByText(/It cannot publish\.$/)).toBeInTheDocument();
		expect(screen.getByText(/^claude mcp add/).textContent).toContain(TOKEN);
		expect(await screen.findByText("My agent")).toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: /hide it/ }));

		expect(pageText()).not.toContain(TOKEN);
		expect(screen.getByText(/^claude mcp add/).textContent).toContain("ab_YOUR_KEY");
		await waitFor(() => {
			const kept = client.getMutationCache().getAll().map((m) => m.state.data);
			expect(JSON.stringify(kept)).not.toContain(TOKEN);
		});
	});

	test("the key is not stored, not in the address and marked for analytics", async () => {
		const { user } = renderPage();
		await createKey(user);

		expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(TOKEN);
		expect(window.location.href).not.toContain(TOKEN);
		for (const element of document.querySelectorAll("pre")) {
			if (element.textContent?.includes(TOKEN)) {
				expect(element.closest(".ph-no-capture")).not.toBeNull();
			}
		}
		for (const link of document.querySelectorAll("a")) {
			expect(link.getAttribute("href")).not.toContain(TOKEN);
		}
	});

	test("full access is sent and said", async () => {
		const { user } = renderPage();
		await user.click(screen.getByRole("radio", { name: /Full access/ }));
		await createKey(user);

		expect(requests.find((r) => r.method === "POST")?.body).toMatchObject({
			access: "full",
		});
		expect(screen.getByText(/This key has full access/)).toBeInTheDocument();
		expect(pageText()).not.toContain("cannot limit keys");
	});

	test("the next key starts with drafts only again", async () => {
		const { user } = renderPage();
		await user.click(screen.getByRole("radio", { name: /Full access/ }));
		await createKey(user);
		await user.click(screen.getByRole("button", { name: /hide it/ }));
		expect(await screen.findByRole("radio", { name: /Drafts only/ })).toBeChecked();
	});

	test("two fast clicks make one key", async () => {
		const { user } = renderPage();
		await user.type(screen.getByLabelText("Name"), "My agent");
		const form = screen.getByLabelText("Name").closest("form") as HTMLFormElement;
		act(() => {
			fireEvent.submit(form);
			fireEvent.submit(form);
		});
		await screen.findByText("Copy the key for My agent now");
		expect(requests.filter((r) => r.method === "POST")).toHaveLength(1);
	});

	test("the key is gone when the browser shows the page again with Back", async () => {
		const { user } = renderPage();
		await createKey(user);
		window.dispatchEvent(new Event("pagehide"));
		await waitFor(() => expect(pageText()).not.toContain(TOKEN));
	});

	test("a page that comes back with Back can make a key again", async () => {
		const { user } = renderPage();
		await user.type(screen.getByLabelText("Name"), "My agent");
		const form = screen.getByLabelText("Name").closest("form") as HTMLFormElement;
		act(() => {
			fireEvent.submit(form);
			window.dispatchEvent(new Event("pagehide"));
		});
		const posts = () => requests.filter((r) => r.method === "POST");
		await waitFor(() => expect(posts()).toHaveLength(1));
		await waitFor(() => expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe(""));

		await createKey(user);
		expect(posts()).toHaveLength(2);
	});

	test("an answer without access is never called limited", async () => {
		knowsAccess = false;
		const { user } = renderPage();
		await createKey(user);

		expect(screen.getByText(/This server cannot limit keys yet/)).toBeInTheDocument();
		expect(screen.getByText(/This key has full access/)).toBeInTheDocument();
		const row = (await screen.findByText("My agent")).closest("li");
		expect(within(row as HTMLElement).getByText("Full access")).toBeInTheDocument();
	});
});

describe("connecting", () => {
	test("each assistant has its own text with the address of this panel", async () => {
		const { user } = renderPage();
		await createKey(user);
		const address = `${window.location.origin}/mcp`;

		for (const [tab, wanted] of [
			["Claude Code", `--header "Authorization: Bearer ${TOKEN}"`],
			["Claude", `Bearer ${TOKEN}`],
			["Codex", "[mcp_servers.appboard]"],
			["Grok Build (Cursor)", "mcpServers"],
			["VS Code", '"type": "http"'],
			["Other", `Authorization: Bearer ${TOKEN}`],
		]) {
			await user.click(screen.getByRole("tab", { name: tab }));
			const panel = screen.getByRole("tabpanel").textContent;
			expect(panel).toContain(wanted);
			expect(panel).toContain(address);
			expect(panel).toContain(TOKEN);
		}
	});
});

describe("the list of keys", () => {
	test("leaves revoked keys out and names the access", async () => {
		keys = [
			{ ...OLD_KEY, lastUsedAt: "2026-12-20T08:30:00.000Z" },
			{ ...OLD_KEY, access: undefined, id: "key-3", name: "Before the update" },
			{ ...OLD_KEY, id: "key-4", name: "Gone", revokedAt: OLD_KEY.createdAt },
		];
		renderPage();

		const row = (await screen.findByText("Old laptop")).closest("li") as HTMLElement;
		expect(row.textContent).toContain("ab_old1234...");
		expect(row.textContent).toContain("Last used");
		expect(within(row).getByText("Drafts only")).toBeInTheDocument();
		const older = screen.getByText("Before the update").closest("li") as HTMLElement;
		expect(within(older).getByText("Full access")).toBeInTheDocument();
		expect(older.textContent).toContain("Never used");
		expect(screen.queryByText("Gone")).toBeNull();
	});

	test("revoking asks first, then the key is gone", async () => {
		const { user } = renderPage();
		await user.click(await screen.findByRole("button", { name: "Revoke Old laptop" }));

		const dialog = screen.getByRole("alertdialog");
		expect(within(dialog).getByText("Revoke Old laptop?")).toBeInTheDocument();
		expect(requests.some((r) => r.method === "DELETE")).toBe(false);
		await user.click(within(dialog).getByRole("button", { name: "Revoke key" }));

		expect(await screen.findByText("No keys yet.")).toBeInTheDocument();
		expect(requests.find((r) => r.method === "DELETE")?.path).toBe(
			"/api/auth/api-keys/key-1",
		);
		await waitFor(() => expect(screen.queryAllByRole("alertdialog").length).toBe(0));
	});

	test("the keyboard stays where it was", async () => {
		const { user } = renderPage();
		const button = await screen.findByRole("button", { name: "Revoke Old laptop" });
		await user.click(button);
		await user.click(screen.getByRole("button", { name: "Cancel" }));
		await waitFor(() => expect(button.matches(":focus")).toBe(true));

		await user.click(button);
		await user.click(screen.getByRole("button", { name: "Revoke key" }));
		await waitFor(() => expect(screen.getByText("Your keys").matches(":focus")).toBe(true));
	});

	test("a refused revoke keeps the question open", async () => {
		revokeStatus = 500;
		const { user } = renderPage();
		await user.click(await screen.findByRole("button", { name: "Revoke Old laptop" }));
		await user.click(screen.getByRole("button", { name: "Revoke key" }));

		expect(await screen.findByText("Try again later")).toBeInTheDocument();
		expect(screen.getByRole("alertdialog")).toBeInTheDocument();
	});

	test("revoking the key on the screen takes it off the screen", async () => {
		const { user } = renderPage();
		await createKey(user);
		await user.click(await screen.findByRole("button", { name: "Revoke My agent" }));
		await user.click(screen.getByRole("button", { name: "Revoke key" }));

		await waitFor(() => expect(pageText()).not.toContain(TOKEN));
	});

	test("a failed request can be tried again", async () => {
		listStatus = 500;
		const { user } = renderPage();
		const again = await screen.findByRole("button", { name: "Try again" });
		listStatus = 200;
		await user.click(again);
		expect(await screen.findByText("Old laptop")).toBeInTheDocument();
	});
});
