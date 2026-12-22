"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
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
	const [asked, setAsked] = useState<ApiKey | null>(null);
	const active = keys.data?.filter((key) => !key.revokedAt);

	const handleRevoke = async (key: ApiKey) => {
		try {
			await revokeKey.mutateAsync(key.id);
			toast.success(`${key.name} is revoked`);
			onRevoked(key.id);
			setAsked(null);
		} catch (error) {
			toast.error(
				error instanceof Error && error.message
					? error.message
					: "Could not revoke the key",
			);
		}
	};

	return (
		<Card>
			<CardHeader>
				<CardTitle>Your keys</CardTitle>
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
									<p className="font-medium text-sm wrap-anywhere">
										{key.name}
										<Badge className="ml-2" variant="outline">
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
									onClick={() => setAsked(key)}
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

			<AlertDialog onOpenChange={(open) => !open && setAsked(null)} open={!!asked}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle className="wrap-anywhere">
							Revoke {asked?.name}?
						</AlertDialogTitle>
						<AlertDialogDescription>
							The assistant that uses this key stops working right away. You
							cannot undo this. The drafts it made stay.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel className="max-md:h-11">Cancel</AlertDialogCancel>
						<AlertDialogAction
							className="bg-destructive text-white hover:bg-destructive/90 max-md:h-11"
							disabled={revokeKey.isPending}
							onClick={(event) => {
								// Stays open until the answer: a failure can be tried again.
								event.preventDefault();
								if (asked) handleRevoke(asked);
							}}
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
