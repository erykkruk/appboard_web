import { describe, expect, test } from "bun:test";

import { applyOrientation, createDefaultScene } from "@/lib/screenshot-editor";

import { renderScene } from "./render-scene";

/** A 2D context that only remembers which part of an image was drawn where. */
function recordingContext() {
	const drawn: number[][] = [];
	const ctx = new Proxy({} as Record<string, unknown>, {
		get: (target, key: string) => {
			if (key === "drawImage") {
				return (_source: unknown, ...rects: number[]) => drawn.push(rects);
			}
			if (key === "measureText") return () => ({ width: 100 });
			if (key.startsWith("create")) return () => ({ addColorStop: () => {} });
			return target[key] ?? (() => {});
		},
	});
	return { ctx: ctx as unknown as CanvasRenderingContext2D, drawn };
}

describe("iPhone Duo frames", () => {
	const OUTER = "APP_IPHONE_DUO_OUTER";
	const INNER = "APP_IPHONE_DUO_INNER";

	test("a store screenshot of the display shows whole on its frame", () => {
		for (const [canvas, orientation, width, height] of [
			[OUTER, "portrait", 1398, 2034],
			[INNER, "landscape", 2853, 2007],
			[INNER, "portrait", 2007, 2853],
		] as const) {
			const scene = applyOrientation(
				createDefaultScene(canvas),
				canvas,
				orientation,
			);
			const { ctx, drawn } = recordingContext();
			renderScene(ctx, scene, {
				screenshot: { height, source: {} as CanvasImageSource, width },
			});

			expect(drawn).toHaveLength(1);
			const [, , shownWidth, shownHeight] = drawn[0];
			expect(shownWidth / width).toBeGreaterThan(0.995);
			expect(shownHeight / height).toBeGreaterThan(0.995);
		}
	});
});
