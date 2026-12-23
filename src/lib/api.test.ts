import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";

import { api } from "@/lib/api";

const originalFetch = globalThis.fetch;
const originalLocation = Object.getOwnPropertyDescriptor(window, "location");

/** Puts the browser on a page and returns the object whose `href` is assigned. */
function onPage(pathname: string, search = "", hash = "") {
	const location = { hash, href: "", pathname, search };
	Object.defineProperty(window, "location", { configurable: true, value: location });
	return location;
}

describe("a 401 answer", () => {
	let calls: string[];

	beforeEach(() => {
		calls = [];
		globalThis.fetch = mock(async (input: RequestInfo | URL) => {
			calls.push(String(input));
			return new Response("{}", { status: 401 });
		}) as unknown as typeof fetch;
	});

	afterEach(() => {
		globalThis.fetch = originalFetch;
		if (originalLocation) Object.defineProperty(window, "location", originalLocation);
		else Reflect.deleteProperty(window, "location");
	});

	test("signs out and leads back to the page the person was on", async () => {
		const location = onPage("/apps/a1/research", "?tab=keywords&country=pl", "#top");

		await expect(api.apps.list()).rejects.toMatchObject({ status: 401 });

		expect(calls).toEqual(["/api/apps", "/api/auth/sign-out"]);
		const url = new URL(location.href, "https://app.example");
		expect(url.pathname).toBe("/login");
		expect(url.searchParams.get("next")).toBe("/apps/a1/research?tab=keywords&country=pl#top");
	});

	test("on the dashboard it is the plain sign-in page", async () => {
		const location = onPage("/dashboard");

		await expect(api.apps.list()).rejects.toMatchObject({ status: 401 });

		expect(location.href).toBe("/login");
	});
});
