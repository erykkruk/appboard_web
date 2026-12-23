import { afterEach, describe, expect, mock, test } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";

import type { PublishingDiff } from "@/lib/types";

import { changesByLanguage, TextChanges } from "./text-changes";

afterEach(cleanup);

const diff = (values: Partial<PublishingDiff>): PublishingDiff => ({
	field: "title",
	newValue: "Trips: Plan and pack",
	oldValue: "Trips: Travel Planner",
	source: "listing",
	...values,
});

function renderChanges(
	fields: PublishingDiff[],
	props: Partial<ComponentProps<typeof TextChanges>> = {},
) {
	const keep = mock(async () => {});
	const keepAll = mock(async () => {});
	const removeLanguage = mock(async () => {});
	render(
		<TextChanges
			appId="app-1"
			disabled={false}
			keepStoreText={{
				isPending: false,
				isWriting: () => false,
				keep,
				keepAll,
				removeLanguage,
			}}
			languages={[{ fields, language: "en-US" }]}
			platform="ios"
			versionHref="/apps/app-1/versions/v-1"
			{...props}
		/>,
	);
	return { keep, keepAll, removeLanguage, user: userEvent.setup() };
}

const keepButton = () => screen.queryByRole("button", { name: /Keep the store text/ });

describe("changesByLanguage", () => {
	test("puts both kinds of drafts of one language together, in a fixed order", () => {
		const listing = diff({ field: "keywords" });
		const version = diff({ field: "description", source: "version" });
		expect(
			changesByLanguage([
				{ diffs: [listing], fields: ["keywords"], language: "pl" },
				{ diffs: [listing], fields: ["keywords"], language: "en-US" },
				{ diffs: [version], fields: ["description"], language: "pl" },
				{ diffs: [], fields: ["title"], language: "de-DE" },
			]),
		).toEqual([
			{ fields: [listing], language: "en-US" },
			{ fields: [listing, version], language: "pl" },
		]);
	});

	test("marks older texts and new languages", () => {
		const listing = diff({ field: "keywords" });
		const version = diff({ field: "description", source: "version" });
		expect(
			changesByLanguage([
				{ diffs: [listing], fields: ["keywords"], isLeftover: true, language: "pl" },
				{ diffs: [version], fields: ["description"], language: "pl" },
				{ diffs: [listing], fields: ["keywords"], isNewLanguage: true, language: "uk" },
			]),
		).toEqual([
			{ fields: [{ ...listing, isLeftover: true }, version], language: "pl" },
			{ fields: [listing], isNewLanguage: true, language: "uk" },
		]);
	});

	test("field names alone are not enough to show texts", () => {
		expect(changesByLanguage([{ fields: ["title"], language: "pl" }])).toBeNull();
	});
});

describe("TextChanges", () => {
	test("a short text: the old and the new one can each be read whole", () => {
		renderChanges([diff({})]);
		expect(screen.getByText("Store").nextElementSibling).toHaveTextContent(
			"Trips: Travel Planner",
		);
		expect(screen.getByText("New").nextElementSibling).toHaveTextContent(
			"Trips: Plan and pack",
		);
		expect(screen.getByText("20/30")).toBeInTheDocument();
	});

	test("an emptied text says so", () => {
		renderChanges([diff({ field: "promoText", newValue: "" })]);
		expect(screen.getByText("New").nextElementSibling).toHaveTextContent("(empty)");
	});

	test("a long text shows its lines, with the changed ones marked", () => {
		renderChanges([
			diff({ field: "fullDesc", newValue: "One\nThree", oldValue: "One\nTwo" }),
		]);
		expect(screen.getByText("Three").previousElementSibling).toHaveTextContent("+");
		expect(screen.getByText("Two").previousElementSibling).toHaveTextContent("-");
	});

	test("a line that was rewritten in part marks the words that changed", () => {
		renderChanges([
			diff({
				field: "fullDesc",
				newValue: "Intro\nEvery ticket and reservation in one place",
				oldValue: "Intro\nEvery ticket and booking in one place",
			}),
		]);
		expect(screen.getByText("booking")).toHaveClass("line-through");
		const added = screen.getByText("reservation");
		expect(added).toHaveClass("bg-green-500/30");
		expect(added.parentElement).toHaveTextContent(
			"Every ticket and reservation in one place",
		);
	});

	test("a field with a draft in both places says which text is sent", () => {
		renderChanges([
			diff({ field: "fullDesc", newValue: "From the listing" }),
			diff({ field: "description", newValue: "Sent last", source: "version" }),
			diff({ field: "keywords" }),
		]);
		expect(screen.getByText("Description (version editor)")).toBeInTheDocument();
		const row = screen.getByText("Description").closest(".space-y-1\\.5");
		expect(row).toHaveTextContent("The store gets that one");
		expect(screen.getAllByText(/The store gets that one/)).toHaveLength(1);
	});

	test("the same text in both places needs no such note", () => {
		renderChanges([
			diff({ field: "fullDesc" }),
			diff({ field: "description", source: "version" }),
		]);
		expect(screen.queryByText(/The store gets that one/)).toBeNull();
	});

	test("a copyright belongs to the version and not to a language", () => {
		renderChanges([], {
			languages: [
				{
					fields: [
						diff({ field: "copyright", newValue: "2026 Trips", oldValue: null, source: "version" }),
					],
					language: "copyright",
				},
			],
		});
		expect(screen.getByText("Copyright")).toBeInTheDocument();
		expect(screen.getByText("2026 Trips")).toBeInTheDocument();
		expect(screen.getByText(/does not know the copyright text/)).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Open the version editor" })).toHaveAttribute(
			"href",
			"/apps/app-1/versions/v-1",
		);
	});

	test("a language the store does not have can only be removed as a whole", async () => {
		const fields = [
			diff({ newValue: "Voyages", oldValue: null }),
			diff({ field: "keywords", newValue: "voyage,train", oldValue: null }),
		];
		const { removeLanguage, user } = renderChanges([], {
			languages: [{ fields, isNewLanguage: true, language: "en-US" }],
		});
		expect(keepButton()).toBeNull();
		await user.click(screen.getByRole("button", { name: "Remove this language: en-US" }));
		expect(removeLanguage).toHaveBeenCalledWith("en-US", fields);
	});

	test("a language of the store is not new, even without a name there", () => {
		renderChanges([diff({ newValue: "Reisen", oldValue: "" })], {
			newLanguageHint: "Add it first",
		});
		expect(screen.queryByText("Add it first")).toBeNull();
		expect(screen.queryByText("new language")).toBeNull();
	});

	test("a double click throws out one text", async () => {
		const { keep } = renderChanges([diff({ field: "title" }), diff({ field: "shortDesc" })]);
		await userEvent.dblClick(screen.getAllByRole("button", { name: /^Keep the store text/ })[0]);
		expect(keep).toHaveBeenCalledTimes(1);
	});

	test("a text over the limit is marked", () => {
		for (const platform of ["ios", "android"] as const) {
			renderChanges([diff({ newValue: "x".repeat(31) })], { platform });
			expect(screen.getByText("31/30")).toHaveClass("text-red-500");
			expect(screen.getByText(/^1 character too long/)).toBeInTheDocument();
			cleanup();
		}
	});

	test("a field without a known limit shows no counter", () => {
		renderChanges([diff({ field: "somethingNew" })]);
		expect(screen.queryByText(/^\d+\/\d+$/)).toBeNull();
	});

	test("fields follow the order of the store's form", () => {
		renderChanges([
			diff({ field: "description", source: "version" }),
			diff({ field: "keywords" }),
			diff({ field: "title" }),
		]);
		const labels = ["Name", "Keyword field", "Description (version editor)"].map((text) =>
			screen.getByText(text),
		);
		for (const [index, label] of labels.slice(1).entries()) {
			expect(
				labels[index].compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING,
			).toBeTruthy();
		}
	});

	test("a listing draft can be thrown out and edited", async () => {
		const change = diff({});
		const { keep, user } = renderChanges([change]);
		await user.click(
			screen.getByRole("button", { name: "Keep the store text: Name, en-US" }),
		);
		expect(keep).toHaveBeenCalledWith("en-US", change, "Name, en-US");
		expect(screen.getByRole("link", { name: "Edit Name, en-US" })).toHaveAttribute(
			"href",
			"/apps/app-1/text?language=en-US",
		);
	});

	test("a draft of the version editor only links there", () => {
		renderChanges([diff({ source: "version" })]);
		expect(keepButton()).toBeNull();
		expect(
			screen.getByRole("link", { name: "Open the version editor" }),
		).toHaveAttribute("href", "/apps/app-1/versions/v-1?language=en-US");
	});

	test("a language that is not in the store has no text to keep, with or without a name", () => {
		renderChanges([], {
			languages: [
				{
					fields: [diff({ field: "keywords", newValue: "a,b", oldValue: null })],
					isNewLanguage: true,
					language: "uk",
				},
			],
			newLanguageHint: "Add it first",
		});
		expect(screen.getByText("Add it first")).toBeInTheDocument();
		expect(screen.getByText("new language")).toBeInTheDocument();
		expect(keepButton()).toBeNull();
	});

	test("older texts are marked and can all go at once", async () => {
		const older = diff({ isLeftover: true } as Partial<PublishingDiff>);
		const { keepAll, user } = renderChanges([], {
			languages: [
				{ fields: [older, diff({ field: "keywords" })], language: "en-US" },
				{ fields: [older], language: "pl" },
			],
		});
		expect(screen.getByText(/^2 texts are marked as older/)).toBeInTheDocument();
		expect(screen.getAllByText("older")).toHaveLength(2);
		await user.click(screen.getByRole("button", { name: /for all older ones/ }));
		expect(keepAll).toHaveBeenCalledWith([
			{ ...older, language: "en-US" },
			{ ...older, language: "pl" },
		]);
	});

	test("nothing can be thrown out while the texts are being published", () => {
		renderChanges([diff({})], { disabled: true });
		expect(keepButton()).toBeDisabled();
	});

	test("each text can be copied when the app has no store connection", async () => {
		const onCopy = mock(() => {});
		const { user } = renderChanges([diff({})], { onCopy, platform: "android" });
		const card = screen.getByText("en-US").closest("[data-slot=card]") as HTMLElement;
		await user.click(within(card).getByRole("button", { name: "Copy Title, en-US" }));
		expect(onCopy).toHaveBeenCalledWith("Trips: Plan and pack", "Title");
	});
});
