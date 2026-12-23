"use client";

import { useMemo } from "react";

import { changedWords, type DiffSegment } from "@/lib/diff";
import { cn } from "@/lib/utils";

interface InlineDiffProps {
	segments: DiffSegment[];
	mode?: "inline" | "line-by-line";
	/** In line mode: also marks what changed inside a line that was replaced. */
	markWords?: boolean;
	className?: string;
}

interface DiffRow {
	type: DiffSegment["type"];
	line: string;
	key: string;
	words?: DiffSegment[];
}

function toRows(segments: DiffSegment[], markWords: boolean): DiffRow[] {
	const blocks = segments.map((segment, segIndex) =>
		segment.value.split("\n").map(
			(line, lineIndex): DiffRow => ({
				type: segment.type,
				line,
				key: `${segIndex}-${lineIndex}`,
			}),
		),
	);
	if (markWords) {
		segments.forEach((segment, index) => {
			if (segment.type !== "removed" || segments[index + 1]?.type !== "added") {
				return;
			}
			blocks[index].forEach((oldRow, line) => {
				const newRow = blocks[index + 1][line];
				const words = newRow && changedWords(oldRow.line, newRow.line);
				if (!words) return;
				oldRow.words = words.removed;
				newRow.words = words.added;
			});
		});
	}
	return blocks.flat();
}

export function InlineDiff({
	segments,
	mode = "inline",
	markWords = false,
	className,
}: InlineDiffProps) {
	const rows = useMemo(
		() => (mode === "inline" ? [] : toRows(segments, markWords)),
		[segments, mode, markWords],
	);

	if (mode === "inline") {
		return (
			<span className={cn("whitespace-pre-wrap break-words text-sm", className)}>
				{segments.map((segment, index) => {
					if (segment.type === "equal") {
						return (
							<span key={`eq-${index}`} className="text-foreground">
								{segment.value}
							</span>
						);
					}
					if (segment.type === "added") {
						return (
							<span
								key={`add-${index}`}
								className="rounded px-0.5 bg-green-500/20 text-green-400"
							>
								{segment.value}
							</span>
						);
					}
					return (
						<span
							key={`rem-${index}`}
							className="rounded px-0.5 bg-red-500/20 text-red-400 line-through"
						>
							{segment.value}
						</span>
					);
				})}
			</span>
		);
	}

	// line-by-line mode
	return (
		<div
			className={cn(
				"font-mono text-xs whitespace-pre-wrap break-words",
				className,
			)}
		>
			{rows.map((row) => {
				const prefix =
					row.type === "added" ? "+" : row.type === "removed" ? "-" : " ";
				const rowClass =
					row.type === "added"
						? "bg-green-500/10 text-green-400"
						: row.type === "removed"
							? cn("bg-red-500/10 text-red-400", !row.words && "line-through")
							: "text-muted-foreground";

				return (
					<div key={row.key} className={cn("flex", rowClass)}>
						<span className="w-4 shrink-0 select-none text-center">
							{prefix}
						</span>
						<span className="flex-1" dir="auto">
							{row.words
								? row.words.map((word, index) =>
										word.type === "equal" ? (
											word.value
										) : (
											<span
												key={`w-${index}`}
												className={
													word.type === "added"
														? "rounded bg-green-500/30"
														: "rounded bg-red-500/30 line-through"
												}
											>
												{word.value}
											</span>
										),
									)
								: row.line}
						</span>
					</div>
				);
			})}
		</div>
	);
}
