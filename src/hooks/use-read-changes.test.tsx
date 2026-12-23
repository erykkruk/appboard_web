import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { cleanup, renderHook } from "@testing-library/react";
import { toast } from "sonner";

import { diffEntries, overviewEntries, useReadChanges } from "@/hooks/use-read-changes";

type Query = Parameters<typeof useReadChanges<string[]>>[0];

const info = spyOn(toast, "info");

afterEach(() => {
	cleanup();
	info.mockClear();
});

const entriesOf = (data: string[]) => data.map((text) => JSON.stringify(["pl", text]));
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** `next` is what the backend answers when the list is read again. */
function renderCheck(data: string[] | undefined, isFetching = false) {
	let next: string[] | undefined = data;
	const refetch = (async () => ({ data: next, isError: !next })) as unknown as Query["refetch"];
	const { rerender, result } = renderHook((query: Query) => useReadChanges(query, entriesOf), {
		initialProps: { data, isFetching, refetch } as Query,
	});
	return {
		check: () => result.current(),
		setNext: (value: string[] | undefined) => {
			next = value;
		},
		show: (value: string[]) => rerender({ data: value, isFetching: false, refetch } as Query),
	};
}

describe("useReadChanges", () => {
	test("the list on the screen may go out", async () => {
		await renderCheck(["a", "b"]).check();
		expect(info).not.toHaveBeenCalled();
	});

	test("something new stops until it was on the screen for a moment", async () => {
		const { check, setNext, show } = renderCheck(["a"]);
		const news = "There are new changes: pl. Read them, then try again.";
		setNext(["a", "b"]);
		await expect(check()).rejects.toThrow(news);
		show(["a", "b"]);
		await expect(check()).rejects.toThrow(news);
		await wait(1050);
		await check();
		expect(info).not.toHaveBeenCalled();
	});

	test("a change that left the screen and came back stops as well", async () => {
		const { check, setNext, show } = renderCheck(["a", "b"]);
		show(["a"]);
		setNext(["a", "b"]);
		await expect(check()).rejects.toThrow("There are new changes");
	});

	test("something new in a list that was read again is announced once", async () => {
		const { check, setNext, show } = renderCheck(["a"]);
		show(["a", "b"]);
		show(["b"]);
		show(["a", "b"]);
		expect(info).toHaveBeenCalledTimes(1);
		setNext(["a", "b"]);
		await wait(1050);
		await check();
	});

	test("the list of an earlier visit gives no message, but its news has to be read", async () => {
		const { check, setNext, show } = renderCheck(["a"], true);
		setNext(["a", "b"]);
		show(["a", "b"]);
		expect(info).not.toHaveBeenCalled();
		await expect(check()).rejects.toThrow("There are new changes: pl.");
		await wait(1050);
		await check();

		show(["a", "b", "c"]);
		expect(info).toHaveBeenCalledTimes(1);
	});

	test("a check during the first read names only what is new", async () => {
		const { check, setNext, show } = renderCheck(["a"], true);
		setNext(["a", "b"]);
		await expect(check()).rejects.toThrow("There are new changes: pl.");
		show(["a", "b"]);
		expect(info).not.toHaveBeenCalled();
	});

	test("an empty list and a failed read stop as well", async () => {
		const { check, setNext } = renderCheck(["a"]);
		setNext([]);
		await expect(check()).rejects.toThrow("There are no changes left.");
		setNext(undefined);
		await expect(check()).rejects.toThrow("Could not check for new changes. Try again.");
	});
});

test("the message names the places, but not thirty of them", () => {
	const all = (data: string[]) => data.map((place) => JSON.stringify([place, "text"]));
	const { rerender } = renderHook(
		(data: string[]) => useReadChanges({ data, isFetching: false } as Query, all),
		{ initialProps: ["en-US"] },
	);
	rerender(["en-US", "screenshots", "de-DE"]);
	rerender(["pl", "cs", "uk", "it", "fr-FR"]);
	expect(info.mock.calls.map(([text]) => text)).toEqual([
		"There are new changes: de-DE, screenshots. Read them first.",
		"There are new changes: cs, fr-FR, it and 2 more. Read them first.",
	]);
});

describe("entries", () => {
	const change = { field: "title", newValue: "New", oldValue: "Old" };

	test("one per text, and another one when the text differs", () => {
		const entries = (newValue: string) =>
			diffEntries([{ fields: [{ ...change, newValue }], language: "pl" }]);
		expect(entries("New")).toHaveLength(1);
		expect(entries("New")).toEqual(entries("New"));
		expect(entries("Newer")).not.toEqual(entries("New"));
	});

	test("screenshots count, and an older backend sends field names", () => {
		expect(
			overviewEntries({
				assets: { added: 2, count: 2, removed: 0 },
				hasPendingChanges: true,
				listings: { changes: [{ fields: ["title", "keywords"], language: "pl" }], count: 1 },
				version: null,
			}),
		).toHaveLength(3);
	});
});
