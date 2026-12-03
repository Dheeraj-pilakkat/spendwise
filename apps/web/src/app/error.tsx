"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const handleClearCacheAndReload = async () => {
    try {
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // ignore
    }
    window.location.reload();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="max-w-md space-y-4 rounded-xl border border-border bg-card p-6 text-center shadow-lg">
        <h2 className="text-lg font-semibold">Something went wrong</h2>
        <p className="text-xs text-muted-foreground break-words">
          {error?.message || "An unexpected client error occurred."}
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <Button size="sm" onClick={() => reset()}>
            Try Again
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleClearCacheAndReload}
          >
            Clear Cache &amp; Reload
          </Button>
        </div>
      </div>
    </div>
  );
}
