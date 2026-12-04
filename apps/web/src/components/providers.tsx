"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { X } from "lucide-react";
import * as React from "react";
import { ensureLocalSeeded } from "@/lib/local-service";
import { cn } from "@/lib/utils";
import {
  type BeforeInstallPromptEvent,
  useAppStore,
} from "@/stores/app-store";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            networkMode: "always",
            staleTime: 10_000,
            retry: false,
          },
          mutations: {
            networkMode: "always",
          },
        },
      })
  );

  const theme = useAppStore((s) => s.theme);
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);
  const pushToast = useAppStore((s) => s.pushToast);
  const setDeferredInstallPrompt = useAppStore(
    (s) => s.setDeferredInstallPrompt
  );
  const setIsPwaInstalled = useAppStore((s) => s.setIsPwaInstalled);

  React.useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [theme]);

  React.useEffect(() => {
    ensureLocalSeeded().catch((err) => {
      pushToast({
        title: "Offline database unavailable",
        description:
          err instanceof Error
            ? err.message
            : "Enable browser IndexedDB storage to run SpendWise locally.",
        variant: "error",
      });
    });
    if ("serviceWorker" in navigator) {
      if (process.env.NODE_ENV === "production") {
        navigator.serviceWorker
          .register("/sw.js")
          .then((reg) => reg.update().catch(() => undefined))
          .catch(() => undefined);
      } else {
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => undefined);
        if ("caches" in window) {
          caches
            .keys()
            .then((keys) =>
              Promise.all(
                keys
                  .filter((k) => k.startsWith("spendwise-"))
                  .map((k) => caches.delete(k))
              )
            )
            .catch(() => undefined);
        }
      }
    }

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;
    if (standalone) {
      setIsPwaInstalled(true);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setDeferredInstallPrompt(null);
      setIsPwaInstalled(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, [pushToast, setDeferredInstallPrompt, setIsPwaInstalled]);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[100] flex max-w-sm flex-col gap-2"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              "flex items-start justify-between gap-3 rounded-lg border border-border bg-card p-3.5 text-sm shadow-sm",
              t.variant === "error" && "border-rose-500/40",
              t.variant === "success" && "border-emerald-500/40"
            )}
          >
            <div className="space-y-0.5">
              <p className="font-medium leading-tight">{t.title}</p>
              {t.description && (
                <p className="text-xs text-muted-foreground">{t.description}</p>
              )}
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              className="rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </QueryClientProvider>
  );
}
