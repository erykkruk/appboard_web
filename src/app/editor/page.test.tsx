import { afterEach, beforeEach, expect, mock, test } from "bun:test";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { TooltipProvider } from "@/components/ui/tooltip";
import { createDefaultScene } from "@/lib/screenshot-editor";

mock.module("next/navigation", () => ({
	useParams: () => ({}),
	usePathname: () => "/editor",
	useRouter: () => ({ push: () => {}, replace: () => {} }),
	useSearchParams: () => new URLSearchParams(),
}));

const { default: GuestEditorPage } = await import("./page");

const DRAFT_KEY = "appboard-guest-editor-draft";
const storedDraft = () =>
	JSON.parse(window.localStorage.getItem(DRAFT_KEY) ?? "{}");

beforeEach(() => {
	const scene = createDefaultScene("APP_IPHONE_67");
	scene.textLayers[0].text = "My own words";
	window.localStorage.setItem(
		DRAFT_KEY,
		JSON.stringify({
			displayType: "APP_IPHONE_67",
			language: "en-US",
			name: "Mine",
			scenes: { "en-US": scene },
		}),
	);
});

afterEach(() => {
	cleanup();
	window.localStorage.clear();
});

async function switchToDuoInner() {
	render(
		<TooltipProvider>
			<GuestEditorPage />
		</TooltipProvider>,
	);
	screen
		.getAllByRole("combobox")
		.find((select) => select.textContent?.includes('iPhone 6.7"'))
		?.focus();
	await userEvent.keyboard("{Enter}");
	await userEvent.click(
		screen.getByRole("option", { name: "iPhone Duo (inner)" }),
	);
}

test("another device changes canvas and frame and keeps the guest's work", async () => {
	await switchToDuoInner();

	expect(screen.getByText(/^2853.2007px$/)).toBeInTheDocument();
	await waitFor(() =>
		expect(storedDraft().displayType).toBe("APP_IPHONE_DUO_INNER"),
	);
	const scene = storedDraft().scenes["en-US"];
	expect(scene.device.frame).toBe("iphone-duo-open");
	expect(scene.device.style).toBeUndefined();
	expect(scene.textLayers[0].text).toBe("My own words");
});

test("another device changes every language, and undo takes it all back", async () => {
	const before = storedDraft();
	before.scenes.pl = createDefaultScene("APP_IPHONE_67");
	window.localStorage.setItem(DRAFT_KEY, JSON.stringify(before));
	await switchToDuoInner();
	await waitFor(() =>
		expect(storedDraft().displayType).toBe("APP_IPHONE_DUO_INNER"),
	);
	for (const language of ["en-US", "pl"]) {
		const { device, height, width } = storedDraft().scenes[language];
		expect([language, width, height]).toEqual([language, 2853, 2007]);
		expect(device.frame).toBe("iphone-duo-open");
	}

	await userEvent.click(screen.getByRole("button", { name: /Undo/ }));
	await waitFor(() => expect(storedDraft()).toEqual(before));
});
