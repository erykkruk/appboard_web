import { NextResponse, type NextRequest } from "next/server";

import { loginPath } from "@/lib/login-redirect";

// /editor is the free no-account screenshot editor (client-only, nothing is
// persisted server-side); /register must be reachable for its sign-up CTA.
// /aso-check is the free no-account ASO check-up (browser-computed).
const PUBLIC_PATHS = [
	"/login",
	"/register",
	"/demo",
	// Local-only fresh-workspace entry; the backend route behind it is absent
	// on production, so the page there just links to sign-in.
	"/fresh",
	"/editor",
	"/aso-check",
	"/keyword-check",
];

export function proxy(request: NextRequest) {
	const { pathname, search } = request.nextUrl;

	// Skip API routes, the MCP address (agents bring a key, not a cookie), the
	// PostHog ingestion proxy (guests in /editor are anonymous - redirecting
	// their events to /login would drop them), Next.js internals and static
	// assets (paths with a file extension)
	if (
		pathname.startsWith("/api") ||
		pathname.startsWith("/mcp") ||
		pathname.startsWith("/ingest") ||
		pathname.startsWith("/_next") ||
		pathname.startsWith("/favicon") ||
		pathname.includes(".")
	) {
		return NextResponse.next();
	}

	const sessionToken =
		request.cookies.get("better-auth.session_token")?.value ??
		request.cookies.get("__Secure-better-auth.session_token")?.value;

	const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

	// No session cookie → redirect to login (unless already on public page)
	if (!sessionToken && !isPublic) {
		return NextResponse.redirect(new URL(loginPath(pathname + search), request.url));
	}

	// Don't redirect authenticated users away from login —
	// if their session is stale, they need to be able to access /login
	return NextResponse.next();
}

export const config = {
	matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
