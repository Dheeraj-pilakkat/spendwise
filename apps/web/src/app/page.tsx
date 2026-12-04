import {
  ArrowRight,
  Check,
  Database,
  FileSpreadsheet,
  Globe2,
  Lock,
  Users2,
} from "lucide-react";
import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { InstallPwaButton } from "@/components/install-pwa-button";
import { Button } from "@/components/ui/button";

export default function LandingPage() {
  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-primary-foreground"
      >
        Skip to content
      </a>

      {/* Single-line header capped at 64px */}
      <header className="sticky top-0 z-30 h-16 border-b border-border bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark className="h-7 w-7" />
            <span className="text-sm font-semibold tracking-tight">
              SpendWise
            </span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3" aria-label="Primary">
            <a
              href="#architecture"
              className="hidden text-xs font-medium text-muted-foreground transition-colors hover:text-foreground md:inline-block"
            >
              Architecture
            </a>
            <a
              href="#tiers"
              className="hidden text-xs font-medium text-muted-foreground transition-colors hover:text-foreground md:inline-block"
            >
              Plans
            </a>
            <InstallPwaButton variant="outline" size="sm" label="Install App" />
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Sign in
              </Button>
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content">
        {/* Asymmetric Hero (fits cleanly in initial viewport) */}
        <section className="surface-grid-bg border-b border-border">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-12 lg:pb-24 lg:pt-20">
            <div className="space-y-6 lg:col-span-7">
              <h1 className="text-balance text-4xl font-semibold tracking-tight leading-[1.08] sm:text-5xl lg:text-[3.4rem]">
                Take control of your money.
              </h1>
              <p className="max-w-[52ch] text-pretty text-base leading-relaxed text-muted-foreground">
                Private personal and household ledgers stored locally in your
                browser&apos;s IndexedDB. Multi-currency wallets, shared budgets,
                and zero cloud sync.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link href="/register">
                  <Button size="lg" className="gap-2">
                    Open Local Vault <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/login">
                  <Button size="lg" variant="outline">
                    Sign in to Demo
                  </Button>
                </Link>
              </div>
            </div>

            {/* Tactile Ledger Specimen (real domain layout, no fake OS dots) */}
            <div className="lg:col-span-5">
              <div className="rounded-lg border border-border bg-card p-5">
                <div className="flex items-baseline justify-between border-b border-border pb-4">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">
                      Morgan Household · Base USD
                    </p>
                    <p className="mt-1 font-mono text-2xl font-semibold tabular-nums tracking-tight">
                      $28,412.84
                    </p>
                  </div>
                  <span className="rounded border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    +14.3%
                  </span>
                </div>

                <div className="divide-y divide-border py-2 text-xs">
                  {[
                    {
                      label: "Mercury Checking",
                      meta: "USD · Primary",
                      amount: "$8,920.50",
                    },
                    {
                      label: "Wise EUR Travel",
                      meta: "EUR · 1.087 FX",
                      amount: "€1,365.00",
                    },
                    {
                      label: "Household Joint",
                      meta: "USD · Shared Pool",
                      amount: "$6,185.00",
                    },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between py-2.5"
                    >
                      <div>
                        <p className="font-medium text-foreground">{row.label}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {row.meta}
                        </p>
                      </div>
                      <span className="font-mono font-medium tabular-nums">
                        {row.amount}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-2 flex items-center justify-between border-t border-border pt-3 text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Database className="h-3.5 w-3.5 text-emerald-500" />
                    Stored locally in IndexedDB
                  </span>
                  <span className="font-mono tabular-nums">0 network calls</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric Bento Architecture (3 distinct tiles, varied geometry) */}
        <section id="architecture" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
          <div className="mb-12 max-w-xl space-y-2">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Built like accounting software, stored on your hardware.
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Every workspace keeps strict decimal precision, deterministic wallet
              transfers, and full offline ownership.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <div className="flex flex-col justify-between rounded-lg border border-border bg-card p-6 lg:col-span-7">
              <div className="space-y-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-muted">
                  <Users2 className="h-4 w-4 text-foreground" />
                </div>
                <h3 className="text-base font-semibold tracking-tight">
                  Personal and household workspaces
                </h3>
                <p className="max-w-[54ch] text-sm leading-relaxed text-muted-foreground">
                  Keep solo checking accounts separate from shared household
                  groceries, utility bills, and family travel goals with clear
                  role permissions.
                </p>
              </div>
              <div className="mt-6 grid grid-cols-2 gap-2 border-t border-border pt-4 text-xs sm:grid-cols-4">
                {[
                  { role: "Owner", scope: "Full control" },
                  { role: "Admin", scope: "Members & budgets" },
                  { role: "Editor", scope: "Log & edit entries" },
                  { role: "Viewer", scope: "Read-only audit" },
                ].map((r) => (
                  <div key={r.role} className="rounded border border-border bg-muted/40 p-2.5">
                    <p className="font-medium text-foreground">{r.role}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {r.scope}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-lg border border-border bg-card p-6 lg:col-span-5">
              <div className="space-y-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-muted">
                  <Globe2 className="h-4 w-4 text-foreground" />
                </div>
                <h3 className="text-base font-semibold tracking-tight">
                  Offline multi-currency FX
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Hold accounts in USD, EUR, GBP, INR, JPY, or CHF with local
                  rate tables and editable conversions.
                </p>
              </div>
              <div className="mt-6 space-y-2 border-t border-border pt-4 font-mono text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">1 USD → EUR</span>
                  <span>0.9200</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">1 USD → GBP</span>
                  <span>0.7900</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">1 USD → INR</span>
                  <span>84.5000</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-6 rounded-lg border border-border bg-card p-6 sm:flex-row sm:items-center lg:col-span-12">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Lock className="h-4 w-4 text-emerald-500" />
                  <span>Zero external telemetry or cloud lock-in</span>
                </div>
                <p className="max-w-[65ch] text-xs leading-relaxed text-muted-foreground">
                  Receipts stay in local IndexedDB storage. Export clean CSV
                  transaction ledgers or complete JSON vault archives anytime.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded border border-border bg-muted/50 px-3 py-1.5 font-mono text-xs">
                  <FileSpreadsheet className="h-3.5 w-3.5" /> CSV &amp; JSON Export
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Plan Comparison (clean 2-column architectural layout, no 3-tower sparkles) */}
        <section id="tiers" className="border-t border-border bg-card/40 py-20 lg:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-10 max-w-lg space-y-2">
              <h2 className="text-2xl font-semibold tracking-tight">
                Plan entitlements
              </h2>
              <p className="text-sm text-muted-foreground">
                Start with a personal offline vault, or unlock multi-wallet
                portfolios and shared family workspaces in Settings.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {[
                {
                  name: "Personal Free",
                  price: "$0",
                  note: "Solo tracking",
                  features: [
                    "1 personal & 1 family workspace",
                    "Up to 2 wallets per workspace",
                    "3 budgets and 2 savings goals",
                    "Local JSON backup export",
                  ],
                },
                {
                  name: "Pro",
                  price: "$9",
                  note: "Per month",
                  accent: true,
                  features: [
                    "Up to 50 multi-currency wallets",
                    "50 budgets and 25 savings goals",
                    "CSV ledger exports & 100 MB receipt vault",
                    "Recurring payment automation",
                  ],
                },
                {
                  name: "Family+",
                  price: "$16",
                  note: "Per month",
                  features: [
                    "Up to 10 shared household workspaces",
                    "Up to 12 members per workspace",
                    "500 MB local receipt storage",
                    "Full workspace audit trail",
                  ],
                },
              ].map((tier) => (
                <div
                  key={tier.name}
                  className={
                    tier.accent
                      ? "flex flex-col justify-between rounded-lg border border-emerald-500/50 bg-card p-6"
                      : "flex flex-col justify-between rounded-lg border border-border bg-card p-6"
                  }
                >
                  <div>
                    <div className="flex items-baseline justify-between">
                      <h3 className="text-sm font-semibold">{tier.name}</h3>
                      <span className="text-xs text-muted-foreground">
                        {tier.note}
                      </span>
                    </div>
                    <p className="mt-3 font-mono text-3xl font-semibold tabular-nums">
                      {tier.price}
                    </p>
                    <ul className="mt-6 space-y-2.5 border-t border-border pt-5 text-xs text-muted-foreground">
                      {tier.features.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-8">
                    <Link href="/register" className="block">
                      <Button
                        variant={tier.accent ? "default" : "outline"}
                        className="w-full"
                      >
                        Open Local Vault
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-muted-foreground sm:px-6">
          <div className="flex items-center gap-2">
            <BrandMark className="h-5 w-5" />
            <span>SpendWise · Local-first personal &amp; household finance</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/login" className="hover:text-foreground">
              Sign in
            </Link>
            <Link href="/register" className="hover:text-foreground">
              Create vault
            </Link>
            <Link href="/settings" className="hover:text-foreground">
              Data &amp; privacy
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
