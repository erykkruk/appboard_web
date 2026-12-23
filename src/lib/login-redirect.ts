/**
 * Where a person lands after signing in. A link into the panel must survive the
 * sign-in pages, so the wanted address travels along as `?next=`. Whoever made
 * the link wrote that value, so only a page of this panel may come out of here.
 */

const DEFAULT_PATH = "/dashboard";

/** Only makes a path parseable. A value that names another host leaves it. */
const BASE = "https://panel.invalid";

/**
 * Sign-in itself, pages that sign in to another account by themselves, and
 * addresses that are passed on to another server.
 */
const NOT_A_PAGE = [
	"/api",
	"/demo",
	"/fresh",
	"/ingest",
	"/login",
	"/mcp",
	"/register",
];

type NextParam = string | string[] | null | undefined;

/** `next` as an address on this site, or the dashboard when it is not one. */
export function safeNextPath(next: NextParam): string {
	if (typeof next !== "string" || !next.startsWith("/")) return DEFAULT_PATH;

	let url: URL;
	try {
		url = new URL(next, BASE);
	} catch {
		return DEFAULT_PATH;
	}

	// The rules look at the parsed address, because that is what a browser opens:
	// it drops tabs and line breaks, reads "\" as "/" and resolves "..".
	// Lower case because the rewrites to the backend ignore case.
	const path = url.pathname.toLowerCase();
	const isPage =
		url.origin === BASE &&
		// "/" only forwards to the dashboard and would lose the query.
		path !== "/" &&
		!/^\/(?:\/|%2f|%5c)/.test(path) &&
		!NOT_A_PAGE.some((p) => path === p || path.startsWith(`${p}/`));

	return isPage ? `${url.pathname}${url.search}${url.hash}` : DEFAULT_PATH;
}

/** The sign-in address that leads back to `wanted`. */
export function loginPath(wanted: NextParam): string {
	const next = safeNextPath(wanted);
	return next === DEFAULT_PATH ? "/login" : `/login?${new URLSearchParams({ next })}`;
}

/**
 * The same address in the form better-auth accepts as `callbackURL`. In a query
 * it refuses characters like ":" and ",", which can be percent-encoded without
 * changing what the page reads. In a path it refuses "%" as well, so there an
 * unusual address (no panel page has one) falls back to the dashboard, and
 * "#..." has no accepted form at all.
 */
export function socialCallbackUrl(next: string): string {
	const { pathname, search } = new URL(safeNextPath(next), BASE);
	if (/[^\w\-.+/@]/.test(pathname)) return DEFAULT_PATH;
	const query = search
		.slice(1)
		.replace(/[^\w\-.+/=&%@]/g, (char) => `%${char.charCodeAt(0).toString(16)}`);
	return query ? `${pathname}?${query}` : pathname;
}
