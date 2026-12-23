"use client";

import Link from "next/link";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  FileText,
  Globe,
  Image,
  Loader2,
  Lock,
  ShieldAlert,
  SkipForward,
  Upload,
} from "lucide-react";

import { InlineDiff } from "@/components/diff";
import { LoadFailed } from "@/components/publish/load-failed";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { usePushPreview } from "@/hooks/use-publishing";
import { overviewEntries, useReadChanges } from "@/hooks/use-read-changes";
import { api } from "@/lib/api";
import { computeDiff } from "@/lib/diff";
import { getChangePlace, getListingFieldLabel } from "@/lib/field-labels";

type SectionStatus = "idle" | "pushing" | "done" | "error";

// Purchases are not pushable here: in-app purchases / subscriptions are written
// straight to the store on create/update (no draft model), so they only appear
// as an informational summary, never as a push target.
type PushSection = "listings" | "categories" | "ageRating" | "privacy";

const SECTION_ORDER: PushSection[] = ["listings", "categories", "ageRating", "privacy"];

interface PushPreviewDialogProps {
  appId: string;
  isIos: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onComplete: () => void;
}

export function PushPreviewDialog({
  appId,
  isIos,
  open,
  onOpenChange,
  onComplete,
}: PushPreviewDialogProps) {
  const preview = usePushPreview(appId, open);
  const data = preview.data;
  const isLoading = preview.isLoading;
  const assertRead = useReadChanges(
    { ...preview, data: open ? data : undefined },
    overviewEntries,
  );

  const [statuses, setStatuses] = useState<Record<PushSection, SectionStatus>>({
    listings: "idle",
    categories: "idle",
    ageRating: "idle",
    privacy: "idle",
  });
  // Stores reject operations their API cannot perform (e.g. no screenshot
  // upload on AppGallery) with a typed message - keep it per section.
  const [errors, setErrors] = useState<Record<PushSection, string | null>>({
    listings: null,
    categories: null,
    ageRating: null,
    privacy: null,
  });
  const [isPushingAll, setIsPushingAll] = useState(false);
  const [showDiffDetails, setShowDiffDetails] = useState(false);

  // The push leaves older listing texts to the Publish page, which shows both
  // texts of each.
  const changes = data?.listings.changes.filter((c) => !c.isLeftover) ?? [];
  const leftovers = (data?.listings.changes ?? [])
    .filter((c) => c.isLeftover)
    .map((c) => c.language);
  const hasListingChanges = changes.length > 0;
  // A backend older than this panel sends the field names only. It does not
  // know `skipLeftovers` either: it would send the older texts as well.
  const isServerOlder = changes.some((change) => !change.diffs);
  const hasAssetChanges = (data?.assets.count ?? 0) > 0;
  const hasCategories = data?.categories != null;
  const hasAgeRating = data?.ageRating?.configured === true;
  const hasPrivacy = data?.privacy?.configured === true;
  const hasPurchases = (data?.purchases?.purchaseCount ?? 0) > 0;

  const sectionHasData: Record<PushSection, boolean> = {
    listings: hasListingChanges || hasAssetChanges,
    categories: isIos && hasCategories,
    ageRating: isIos && hasAgeRating,
    privacy: isIos && hasPrivacy,
  };

  const hasPendingChanges = Object.values(sectionHasData).some(Boolean);

  const isAnyPushing = Object.values(statuses).some((s) => s === "pushing");
  const allDone = hasPendingChanges && SECTION_ORDER
    .filter((s) => sectionHasData[s])
    .every((s) => statuses[s] === "done" || statuses[s] === "error");

  /** False when nothing was sent, because there are changes to read first. */
  const pushSection = useCallback(async (section: PushSection) => {
    setStatuses((prev) => ({ ...prev, [section]: "pushing" }));
    setErrors((prev) => ({ ...prev, [section]: null }));
    if (section === "listings") {
      try {
        await assertRead();
      } catch (err) {
        setStatuses((prev) => ({ ...prev, listings: "idle" }));
        setErrors((prev) => ({
          ...prev,
          listings: err instanceof Error ? err.message : "Push failed",
        }));
        return false;
      }
    }
    try {
      switch (section) {
        case "listings":
          // App Store drafts live in two places, the listing texts and the
          // version editor: the full publish sends both.
          if (isIos) {
            if (isServerOlder) {
              throw new Error(
                "The server is being updated. Try again in a few minutes.",
              );
            }
            const { report = [], versionLocalizations } =
              await api.publishing.publish(appId, { skipLeftovers: true });
            const failed = report
              .filter((item) => item.status === "failed")
              .map(({ error = "not published", ref }) =>
                // A version editor refusal already starts with its language.
                error.startsWith(`${ref}: `) ? error : `${ref}: ${error}`,
              );
            const reasons = new Set([
              ...failed,
              ...(versionLocalizations?.errors ?? []),
            ]);
            if (reasons.size > 0) throw new Error([...reasons].join("\n"));
          } else {
            await api.listings.publish(appId);
          }
          break;
        case "categories":
          await api.listings.publishCategories(appId);
          break;
        case "ageRating":
          await api.ageRating.publish(appId);
          break;
        case "privacy":
          await api.privacyDeclaration.publish(appId);
          break;
      }
      setStatuses((prev) => ({ ...prev, [section]: "done" }));
    } catch (err) {
      setStatuses((prev) => ({ ...prev, [section]: "error" }));
      setErrors((prev) => ({
        ...prev,
        [section]:
          err instanceof Error && err.message ? err.message : "Push failed",
      }));
    }
    return true;
  }, [appId, assertRead, isIos, isServerOlder]);

  const pushAll = useCallback(async () => {
    setIsPushingAll(true);
    const sections = SECTION_ORDER.filter((s) => sectionHasData[s] && statuses[s] === "idle");
    for (const section of sections) {
      if (!(await pushSection(section))) break;
    }
    setIsPushingAll(false);
  }, [sectionHasData, statuses, pushSection]);

  const resetAndClose = useCallback(() => {
    // However the dialog is closed, the page behind it shows what was sent.
    if (Object.values(statuses).some((s) => s === "done" || s === "error")) {
      onComplete();
    }
    setStatuses({
      listings: "idle",
      categories: "idle",
      ageRating: "idle",
      privacy: "idle",
    });
    setErrors({
      listings: null,
      categories: null,
      ageRating: null,
      privacy: null,
    });
    setIsPushingAll(false);
    onOpenChange(false);
  }, [statuses, onComplete, onOpenChange]);

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value && isAnyPushing) return;
        if (!value) {
          resetAndClose();
        } else {
          onOpenChange(value);
        }
      }}
    >
      <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isIos ? "Push to App Store" : "Push as Draft"}
          </DialogTitle>
        </DialogHeader>

        {/* "Nothing is waiting" has to be the answer of now, not of an earlier look. */}
        {isLoading || (preview.isFetching && !hasPendingChanges) ? (
          <div className="space-y-3 py-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : !data || (preview.isError && !hasPendingChanges) ? (
          <LoadFailed onRetry={preview.refetch} />
        ) : !hasPendingChanges ? (
          <div className="flex flex-col items-center gap-2 py-6 text-muted-foreground">
            <CheckCircle2 className="h-8 w-8" />
            <p className="text-sm font-medium">
              {leftovers.length > 0 ? "No new changes" : "No pending changes"}
            </p>
            {leftovers.length > 0 ? (
              <Leftovers
                appId={appId}
                languages={leftovers}
                onLeave={resetAndClose}
              />
            ) : (
              <p className="text-xs">Everything is up to date with the store.</p>
            )}
          </div>
        ) : (
          <div className="min-w-0 space-y-3 py-1">
            {leftovers.length > 0 && (
              <Leftovers
                appId={appId}
                languages={leftovers}
                onLeave={resetAndClose}
              />
            )}
            {/* Listings */}
            <Section
              icon={<Globe className="h-4 w-4" />}
              title="Listings"
              badge={hasListingChanges ? changes.length : undefined}
              skipped={!sectionHasData.listings}
              status={statuses.listings}
              errorMessage={errors.listings}
              onPush={() => pushSection("listings")}
              canPush={sectionHasData.listings && statuses.listings === "idle" && !isPushingAll}
            >
              {hasListingChanges && (
                <div className="space-y-2">
                  <ul className="space-y-1">
                    {changes.map((change, index) => (
                      <li key={`${change.language}-${index}`} className="text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">
                          {getChangePlace(change.language)}
                        </span>
                        {": "}
                        {change.fields.map(getListingFieldLabel).join(", ")}
                      </li>
                    ))}
                  </ul>
                  {!isServerOlder && (
                    <button
                      type="button"
                      onClick={() => setShowDiffDetails((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                    >
                      {showDiffDetails ? (
                        <ChevronDown className="h-3 w-3" />
                      ) : (
                        <ChevronRight className="h-3 w-3" />
                      )}
                      {showDiffDetails ? "Hide details" : "Show details"}
                    </button>
                  )}

                  {showDiffDetails && (
                    <div className="mt-2 space-y-2">
                      {changes.map(({ diffs = [], language }, index) => (
                        <Collapsible
                          key={`${language}-${index}`}
                          className="rounded-md border border-border bg-card"
                          defaultOpen
                        >
                          <CollapsibleTrigger className="group/trigger flex w-full items-center gap-1 px-3 py-2 text-left text-xs font-medium text-foreground">
                            <ChevronDown className="h-3 w-3 shrink-0 transition-transform group-data-[state=closed]/trigger:-rotate-90" />
                            <span>{getChangePlace(language)}</span>
                            <span className="ml-auto text-[10px] text-muted-foreground">
                              {diffs.length} {diffs.length === 1 ? "field" : "fields"}
                            </span>
                          </CollapsibleTrigger>
                          <CollapsibleContent className="space-y-2 border-t border-border px-3 py-2">
                            {diffs.map((field) => (
                              <DiffFieldRow
                                key={field.field}
                                field={field.field}
                                oldValue={field.oldValue}
                                newValue={field.newValue}
                              />
                            ))}
                          </CollapsibleContent>
                        </Collapsible>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Section>

            {/* Assets */}
            <Section
              icon={<Image className="h-4 w-4" />}
              title="Assets"
              badge={hasAssetChanges ? data!.assets.count : undefined}
              skipped={!hasAssetChanges}
              status="idle"
            >
              {hasAssetChanges && (
                <p className="text-xs text-muted-foreground">
                  {data!.assets.added > 0 && (
                    <span className="text-green-400">
                      +{data!.assets.added} added
                    </span>
                  )}
                  {data!.assets.added > 0 && data!.assets.removed > 0 && ", "}
                  {data!.assets.removed > 0 && (
                    <span className="text-red-400">
                      -{data!.assets.removed} removed
                    </span>
                  )}
                </p>
              )}
            </Section>

            {/* Purchases — informational only (auto-published on edit) */}
            <Section
              icon={<CreditCard className="h-4 w-4" />}
              title="Purchases"
              badge={hasPurchases ? data!.purchases.purchaseCount : undefined}
              skipped={!hasPurchases}
              status="idle"
            >
              {hasPurchases && (
                <p className="text-xs text-muted-foreground">
                  {data!.purchases.purchaseCount} product{data!.purchases.purchaseCount !== 1 ? "s" : ""}
                  {data!.purchases.groupCount > 0 &&
                    ` · ${data!.purchases.groupCount} group${data!.purchases.groupCount !== 1 ? "s" : ""}`}
                  {data!.purchases.localizationCount > 0 &&
                    ` · ${data!.purchases.localizationCount} localization${data!.purchases.localizationCount !== 1 ? "s" : ""}`}
                  {data!.purchases.priceCount > 0 &&
                    ` · ${data!.purchases.priceCount} price${data!.purchases.priceCount !== 1 ? "s" : ""}`}
                </p>
              )}
            </Section>

            {/* Categories (iOS only) */}
            {isIos && (
              <Section
                icon={<FileText className="h-4 w-4" />}
                title="Categories"
                skipped={!hasCategories}
                status={statuses.categories}
                errorMessage={errors.categories}
                onPush={() => pushSection("categories")}
                canPush={sectionHasData.categories && statuses.categories === "idle" && !isPushingAll}
              >
                {hasCategories && (
                  <p className="text-xs text-muted-foreground">
                    {data!.categories!.primaryCategory}
                    {data!.categories!.secondaryCategory &&
                      ` / ${data!.categories!.secondaryCategory}`}
                  </p>
                )}
              </Section>
            )}

            {/* Age Rating (iOS only) */}
            {isIos && (
              <Section
                icon={<ShieldAlert className="h-4 w-4" />}
                title="Age Rating"
                skipped={!hasAgeRating}
                status={statuses.ageRating}
                errorMessage={errors.ageRating}
                onPush={() => pushSection("ageRating")}
                canPush={sectionHasData.ageRating && statuses.ageRating === "idle" && !isPushingAll}
              >
                {hasAgeRating && (
                  <p className="text-xs text-muted-foreground">
                    {data!.ageRating.appleRating ?? "Configured"}
                    {data!.ageRating.presetId &&
                      data!.ageRating.presetId !== "custom" &&
                      ` (${data!.ageRating.presetId})`}
                  </p>
                )}
              </Section>
            )}

            {/* Privacy Declaration (iOS only) */}
            {isIos && (
              <Section
                icon={<Lock className="h-4 w-4" />}
                title="Privacy Declaration"
                skipped={!hasPrivacy}
                status={statuses.privacy}
                errorMessage={errors.privacy}
                onPush={() => pushSection("privacy")}
                canPush={sectionHasData.privacy && statuses.privacy === "idle" && !isPushingAll}
              >
                {hasPrivacy && (
                  <p className="text-xs text-muted-foreground">
                    {data!.privacy.dataCollectionCount ?? 0} data types
                    {data!.privacy.trackingEnabled && " · Tracking enabled"}
                  </p>
                )}
              </Section>
            )}
          </div>
        )}

        <DialogFooter>
          {allDone ? (
            <Button onClick={resetAndClose}>Done</Button>
          ) : (
            <>
              <Button
                variant="outline"
                disabled={isAnyPushing}
                onClick={resetAndClose}
              >
                Cancel
              </Button>
              <Button
                onClick={pushAll}
                disabled={isAnyPushing || isLoading || !hasPendingChanges}
              >
                {isAnyPushing ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Pushing...
                  </>
                ) : (
                  isIos ? "Push All" : "Push All as Draft"
                )}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Leftovers({
  appId,
  languages,
  onLeave,
}: {
  appId: string;
  languages: string[];
  onLeave: () => void;
}) {
  return (
    <p className="text-xs text-amber-500">
      Older texts are still waiting for {languages.join(", ")}. They are not sent
      from here, because the store may have newer ones by now.{" "}
      <Link
        href={`/apps/${appId}/publish`}
        className="underline"
        onClick={onLeave}
      >
        Compare them on the Publish page
      </Link>
      .
    </p>
  );
}

function Section({
  icon,
  title,
  badge,
  skipped,
  status,
  errorMessage,
  onPush,
  canPush,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  badge?: number;
  skipped?: boolean;
  status: SectionStatus;
  errorMessage?: string | null;
  onPush?: () => void;
  canPush?: boolean;
  children?: React.ReactNode;
}) {
  // The push buttons can be a long list of languages below the reason.
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (errorMessage) errorRef.current?.scrollIntoView({ block: "center" });
  }, [errorMessage]);

  return (
    <div className="rounded-lg border border-border px-3 py-2.5">
      <div className="flex items-center gap-2">
        <span className="text-muted-foreground">{icon}</span>
        <span className="text-sm font-medium">{title}</span>

        {status === "pushing" && (
          <Loader2 className="ml-auto h-3.5 w-3.5 animate-spin text-primary" />
        )}
        {status === "done" && (
          <CheckCircle2 className="ml-auto h-3.5 w-3.5 text-green-400" />
        )}
        {status === "error" && (
          <AlertCircle className="ml-auto h-3.5 w-3.5 text-red-400" />
        )}

        {status === "idle" && badge !== undefined && (
          <Badge variant="secondary" className="ml-auto text-xs">
            {badge}
          </Badge>
        )}
        {status === "idle" && skipped && (
          <span className="ml-auto flex items-center gap-1 text-[11px] text-muted-foreground">
            <SkipForward className="h-3 w-3" />
            Will be skipped
          </span>
        )}

        {canPush && onPush && (
          <button
            type="button"
            onClick={onPush}
            className="ml-1 rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            title={`Push ${title}`}
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {errorMessage && (
        <p
          ref={errorRef}
          className="mt-1.5 whitespace-pre-line break-words text-xs text-red-400"
        >
          {errorMessage}
        </p>
      )}
      {children && <div className="mt-1.5">{children}</div>}
    </div>
  );
}

interface DiffFieldRowProps {
  field: string;
  oldValue: string | null | undefined;
  newValue: string | null | undefined;
}

const DiffFieldRow = memo(function DiffFieldRow({
  field,
  oldValue,
  newValue,
}: DiffFieldRowProps) {
  const { segments, mode } = useMemo(
    () => computeDiff(oldValue ?? "", newValue ?? ""),
    [oldValue, newValue],
  );

  return (
    <div className="space-y-1">
      <div className="text-[11px] font-medium text-muted-foreground">
        {getListingFieldLabel(field)}
      </div>
      <InlineDiff
        segments={segments}
        mode={mode === "line" ? "line-by-line" : "inline"}
      />
    </div>
  );
});
