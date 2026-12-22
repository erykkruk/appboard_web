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

const same = (data: string[]) => data;

/** `next` is what the backend answers when the list is read again. */
function renderCheck(data: string[] | undefined, isFetching = false) {
	let next: string[] | undefined = data;
	const refetch = (async () => ({ data: next, isError: !next })) as unknown as Query["refetch"];
	const { rerender, result } = renderHook((query: Query) => useReadChanges(query, same), {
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

	test("something new stops once, then it has been on the screen", async () => {
		const { check, setNext } = renderCheck(["a"]);
		setNext(["a", "b"]);
		await expect(check()).rejects.toThrow("There are new changes. Read them, then try again.");
		await check();
	});

	test("something new in a list that was read again is announced once", async () => {
		const { check, setNext, show } = renderCheck(["a"]);
		show(["a", "b"]);
		show(["b"]);
		show(["a", "b"]);
		expect(info).toHaveBeenCalledTimes(1);
		setNext(["a", "b"]);
		await check();
	});

	test("the list of an earlier visit is no reason for a message", () => {
		renderCheck(["a"], true).show(["a", "my own edit"]);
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
