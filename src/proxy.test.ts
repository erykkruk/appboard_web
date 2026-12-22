import { describe, expect, test } from "bun:test";
import { NextRequest } from "next/server";

import { proxy } from "@/proxy";
import nextConfig from "../next.config";

const PANEL = "https://app.example";

function open(path: string, cookie?: string) {
	const headers = cookie ? { cookie: `${cookie}=fake` } : undefined;
	const res = proxy(new NextRequest(`${PANEL}${path}`, { headers }));
	return { location: res.headers.get("location"), passed: res.headers.get("x-middleware-next") === "1" };
}

describe("proxy", () => {
	test("a page without a session leads to sign-in and carries its address", () => {
		const { location } = open("/apps/a1/research?tab=keywords&country=pl");
		const url = new URL(location ?? "");
		expect(url.origin + url.pathname).toBe(`${PANEL}/login`);
		expect(url.searchParams.get("next")).toBe("/apps/a1/research?tab=keywords&country=pl");
	});

	test("the dashboard is where sign-in leads anyway", () => {
		expect(open("/dashboard").location).toBe(`${PANEL}/login`);
		expect(open("/").location).toBe(`${PANEL}/login`);
	});

	test("an address that would leave the panel is not carried", () => {
		expect(open("//evil/apps").location).toBe(`${PANEL}/login`);
	});

	test("the MCP address reaches the backend without a session", () => {
		expect(open("/mcp").passed).toBe(true);
		expect(open("/mcp/").passed).toBe(true);
	});

	test("the MCP address is passed on to the backend", async () => {
		const rewrites = await nextConfig.rewrites?.();
		expect(rewrites).toContainEqual({
			destination: expect.stringMatching(/^https?:\/\/.+\/mcp$/),
			source: "/mcp",
		});
	});

	test("sign-in pages open with and without a session", () => {
		expect(open("/login?next=%2Fsettings").passed).toBe(true);
		expect(open("/register?next=%2Fsettings").passed).toBe(true);
		expect(open("/login?next=%2Fsettings", "better-auth.session_token").passed).toBe(true);
	});

	test("a page with a session opens", () => {
		expect(open("/apps/a1/publish", "better-auth.session_token").passed).toBe(true);
		expect(open("/apps/a1/publish", "__Secure-better-auth.session_token").passed).toBe(true);
	});
});
