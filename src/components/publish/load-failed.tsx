import { Button } from "@/components/ui/button";

/** In place of a publish page that does not know what is pending. */
export function LoadFailed({ onRetry }: { onRetry: () => unknown }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6">
      <p className="text-muted-foreground text-sm">
        Could not load your changes.
      </p>
      <Button variant="outline" size="sm" onClick={() => onRetry()}>
        Try again
      </Button>
    </div>
  );
}
