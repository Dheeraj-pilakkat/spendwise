"use client";

import { CheckCircle2, Download, Share, Smartphone } from "lucide-react";
import * as React from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAppStore } from "@/stores/app-store";

export function InstallPwaButton({
  variant = "outline",
  size = "sm",
  className,
  label = "Install App",
}: {
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
  label?: string;
}) {
  const deferredPrompt = useAppStore((s) => s.deferredInstallPrompt);
  const isInstalled = useAppStore((s) => s.isPwaInstalled);
  const setDeferredPrompt = useAppStore((s) => s.setDeferredInstallPrompt);
  const setIsPwaInstalled = useAppStore((s) => s.setIsPwaInstalled);
  const pushToast = useAppStore((s) => s.pushToast);

  const [guideOpen, setGuideOpen] = React.useState(false);

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
        setIsPwaInstalled(true);
        pushToast({
          title: "SpendWise installed",
          description: "You can now launch SpendWise directly from your home screen or desktop.",
          variant: "success",
        });
      }
      return;
    }
    setGuideOpen(true);
  };

  if (isInstalled) {
    return (
      <Button
        type="button"
        variant="ghost"
        size={size}
        disabled
        className={className}
      >
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
        <span>Installed</span>
      </Button>
    );
  }

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        onClick={handleInstall}
        className={className}
        title="Install SpendWise as a standalone offline PWA"
      >
        <Download className="h-3.5 w-3.5" />
        <span>{label}</span>
      </Button>

      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-primary" />
              Install SpendWise PWA
            </DialogTitle>
            <DialogDescription>
              Install SpendWise on your device for instant 100% offline launch without a browser bar.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs text-muted-foreground">
            <div className="rounded-lg border p-3 space-y-1">
              <p className="font-semibold text-foreground">
                Chrome / Edge / Android
              </p>
              <p>
                Click the <strong>Install</strong> icon in your browser&apos;s address bar (or open browser menu <strong>⋮ → Install SpendWise</strong>).
              </p>
            </div>
            <div className="rounded-lg border p-3 space-y-1">
              <p className="font-semibold text-foreground flex items-center gap-1.5">
                <Share className="h-3.5 w-3.5" /> iOS / Safari
              </p>
              <p>
                Tap the <strong>Share</strong> button in Safari, scroll down, and tap <strong>Add to Home Screen</strong>.
              </p>
            </div>
          </div>
          <div className="flex justify-end pt-1">
            <Button size="sm" onClick={() => setGuideOpen(false)}>
              Got it
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
