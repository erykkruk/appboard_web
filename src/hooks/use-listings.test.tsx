import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { toast, Toaster } from "sonner";

import { useKeepStoreText } from "@/hooks/use-listings";
import { api } from "@/lib/api";

const change = (language: string, field: string) => ({
	field,
	language,
	newValue: `${language} ${field} draft`,
	oldValue: field === "keywords" ? null : `${language} ${field} store`,
});
const CHANGES = [
	{ ...change("de-DE", "title"), isLeftover: true },
	change("de-DE", "keywords"),
	change("pl", "title"),
];

let update: ReturnType<typeof spyOn<typeof api.listings, "update">>;

beforeEach(() => {
	update = spyOn(api.listings, "update").mockResolvedValue({} as never);
});

afterEach(() => {
	toast.dismiss();
	cleanup();
	update.mockRestore();
});

function renderKeep() {
	const client = new QueryClient();
	render(<Toaster />);
	return renderHook(() => useKeepStoreText("app-1"), {
		wrapper: ({ children }: { children: ReactNode }) => (
			<QueryClientProvider client={client}>{children}</QueryClientProvider>
		),
	}).result;
}

describe("useKeepStoreText", () => {
	test("throws out texts of many languages, and one Undo brings them back", async () => {
		const result = renderKeep();
		await act(() => result.current.keepAll(CHANGES));
		expect(update.mock.calls).toEqual([
			["app-1", "de-DE", { keywords: "", title: "de-DE title store" }, undefined],
			["app-1", "pl", { title: "pl title store" }, undefined],
		]);
		expect(await screen.findByText("3 changes removed")).toBeInTheDocument();

		fireEvent.click(screen.getByRole("button", { name: "Undo" }));
		await waitFor(() => expect(update).toHaveBeenCalledTimes(4));
		expect(update.mock.calls.slice(2)).toEqual([
			[
				"app-1",
				"de-DE",
				{ keywords: "de-DE keywords draft", title: "de-DE title draft" },
				{ leftoverFields: ["title"] },
			],
			["app-1", "pl", { title: "pl title draft" }, { leftoverFields: [] }],
		]);
	});

	test("counts and brings back only what was saved when one language fails", async () => {
		update.mockImplementation(async (_app, language) => {
			if (language === "pl") throw new Error("No connection");
			return {} as never;
		});
		const result = renderKeep();
		await act(() => result.current.keepAll(CHANGES));
		expect(await screen.findByText("No connection")).toBeInTheDocument();
		expect(screen.getByText("2 changes removed")).toBeInTheDocument();

		update.mockClear();
		fireEvent.click(screen.getByRole("button", { name: "Undo" }));
		await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
		expect(update.mock.calls[0][1]).toBe("de-DE");
	});

	test("Undo names a text that did not come back, because there is a newer one", async () => {
		const result = renderKeep();
		await act(() => result.current.keepAll(CHANGES));
		update.mockImplementation(
			async (_app, language) =>
				(language === "pl" ? { changedSince: ["title"] } : {}) as never,
		);

		fireEvent.click(await screen.findByRole("button", { name: "Undo" }));

		expect(
			await screen.findByText("Not brought back (pl): Name"),
		).toBeInTheDocument();
		expect(screen.queryByText(/Not brought back \(de-DE\)/)).toBeNull();
		await waitFor(() =>
			expect(screen.queryAllByRole("button", { name: "Undo" }).length).toBe(0),
		);
	});

	test("Undo brings the translation settings of a removed language back", async () => {
		const settings = {
			doNotTranslateFields: ["title"],
			translationInstructions: "Informal",
		};
		update.mockResolvedValueOnce({
			isRemoved: true,
			listing: settings,
		} as never);
		const result = renderKeep();
		await act(() => result.current.removeLanguage("pl", [CHANGES[2]]));

		fireEvent.click(await screen.findByRole("button", { name: "Undo" }));

		await waitFor(() => expect(update).toHaveBeenCalledTimes(2));
		expect(update.mock.calls[1]).toEqual([
			"app-1",
			"pl",
			{ title: "pl title draft", ...settings },
			{ leftoverFields: [] },
		]);
	});
});
