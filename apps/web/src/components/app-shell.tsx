"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Bell,
  CalendarClock,
  CreditCard,
  HardDrive,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PieChart,
  Plus,
  Settings,
  ShieldCheck,
  Sun,
  Target,
  Users,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as React from "react";
import { BrandMark } from "@/components/brand-mark";
import { InstallPwaButton } from "@/components/install-pwa-button";
import { QuickTransactionDialog } from "@/components/quick-transaction-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useCurrentUser,
  useNotifications,
  useWorkspaces,
} from "@/hooks/use-spendwise";
import {
  logoutLocal,
  markAllNotificationsReadLocal,
} from "@/lib/local-service";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/transactions", label: "Transactions", icon: CreditCard },
  { href: "/wallets", label: "Wallets", icon: Wallet },
  { href: "/budgets", label: "Budgets", icon: PieChart },
  { href: "/goals", label: "Savings Goals", icon: Target },
  { href: "/recurring", label: "Recurring", icon: CalendarClock },
  { href: "/family", label: "Family", icon: Users },
  { href: "/analytics", label: "Analytics & FX", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const qc = useQueryClient();

  const {
    data: user,
    isLoading: userLoading,
    isFetching: userFetching,
    error: userError,
  } = useCurrentUser();
  const { data: workspaces = [] } = useWorkspaces(Boolean(user));
  const { data: notifData } = useNotifications(Boolean(user));

  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const setActiveWorkspaceId = useAppStore((s) => s.setActiveWorkspaceId);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);

  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [txDialogOpen, setTxDialogOpen] = React.useState(false);

  React.useEffect(() => {
    if (!userLoading && !userFetching && (userError || !user)) {
      router.replace("/login");
    }
  }, [user, userLoading, userFetching, userError, router]);

  React.useEffect(() => {
    if (workspaces.length > 0) {
      const exists = workspaces.some((w) => w.id === activeWorkspaceId);
      if (!activeWorkspaceId || !exists) {
        const personal = workspaces.find((w) => w.type === "personal");
        setActiveWorkspaceId((personal ?? workspaces[0])!.id);
      }
    }
  }, [workspaces, activeWorkspaceId, setActiveWorkspaceId]);

  const handleLogout = async () => {
    await logoutLocal();
    qc.removeQueries({ queryKey: ["auth", "me"] });
    qc.clear();
    router.push("/login");
  };

  const handleMarkAllRead = async () => {
    await markAllNotificationsReadLocal();
    qc.invalidateQueries({ queryKey: ["notifications"] });
  };

  if (userLoading || !user) {
    return (
      <div className="flex min-h-screen bg-background">
        <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-card p-4 lg:flex">
          <div className="flex items-center gap-2.5 pb-4">
            <Skeleton className="h-7 w-7 rounded-md" />
            <Skeleton className="h-4 w-24" />
          </div>
          <Skeleton className="mb-6 h-8 w-full rounded-md" />
          <div className="space-y-2">
            <Skeleton className="h-8 w-full rounded-md" />
            <Skeleton className="h-8 w-5/6 rounded-md" />
            <Skeleton className="h-8 w-4/5 rounded-md" />
            <Skeleton className="h-8 w-full rounded-md" />
          </div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 items-center justify-between border-b border-border px-6">
            <Skeleton className="h-4 w-36" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-24 rounded-md" />
              <Skeleton className="h-8 w-28 rounded-md" />
            </div>
          </header>
          <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-6">
            <Skeleton className="h-24 w-full rounded-lg" />
            <div className="grid gap-4 lg:grid-cols-3">
              <Skeleton className="h-72 rounded-lg lg:col-span-2" />
              <Skeleton className="h-72 rounded-lg" />
            </div>
          </main>
        </div>
      </div>
    );
  }

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId);

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-card lg:flex">
        <div className="flex h-14 items-center justify-between border-b border-border px-4">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <BrandMark className="h-7 w-7 shrink-0" />
            <span className="text-sm font-semibold tracking-tight">
              SpendWise
            </span>
          </Link>
          <Badge variant="outline" className="font-mono text-[10px] uppercase">
            {user.subscriptionTier.replace("_", "+")}
          </Badge>
        </div>

        <div className="border-b border-border p-3">
          <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Active Workspace
          </p>
          <Select
            aria-label="Workspace Switcher"
            value={activeWorkspaceId ?? ""}
            onChange={(e) => setActiveWorkspaceId(e.target.value)}
            className="h-8 text-xs font-medium"
          >
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name} ({ws.type === "family" ? "Family" : "Personal"} · {ws.baseCurrency})
              </option>
            ))}
          </Select>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors",
                  active
                    ? "bg-accent text-foreground font-semibold"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    active ? "text-emerald-600 dark:text-emerald-400" : ""
                  )}
                />
                {item.label}
              </Link>
            );
          })}
          {user.isSystemAdmin && (
            <Link
              href="/admin"
              className={cn(
                "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors",
                pathname === "/admin"
                  ? "bg-accent text-foreground font-semibold"
                  : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
              )}
            >
              <ShieldCheck
                className={cn(
                  "h-4 w-4 shrink-0",
                  pathname === "/admin"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : ""
                )}
              />
              System Admin
            </Link>
          )}
        </nav>

        <div className="border-t border-border p-3">
          <div className="flex items-center justify-between rounded-md border border-border/80 bg-background/60 px-2.5 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium">{user.name}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                {user.email}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0"
              onClick={handleLogout}
              title="Log out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur-sm lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-accent lg:hidden"
              aria-label="Open Menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight">
                {activeWorkspace?.name ?? "SpendWise"}
              </span>
              {activeWorkspace && (
                <Badge variant="secondary" className="hidden text-[10px] sm:inline-flex">
                  {activeWorkspace.role}
                </Badge>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <InstallPwaButton
              variant="outline"
              size="sm"
              className="hidden h-8 text-xs sm:inline-flex"
            />
            {/* Local-Only Offline Indicator */}
            <div
              className="flex items-center gap-1.5 rounded border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
              title="All data stays locally in your browser's IndexedDB"
            >
              <HardDrive className="h-3 w-3" />
              <span className="hidden sm:inline">100% Offline</span>
            </div>

            <Button
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => setTxDialogOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Add Transaction</span>
            </Button>

            <div className="relative">
              <Button
                variant="outline"
                size="icon"
                className="relative h-8 w-8"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {(notifData?.unreadCount ?? 0) > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded bg-rose-600 px-1 font-mono text-[10px] font-semibold text-white">
                    {notifData!.unreadCount}
                  </span>
                )}
              </Button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-lg border border-border bg-card p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold">Notifications</span>
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-[11px] font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 divide-y divide-border overflow-y-auto">
                    {(notifData?.notifications ?? []).length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        All caught up
                      </p>
                    ) : (
                      notifData!.notifications.slice(0, 8).map((n) => (
                        <div
                          key={n.id}
                          className={cn(
                            "py-2.5 text-xs",
                            !n.isRead && "pl-2 border-l-2 border-emerald-500"
                          )}
                        >
                          <p className="font-medium">{n.title}</p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {n.message}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 pb-20 lg:p-6 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 flex-col border-r border-border bg-card p-4">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BrandMark className="h-6 w-6 shrink-0" />
                <span className="text-sm font-semibold tracking-tight">SpendWise</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close Menu"
                className="rounded-md p-1 text-muted-foreground hover:bg-accent"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <Select
              value={activeWorkspaceId ?? ""}
              onChange={(e) => setActiveWorkspaceId(e.target.value)}
              className="mb-4 h-8 text-xs"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name} ({ws.baseCurrency})
                </option>
              ))}
            </Select>
            <nav className="flex-1 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium",
                      active
                        ? "bg-accent text-foreground font-semibold"
                        : "text-muted-foreground"
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4",
                        active ? "text-emerald-600 dark:text-emerald-400" : ""
                      )}
                    />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="mt-4 space-y-2">
              <InstallPwaButton
                variant="outline"
                className="w-full justify-start gap-2"
              />
              <Button
                variant="outline"
                className="w-full justify-start gap-2"
                onClick={handleLogout}
              >
                <LogOut className="h-4 w-4" /> Log out
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex h-14 items-center justify-around border-t border-border bg-card/95 backdrop-blur-md lg:hidden">
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-0.5 text-[10px]",
                active ? "text-primary" : "text-muted-foreground"
              )}
            >
              <Icon className="h-4 w-4" />
              {item.label.split(" ")[0]}
            </Link>
          );
        })}
      </nav>

      <QuickTransactionDialog
        workspaceId={activeWorkspaceId}
        open={txDialogOpen}
        onOpenChange={setTxDialogOpen}
      />
    </div>
  );
}
