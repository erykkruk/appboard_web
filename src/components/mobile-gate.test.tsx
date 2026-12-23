import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";

import { MobileGate } from "./mobile-gate";

afterEach(cleanup);

describe("MobileGate", () => {
	test("renders the gated view for desktop viewports", () => {
		render(
			<MobileGate>
				<p>Editor canvas</p>
			</MobileGate>,
		);
		expect(screen.getByText("Editor canvas")).toBeInTheDocument();
	});

	test("always renders the explanation, hidden above the md breakpoint", () => {
		render(
			<MobileGate>
				<p>Editor canvas</p>
			</MobileGate>,
		);
		const heading = screen.getByText("Not supported on mobile yet");
		expect(heading).toBeInTheDocument();
		// CSS decides which half is visible, so the message ships in the server
		// render too and desktop never flashes it.
		expect(heading.closest("div.md\\:hidden")).not.toBeNull();
	});

	test("links back to the dashboard by default and honours an override", () => {
		const { unmount } = render(
			<MobileGate>
				<p>Editor canvas</p>
			</MobileGate>,
		);
		expect(
			screen.getByText("Back to dashboard").closest("a")?.getAttribute("href"),
		).toBe("/dashboard");
		unmount();

		render(
			<MobileGate backHref="/" backLabel="Back to home">
				<p>Editor canvas</p>
			</MobileGate>,
		);
		expect(
			screen.getByText("Back to home").closest("a")?.getAttribute("href"),
		).toBe("/");
	});

	describe("on a phone", () => {
		const desktopWidth = window.innerWidth;

		beforeEach(() => {
			window.innerWidth = 390;
		});
		afterEach(() => {
			window.innerWidth = desktopWidth;
		});

		test("a gated view is not mounted at all", () => {
			render(
				<MobileGate>
					<p>Editor canvas</p>
				</MobileGate>,
			);
			expect(screen.queryByText("Editor canvas")).toBeNull();
			expect(screen.getByText("Not supported on mobile yet")).toBeInTheDocument();
		});

		test("an open page is shown, without the explanation", () => {
			render(
				<MobileGate open>
					<p>Texts to approve</p>
				</MobileGate>,
			);
			const page = screen.getByText("Texts to approve");
			expect(page.closest(".hidden")).toBeNull();
			expect(screen.queryByText("Not supported on mobile yet")).toBeNull();
		});
	});
});
