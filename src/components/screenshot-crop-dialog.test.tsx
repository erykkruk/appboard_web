import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

import { DISPLAY_TYPE_TARGETS, storeDisplayType } from "@/lib/screenshot-editor";

import { closestTargetSize, ScreenshotCropDialog } from "./screenshot-crop-dialog";

afterEach(cleanup);

const noop = () => {};
const file = new File(["png"], "shot.png", { type: "image/png" });

describe("closestTargetSize", () => {
	test("keeps an iPhone Duo file on the display it was made for", () => {
		for (const [width, height] of [
			[1398, 2034],
			[2034, 1398],
			[2007, 2853],
			[2853, 2007],
		]) {
			expect(closestTargetSize("APP_IPHONE_DUO", width, height)).toEqual([
				width,
				height,
			]);
		}
	});

	test("sends a scaled-down inner screenshot to the inner display", () => {
		expect(closestTargetSize("APP_IPHONE_DUO", 1427, 1004)).toEqual([
			2853, 2007,
		]);
	});

	test("sends a narrow phone screenshot to the narrower outer display", () => {
		expect(closestTargetSize("APP_IPHONE_DUO", 1206, 2622)).toEqual([
			1398, 2034,
		]);
	});

	test("accepts what the editor exports, for every iOS canvas", () => {
		for (const [canvas, size] of Object.entries(DISPLAY_TYPE_TARGETS)) {
			if (!canvas.startsWith("APP_")) continue;
			expect(closestTargetSize(storeDisplayType(canvas), ...size)).toEqual(size);
		}
	});

	test("has no answer for a device without a size table", () => {
		expect(closestTargetSize("phone", 1080, 1920)).toBeUndefined();
	});
});

describe("ScreenshotCropDialog", () => {
	// happy-dom calls every image loaded; a real one is not, right after mount.
	const complete = Object.getOwnPropertyDescriptor(
		HTMLImageElement.prototype,
		"complete",
	) as PropertyDescriptor;
	beforeAll(() => {
		Object.defineProperty(HTMLImageElement.prototype, "complete", {
			configurable: true,
			get: () => false,
		});
	});
	afterAll(() => {
		Object.defineProperty(HTMLImageElement.prototype, "complete", complete);
	});

	test("targets the current device after the page switched to another one", () => {
		const { rerender } = render(
			<ScreenshotCropDialog
				file={null}
				displayType="APP_IPHONE_65"
				onConfirm={noop}
				onCancel={noop}
			/>,
		);
		rerender(
			<ScreenshotCropDialog
				file={file}
				displayType="APP_IPAD_PRO_129"
				onConfirm={noop}
				onCancel={noop}
			/>,
		);
		expect(screen.getByText("Target: 2064 x 2752px")).toBeInTheDocument();

		rerender(
			<ScreenshotCropDialog
				file={file}
				displayType="APP_IPHONE_DUO"
				onConfirm={noop}
				onCancel={noop}
			/>,
		);
		expect(screen.getByText("Target: 1398 x 2034px")).toBeInTheDocument();
	});

	const openDialog = (current: File, displayType = "APP_IPHONE_DUO") => (
		<ScreenshotCropDialog
			file={current}
			displayType={displayType}
			onConfirm={noop}
			onCancel={noop}
		/>
	);
	const loadImage = (naturalWidth: number, naturalHeight: number) => {
		const image = document.querySelector("[role=dialog] img") as HTMLElement;
		Object.defineProperties(image, {
			naturalHeight: { configurable: true, value: naturalHeight },
			naturalWidth: { configurable: true, value: naturalWidth },
		});
		fireEvent.load(image);
	};

	test("starts on the iPhone Duo display and orientation of the file", () => {
		for (const [width, height, label] of [
			[1398, 2034, "outer"],
			[2034, 1398, "outer"],
			[2007, 2853, "inner"],
			[2853, 2007, "inner"],
		] as const) {
			render(openDialog(file));
			loadImage(width, height);
			expect(
				screen.getByText(`Target: ${width} x ${height}px`),
			).toBeInTheDocument();
			// The select offers the sizes of the current orientation only.
			expect(screen.getByRole("combobox")).toHaveTextContent(
				`${width} x ${height} (${label})`,
			);
			cleanup();
		}
	});

	test("other devices keep starting in portrait", () => {
		render(openDialog(file, "APP_IPAD_PRO_129"));
		loadImage(2752, 2064);
		expect(screen.getByText("Target: 2064 x 2752px")).toBeInTheDocument();
	});

	const wait = (ms: number) =>
		act(() => new Promise<void>((done) => setTimeout(done, ms)));

	test("keeps the size of an image that loads while the dialog settles", async () => {
		render(openDialog(file));
		const target = screen.getByText(/^Target:/);
		// Outside act(), so that every state change is painted like in a browser.
		const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
		env.IS_REACT_ACT_ENVIRONMENT = false;
		try {
			const before = target.textContent;
			for (let i = 0; i < 300 && target.textContent === before; i++) {
				await new Promise((done) => setImmediate(done));
				if (i % 2) await new Promise((done) => setTimeout(done, 0));
			}
			loadImage(2853, 2007);
			await new Promise((done) => setTimeout(done, 300));
		} finally {
			env.IS_REACT_ACT_ENVIRONMENT = true;
		}
		expect(target.textContent).toBe("Target: 2853 x 2007px");
	});

	test("cannot confirm the next file before its own image has loaded", async () => {
		const { rerender } = render(openDialog(file));
		loadImage(2853, 2007);
		const confirm = screen.getByRole("button", { name: "Continue" });
		expect(confirm.hasAttribute("disabled")).toBe(false);

		fireEvent.click(confirm);
		rerender(openDialog(new File(["png"], "next.png", { type: "image/png" })));
		await wait(300);
		expect(confirm.hasAttribute("disabled")).toBe(true);

		loadImage(1398, 2034);
		expect(confirm.hasAttribute("disabled")).toBe(false);
	});
});
