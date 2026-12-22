"use client";

import { usePathname } from "next/navigation";

import { TooltipProvider } from "@/components/ui/tooltip";
import { TopNav } from "@/components/top-nav";
import { SelfHostedCommunityPopup } from "@/components/community-popup";
import { PostHogIdentify } from "@/components/posthog-identify";
import { VaultProvider } from "@/components/vault/vault-provider";
import { AppSelectionProvider } from "@/lib/app-selection-context";
import { isPhoneAppPage } from "@/lib/nav";
import { cn } from "@/lib/utils";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <VaultProvider>
      <PostHogIdentify />
      <AppSelectionProvider>
        <TooltipProvider>
          <div className="flex h-screen flex-col overflow-hidden">
            <TopNav />
            {/* Content column scrolls whenever a page exceeds the viewport
                height. Nested layouts (apps/[appId], settings) fill this exactly
                and keep their own inner scroll, so they never double-scroll. */}
            {/* pb-24 keeps the floating community bar from sitting on top of
                whatever a page puts last, which is usually its primary button.
                The phone pages of an app have it inside their own scroll, where
                it does not take a strip of the small screen. */}
            <div
              className={cn(
                "flex min-h-0 flex-1 flex-col overflow-y-auto pb-24",
                isPhoneAppPage(pathname) && "max-md:pb-0",
              )}
            >
              {children}
            </div>
          </div>
          <SelfHostedCommunityPopup />
        </TooltipProvider>
      </AppSelectionProvider>
    </VaultProvider>
  );
}
