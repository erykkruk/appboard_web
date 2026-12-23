"use client";

import Link from "next/link";
import {
  AlertCircle,
  Copy,
  Loader2,
  Pencil,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { type MouseEvent, useMemo } from "react";

import { InlineDiff } from "@/components/diff/inline-diff";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { useKeepStoreText } from "@/hooks/use-listings";
import { computeDiff } from "@/lib/diff";
import { COPYRIGHT_REF, getChangePlace, getListingFieldLabel } from "@/lib/field-labels";
import { listingFieldsFor } from "@/lib/listing-limits";
import type {
  ListingDiffField,
  Platform,
  PublishingDiff,
  PublishingOverview,
} from "@/lib/types";

/** Without a source it is a listing draft, the only kind a link import has. */
type TextChange = ListingDiffField &
  Partial<Pick<PublishingDiff, "source">> & {
    /** Saved while Push to App Store still left the listing texts out. */
    isLeftover?: boolean;
  };

interface LanguageChanges {
  fields: TextChange[];
  /** The store has no texts in this language, so there are none to go back to. */
  isNewLanguage?: boolean;
  language: string;
}

/** The version editor has its own names for three fields of the listing. */
const LISTING_FIELD: Record<string, string> = {
  description: "fullDesc",
  promotionalText: "promoText",
  subtitle: "shortDesc",
};

const listingField = (field: string) => LISTING_FIELD[field] ?? field;

function fieldSpec(platform: Platform, field: string) {
  return listingFieldsFor(platform).find((f) => f.key === listingField(field));
}

/** The name the store console uses for a field, so the paste matches the form. */
export function fieldLabel(platform: Platform, field: string): string {
  return fieldSpec(platform, field)?.label ?? getListingFieldLabel(field);
}

/** The order of the store's own form: the short texts come before the long one. */
export function inStoreOrder(platform: Platform, fields: TextChange[]): TextChange[] {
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
  const byLanguage = new Map<string, LanguageChanges>();
  for (const { diffs, isLeftover, isNewLanguage, language } of changes) {
    if (!diffs) return null;
    if (diffs.length === 0) continue;
    const entry = byLanguage.get(language) ?? { fields: [], language };
    entry.fields.push(
      ...(isLeftover ? diffs.map((diff) => ({ ...diff, isLeftover })) : diffs),
    );
    if (isNewLanguage) entry.isNewLanguage = true;
    byLanguage.set(language, entry);
  }
  return [...byLanguage.values()].sort((a, b) =>
    a.language.localeCompare(b.language),
  );
}

interface TextChangesProps {
  appId: string;
  /** Blocks throwing a text out while the same texts are on their way out. */
  disabled: boolean;
  keepStoreText: ReturnType<typeof useKeepStoreText>;
  languages: LanguageChanges[];
  /** What a person has to know before a language the store does not have. */
  newLanguageHint?: string;
  onCopy?: (text: string, label: string) => void;
  platform: Platform;
  versionHref?: string;
}

/**
 * The next row moves under the pointer, so the second half of a double click
 * would throw out a text nobody chose.
 */
const firstClick = (action: () => void) => (event: MouseEvent) => {
  if (event.detail < 2) action();
};

/** Old and new text of every pending change, one card per language. */
export function TextChanges({
  languages,
  newLanguageHint,
  ...row
}: TextChangesProps) {
  const older = languages.flatMap(({ fields, language }) =>
    fields.filter((f) => f.isLeftover).map((f) => ({ ...f, language })),
  );
  return (
    <>
      {older.length > 0 && (
        <div className="space-y-2 rounded-lg border border-amber-500/40 p-4 text-sm">
          <p>
            {older.length === 1
              ? "One text is marked as older: it was"
              : `${older.length} texts are marked as older: they were`}{" "}
            saved before this update, when Push to App Store did not send{" "}
            {older.length === 1 ? "it" : "them"}. The store may have newer
            texts by now, so compare before you publish.
          </p>
          <Button
            variant="outline"
            size="sm"
            disabled={row.disabled || row.keepStoreText.isPending}
            onClick={firstClick(() => row.keepStoreText.keepAll(older))}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Keep the store text for all older ones
          </Button>
        </div>
      )}
      {languages.map(({ fields, isNewLanguage: isNew = false, language }) => {
        const versionTexts = new Map(
          fields
            .filter((f) => f.source === "version")
            .map((f) => [listingField(f.field), f.newValue]),
        );
        return (
          <Card key={language} className="max-md:gap-4 max-md:py-4">
            <CardHeader className="max-md:px-4">
              <CardTitle className="text-base">
                {getChangePlace(language)}
                <Badge variant="outline" className="ml-2 font-normal">
                  {isNew
                    ? "new language"
                    : `${fields.length} field${fields.length === 1 ? "" : "s"}`}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6 max-md:px-4">
              {isNew && newLanguageHint && (
                <p className="text-amber-500 text-sm">{newLanguageHint}</p>
              )}
              {inStoreOrder(row.platform, fields).map((change, index) => (
                <ChangeRow
                  key={`${change.field}-${index}`}
                  change={change}
                  isNewLanguage={isNew}
                  isReplaced={
                    change.source !== "version" &&
                    versionTexts.has(change.field) &&
                    versionTexts.get(change.field) !== change.newValue
                  }
                  language={language}
                  {...row}
                />
              ))}
              {isNew && (
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Remove this language: ${language}`}
                  disabled={row.disabled || row.keepStoreText.isPending}
                  onClick={firstClick(() =>
                    row.keepStoreText.removeLanguage(language, fields),
                  )}
                >
                  {row.keepStoreText.isWriting(language, "title") ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  Remove this language
                </Button>
              )}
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
  isReplaced,
  keepStoreText,
  language,
  onCopy,
  platform,
  versionHref,
}: Omit<TextChangesProps, "languages" | "newLanguageHint"> & {
  change: TextChange;
  isNewLanguage: boolean;
  /** The version editor has another text for the same field, which is sent last. */
  isReplaced: boolean;
  language: string;
}) {
  const inVersionEditor = change.source === "version";
  const label = `${fieldLabel(platform, change.field)}${inVersionEditor ? " (version editor)" : ""}`;
  const limit = fieldSpec(platform, change.field)?.maxLength;
  const newText = change.newValue ?? "";
  const tooLongBy = limit === undefined ? 0 : newText.length - limit;
  // Kept, because comparing two long texts again on every click is slow.
  const { segments, mode } = useMemo(
    () => computeDiff(change.oldValue ?? "", newText),
    [change.oldValue, newText],
  );
  // Screen readers list the buttons without the row they stand in.
  const which = `${label}, ${language}`;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium text-sm">
          {label}
          {change.isLeftover && (
            <Badge variant="outline" className="ml-2 font-normal text-amber-500">
              older
            </Badge>
          )}
        </span>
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
          <p dir="auto">
            <span className="rounded bg-green-500/20 px-0.5 text-green-400 whitespace-pre-wrap wrap-anywhere">
              {newText}
            </span>
          </p>
        ) : mode === "line" ? (
          <InlineDiff
            segments={segments}
            mode="line-by-line"
            markWords
            className="wrap-anywhere"
          />
        ) : (
          // Each text on its own line: whoever approves it reads it whole.
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
            <dt className="text-muted-foreground">Store</dt>
            <dd dir="auto">
              <InlineDiff
                segments={segments.filter((s) => s.type !== "added")}
                className="wrap-anywhere"
              />
            </dd>
            <dt className="text-muted-foreground">New</dt>
            <dd dir="auto">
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
      {language === COPYRIGHT_REF && (
        <p className="text-muted-foreground text-xs">
          AppBoard does not know the copyright text that is in the store now.
        </p>
      )}
      {tooLongBy > 0 && (
        <p className="flex items-center gap-1 text-red-500 text-xs">
          <AlertCircle className="h-3 w-3 shrink-0" />
          {tooLongBy} character{tooLongBy === 1 ? "" : "s"} too long. The store will refuse this text.
        </p>
      )}
      {isReplaced && (
        <p className="flex items-center gap-1 text-amber-500 text-xs">
          <AlertCircle className="h-3 w-3 shrink-0" />
          The version editor has another text for this field. The store gets that one.
        </p>
      )}
      {inVersionEditor && (
        <p className="text-muted-foreground text-xs md:hidden">
          To change or remove this text, open this page on a computer.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {!inVersionEditor && !isNewLanguage && (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Keep the store text: ${which}`}
            disabled={disabled || keepStoreText.isPending}
            onClick={firstClick(() => keepStoreText.keep(language, change, which))}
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
              href={`${(inVersionEditor && versionHref) || `/apps/${appId}/text`}${language === COPYRIGHT_REF ? "" : `?${new URLSearchParams({ language })}`}`}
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
