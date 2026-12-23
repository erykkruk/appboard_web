import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
/** Drafts of a language the store does not have. */
let newLanguage: Record<string, string>;
let diffsStatus: number;
/** Set to keep a save waiting. */
let putAnswer: Promise<void> | null;
let requests: { body?: unknown; method: string; path: string }[];
let originalFetch: typeof fetch;

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status });

beforeEach(() => {
	drafts = { fullDesc: "Write a note. Find it later.", title: "Tiny Notes: Lists" };
	newLanguage = {};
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
			const added = Object.entries(newLanguage)
				.filter(([, newValue]) => newValue)
				.map(([field, newValue]) => ({ field, newValue, oldValue: null }));
			const diffs = [
				{ fields, language: "en-US" },
				{ fields: added, isNewLanguage: true, language: "pl" },
			].filter((d) => d.fields.length > 0);
			return json({ diffs }, diffsStatus);
		}
		if (method === "PUT") {
			await putAnswer;
			const texts = { ...body };
			delete texts.undo;
			if (path.endsWith("/pl")) newLanguage = { ...newLanguage, ...texts };
			else drafts = { ...drafts, ...texts };
			return json({ listing: texts });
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

	test("a language the store does not have is removed and brought back", async () => {
		newLanguage = { shortDesc: "Szybkie notatki", title: "Notatki" };
		const user = renderView();
		await user.click(await screen.findByRole("button", { name: "Remove this language: pl" }));
		expect(await screen.findByText("Language removed: pl")).toBeInTheDocument();
		expect(await screen.findByText(/^2 changes in 1 language/)).toBeInTheDocument();
		expect(requests.find((r) => r.method === "PUT")).toEqual({
			body: { shortDesc: "", title: "" },
			method: "PUT",
			path: "/api/apps/app-1/listings/pl",
		});

		fireEvent.click(screen.getByRole("button", { name: "Undo" }));
		expect(await screen.findByText("Szybkie notatki")).toBeInTheDocument();
		expect(screen.queryByText(/^There are new changes/)).toBeNull();
	});

	test("an Undo during the check stops it", async () => {
		const user = renderView();
		await user.click(
			await screen.findByRole("button", { name: "Keep the store text: Title, en-US" }),
		);
		const undo = await screen.findByRole("button", { name: "Undo" });
		await waitFor(() =>
			expect(screen.getByRole("button", pasted).hasAttribute("disabled")).toBe(false),
		);
		// The list is read for the check, and the save starts before it is there.
		putAnswer = new Promise(() => {});
		act(() => {
			fireEvent.click(screen.getByRole("button", pasted));
			fireEvent.click(undo);
		});
		expect(
			await screen.findByText("A text is still being saved. Try again."),
		).toBeInTheDocument();
		expect(posts()).toHaveLength(0);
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
			await screen.findByText(
				"There are new changes: en-US. Paste them into the store, then try again.",
			),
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
