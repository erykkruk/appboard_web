import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast, Toaster } from "sonner";

import { showReplacedTexts } from "@/lib/replaced-texts";

const writeText = mock<(text: string) => Promise<void>>(async () => {});
const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
const place = { editor: "the version editor", language: "en-US" };

beforeEach(() => {
	writeText.mockClear();
	Object.defineProperty(navigator, "clipboard", {
		configurable: true,
		value: { writeText },
	});
	render(<Toaster />);
});

afterEach(() => {
	toast.dismiss();
	cleanup();
	if (clipboard) Object.defineProperty(navigator, "clipboard", clipboard);
	else Reflect.deleteProperty(navigator, "clipboard");
});

const copyButton = () => screen.findByRole("button", { name: "Copy it" });

describe("showReplacedTexts", () => {
	test("offers the only copy of a text that an edit has replaced", async () => {
		showReplacedTexts({ shortDesc: "Written for an hour" }, place);

		fireEvent.click(await copyButton());

		expect(
			screen.getByText("Another unsent text was replaced (en-US): Subtitle"),
		).toBeInTheDocument();
		expect(writeText.mock.calls).toEqual([["Written for an hour"]]);
		expect(await screen.findByText("Copied")).toBeInTheDocument();
	});

	test("names each text when there are more of them", async () => {
		showReplacedTexts({ fullDesc: "Old", keywords: "a,b" }, place);

		fireEvent.click(await copyButton());

		await waitFor(() =>
			expect(writeText.mock.calls).toEqual([
				["Description:\nOld\n\nKeyword field:\na,b"],
			]),
		);
	});

	test("keeps the message when copying fails", async () => {
		writeText.mockImplementationOnce(async () => {
			throw new Error("Not allowed");
		});
		showReplacedTexts({ title: "Old name" }, place);

		fireEvent.click(await copyButton());

		expect(await screen.findByText("Could not copy")).toBeInTheDocument();
		expect(await copyButton()).toBeInTheDocument();
	});

	test("says nothing when nothing was replaced", async () => {
		showReplacedTexts(undefined, place);
		showReplacedTexts({}, place);
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(screen.queryByRole("button")).toBeNull();
	});
});
