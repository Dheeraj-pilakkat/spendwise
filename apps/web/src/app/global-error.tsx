"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const handleHardReset = async () => {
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
    window.location.href = "/";
  };

  return (
    <html lang="en" className="dark">
      <body className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-100">
        <div className="max-w-md space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6 text-center">
          <h2 className="text-lg font-semibold">SpendWise Recovery</h2>
          <p className="text-xs text-slate-400 break-words">
            {error?.message || "A client-side exception occurred."}
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <button
              onClick={() => reset()}
              className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white"
            >
              Retry
            </button>
            <button
              onClick={handleHardReset}
              className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200"
            >
              Clear SW Cache &amp; Reload
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
