/**
 * Human-readable labels for listing fields. Single source of truth used by
 * history timeline, history page, push preview dialog, and any other UI that
 * needs to render a localized field name.
 */
export const LISTING_FIELD_LABELS: Record<string, string> = {
	copyright: "Copyright",
	fullDesc: "Full Description",
	keywords: "Keywords",
	marketingUrl: "Marketing URL",
	privacyUrl: "Privacy URL",
	promoText: "Promotional Text",
	shortDesc: "Short Description",
	supportUrl: "Support URL",
	title: "Title",
	videoUrl: "Promo video (YouTube URL)",
	whatsNew: "What's New",
};

export function getListingFieldLabel(field: string): string {
	return LISTING_FIELD_LABELS[field] ?? field;
}

/** A version has one copyright, so the backend lists it under this "language". */
export const COPYRIGHT_REF = "copyright";

/** Where a pending change belongs: a language, or the whole version. */
export function getChangePlace(language: string): string {
	return language === COPYRIGHT_REF ? getListingFieldLabel(COPYRIGHT_REF) : language;
}
