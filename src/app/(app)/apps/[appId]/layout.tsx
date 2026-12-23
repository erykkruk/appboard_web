"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

import { MobileGate } from "@/components/mobile-gate";
import { PushPreviewDialog } from "@/components/push-preview-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useApp } from "@/hooks/use-apps";
import { useFeatureFilter, useIsFeatureEnabled } from "@/hooks/use-features";
import { useCreateVersion, useVersions } from "@/hooks/use-publishing";
import { isLocalApp } from "@/lib/apps";
import { api } from "@/lib/api";
import {
  activeAppNavSection,
  APP_NAV_SECTIONS,
  appNavItemHref,
  isAppNavItemActive,
  isPhoneAppPage,
  type NavItem,
  supportsRankTracking,
  VERSION_NAV,
} from "@/lib/nav";
import { cn } from "@/lib/utils";

const STATE_BAR_COLORS: Record<string, string> = {
  PREPARE_FOR_SUBMISSION: "bg-yellow-400",
  READY_FOR_SALE: "bg-green-400",
  WAITING_FOR_REVIEW: "bg-blue-400",
  IN_REVIEW: "bg-blue-400",
  DEVELOPER_REJECTED: "bg-orange-400",
  REJECTED: "bg-red-400",
  PENDING_DEVELOPER_RELEASE: "bg-purple-400",
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { appId } = useParams<{ appId: string }>();
  const canPublish = useIsFeatureEnabled("PUBLISHING");
  return (
    // A phone that got lost here finds the page an assistant links to.
    <MobileGate
      backHref={canPublish ? `/apps/${appId}/publish` : undefined}
      backLabel={canPublish ? "Review pending changes" : undefined}
      open={isPhoneAppPage(usePathname())}
    >
      <AppWorkspace>{children}</AppWorkspace>
    </MobileGate>
  );
}

function NavPill({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "shrink-0 whitespace-nowrap rounded-md px-2.5 py-1.5 font-medium text-sm transition-colors",
        active
          ? "bg-muted text-foreground"
          : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
      )}
    >
      {children}
    </Link>
  );
}

/**
 * The app's own navigation, as one horizontal context bar instead of a second
 * vertical rail. Everything the rail carried survives here: section links, the
 * iOS version selector and its sub-navigation, push and sync.
 */
function AppWorkspace({ children }: { children: React.ReactNode }) {
  const params = useParams<{ appId: string }>();
  const appId = params.appId;
  const currentPath = usePathname();
  const currentTab = useSearchParams().get("tab");
  const router = useRouter();
  const app = useApp(appId);
  const isFeatureAllowed = useFeatureFilter();
  const isIos = app.data?.platform === "ios";
  const isPublicApp = app.data?.store?.connectionMode === "public";
  // Versions are an App Store Connect concept: an app read from the public
  // store page (or one that is in no store yet) has nothing to list or create.
  const hasVersions = !!app.data && isIos && !isPublicApp;
  const versions = useVersions(appId, hasVersions);

  const createVersion = useCreateVersion(appId);
  const [newVersion, setNewVersion] = useState("");
  const [showNewVersion, setShowNewVersion] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showPushPreview, setShowPushPreview] = useState(false);
  const queryClient = useQueryClient();

  const basePath = `/apps/${appId}`;
  const versionList = versions.data ?? [];
  const draftVersion = versionList.find((v) => v.isEditable);
  const isGpDraftApp = !isIos && app.data?.status === "draft";
  const isLocal = isLocalApp(app.data);

  const versionMatch = currentPath.match(/\/versions\/([^/]+)/);
  const urlVersionId = versionMatch?.[1] ?? null;
  const isVersionPage = currentPath.includes("/versions/");

  const [rememberedVersionId, setRememberedVersionId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (urlVersionId) setRememberedVersionId(urlVersionId);
  }, [urlVersionId]);

  useEffect(() => {
    if (versionList.length === 0 || rememberedVersionId) return;
    const target = draftVersion ?? versionList[0];
    if (target) setRememberedVersionId(target.id);
  }, [versionList, rememberedVersionId, draftVersion]);

  const selectedVersionId = rememberedVersionId;
  const selectedVersion = versionList.find((v) => v.id === selectedVersionId);

  const handleCreateVersion = async () => {
    if (!newVersion.trim()) return;
    try {
      const result = await createVersion.mutateAsync(newVersion.trim());
      const langCount = result?.copiedLanguages?.length ?? 0;
      const langMsg = langCount > 0 ? ` with ${langCount} languages` : "";
      toast.success(`Version ${newVersion.trim()} created${langMsg}`);
      setNewVersion("");
      setShowNewVersion(false);
    } catch {
      toast.error("Failed to create version");
    }
  };

  const handleSyncAll = useCallback(async () => {
    setIsSyncing(true);
    try {
      const syncTasks: Promise<unknown>[] = [
        api.listings.sync(appId),
        api.assets.sync(appId),
        api.reviews.sync(appId),
      ];
      if (!isPublicApp) syncTasks.push(api.purchases.sync(appId));
      if (isIos && !isPublicApp) {
        syncTasks.push(api.publishing.syncVersions(appId));
      }

      const results = await Promise.allSettled(syncTasks);
      const errors = results
        .filter((r): r is PromiseRejectedResult => r.status === "rejected")
        .map((r) => (r.reason as Error)?.message ?? String(r.reason));

      queryClient.invalidateQueries({ queryKey: ["listings", appId] });
      queryClient.invalidateQueries({ queryKey: ["assets", appId] });
      queryClient.invalidateQueries({ queryKey: ["reviews", appId] });
      queryClient.invalidateQueries({ queryKey: ["purchases", appId] });
      queryClient.invalidateQueries({ queryKey: ["publishing", appId] });
      queryClient.invalidateQueries({ queryKey: ["app-audit", appId] });
      queryClient.invalidateQueries({ queryKey: ["apps"] });

      if (errors.length > 0) {
        for (const msg of errors) toast.error(msg);
      } else {
        toast.success("Everything synced");
      }
    } catch (err) {
      toast.error(
        err instanceof Error && err.message ? err.message : "Sync failed",
      );
    } finally {
      setIsSyncing(false);
    }
  }, [appId, isIos, isPublicApp, queryClient]);

  const lastSyncedAt = app.data?.lastSyncedAt;
  const rankTracking = app.data ? supportsRankTracking(app.data) : true;
  const isItemVisible = (item: NavItem) =>
    (!item.iosOnly || isIos) &&
    isFeatureAllowed(item.featureKey) &&
    // In-app products are managed through the store API; without one the
    // page is an empty list with a 403 behind every button.
    !(isPublicApp && item.suffix === "/purchases") &&
    // An Apple TV only app has no searchable results to rank in.
    !(item.needsRankTracking && !rankTracking);
  const sections = APP_NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter(isItemVisible),
  })).filter((section) => section.items.length > 0);
  const navItems = sections.flatMap((section) => section.items);
  const activeSection = activeAppNavSection(
    sections,
    basePath,
    currentPath,
    currentTab,
  );
  const isStoreSection = activeSection?.id === "store";
  // A one-page section needs no second row, except Store, which also
  // carries the version picker.
  const showPageRow =
    !!activeSection && (activeSection.items.length > 1 || isStoreSection);
  const versionItems = VERSION_NAV.filter(
    (item) => !item.iosOnly || isIos,
  ).filter((item) => isFeatureAllowed(item.featureKey));

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* All a phone gets of this bar: which app it is and the way back. */}
      <div className="flex shrink-0 items-center gap-2 border-border border-b px-1 py-0.5 md:hidden">
        <Button variant="ghost" size="icon" className="size-11" asChild>
          <Link href="/dashboard" aria-label="Back to all apps">
            <ArrowLeft />
          </Link>
        </Button>
        {app.data?.iconUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={app.data.iconUrl}
            alt=""
            className="h-7 w-7 shrink-0 rounded-md"
            referrerPolicy="no-referrer"
          />
        )}
        <span className="truncate font-medium text-sm">{app.data?.name}</span>
      </div>
      <div className="shrink-0 border-border border-b bg-background max-md:hidden">
        <div className="flex h-11 items-center gap-1 overflow-x-auto px-4">
          {sections.map((section) => (
            <NavPill
              key={section.id}
              href={appNavItemHref(section.items[0], basePath)}
              active={section.id === activeSection?.id}
            >
              {section.label}
            </NavPill>
          ))}

          <div className="flex-1" />

          {isGpDraftApp && (
            <Link
              href={`${basePath}/setup`}
              className="flex shrink-0 items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/5 px-2 py-1 text-[11px] text-amber-500"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Setup required
            </Link>
          )}

          {/* An app without a store API has no push and, when it is in no
              store at all, nothing to sync either. The Publish section holds
              the copy-and-paste path, so the bar only says what is missing. */}
          {isPublicApp && (
            <Link
              href={isLocal ? `${basePath}/publish` : "/onboarding"}
              className="flex shrink-0 items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/5 px-2 py-1 text-[11px] text-amber-500"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {isLocal ? "Not in a store yet" : "Public data only"}
            </Link>
          )}

          {!isPublicApp && (
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 gap-2"
              onClick={() => setShowPushPreview(true)}
              disabled={isGpDraftApp}
            >
              <Upload className="h-3.5 w-3.5" />
              {isIos ? "Push to App Store" : "Push as Draft"}
            </Button>
          )}

          {!isLocal && (
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 gap-2"
              onClick={handleSyncAll}
              disabled={isSyncing}
              title={
                lastSyncedAt
                  ? `Last synced ${new Date(lastSyncedAt).toLocaleString()}`
                  : undefined
              }
            >
              <RefreshCw className={cn("h-3.5 w-3.5", isSyncing && "animate-spin")} />
              {isSyncing ? "Syncing..." : "Sync All"}
            </Button>
          )}
        </div>

        {/* The pages of the current section. Store also carries the version
            picker, since a version is the listing being edited. */}
        {showPageRow && activeSection && (
          <div className="flex h-10 items-center gap-1 overflow-x-auto border-border border-t px-4">
            {activeSection.items.map((item) => (
              <NavPill
                key={item.label}
                href={appNavItemHref(item, basePath)}
                active={
                  !isVersionPage &&
                  isAppNavItemActive(
                    item,
                    navItems,
                    basePath,
                    currentPath,
                    currentTab,
                  )
                }
              >
                {item.label}
              </NavPill>
            ))}

            {isStoreSection && (
              <>
            {hasVersions && (
              <>
                <span className="mx-1 h-5 w-px shrink-0 bg-border" />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant={isVersionPage ? "secondary" : "ghost"}
                      size="sm"
                      className="shrink-0 gap-2"
                    >
                      <span
                        className={cn(
                          "h-3.5 w-1 shrink-0 rounded-full",
                          selectedVersion
                            ? (STATE_BAR_COLORS[selectedVersion.state] ??
                              "bg-muted-foreground")
                            : "bg-muted-foreground",
                        )}
                      />
                      {selectedVersion
                        ? `Version ${selectedVersion.versionString}`
                        : "Version"}
                      <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-[200px]">
                    {versions.isLoading && (
                      <div className="flex justify-center py-2">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                      </div>
                    )}
                    {versionList.map((v) => (
                      <DropdownMenuItem
                        key={v.id}
                        className="gap-2.5"
                        onSelect={() => router.push(`${basePath}/versions/${v.id}`)}
                      >
                        <span
                          className={cn(
                            "h-4 w-1 shrink-0 rounded-full",
                            STATE_BAR_COLORS[v.state] ?? "bg-muted-foreground",
                          )}
                        />
                        <span className="truncate">{v.versionString}</span>
                      </DropdownMenuItem>
                    ))}
                    {!draftVersion && versionList.length > 0 && (
                      <DropdownMenuSeparator />
                    )}
                    {!draftVersion && (
                      <DropdownMenuItem
                        onSelect={(e) => {
                          e.preventDefault();
                          setShowNewVersion(true);
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>New Version</span>
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}

            {showNewVersion && (
              <div className="flex shrink-0 items-center gap-1.5">
                <Input
                  value={newVersion}
                  onChange={(e) => setNewVersion(e.target.value)}
                  placeholder="1.0.0"
                  className="h-7 w-24 text-xs"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCreateVersion();
                    if (e.key === "Escape") {
                      setShowNewVersion(false);
                      setNewVersion("");
                    }
                  }}
                  autoFocus
                />
                <Button
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={handleCreateVersion}
                  disabled={createVersion.isPending || !newVersion.trim()}
                >
                  {createVersion.isPending ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    "Add"
                  )}
                </Button>
              </div>
            )}
              </>
            )}
          </div>
        )}

        {/* Version sub-navigation. Shown in Store whenever a version exists,
            exactly like the old rail did - hiding it behind "you are already
            on a version page" made Store Graphics and App Review unreachable. */}
        {isStoreSection && selectedVersionId && (
          <div className="flex h-10 items-center gap-1 overflow-x-auto border-border border-t px-4">
            {versionItems.map((item) => {
              const suffix = item.suffix ?? "";
              const href = `${basePath}/versions/${selectedVersionId}${suffix}`;
              const active =
                suffix === ""
                  ? currentPath === `${basePath}/versions/${selectedVersionId}`
                  : currentPath.startsWith(href);
              return (
                <NavPill key={item.label} href={href} active={active}>
                  {item.label}
                </NavPill>
              );
            })}
          </div>
        )}
      </div>

      <PushPreviewDialog
        appId={appId}
        isIos={isIos}
        open={showPushPreview}
        onOpenChange={setShowPushPreview}
        onComplete={() => {
          queryClient.invalidateQueries({ queryKey: ["apps"] });
          queryClient.invalidateQueries({ queryKey: ["listings", appId] });
          queryClient.invalidateQueries({ queryKey: ["assets", appId] });
          queryClient.invalidateQueries({ queryKey: ["purchases", appId] });
          queryClient.invalidateQueries({ queryKey: ["listing-diffs", appId] });
          queryClient.invalidateQueries({ queryKey: ["history", appId] });
          // Reading the version list copies the new texts from the store, so
          // the version editor reads its version again after that.
          void queryClient
            .invalidateQueries({ queryKey: ["publishing", appId] })
            .then(() =>
              queryClient.invalidateQueries({
                exact: true,
                queryKey: ["publishing", appId, "versions", selectedVersionId],
              }),
            );
        }}
      />

      {/* 44 px is the smallest target a finger hits reliably. */}
      <div className="min-h-0 flex-1 overflow-y-auto max-md:pb-24 max-md:[&_[data-slot=button]]:min-h-11">
        {children}
      </div>
    </div>
  );
}
