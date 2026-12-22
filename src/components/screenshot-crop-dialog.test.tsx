import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";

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

	test("has no answer for a device without a size table", () => {
		expect(closestTargetSize("phone", 1080, 1920)).toBeUndefined();
	});
});

describe("ScreenshotCropDialog", () => {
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
});
