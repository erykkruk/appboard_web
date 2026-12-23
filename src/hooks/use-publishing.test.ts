import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";

import {
	useSplitUploadScreenshots,
	useUnavailableDisplayTypes,
	useUploadScreenshot,
	useVersionScreenshots,
} from "@/hooks/use-publishing";

function createWrapper() {
	const queryClient = new QueryClient({
		defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
	});
	const Wrapper = ({ children }: { children: ReactNode }) =>
		createElement(QueryClientProvider, { client: queryClient }, children);
	Wrapper.displayName = "TestQueryClientWrapper";
	return Wrapper;
}

const SCREENSHOT = {
	deviceType: "iPhoneDuo",
	displayType: "APP_IPHONE_DUO",
	externalId: "duo-1",
	height: 2034,
	language: "en-US",
	screenshotSetId: "duo-set-1",
	url: "https://example.com/1.png",
	width: 1398,
};

let originalFetch: typeof fetch;

function respondWith(payload: unknown) {
	const bodies: unknown[] = [];
	globalThis.fetch = (async (_url: string, init?: RequestInit) => {
		bodies.push(init?.body);
		return new Response(JSON.stringify(payload), { status: 200 });
	}) as typeof fetch;
	return bodies;
}

beforeEach(() => {
	originalFetch = globalThis.fetch;
});

afterEach(() => {
	globalThis.fetch = originalFetch;
});

describe("version screenshots", () => {
	function renderBoth() {
		return renderHook(
			() => ({
				screenshots: useVersionScreenshots("a", "v"),
				unavailable: useUnavailableDisplayTypes("a", "v"),
			}),
			{ wrapper: createWrapper() },
		);
	}

	test("one request gives the list and what the store did not answer for", async () => {
		const requests = respondWith({
			screenshots: [SCREENSHOT],
			unavailableDisplayTypes: ["APP_IPHONE_DUO"],
			unavailableReasons: { APP_IPHONE_DUO: "not offered" },
		});
		const { result } = renderBoth();
		await waitFor(() =>
			expect(result.current.screenshots.isSuccess).toBe(true),
		);
		expect(result.current.screenshots.data).toEqual([SCREENSHOT]);
		expect(result.current.unavailable.data).toEqual(
			new Map([["APP_IPHONE_DUO", "not offered"]]),
		);
		expect(requests).toHaveLength(1);
	});

	test("an older backend without the extra field means nothing is missing", async () => {
		respondWith({ screenshots: [] });
		const { result } = renderBoth();
		await waitFor(() =>
			expect(result.current.unavailable.isSuccess).toBe(true),
		);
		expect(result.current.unavailable.data).toEqual(new Map());
	});
});

describe("uploads from an iPhone Duo canvas", () => {
	const file = new File(["png"], "scene.png", { type: "image/png" });

	const sentDisplayType = (bodies: unknown[]) =>
		(bodies[0] as FormData).get("displayType");

	test("a single screenshot goes to the shared store set", async () => {
		const sent = respondWith({ screenshotId: "duo-1", uploaded: true });
		const { result } = renderHook(() => useUploadScreenshot("a", "v"), {
			wrapper: createWrapper(),
		});
		await result.current.mutateAsync({
			displayType: "APP_IPHONE_DUO_INNER",
			file,
			language: "en-US",
		});
		expect(sentDisplayType(sent)).toBe("APP_IPHONE_DUO");
	});

	test("a panorama goes there too, other devices are untouched", async () => {
		const sent = respondWith({ uploaded: 2 });
		const { result } = renderHook(() => useSplitUploadScreenshots("a", "v"), {
			wrapper: createWrapper(),
		});
		await result.current.mutateAsync({
			displayType: "APP_IPHONE_DUO_OUTER",
			file,
			language: "en-US",
			parts: 2,
		});
		expect(sentDisplayType(sent)).toBe("APP_IPHONE_DUO");

		const other = respondWith({ uploaded: 2 });
		await result.current.mutateAsync({
			displayType: "APP_IPHONE_65",
			file,
			language: "en-US",
			parts: 2,
		});
		expect(sentDisplayType(other)).toBe("APP_IPHONE_65");
	});
});
