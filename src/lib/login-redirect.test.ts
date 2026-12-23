import { describe, expect, test } from "bun:test";

import { loginPath, safeNextPath, socialCallbackUrl } from "@/lib/login-redirect";

const PUBLISH = "/apps/487588af-94b3-4c99-86cc-54273c419aaf/publish";

/** What the login page reads from its own address. */
const readNext = (loginUrl: string) =>
	new URL(loginUrl, "https://app.example").searchParams.get("next");

describe("safeNextPath", () => {
	test.each([
		PUBLISH,
		"/settings/agents",
		"/apps/a1/research?tab=keywords&country=pl",
		"/apps/a1/text?add=caf%C3%A9,to%20do",
		"/start#new",
		// Pages whose name only begins like a closed one.
		"/apiary",
		"/login-help",
		"/mcp-guide",
	])("keeps a page of this site: %s", (path) => {
		expect(safeNextPath(path)).toBe(path);
	});

	test.each([null, undefined, "", " ", "/"])("missing value: %p", (value) => {
		expect(safeNextPath(value)).toBe("/dashboard");
	});

	test("a parameter given twice is not a path", () => {
		expect(safeNextPath(["/settings", "//evil.example"])).toBe("/dashboard");
	});

	test.each([
		"https://evil.example/apps",
		"http:/evil.example",
		"javascript:alert(1)",
		"data:text/html,hi",
		"evil.example",
		"settings",
		"?next=/settings",
		" /settings",
	])("not a path: %p", (value) => {
		expect(safeNextPath(value)).toBe("/dashboard");
	});

	test.each([
		"//evil.example",
		"///evil.example",
		"/\\evil.example",
		"\\\\evil.example",
		"/\\/evil.example",
		"//evil.example\\@app.appboard.dev",
		"//app.appboard.dev@evil.example",
	])("another host: %p", (value) => {
		expect(safeNextPath(value)).toBe("/dashboard");
	});

	test.each([
		"/%2Fevil.example",
		"/%2f%2fevil.example",
		"/%5Cevil.example",
		"/%5cevil.example",
		"%2F%2Fevil.example",
		"%2Fsettings",
	])("another host, encoded: %p", (value) => {
		expect(safeNextPath(value)).toBe("/dashboard");
	});

	// A browser drops these characters, which turns the value into "//host".
	test.each(["/\t/evil.example", "/\n/evil.example", "/\r\n\\evil.example", "\t//evil.example"])(
		"another host behind a control character: %p",
		(value) => {
			expect(safeNextPath(value)).toBe("/dashboard");
		},
	);

	test.each([
		"/.//evil.example",
		"/..//evil.example",
		"/%2e//evil.example",
		"/apps/..//evil.example",
		"/apps/%2E%2E/%2Fevil.example",
	])("another host after the dots are resolved: %p", (value) => {
		expect(safeNextPath(value)).toBe("/dashboard");
	});

	test.each([
		"/login",
		"/login/",
		"/login?next=/settings",
		"/login#x",
		"/register",
		"/register?next=%2Fsettings",
		"/x/../login",
	])("back to sign-in: %p", (value) => {
		expect(safeNextPath(value)).toBe("/dashboard");
	});

	test.each([
		"/api",
		"/api/auth/sign-out",
		"/API/auth/api-keys",
		"/apps/../api/apps",
		"/a\tpi/apps",
		"/mcp",
		"/mcp/",
		"/ingest/e",
	])("an address of another server: %p", (value) => {
		expect(safeNextPath(value)).toBe("/dashboard");
	});

	test.each(["/demo", "/demo?x=1", "/fresh", "/Fresh/"])(
		"a page that signs in to another account: %p",
		(value) => {
			expect(safeNextPath(value)).toBe("/dashboard");
		},
	);

	test("cleans what a browser would clean", () => {
		expect(safeNextPath("/settings/\nagents")).toBe("/settings/agents");
		expect(safeNextPath("/apps/a1/../a2/text")).toBe("/apps/a2/text");
		expect(safeNextPath("/apps/a1\\text")).toBe("/apps/a1/text");
	});

	test("its own answer stays the same when it is checked again", () => {
		for (const value of ["/apps/ą b/text?q=a b#c d", "/a/./b?x=//y", "/%252fevil.example"]) {
			const once = safeNextPath(value);
			expect(safeNextPath(once)).toBe(once);
		}
	});
});

describe("loginPath", () => {
	test("carries the wanted page with its query and fragment", () => {
		for (const wanted of [
			PUBLISH,
			"/apps/a1/research?tab=keywords&country=pl",
			"/apps/a1/text?add=100%25,a+b&x=%26",
			"/start#new",
		]) {
			expect(readNext(loginPath(wanted))).toBe(wanted);
		}
	});

	test("stays bare when there is nothing worth carrying", () => {
		for (const wanted of [undefined, "/", "/dashboard", "/login?next=/settings", "//evil.example"]) {
			expect(loginPath(wanted)).toBe("/login");
		}
	});
});

describe("socialCallbackUrl", () => {
	// Copied from better-auth 1.6.23, auth/trusted-origins: a callbackURL that
	// does not match is refused with 403 INVALID_CALLBACK_URL.
	const ACCEPTED = /^\/(?!\/|\\|%2f|%5c)[\w\-.\+/@]*(?:\?[\w\-.\+/=&%@]*)?$/;

	test("leaves an ordinary address alone", () => {
		for (const path of [PUBLISH, "/settings/agents", "/apps/a1/research?tab=keywords&country=pl"]) {
			expect(socialCallbackUrl(path)).toBe(path);
			expect(path).toMatch(ACCEPTED);
		}
	});

	test("encodes the rest of the query, and the page still reads the same", () => {
		const wanted = "/apps/a1/text?add=a:b,c;d!e'f(g)h*i~j?k[l]&q=caf%C3%A9 x|y$z&sum=1+1";
		const callback = socialCallbackUrl(wanted);

		expect(wanted).not.toMatch(ACCEPTED);
		expect(callback).toMatch(ACCEPTED);
		const read = (path: string) => [...new URL(path, "https://app.example").searchParams];
		expect(read(callback)).toEqual(read(wanted));
	});

	test("drops the fragment, the page is the same", () => {
		expect(socialCallbackUrl("/start#new")).toBe("/start");
	});

	test("a path better-auth cannot take, and an unsafe one, mean the dashboard", () => {
		for (const path of ["/apps/a%20b/text", "/apps/a~b", "//evil.example", "/api/apps"]) {
			expect(socialCallbackUrl(path)).toBe("/dashboard");
		}
	});
});
