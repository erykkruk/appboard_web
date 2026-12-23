"use client";

import { Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiKeys, useRevokeApiKey } from "@/hooks/use-api-keys";
import type { ApiKey } from "@/lib/types";

/** With the time, so a person sees that the assistant just used the key. */
function formatTime(iso: string): string {
	return new Date(iso).toLocaleString(undefined, {
		dateStyle: "medium",
		timeStyle: "short",
	});
}

export function KeysCard({ onRevoked }: { onRevoked: (id: string) => void }) {
	const keys = useApiKeys();
	const revokeKey = useRevokeApiKey();
	// Apart from `isAsking`, so the dialog keeps the name while it closes.
	const [asked, setAsked] = useState<ApiKey | null>(null);
	const [isAsking, setIsAsking] = useState(false);
	const isSending = useRef(false);
	const askedFrom = useRef<HTMLButtonElement | null>(null);
	const title = useRef<HTMLDivElement>(null);
	const active = keys.data?.filter((key) => !key.revokedAt);

	const handleRevoke = async (key: ApiKey) => {
		// The button is disabled a moment after the click.
		if (isSending.current) return;
		isSending.current = true;
		try {
			await revokeKey.mutateAsync(key.id);
			toast.success(`${key.name} is revoked`);
			onRevoked(key.id);
			setIsAsking(false);
		} catch (error) {
			toast.error(
				error instanceof Error && error.message
					? error.message
					: "Could not revoke the key",
			);
		} finally {
			isSending.current = false;
		}
	};

	return (
		<Card>
			<CardHeader>
				<CardTitle className="outline-none" ref={title} tabIndex={-1}>
					Your keys
				</CardTitle>
			</CardHeader>
			<CardContent>
				{keys.isLoading && <Skeleton className="h-16" />}
				{keys.isError && !active && (
					<div className="flex flex-wrap items-center gap-3">
						<p className="text-muted-foreground text-sm">
							Could not load your keys.
						</p>
						<Button onClick={() => keys.refetch()} size="sm" variant="outline">
							Try again
						</Button>
					</div>
				)}
				{active?.length === 0 && (
					<p className="text-muted-foreground text-sm">No keys yet.</p>
				)}
				{active && active.length > 0 && (
					<ul className="divide-y">
						{active.map((key) => (
							<li
								className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0 max-md:flex-col max-md:items-start max-md:gap-3"
								key={key.id}
							>
								<div className="min-w-0 space-y-1">
									<p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-sm">
										<span className="min-w-0 wrap-anywhere">{key.name}</span>
										<Badge variant="outline">
											{key.access === "drafts" ? "Drafts only" : "Full access"}
										</Badge>
									</p>
									<p className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-xs">
										<span className="font-mono">{key.prefix}...</span>
										<span>Created {formatTime(key.createdAt)}</span>
										<span>
											{key.lastUsedAt
												? `Last used ${formatTime(key.lastUsedAt)}`
												: "Never used"}
										</span>
									</p>
								</div>
								<Button
									aria-label={`Revoke ${key.name}`}
									onClick={(event) => {
										askedFrom.current = event.currentTarget;
										setAsked(key);
										setIsAsking(true);
									}}
									size="sm"
									variant="outline"
								>
									Revoke
								</Button>
							</li>
						))}
					</ul>
				)}
			</CardContent>

			<AlertDialog
				onOpenChange={(open) => {
					// Nothing takes a request back that is on its way.
					if (!open && !revokeKey.isPending) setIsAsking(false);
				}}
				open={isAsking}
			>
				<AlertDialogContent
					onCloseAutoFocus={(event) => {
						// There is no trigger to return to, and a revoked key leaves the list.
						event.preventDefault();
						const button = askedFrom.current;
						(button?.isConnected ? button : title.current)?.focus();
					}}
				>
					<AlertDialogHeader>
						<AlertDialogTitle className="wrap-anywhere">
							Revoke {asked?.name}?
						</AlertDialogTitle>
						<AlertDialogDescription>
							The assistant that uses this key loses access to AppBoard right
							away. You cannot undo this. The drafts it made stay.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel className="max-md:h-11" disabled={revokeKey.isPending}>
							Cancel
						</AlertDialogCancel>
						<AlertDialogAction
							className="max-md:h-11"
							disabled={revokeKey.isPending}
							onClick={(event) => {
								// Stays open until the answer: a failure can be tried again.
								event.preventDefault();
								if (asked) handleRevoke(asked);
							}}
							variant="destructive"
						>
							{revokeKey.isPending && <Loader2 className="animate-spin" />}
							Revoke key
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</Card>
	);
}
