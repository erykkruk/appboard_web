import { toast } from "sonner";

import { getListingFieldLabel } from "@/lib/field-labels";
import { listingFieldsFor } from "@/lib/listing-limits";
import type { Platform, ReplacedTexts } from "@/lib/types";

/** Somebody who is still typing has to see it and decide. */
const NOTICE_MS = 20_000;

const labelOf = (platform: Platform, field: string) =>
	listingFieldsFor(platform).find((f) => f.key === field)?.label ??
	getListingFieldLabel(field);

/** Offers texts that AppBoard keeps nowhere. `title` gets the names of the fields. */
function offerCopy(
	title: string,
	texts: ReplacedTexts,
	description: string,
	platform: Platform,
) {
	const fields = Object.entries(texts).map(([field, text]) => ({
		label: labelOf(platform, field),
		text,
	}));
	if (fields.length === 0) return;
	const text =
		fields.length === 1
			? fields[0].text
			: fields.map((f) => `${f.label}:\n${f.text}`).join("\n\n");
	const id = toast.warning(
		`${title}: ${fields.map((f) => f.label).join(", ")}`,
		{
			action: {
				label: "Copy it",
				onClick: async (event) => {
					// Stays when copying fails, because it is the last place with the text.
					event.preventDefault();
					try {
						await navigator.clipboard.writeText(text);
						toast.dismiss(id);
						toast.success("Copied");
					} catch {
						toast.error("Could not copy");
					}
				},
			},
			classNames: { actionButton: "max-md:h-11!" },
			description,
			duration: NOTICE_MS,
		},
	);
}

/**
 * The last edit of a field counts in both editors, so it replaces an unsent
 * text of the other one. Only App Store texts can be edited in two places.
 */
export function showReplacedTexts(
	texts: ReplacedTexts | undefined,
	{ editor, language }: { editor: string; language?: string },
) {
	offerCopy(
		`Another unsent text was replaced${language ? ` (${language})` : ""}`,
		texts ?? {},
		`It was waiting in ${editor}. AppBoard does not keep it, so copy it if you still need it.`,
		"ios",
	);
}

/** For texts that were thrown out and that an undo did not put back. */
export function showNotBroughtBack(
	texts: ReplacedTexts,
	{ language, platform }: { language: string; platform: Platform },
) {
	offerCopy(
		`Not brought back (${language})`,
		texts,
		"There is a newer text in its place, and that one stays. Copy your text if you still need it.",
		platform,
	);
}
