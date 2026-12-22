import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast, Toaster } from "sonner";

mock.module("next/navigation", () => ({
	useParams: () => ({ appId: "app-1" }),
	usePathname: () => "/apps/app-1/publish",
	useRouter: () => ({ push: () => {}, replace: () => {} }),
	useSearchParams: () => new URLSearchParams(),
}));

const { PublicPublishView } = await import("./public-publish");

const STORE = { fullDesc: "Write a note.", title: "Tiny Notes" };

let drafts: Record<string, string>;
let diffsStatus: number;
/** Set to keep a save waiting. */
let putAnswer: Promise<void> | null;
let requests: { body?: unknown; method: string; path: string }[];
let originalFetch: typeof fetch;

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status });

beforeEach(() => {
	drafts = { fullDesc: "Write a note. Find it later.", title: "Tiny Notes: Lists" };
	diffsStatus = 200;
	putAnswer = null;
	requests = [];
	originalFetch = globalThis.fetch;
	globalThis.fetch = (async (path: string, init?: RequestInit) => {
		const method = init?.method ?? "GET";
		const body = init?.body ? JSON.parse(String(init.body)) : undefined;
		requests.push({ body, method, path });
		if (path.endsWith("/listings/diffs")) {
			const fields = Object.entries(STORE)
				.filter(([field, oldValue]) => drafts[field] !== oldValue)
				.map(([field, oldValue]) => ({ field, newValue: drafts[field], oldValue }));
			return json(
				{ diffs: fields.length > 0 ? [{ fields, language: "en-US" }] : [] },
				diffsStatus,
			);
		}
		if (method === "PUT") {
			await putAnswer;
			drafts = { ...drafts, ...body };
			return json({ listing: drafts });
		}
		if (method === "POST" && path.endsWith("/mark-published")) {
			drafts = { ...STORE };
			return json({ published: 1 });
		}
		return json({ code: "NOT_FOUND" }, 404);
	}) as typeof fetch;
});

afterEach(() => {
	toast.dismiss();
	cleanup();
	globalThis.fetch = originalFetch;
});

function renderView() {
	const client = new QueryClient({
		defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
	});
	render(
		<QueryClientProvider client={client}>
			<PublicPublishView
				appId="app-1"
				appName="Tiny Notes"
				platform="android"
				storeType="google_play"
			/>
			<Toaster />
		</QueryClientProvider>,
	);
	return userEvent.setup();
}

const pasted = { name: "I pasted it into the store" };
const posts = () => requests.filter((r) => r.method === "POST");

describe("publish page of an app without a store connection", () => {
	test("throws one text out and marks the rest as live", async () => {
		const user = renderView();
		await user.click(
			await screen.findByRole("button", { name: "Keep the store text: Title, en-US" }),
		);
		expect(await screen.findByText(/^1 change in 1 language/)).toBeInTheDocument();
		expect(requests.find((r) => r.method === "PUT")?.body).toEqual({ title: "Tiny Notes" });

		await user.click(screen.getByRole("button", pasted));
		expect(await screen.findByText(/^Your drafts match the store/)).toBeInTheDocument();
		expect(posts()).toHaveLength(1);
	});

	test("nothing is marked as live while a text is being thrown out", async () => {
		let answer = () => {};
		putAnswer = new Promise((resolve) => {
			answer = () => resolve();
		});
		const user = renderView();
		await user.click(
			await screen.findByRole("button", { name: "Keep the store text: Title, en-US" }),
		);
		expect(screen.getByRole("button", pasted)).toBeDisabled();
		answer();
		await waitFor(() => expect(screen.getByRole("button", pasted).hasAttribute("disabled")).toBe(false));
	});

	test("a text that nobody has read is shown first", async () => {
		const user = renderView();
		const button = await screen.findByRole("button", pasted);
		drafts.title = "Written by an assistant meanwhile";
		await user.click(button);
		expect(
			await screen.findByText("There are new changes: en-US. Read them, then try again."),
		).toBeInTheDocument();
		expect(screen.getAllByText("New")[0].nextElementSibling).toHaveTextContent(
			"Written by an assistant meanwhile",
		);
		expect(posts()).toHaveLength(0);
	});

	test("changes that could not be loaded are not called none", async () => {
		diffsStatus = 500;
		const user = renderView();
		const again = await screen.findByRole("button", { name: "Try again" });
		expect(screen.queryByText(/^Your drafts match the store/)).toBeNull();
		diffsStatus = 200;
		await user.click(again);
		expect(await screen.findByText(/^2 changes in 1 language/)).toBeInTheDocument();
	});
});
