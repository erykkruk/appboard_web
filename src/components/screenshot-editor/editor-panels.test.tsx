import { afterEach, describe, expect, mock, test } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { SceneData, SceneExtraDevice } from "@/lib/types";

import { LayersPanel, PropertiesPanel } from "./editor-panels";

afterEach(cleanup);

function buildScene(textCount: number): SceneData {
	return {
		width: 1290,
		height: 2796,
		background: { type: "color", value: "#000" },
		device: { frame: "iphone", scale: 0.72, offsetX: 0, offsetY: 0.12 },
		textLayers: Array.from({ length: textCount }, (_, i) => ({
			id: `t${i}`,
			text: `Layer ${i}`,
			x: 0.5,
			y: 0.2,
			fontFamily: "sans",
			fontSize: 80,
			color: "#fff",
			align: "center" as const,
		})),
	};
}

const noopLayerProps = {
	onAddText: mock(() => {}),
	onDeleteText: mock(() => {}),
	onAddAnnotation: mock(() => {}),
	onAddShape: mock(() => {}),
	onAddImage: mock(() => {}),
	onDeleteAnnotation: mock(() => {}),
	onDuplicateText: mock(() => {}),
	onDuplicateAnnotation: mock(() => {}),
	onReorderText: mock(() => {}),
	onReorderAnnotation: mock(() => {}),
	onAddEmoji: mock(() => {}),
	onAddDevice: mock(() => {}),
	onDeleteDevice: mock(() => {}),
};

const noopPropertiesProps = {
	onPatchScene: mock(() => {}),
	onPatchTextLayer: mock(() => {}),
	onPatchAnnotation: mock(() => {}),
	onPickBackgroundImage: mock(() => {}),
	onPickScreenshot: mock(() => {}),
	onUploadFont: mock(() => {}),
	onReplaceAnnotationImage: mock(() => {}),
	onDeleteAnnotation: mock(() => {}),
};

function sceneWithBadge(): SceneData {
	return {
		...buildScene(0),
		annotations: [
			{
				id: "a0",
				type: "badge",
				text: "NEW",
				x: 0.5,
				y: 0.5,
				fontSize: 60,
				color: "#fff",
				bg: "#f00",
			},
		],
	};
}

describe("LayersPanel", () => {
	test("renders background, device and each text layer", () => {
		render(
			<LayersPanel
				scene={buildScene(2)}
				selectedLayerId={null}
				onSelectLayer={mock(() => {})}
				{...noopLayerProps}
			/>,
		);
		expect(screen.getByText("Background")).toBeInTheDocument();
		expect(screen.getByText("Device + screenshot")).toBeInTheDocument();
		expect(screen.getByText("Layer 0")).toBeInTheDocument();
		expect(screen.getByText("Layer 1")).toBeInTheDocument();
	});

	test("lists extra devices as uniform 'Device + screenshot N' objects", () => {
		const scene: SceneData = {
			...buildScene(0),
			extraDevices: [
				{ frame: "iphone", id: "d2", offsetX: 0.1, offsetY: 0.1, scale: 0.4 },
				{
					frame: "android",
					id: "d3",
					offsetX: 0.2,
					offsetY: 0.2,
					scale: 0.4,
					style: "3d",
				},
			],
		};
		render(
			<LayersPanel
				scene={scene}
				selectedLayerId={null}
				onSelectLayer={mock(() => {})}
				{...noopLayerProps}
			/>,
		);
		expect(screen.getByText("Device + screenshot")).toBeInTheDocument();
		expect(screen.getByText("Device + screenshot 2")).toBeInTheDocument();
		expect(screen.getByText("Device + screenshot 3")).toBeInTheDocument();
	});

	test("shows an empty hint when there are no text layers", () => {
		render(
			<LayersPanel
				scene={buildScene(0)}
				selectedLayerId={null}
				onSelectLayer={mock(() => {})}
				{...noopLayerProps}
			/>,
		);
		expect(screen.getByText("No text layers.")).toBeInTheDocument();
	});

	test("fires onSelectLayer with the layer id when clicked", async () => {
		const onSelectLayer = mock((id: string | null) => id);
		render(
			<LayersPanel
				scene={buildScene(1)}
				selectedLayerId={null}
				onSelectLayer={onSelectLayer}
				{...noopLayerProps}
			/>,
		);
		await userEvent.click(screen.getByText("Layer 0"));
		expect(onSelectLayer).toHaveBeenCalledWith("t0");
	});

	test("fires onAddText when the Text button is clicked", async () => {
		const onAddText = mock(() => {});
		render(
			<LayersPanel
				scene={buildScene(0)}
				selectedLayerId={null}
				onSelectLayer={mock(() => {})}
				{...noopLayerProps}
				onAddText={onAddText}
			/>,
		);
		await userEvent.click(screen.getByText("Text"));
		expect(onAddText).toHaveBeenCalled();
	});

	test("fires onDeleteText with the layer id from the trash button", async () => {
		const onDeleteText = mock((id: string) => id);
		render(
			<LayersPanel
				scene={buildScene(1)}
				selectedLayerId="t0"
				onSelectLayer={mock(() => {})}
				{...noopLayerProps}
				onDeleteText={onDeleteText}
			/>,
		);
		await userEvent.click(screen.getByLabelText("Delete text layer"));
		expect(onDeleteText).toHaveBeenCalledWith("t0");
	});

	test("lists annotations and shows an empty hint when there are none", () => {
		const { rerender } = render(
			<LayersPanel
				scene={buildScene(0)}
				selectedLayerId={null}
				onSelectLayer={mock(() => {})}
				{...noopLayerProps}
			/>,
		);
		expect(screen.getByText("No annotations.")).toBeInTheDocument();

		rerender(
			<LayersPanel
				scene={sceneWithBadge()}
				selectedLayerId={null}
				onSelectLayer={mock(() => {})}
				{...noopLayerProps}
			/>,
		);
		expect(screen.getByText("NEW")).toBeInTheDocument();
	});

	test("fires onDeleteAnnotation from the annotation trash button", async () => {
		const onDeleteAnnotation = mock((id: string) => id);
		render(
			<LayersPanel
				scene={sceneWithBadge()}
				selectedLayerId="a0"
				onSelectLayer={mock(() => {})}
				{...noopLayerProps}
				onDeleteAnnotation={onDeleteAnnotation}
			/>,
		);
		await userEvent.click(screen.getByLabelText("Delete annotation"));
		expect(onDeleteAnnotation).toHaveBeenCalledWith("a0");
	});
});

describe("PropertiesPanel — Do Not Translate toggle", () => {
	test("toggling 'Do not translate' patches doNotTranslate on the selected layer", async () => {
		const onPatchTextLayer = mock(
			(id: string, patch: Record<string, unknown>) => ({ id, patch }),
		);
		render(
			<PropertiesPanel
				scene={buildScene(1)}
				selectedLayerId="t0"
				{...noopPropertiesProps}
				onPatchTextLayer={onPatchTextLayer}
			/>,
		);

		await userEvent.click(screen.getByLabelText("Do not translate"));
		expect(onPatchTextLayer).toHaveBeenCalledWith("t0", {
			doNotTranslate: true,
		});
	});
});

describe("PropertiesPanel — annotation editing", () => {
	test("editing the annotation text patches the selected annotation", async () => {
		const onPatchAnnotation = mock(
			(id: string, patch: Record<string, unknown>) => ({ id, patch }),
		);
		render(
			<PropertiesPanel
				scene={sceneWithBadge()}
				selectedLayerId="a0"
				{...noopPropertiesProps}
				onPatchAnnotation={onPatchAnnotation}
			/>,
		);

		const textarea = screen.getByDisplayValue("NEW");
		await userEvent.type(textarea, "!");
		expect(onPatchAnnotation).toHaveBeenCalled();
		expect(onPatchAnnotation.mock.calls[0][0]).toBe("a0");
	});
});

describe("PropertiesPanel: device frame and style", () => {
	function renderDevice(device: SceneData["device"]) {
		const onPatchScene = mock((patch: Partial<SceneData>) => patch);
		render(
			<PropertiesPanel
				scene={{ ...buildScene(0), device }}
				selectedLayerId="__device"
				{...noopPropertiesProps}
				onPatchScene={onPatchScene}
			/>,
		);
		return onPatchScene;
	}

	async function openSelect(label: string) {
		const trigger = screen
			.getByText(label)
			.parentElement?.querySelector<HTMLElement>('[role="combobox"]');
		trigger?.focus();
		await userEvent.keyboard("{Enter}");
	}

	const placed = { offsetX: 0, offsetY: 0.12, scale: 0.72 };

	test("offers the 3D model only for a frame that has one", async () => {
		renderDevice({ ...placed, frame: "iphone-duo" });
		await openSelect("Style");
		expect(screen.getByRole("option", { name: /Realistic/ })).toBeInTheDocument();
		expect(screen.queryAllByRole("option", { name: /3D model/ })).toHaveLength(0);
		cleanup();

		renderDevice({ ...placed, frame: "iphone" });
		await openSelect("Style");
		expect(screen.getByRole("option", { name: /3D model/ })).toBeInTheDocument();
	});

	test("picking the open iPhone Duo leaves the 3D phone behind", async () => {
		const onPatchScene = renderDevice({
			...placed,
			frame: "iphone",
			modelId: "iphone-15-pro-max",
			style: "3d",
		});
		await openSelect("Frame");
		await userEvent.click(
			screen.getByRole("option", { name: "iPhone Duo (open)" }),
		);
		expect(onPatchScene.mock.calls[0][0].device).toMatchObject({
			frame: "iphone-duo-open",
			style: "realistic",
		});
	});

	test("an added device follows its frame the same way", async () => {
		const onPatchExtraDevice = mock(
			(_id: string, patch: Partial<SceneExtraDevice>) => patch,
		);
		const extra: SceneExtraDevice = {
			...placed,
			frame: "iphone",
			id: "d2",
			modelId: "iphone-15-pro-max",
			style: "3d",
		};
		render(
			<PropertiesPanel
				scene={{ ...buildScene(0), extraDevices: [extra] }}
				selectedLayerId="__extra:d2"
				{...noopPropertiesProps}
				onPatchExtraDevice={onPatchExtraDevice}
			/>,
		);
		await openSelect("Frame");
		await userEvent.click(
			screen.getByRole("option", { name: "iPhone Duo (open)" }),
		);
		expect(onPatchExtraDevice.mock.calls[0][1]).toMatchObject({
			frame: "iphone-duo-open",
			style: "realistic",
		});
	});

	test("an added iPhone Duo is not offered the 3D model", async () => {
		const extra: SceneExtraDevice = { ...placed, frame: "iphone-duo", id: "d2" };
		render(
			<PropertiesPanel
				scene={{ ...buildScene(0), extraDevices: [extra] }}
				selectedLayerId="__extra:d2"
				{...noopPropertiesProps}
				onPatchExtraDevice={() => {}}
			/>,
		);
		await openSelect("Style");
		expect(screen.queryAllByRole("option", { name: /Realistic/ })).toHaveLength(1);
		expect(screen.queryAllByRole("option", { name: /3D model/ })).toHaveLength(0);
	});
});
