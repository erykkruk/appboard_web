import { toast } from "sonner";

import { getListingFieldLabel } from "@/lib/field-labels";
import { listingFieldsFor } from "@/lib/listing-limits";
import type { ReplacedTexts } from "@/lib/types";

/** Somebody who is still typing has to see it and decide. */
const NOTICE_MS = 20_000;

/** Only App Store texts can be edited in two places. */
const labelOf = (field: string) =>
	listingFieldsFor("ios").find((f) => f.key === field)?.label ??
	getListingFieldLabel(field);

/** Offers texts that AppBoard keeps nowhere. `title` gets the names of the fields. */
function offerCopy(title: string, texts: ReplacedTexts, description: string) {
	const fields = Object.entries(texts);
	if (fields.length === 0) return;
	const text =
		fields.length === 1
			? fields[0][1]
			: fields.map(([f, value]) => `${labelOf(f)}:\n${value}`).join("\n\n");
	const id = toast.warning(
		`${title}: ${fields.map(([field]) => labelOf(field)).join(", ")}`,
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
 * text of the other one.
 */
export function showReplacedTexts(
	texts: ReplacedTexts | undefined,
	{ editor, language }: { editor: string; language?: string },
) {
	offerCopy(
		`Another unsent text was replaced${language ? ` (${language})` : ""}`,
		texts ?? {},
		`It was waiting in ${editor}. AppBoard does not keep it, so copy it if you still need it.`,
	);
}
