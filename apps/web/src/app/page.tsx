import {
  ArrowRight,
  Check,
  Globe,
  HardDrive,
  Shield,
  Sparkles,
  Users,
} from "lucide-react";
import Link from "next/link";
import { InstallPwaButton } from "@/components/install-pwa-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border/80 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500 font-bold text-sm">
              S
            </div>
            <span className="text-sm font-semibold tracking-tight">
              SpendWise
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <InstallPwaButton variant="outline" size="sm" />
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Sign in
              </Button>
            </Link>
            <Link href="/register">
              <Button size="sm" className="gap-1.5">
                Get Started <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 pb-16 pt-20 sm:px-6 lg:pt-28">
        <div className="max-w-3xl space-y-6">
          <Badge variant="success" className="px-3 py-1">
            100% Offline PWA · Local IndexedDB Vault · Zero Cloud Sync
          </Badge>
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
            Take control of your money.{" "}
            <span className="text-muted-foreground">
              Private, local, and completely offline.
            </span>
          </h1>
          <p className="max-w-2xl text-base text-muted-foreground sm:text-lg">
            SpendWise runs entirely on your device using IndexedDB. Track
            personal wealth and household budgets across 10+ currencies with
            zero external servers or online sync.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link href="/register">
              <Button size="lg" className="gap-2">
                Create Local Vault <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/login">
              <Button size="lg" variant="outline">
                Try Demo Workspace
              </Button>
            </Link>
            <InstallPwaButton variant="secondary" size="lg" label="Install App" />
          </div>
        </div>

        <div className="mt-20 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: HardDrive,
              title: "100% Local IndexedDB",
              desc: "Every transaction, receipt, and budget lives privately on your device with zero cloud sync.",
            },
            {
              icon: Users,
              title: "Household Workspaces",
              desc: "Organize personal and family workspaces, shared wallets, and household budgets.",
            },
            {
              icon: Globe,
              title: "Offline Multi-Currency",
              desc: "Convert across USD, EUR, GBP, INR, JPY and customize FX rates locally anytime.",
            },
            {
              icon: Shield,
              title: "Full Data Ownership",
              desc: "Export your entire ledger to JSON or CSV whenever you want—no lock-in.",
            },
          ].map((f) => {
            const Icon = f.icon;
            return (
              <Card key={f.title} className="bg-card/70">
                <CardHeader>
                  <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-4 w-4" />
                  </div>
                  <CardTitle>{f.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {f.desc}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      <section className="border-t border-border bg-card/30 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-10 space-y-2">
            <h2 className="text-2xl font-bold tracking-tight">
              Simple Plan Tiers
            </h2>
            <p className="text-sm text-muted-foreground">
              Manage plan entitlements locally inside your offline SpendWise workspace.
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {[
              {
                name: "Personal Free",
                price: "$0",
                period: "/month",
                features: [
                  "Personal & Family Workspaces",
                  "Up to 2 Wallets",
                  "3 Budgets & 2 Savings Goals",
                  "100% Offline IndexedDB Vault",
                ],
              },
              {
                name: "SpendWise Pro",
                price: "$9",
                period: "/month",
                highlighted: true,
                features: [
                  "Up to 50 Wallets & Multi-currency FX",
                  "50 Budgets & 25 Savings Goals",
                  "CSV Exports & Local Receipt Vault",
                  "Automated Recurring Rules",
                ],
              },
              {
                name: "Family+",
                price: "$16",
                period: "/month",
                features: [
                  "Up to 10 Family Workspaces",
                  "Up to 12 Members per Household",
                  "500MB Local Receipt Vault",
                  "Full Audit History & JSON Backup",
                ],
              },
            ].map((plan) => (
              <Card
                key={plan.name}
                className={
                  plan.highlighted
                    ? "border-primary/60 bg-card shadow-lg"
                    : "bg-card/70"
                }
              >
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">{plan.name}</CardTitle>
                    {plan.highlighted && (
                      <Badge className="gap-1">
                        <Sparkles className="h-3 w-3" /> Popular
                      </Badge>
                    )}
                  </div>
                  <div className="pt-2">
                    <span className="font-mono text-3xl font-bold tabular-nums">
                      {plan.price}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {plan.period}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ul className="space-y-2 text-xs text-muted-foreground">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        {feat}
                      </li>
                    ))}
                  </ul>
                  <Link href="/register" className="block">
                    <Button
                      variant={plan.highlighted ? "default" : "outline"}
                      className="w-full"
                    >
                      Get Started
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
