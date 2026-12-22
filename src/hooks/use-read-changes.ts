"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";

import type { ListingDiff, PublishingOverview } from "@/lib/types";

/** Long enough to be seen by somebody who just came back to the page. */
const NOTICE_MS = 15_000;

/** One entry per change on the screen. A text that differs is another entry. */
export const overviewEntries = ({ assets, listings }: PublishingOverview) => [
	...listings.changes.flatMap(({ diffs, fields, language }) =>
		(diffs ?? fields).map((change) => JSON.stringify([language, change])),
	),
	...(assets.count > 0
		? [JSON.stringify(["assets", assets.added, assets.removed])]
		: []),
];

export const diffEntries = (diffs: ListingDiff[]) =>
	diffs.flatMap(({ fields, language }) =>
		fields.map((change) => JSON.stringify([language, change])),
	);

/**
 * Remembers which changes a person had on the screen, because an assistant can
 * save a draft while they read. The page reads its list again by itself, so
 * new changes are announced when they appear.
 *
 * Returns the check to run before anything goes out: it reads the list once
 * more and throws when a change in it was never on the screen.
 */
export function useReadChanges<T>(
	{
		data,
		isFetching,
		refetch,
	}: Pick<UseQueryResult<T>, "data" | "isFetching" | "refetch">,
	entriesOf: (data: T) => string[],
) {
	const read = useRef<Set<string> | null>(null);
	const isChecking = useRef(false);

	useEffect(() => {
		if (!data) return;
		const entries = entriesOf(data);
		if (!read.current) {
			// The list of an earlier visit can come first. Its update is no news.
			if (!isFetching) read.current = new Set(entries);
			return;
		}
		const known = read.current;
		if (entries.every((entry) => known.has(entry))) return;
		read.current = new Set([...known, ...entries]);
		if (isChecking.current) return;
		toast.info("There are new changes. Read them first.", {
			duration: NOTICE_MS,
			id: "new-changes",
		});
	}, [data, entriesOf, isFetching]);

	return useCallback(async () => {
		const known = read.current ?? new Set(data ? entriesOf(data) : []);
		isChecking.current = true;
		try {
			const now = await refetch();
			if (now.isError || !now.data) {
				throw new Error("Could not check for new changes. Try again.");
			}
			const entries = entriesOf(now.data);
			if (entries.length === 0) throw new Error("There are no changes left.");
			read.current = new Set([...known, ...entries]);
			if (entries.some((entry) => !known.has(entry))) {
				throw new Error("There are new changes. Read them, then try again.");
			}
		} finally {
			isChecking.current = false;
		}
	}, [data, entriesOf, refetch]);
}
