"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { assertNoDraftSave, draftSaveKey } from "@/hooks/use-read-changes";
import { api } from "@/lib/api";
import type { ListingDiffField } from "@/lib/types";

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
		onSuccess: () => {
			// Prefix match: the language list, every per-language read and the
			// Publish diff all change when one draft is written. A brand-new
			// app depends on the list refetch to show its first language at all.
			queryClient.invalidateQueries({ queryKey: ["listings", appId] });
			// Returned, so the mutation stays pending until an open publish page
			// lists the changes that are left.
			return Promise.all([
				queryClient.invalidateQueries({ queryKey: ["listing-diffs", appId] }),
				queryClient.invalidateQueries({
					queryKey: ["publishing", appId, "overview"],
				}),
			]);
		},
	});
}

/** How long a text that was thrown out can be brought back. */
const UNDO_MS = 15_000;

/**
 * Throws drafted texts out: the draft gets the store's text back, so there is
 * nothing left to publish for that field. The endpoint takes no null; an empty
 * text counts as "the store has none", and a language that the store does not
 * have is gone when all its texts are empty.
 */
export function useKeepStoreText(appId: string) {
	const { isPending, mutateAsync, variables } = useUpdateListing(appId);

	const write = async (
		language: string,
		changes: ListingDiffField[],
		text: "newValue" | "oldValue",
	) => {
		const data = Object.fromEntries(
			changes.map((change) => [change.field, change[text] ?? ""]),
		);
		try {
			await mutateAsync({ data, language });
			return true;
		} catch (err) {
			toast.error(
				err instanceof Error && err.message
					? err.message
					: "Could not save the draft",
			);
			return false;
		}
	};

	/** `message` names what is gone: two of them can stand there. */
	const throwOut = async (
		language: string,
		changes: ListingDiffField[],
		message: string,
	) => {
		if (!(await write(language, changes, "oldValue"))) return;
		// The dropped text exists nowhere else, and a phone has no text editor
		// to type it back. So the way back stays longer than a normal message.
		const id = toast.success(message, {
			action: {
				label: "Undo",
				onClick: async (event) => {
					// Stays until the text is back, so a failed save can be tried again.
					event.preventDefault();
					if (await write(language, changes, "newValue")) toast.dismiss(id);
				},
			},
			classNames: { actionButton: "max-md:h-11!" },
			duration: UNDO_MS,
		});
	};

	return {
		isPending,
		isWriting: (language: string, field: string) =>
			isPending && variables.language === language && field in variables.data,
		keep: (language: string, change: ListingDiffField, label: string) =>
			throwOut(language, [change], `Change removed: ${label}`),
		removeLanguage: (language: string, changes: ListingDiffField[]) =>
			throwOut(language, changes, `Language removed: ${language}`),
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
