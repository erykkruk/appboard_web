"use client";

import type { QueryClient, UseQueryResult } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";

import type { ListingDiff, PublishingOverview } from "@/lib/types";

/** Long enough to be seen by somebody who just came back to the page. */
const NOTICE_MS = 15_000;
/** Nobody reads a new text faster. The second half of a double click does not count. */
const READING_MS = 1000;
const MAX_PLACES = 3;

/** One entry per change on the screen: its place first, then what makes it another change. */
export const overviewEntries = ({
	assets,
	listings,
}: Pick<PublishingOverview, "assets" | "listings">) => [
	...listings.changes.flatMap(({ diffs, fields, language }) =>
		(diffs ?? fields).map((change) => JSON.stringify([language, change])),
	),
	...(assets.count > 0
		? [JSON.stringify(["screenshots", assets.added, assets.removed])]
		: []),
];

export const diffEntries = (diffs: ListingDiff[]) =>
	diffs.flatMap(({ fields, language }) =>
		fields.map((change) => JSON.stringify([language, change])),
	);

/** "There are new changes: de-DE, pl." The page can be long. */
function newsText(entries: string[]) {
	const places = [...new Set(entries.map((e) => String(JSON.parse(e)[0])))].sort();
	const more = places.length - MAX_PLACES;
	return `There are new changes: ${places.slice(0, MAX_PLACES).join(", ")}${more > 0 ? ` and ${more} more` : ""}.`;
}

export const draftSaveKey = (appId: string) => ["save-draft", appId];

/** An "Undo" can start while the check runs, and its text is not on the screen yet. */
export function assertNoDraftSave(queryClient: QueryClient, appId: string) {
	if (queryClient.isMutating({ mutationKey: draftSaveKey(appId) }) > 0) {
		throw new Error("A text is still being saved. Try again.");
	}
}

/**
 * An assistant can save a draft while a person reads the changes. The page
 * reads its list again by itself, so new changes are announced when they appear.
 *
 * Returns the check to run before anything goes out: it reads the list once
 * more and throws when a change in it is not on the screen, or only just came.
 * `nextStep` tells what to do about such a change.
 */
export function useReadChanges<T>(
	{
		data,
		isFetching,
		refetch,
	}: Pick<UseQueryResult<T>, "data" | "isFetching" | "refetch">,
	entriesOf: (data: T) => string[],
	nextStep = "Read them, then try again.",
) {
	/** Everything that was on the screen, so "Undo" is no news. */
	const known = useRef<Set<string> | null>(null);
	const latest = useRef<{ at: number; entries: string[] }>({ at: 0, entries: [] });
	/** The list of an earlier visit can come first. Its update needs no message. */
	const isFirstRead = useRef(true);
	const isChecking = useRef(false);

	const addNews = useCallback((entries: string[]) => {
		latest.current = { at: Date.now(), entries };
		known.current = new Set([...(known.current ?? []), ...entries]);
	}, []);

	useEffect(() => {
		if (!data) {
			// Not loaded yet, or a dialog that was closed: the next list is a first one.
			known.current = null;
			isFirstRead.current = true;
			return;
		}
		const isSilent = isFirstRead.current || isChecking.current;
		if (!isFetching) isFirstRead.current = false;
		const entries = entriesOf(data);
		const before = known.current;
		if (!before) {
			known.current = new Set(entries);
			return;
		}
		const added = entries.filter((entry) => !before.has(entry));
		if (added.length === 0) return;
		addNews(added);
		if (isSilent) return;
		toast.info(`${newsText(added)} Read them first.`, {
			duration: NOTICE_MS,
			id: "new-changes",
		});
	}, [addNews, data, entriesOf, isFetching]);

	return useCallback(async () => {
		const onScreen = new Set(data ? entriesOf(data) : []);
		const { at, entries: justCame } = latest.current;
		const hadTimeToRead = Date.now() - at > READING_MS;
		isChecking.current = true;
		try {
			const now = await refetch();
			if (now.isError || !now.data) {
				throw new Error("Could not check for new changes. Try again.");
			}
			const entries = entriesOf(now.data);
			if (entries.length === 0) throw new Error("There are no changes left.");
			const added = entries.filter((entry) => !onScreen.has(entry));
			if (added.length > 0) addNews(added);
			const unread = added.length > 0 || hadTimeToRead ? added : justCame;
			if (unread.length > 0) {
				throw new Error(`${newsText(unread)} ${nextStep}`);
			}
		} finally {
			isChecking.current = false;
		}
	}, [addNews, data, entriesOf, nextStep, refetch]);
}
