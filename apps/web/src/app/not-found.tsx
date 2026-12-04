import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-background px-6 text-center">
      <BrandMark className="mb-6 h-10 w-10" />
      <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
        404
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        Page not found
      </h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        The ledger route you requested does not exist in this local workspace.
      </p>
      <div className="mt-6 flex items-center gap-3">
        <Link href="/dashboard">
          <Button size="sm">Go to Overview</Button>
        </Link>
        <Link href="/">
          <Button size="sm" variant="outline">
            Home
          </Button>
        </Link>
      </div>
    </main>
  );
}
