"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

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

/**
 * Throws one drafted text out: the draft gets the store's text back, so there
 * is nothing left to publish for that field. The endpoint takes no null; an
 * empty text counts as "the store has none".
 */
export function useKeepStoreText(appId: string) {
	const { isPending, mutateAsync, variables } = useUpdateListing(appId);

	const write = async (
		language: string,
		field: string,
		value: string | null,
	) => {
		try {
			await mutateAsync({ data: { [field]: value ?? "" }, language });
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

	const keep = async (language: string, change: ListingDiffField) => {
		if (!(await write(language, change.field, change.oldValue))) return;
		// The dropped text exists nowhere else, and a phone has no text editor
		// to type it back.
		toast.success("Change removed", {
			action: {
				label: "Undo",
				onClick: () => write(language, change.field, change.newValue),
			},
		});
	};

	return {
		isPending,
		isWriting: (language: string, field: string) =>
			isPending && variables.language === language && field in variables.data,
		keep,
	};
}

/**
 * The way out for an app without a store API: after the text is pasted into
 * the store by hand, this closes the drafts and records the change, so the
 * diff empties, History fills, the rank chart gets its marker and the draft
 * reminder stops.
 */
export function useMarkPublished(appId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () => api.listings.markPublished(appId),
		onSuccess: () => {
			for (const key of ["listings", "listing-diffs", "history"]) {
				queryClient.invalidateQueries({ queryKey: [key, appId] });
			}
			// Rank chart annotations live under the tracking prefix.
			queryClient.invalidateQueries({ queryKey: ["apps", appId, "tracking"] });
		},
	});
}
