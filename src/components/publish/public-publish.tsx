"use client";

import Link from "next/link";
import { Check, Copy, Download, KeyRound } from "lucide-react";
import { useMemo } from "react";
import { toast } from "sonner";

import { FlowSteps } from "@/components/flow-steps";
import { LoadFailed } from "@/components/publish/load-failed";
import {
  fieldLabel,
  inStoreOrder,
  TextChanges,
} from "@/components/publish/text-changes";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useListingDiffs } from "@/hooks/use-listing-diffs";
import { useKeepStoreText, useMarkPublished } from "@/hooks/use-listings";
import { diffEntries, useReadChanges } from "@/hooks/use-read-changes";
import type { ListingDiff, Platform } from "@/lib/types";

/** Plain text a person can paste into a store console, field by field. */
function changesAsText(platform: Platform, diffs: ListingDiff[]): string {
  return diffs
    .map((d) =>
      [
        `== ${d.language} ==`,
        ...inStoreOrder(platform, d.fields).map(
          (f) => `${fieldLabel(platform, f.field)}:\n${f.newValue ?? ""}`,
        ),
      ].join("\n\n"),
    )
    .join("\n\n\n");
}

function csvCell(value: string | null): string {
  return `"${(value ?? "").replace(/"/g, '""')}"`;
}

function changesAsCsv(platform: Platform, diffs: ListingDiff[]): string {
  const rows = [["language", "field", "store value", "new value"].join(",")];
  for (const d of diffs) {
    for (const f of inStoreOrder(platform, d.fields)) {
      rows.push(
        [d.language, f.field, csvCell(f.oldValue), csvCell(f.newValue)].join(","),
      );
    }
  }
  return rows.join("\n");
}

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied - paste it into the store console`);
  } catch {
    toast.error("Could not copy");
  }
}

function download(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Publish for an app that has no store API connection. The work done in the
 * panel must still have a way out: the full diff, copyable per field, plus a
 * CSV - and one honest sentence about what the API would add. A screen that
 * only says "connect the API" turns every draft into a paywall.
 */
export function PublicPublishView({
  appId,
  appName,
  platform,
  storeType,
}: {
  appId: string;
  appName: string;
  platform: Platform;
  storeType?: string;
}) {
  const diffs = useListingDiffs(appId);
  const markPublished = useMarkPublished(
    appId,
    useReadChanges(
      diffs,
      diffEntries,
      "Paste them into the store, then try again.",
    ),
  );
  const keepStoreText = useKeepStoreText(appId, platform);
  const list = useMemo(() => diffs.data ?? [], [diffs.data]);
  const changed = list.reduce((n, d) => n + d.fields.length, 0);
  const consoleName =
    storeType === "google_play" ? "Google Play Console" : "App Store Connect";
  const connectHref = storeType ? `/onboarding?type=${storeType}` : "/onboarding";

  if (diffs.isLoading) {
    return (
      <div className="mx-auto w-full max-w-4xl space-y-4 p-6 max-md:p-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }

  if (!diffs.data || (diffs.isError && changed === 0)) {
    return <LoadFailed onRetry={diffs.refetch} />;
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 p-6 max-md:p-4">
      <div className="max-md:hidden">
        <FlowSteps current="publish" />
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-bold text-xl tracking-tight">Publish</h1>
          <p className="mt-1 text-muted-foreground text-sm">
            {changed === 0
              ? "Your drafts match the store. Nothing to take across yet."
              : `${changed} change${changed === 1 ? "" : "s"} in ${list.length} language${list.length === 1 ? "" : "s"}, ready to paste into ${consoleName}.`}
          </p>
        </div>
        {changed > 0 && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => copy(changesAsText(platform, list), "All changes")}>
              <Copy className="mr-1.5 h-3.5 w-3.5" />
              Copy all changes
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                download(
                  `${appName.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-listing-changes.csv`,
                  changesAsCsv(platform, list),
                )
              }
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              Export CSV
            </Button>
          </div>
        )}
      </div>

      {changed > 0 && (
        <TextChanges
          appId={appId}
          disabled={markPublished.isPending}
          keepStoreText={keepStoreText}
          languages={list}
          onCopy={copy}
          platform={platform}
        />
      )}

      {changed > 0 && (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6 text-sm">
            <div>
              <p className="font-medium">Pasted everything into {consoleName}?</p>
              <p className="mt-0.5 text-muted-foreground">
                Mark it done: the change lands in History, the rank chart gets
                a marker on today, and the draft reminder stops.
              </p>
            </div>
            <Button
              size="sm"
              // The text being thrown out must not count as pasted.
              disabled={markPublished.isPending || keepStoreText.isPending}
              onClick={() =>
                markPublished.mutate(undefined, {
                  onError: (err) =>
                    toast.error(
                      err instanceof Error && err.message
                        ? err.message
                        : "Could not mark the draft as published",
                    ),
                  onSuccess: (r) =>
                    toast.success(
                      `Marked ${r.published} language${r.published === 1 ? "" : "s"} as live in the store`,
                    ),
                })
              }
            >
              <Check className="mr-1.5 h-3.5 w-3.5" />
              I pasted it into the store
            </Button>
          </CardContent>
        </Card>
      )}

      <Card className="border-dashed">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6 text-sm">
          <p className="text-muted-foreground">
            <KeyRound className="mr-1 inline h-3.5 w-3.5" />
            With the store API connected, this becomes one button: the changes
            go to {consoleName}, screenshots upload, and reviews get answered
            from here.
          </p>
          <Button variant="outline" size="sm" asChild>
            <Link href={connectHref}>Connect the store API</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
