"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Toaster } from "sonner";

import { PostHogProvider } from "@/components/posthog-provider";
import { useIsMobile } from "@/hooks/use-mobile";

export function Providers({ children }: { children: ReactNode }) {
  // On a phone the buttons of a page are at the bottom, and a message with an
  // "Undo" stays long enough to be in their way.
  const isMobile = useIsMobile();
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 1000 * 30,
            refetchOnWindowFocus: true,
            retry: 1,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <PostHogProvider>{children}</PostHogProvider>
      <Toaster
        richColors
        position={isMobile ? "top-center" : "bottom-right"}
        expand
      />
    </QueryClientProvider>
  );
}
