import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const push = mock<(path: string) => void>(() => {});
const redirect = mock<(path: string) => void>(() => {});

mock.module("next/navigation", () => ({
	redirect,
	useParams: () => ({}),
	usePathname: () => "/login",
	useRouter: () => ({ push }),
	useSearchParams: () => new URLSearchParams(),
}));
// Three.js needs a canvas, which happy-dom does not have.
mock.module("@/components/login-logo-3d", () => ({ LoginLogo3d: () => null }));

const { happyDOM } = window as unknown as { happyDOM: { setURL: (url: string) => void } };
const openPage = (path: string) => happyDOM.setURL(`http://localhost:6600${path}`);

// The auth client takes the address of the panel and `fetch` when it is loaded.
openPage("/login");
const originalFetch = globalThis.fetch;
globalThis.fetch = (async () =>
	new Response(JSON.stringify({ token: "made-up", user: { id: "u-1" } }), {
		headers: { "content-type": "application/json" },
	})) as unknown as typeof fetch;
const { default: LoginPage } = await import("./page");
const { default: RegisterPage } = await import("../register/page");

const PUBLISH = "/apps/app-1/publish";

beforeEach(() => {
	push.mockClear();
	redirect.mockClear();
});

afterEach(cleanup);

afterAll(() => {
	globalThis.fetch = originalFetch;
	happyDOM.setURL("about:blank");
});

async function signIn(address: string) {
	openPage(address);
	const user = userEvent.setup();
	render(<LoginPage />);
	await user.click(screen.getByRole("button", { name: "Sign in with a password" }));
	await user.type(screen.getByLabelText("Email"), "person@example.test");
	await user.type(screen.getByLabelText("Password"), "made-up-password");
	await user.click(screen.getByRole("button", { name: "Sign In" }));
	await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
	return push.mock.calls[0][0];
}

describe("where sign-in leads", () => {
	test("to the page the link was for", async () => {
		expect(await signIn(`/login?next=${encodeURIComponent(PUBLISH)}`)).toBe(PUBLISH);
	});

	test("to the dashboard when there is none, or it is no page of this panel", async () => {
		expect(await signIn("/login")).toBe("/dashboard");
		cleanup();
		push.mockClear();
		expect(await signIn("/login?next=%2F%2Fevil.example")).toBe("/dashboard");
	});

	test("the old sign-up address keeps the page", async () => {
		await RegisterPage({ searchParams: Promise.resolve({ next: PUBLISH }) });
		expect(redirect).toHaveBeenCalledWith(`/login?next=${encodeURIComponent(PUBLISH)}`);
	});
});
