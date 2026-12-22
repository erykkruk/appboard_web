"use client";

import Link from "next/link";
import { AlertCircle, Copy, Loader2, Pencil, RotateCcw } from "lucide-react";

import { InlineDiff } from "@/components/diff/inline-diff";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { useKeepStoreText } from "@/hooks/use-listings";
import { computeDiff } from "@/lib/diff";
import { getListingFieldLabel } from "@/lib/field-labels";
import { listingFieldsFor } from "@/lib/listing-limits";
import type {
  ListingDiffField,
  Platform,
  PublishingDiff,
  PublishingOverview,
} from "@/lib/types";

/** Without a source it is a listing draft, the only kind a link import has. */
type TextChange = ListingDiffField & Partial<Pick<PublishingDiff, "source">>;

interface LanguageChanges {
  fields: TextChange[];
  language: string;
}

/** The version editor has its own names for three fields of the listing. */
const LISTING_FIELD: Record<string, string> = {
  description: "fullDesc",
  promotionalText: "promoText",
  subtitle: "shortDesc",
};

function fieldSpec(platform: Platform, field: string) {
  const key = LISTING_FIELD[field] ?? field;
  return listingFieldsFor(platform).find((f) => f.key === key);
}

/** The name the store console uses for a field, so the paste matches the form. */
export function fieldLabel(platform: Platform, field: string): string {
  return fieldSpec(platform, field)?.label ?? getListingFieldLabel(field);
}

/** The order of the store's own form: the short texts come before the long one. */
function inStoreOrder(platform: Platform, fields: TextChange[]): TextChange[] {
  const specs = listingFieldsFor(platform);
  const position = ({ field }: TextChange) => {
    const spec = fieldSpec(platform, field);
    return spec ? specs.indexOf(spec) : specs.length;
  };
  return [...fields].sort((a, b) => position(a) - position(b));
}

/**
 * Every pending text, one entry per language: a language can have changes in
 * the listing and in the version editor at once. Null when the backend sends
 * field names only. Sorted, because the backend's order changes with every
 * saved draft and the cards would jump.
 */
export function changesByLanguage(
  changes: PublishingOverview["listings"]["changes"],
): LanguageChanges[] | null {
  const byLanguage = new Map<string, TextChange[]>();
  for (const { diffs, language } of changes) {
    if (!diffs) return null;
    if (diffs.length === 0) continue;
    byLanguage.set(language, [...(byLanguage.get(language) ?? []), ...diffs]);
  }
  return [...byLanguage]
    .map(([language, fields]) => ({ fields, language }))
    .sort((a, b) => a.language.localeCompare(b.language));
}

interface TextChangesProps {
  appId: string;
  /** Blocks throwing a text out while the same texts are on their way out. */
  disabled: boolean;
  keepStoreText: ReturnType<typeof useKeepStoreText>;
  languages: LanguageChanges[];
  onCopy?: (text: string, label: string) => void;
  platform: Platform;
  versionHref?: string;
}

/** Old and new text of every pending change, one card per language. */
export function TextChanges({ languages, ...row }: TextChangesProps) {
  return (
    <>
      {languages.map(({ fields, language }) => {
        // Both stores require a title, so a language without one in the store
        // is not in the store yet and has no text to go back to.
        const isNew = fields.some((f) => f.field === "title" && !f.oldValue);
        return (
          <Card key={language} className="max-md:gap-4 max-md:py-4">
            <CardHeader className="max-md:px-4">
              <CardTitle className="text-base">
                {language}
                <Badge variant="outline" className="ml-2 font-normal">
                  {isNew
                    ? "new language"
                    : `${fields.length} field${fields.length === 1 ? "" : "s"}`}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6 max-md:px-4">
              {inStoreOrder(row.platform, fields).map((change, index) => (
                <ChangeRow
                  key={`${change.field}-${index}`}
                  change={change}
                  isNewLanguage={isNew}
                  language={language}
                  {...row}
                />
              ))}
            </CardContent>
          </Card>
        );
      })}
      <p className="text-muted-foreground text-sm md:hidden">
        To edit a text, open this page on a computer.
      </p>
    </>
  );
}

function ChangeRow({
  appId,
  change,
  disabled,
  isNewLanguage,
  keepStoreText,
  language,
  onCopy,
  platform,
  versionHref,
}: Omit<TextChangesProps, "languages"> & {
  change: TextChange;
  isNewLanguage: boolean;
  language: string;
}) {
  const label = fieldLabel(platform, change.field);
  const limit = fieldSpec(platform, change.field)?.maxLength;
  const newText = change.newValue ?? "";
  const tooLongBy = limit === undefined ? 0 : newText.length - limit;
  const { segments, mode } = computeDiff(change.oldValue ?? "", newText);
  const inVersionEditor = change.source === "version";
  // Screen readers list the buttons without the row they stand in.
  const which = `${label}, ${language}`;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium text-sm">{label}</span>
        <span className="flex items-center gap-2">
          {limit !== undefined && (
            <span
              className={
                tooLongBy > 0
                  ? "text-red-500 text-xs tabular-nums"
                  : "text-muted-foreground text-xs tabular-nums"
              }
            >
              {newText.length}/{limit}
            </span>
          )}
          {onCopy && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Copy ${which}`}
              onClick={() => onCopy(newText, label)}
            >
              <Copy className="mr-1.5 h-3.5 w-3.5" />
              Copy
            </Button>
          )}
        </span>
      </div>
      <div className="rounded-md border bg-muted/30 p-3 font-mono text-sm">
        {!change.oldValue ? (
          <span className="rounded bg-green-500/20 px-0.5 text-green-400 whitespace-pre-wrap wrap-anywhere">
            {newText}
          </span>
        ) : mode === "line" ? (
          <InlineDiff segments={segments} mode="line-by-line" className="wrap-anywhere" />
        ) : (
          // Each text on its own line: whoever approves it reads it whole.
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
            <dt className="text-muted-foreground">Store</dt>
            <dd>
              <InlineDiff
                segments={segments.filter((s) => s.type !== "added")}
                className="wrap-anywhere"
              />
            </dd>
            <dt className="text-muted-foreground">New</dt>
            <dd>
              {newText ? (
                <InlineDiff
                  segments={segments.filter((s) => s.type !== "removed")}
                  className="wrap-anywhere"
                />
              ) : (
                <span className="text-muted-foreground">(empty)</span>
              )}
            </dd>
          </dl>
        )}
      </div>
      {tooLongBy > 0 && (
        <p className="flex items-center gap-1 text-red-500 text-xs">
          <AlertCircle className="h-3 w-3 shrink-0" />
          {tooLongBy} character{tooLongBy === 1 ? "" : "s"} too long. The store will refuse this text.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {!inVersionEditor && !isNewLanguage && (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Keep the store text: ${which}`}
            disabled={disabled || keepStoreText.isPending}
            onClick={() => keepStoreText.keep(language, change)}
          >
            {keepStoreText.isWriting(language, change.field) ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" />
            )}
            Keep the store text
          </Button>
        )}
        {(!inVersionEditor || versionHref) && (
          <Button variant="ghost" size="sm" className="max-md:hidden" asChild>
            <Link
              aria-label={inVersionEditor ? undefined : `Edit ${which}`}
              href={inVersionEditor && versionHref ? versionHref : `/apps/${appId}/text`}
            >
              <Pencil className="h-3.5 w-3.5" />
              {inVersionEditor ? "Open the version editor" : "Edit"}
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
