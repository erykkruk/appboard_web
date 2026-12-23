"use client";

import {
	type QueryClient,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";

import { assertNoDraftSave, draftSaveKey } from "@/hooks/use-read-changes";
import { api } from "@/lib/api";
import { showNotBroughtBack, showReplacedTexts } from "@/lib/replaced-texts";
import type {
	ListingDiffField,
	Platform,
	SavedListingDraft,
	UndoListing,
} from "@/lib/types";

/** Draft listing patch, kept in sync with the API client signature. */
type UpdateListingData = Parameters<typeof api.listings.update>[2];

/** Every listing the app has, draft and remote, across languages. */
export function useListingList(appId: string) {
	return useQuery({
		enabled: !!appId,
		queryFn: () => api.listings.list(appId),
		queryKey: ["listings", appId, "list"],
		// The editors start from this list, and an assistant writes drafts too.
		refetchOnMount: "always",
	});
}

export function useListing(appId: string, language: string) {
	return useQuery({
		enabled: !!appId && !!language,
		queryFn: () => api.listings.get(appId, language),
		queryKey: ["listings", appId, language],
	});
}

export function useUpdateListingTranslationSettings(appId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({
			language,
			doNotTranslateFields,
			translationInstructions,
		}: {
			language: string;
			doNotTranslateFields: string[];
			translationInstructions: string;
		}) =>
			api.listings.update(appId, language, {
				doNotTranslateFields,
				translationInstructions,
			}),
		onSuccess: () => {
			// Prefix match: the per-language row, the whole-app list (a new
			// language must appear as a tab right away) and the publish diffs.
			queryClient.invalidateQueries({ queryKey: ["listings", appId] });
		},
	});
}

export function useUpdateListing(appId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({
			language,
			data,
		}: {
			language: string;
			data: UpdateListingData;
		}) => api.listings.update(appId, language, data),
		mutationKey: draftSaveKey(appId),
		onSuccess: ({ replacedVersionDraft }, { language }) => {
			showReplacedTexts(replacedVersionDraft, {
				editor: "the version editor",
				language,
			});
			return refreshDrafts(queryClient, appId);
		},
	});
}

/** Resolves once an open publish page lists the changes that are left. */
function refreshDrafts(queryClient: QueryClient, appId: string) {
	// Prefix match: the language list, every per-language read and the
	// Publish diff all change when one draft is written. A brand-new
	// app depends on the list refetch to show its first language at all.
	queryClient.invalidateQueries({ queryKey: ["listings", appId] });
	return Promise.all([
		queryClient.invalidateQueries({ queryKey: ["listing-diffs", appId] }),
		queryClient.invalidateQueries({
			queryKey: ["publishing", appId, "overview"],
		}),
	]);
}

interface LanguageTexts {
	data: UpdateListingData;
	language: string;
	undo?: UndoListing;
}

/** What the backend answered, by language. */
type Answers = Record<string, SavedListingDraft>;

/** A drafted text that can be thrown out. */
export type TextToKeep = ListingDiffField & {
	/** Push to App Store leaves this one to the Publish page. */
	isLeftover?: boolean;
};

type LanguageChange = TextToKeep & { language: string };

/** How long a text that was thrown out can be brought back. */
const UNDO_MS = 15_000;

/**
 * Throws drafted texts out: the draft gets the store's text back, so there is
 * nothing left to publish for that field. The endpoint takes no null; an empty
 * text counts as "the store has none", and a language that the store does not
 * have is gone when all its texts are empty.
 */
export function useKeepStoreText(appId: string, platform: Platform = "ios") {
	const queryClient = useQueryClient();
	const { isPending, mutateAsync, variables } = useMutation({
		/** One language after the other. The answer has the ones that were saved. */
		mutationFn: async (languages: LanguageTexts[]) => {
			const saved: Answers = {};
			for (const { data, language, undo } of languages) {
				try {
					saved[language] = await api.listings.update(appId, language, data, undo);
				} catch (err) {
					toast.error(
						err instanceof Error && err.message
							? err.message
							: "Could not save the draft",
					);
					break;
				}
			}
			return saved;
		},
		mutationKey: draftSaveKey(appId),
		// Returned, so the mutation stays pending until the list is right again.
		onSuccess: () => refreshDrafts(queryClient, appId),
	});

	/** `removed` has the answers from throwing the same changes out. */
	const write = async (
		changes: LanguageChange[],
		text: "newValue" | "oldValue",
		removed: Answers = {},
	) => {
		const languages = [...new Set(changes.map(({ language }) => language))];
		const answers = await mutateAsync(
			languages.map((language) => {
				const own = changes.filter((change) => change.language === language);
				const { isRemoved, listing } = removed[language] ?? {};
				return {
					data: {
						...Object.fromEntries(
							own.map((change) => [change.field, change[text] ?? ""]),
						),
						// They went away with the language.
						...(isRemoved && {
							doNotTranslateFields: listing?.doNotTranslateFields ?? undefined,
							translationInstructions:
								listing?.translationInstructions ?? undefined,
						}),
					},
					language,
					// Not an edit: an older text stays older, and another text that
					// waits in the version editor stays there.
					...(text === "newValue" && {
						undo: {
							leftoverFields: own
								.filter((change) => change.isLeftover)
								.map((change) => change.field),
						},
					}),
				};
			}),
		);
		return {
			answers,
			written: changes.filter(({ language }) => language in answers),
		};
	};

	/** `message` names what is gone: two of them can stand there. */
	const throwOut = async (
		changes: LanguageChange[],
		message: (gone: LanguageChange[]) => string,
	) => {
		const { answers, written: gone } = await write(changes, "oldValue");
		if (gone.length === 0) return;
		// The dropped text exists nowhere else, and a phone has no text editor
		// to type it back. So the way back stays longer than a normal message.
		const id = toast.success(message(gone), {
			action: {
				label: "Undo",
				onClick: async (event) => {
					// Stays until the text is back, so a failed save can be tried again.
					event.preventDefault();
					const back = await write(gone, "newValue", answers);
					if (back.written.length === gone.length) toast.dismiss(id);
					for (const [language, answer] of Object.entries(back.answers)) {
						const left = gone.filter(
							(change) =>
								change.language === language &&
								answer.changedSince?.includes(change.field),
						);
						showNotBroughtBack(
							Object.fromEntries(left.map((c) => [c.field, c.newValue ?? ""])),
							{ language, platform },
						);
					}
				},
			},
			classNames: { actionButton: "max-md:h-11!" },
			duration: UNDO_MS,
		});
	};

	return {
		isPending,
		isWriting: (language: string, field: string) =>
			isPending &&
			variables.some((v) => v.language === language && field in v.data),
		keep: (language: string, change: TextToKeep, label: string) =>
			throwOut([{ ...change, language }], () => `Change removed: ${label}`),
		keepAll: (changes: LanguageChange[]) =>
			throwOut(
				changes,
				(gone) => `${gone.length} change${gone.length === 1 ? "" : "s"} removed`,
			),
		removeLanguage: (language: string, changes: TextToKeep[]) =>
			throwOut(
				changes.map((change) => ({ ...change, language })),
				() => `Language removed: ${language}`,
			),
	};
}

/**
 * The way out for an app without a store API: after the text is pasted into
 * the store by hand, this closes the drafts and records the change, so the
 * diff empties, History fills, the rank chart gets its marker and the draft
 * reminder stops. `assertRead` comes from `useReadChanges`.
 */
export function useMarkPublished(
	appId: string,
	assertRead: () => Promise<void>,
) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async () => {
			await assertRead();
			assertNoDraftSave(queryClient, appId);
			// An "Undo" would now bring a text back into a closed list.
			toast.dismiss();
			return api.listings.markPublished(appId);
		},
		onSuccess: () => {
			for (const key of ["listings", "history"]) {
				queryClient.invalidateQueries({ queryKey: [key, appId] });
			}
			// Rank chart annotations live under the tracking prefix.
			queryClient.invalidateQueries({ queryKey: ["apps", appId, "tracking"] });
			// Returned, so nothing can be thrown out of a list that is already live.
			return queryClient.invalidateQueries({
				queryKey: ["listing-diffs", appId],
			});
		},
	});
}
