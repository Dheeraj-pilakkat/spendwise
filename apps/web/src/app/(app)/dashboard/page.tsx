"use client";

import { formatMoney } from "@spendwise/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useAnalytics,
  useBudgets,
  useCategories,
  useGoals,
  useTransactions,
  useWallets,
} from "@/hooks/use-spendwise";
import {
  listMyInvitationsLocal,
  respondInvitationLocal,
} from "@/lib/local-service";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";

export default function DashboardPage() {
  const qc = useQueryClient();
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const pushToast = useAppStore((s) => s.pushToast);

  const { data: analytics, isLoading: analyticsLoading } = useAnalytics(activeWorkspaceId, 6);
  const { data: wallets = [] } = useWallets(activeWorkspaceId);
  const { data: budgets = [] } = useBudgets(activeWorkspaceId);
  const { data: goals = [] } = useGoals(activeWorkspaceId);
  const { data: categories = [] } = useCategories(activeWorkspaceId);
  const { data: txData } = useTransactions(activeWorkspaceId);

  const { data: myInvites = [] } = useQuery({
    queryKey: ["invitations", "me"],
    queryFn: () => listMyInvitationsLocal(),
  });

  const handleInviteAction = async (id: string, action: "accept" | "reject") => {
    await respondInvitationLocal(id, action);
    qc.invalidateQueries({ queryKey: ["invitations", "me"] });
    qc.invalidateQueries({ queryKey: ["workspaces"] });
    pushToast({
      title: action === "accept" ? "Joined family workspace" : "Invitation declined",
      variant: "success",
    });
  };

  const baseCurrency = analytics?.baseCurrency ?? "USD";
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const walletMap = new Map(wallets.map((w) => [w.id, w]));

  const summary = analytics?.summary ?? {
    netWorth: 0,
    monthlyIncome: 0,
    monthlyExpense: 0,
    monthlyNet: 0,
    savingsRate: 0,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Financial Overview
          </h1>
          <p className="text-xs text-muted-foreground">
            Real-time local balances, cashflow, and budgets normalized to {baseCurrency}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/transactions">
            <Button variant="outline" size="sm">
              View Ledger
            </Button>
          </Link>
          <Link href="/analytics">
            <Button variant="outline" size="sm">
              Deep Analytics
            </Button>
          </Link>
        </div>
      </div>

      {myInvites.map((inv) => (
        <div
          key={inv.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3.5"
        >
          <div className="flex items-center gap-3">
            <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <div className="text-xs">
              <span className="font-semibold">{inv.inviterName}</span> invited
              you to join{" "}
              <span className="font-semibold">{inv.workspaceName}</span> as{" "}
              <Badge variant="outline">{inv.role}</Badge>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              className="h-7 gap-1 text-xs"
              onClick={() => handleInviteAction(inv.id, "accept")}
            >
              <Check className="h-3.5 w-3.5" /> Accept
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1 text-xs"
              onClick={() => handleInviteAction(inv.id, "reject")}
            >
              <X className="h-3.5 w-3.5" /> Decline
            </Button>
          </div>
        </div>
      ))}

      {/* Unified 4-column hairline ledger bar */}
      <div className="grid divide-y divide-border overflow-hidden rounded-lg border border-border bg-card sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Total Net Worth</span>
            <Wallet className="h-4 w-4" />
          </div>
          {analyticsLoading ? (
            <Skeleton className="mt-3 h-7 w-32" />
          ) : (
            <p className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums">
              {formatMoney(summary.netWorth, baseCurrency)}
            </p>
          )}
          <p className="mt-1 text-[11px] text-muted-foreground">
            Across {wallets.length} active wallet{wallets.length === 1 ? "" : "s"}
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Monthly Income</span>
            <ArrowDownLeft className="h-4 w-4 text-emerald-500" />
          </div>
          {analyticsLoading ? (
            <Skeleton className="mt-3 h-7 w-28" />
          ) : (
            <p className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatMoney(summary.monthlyIncome, baseCurrency)}
            </p>
          )}
          <p className="mt-1 text-[11px] text-muted-foreground">
            Current calendar month
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Monthly Expenses</span>
            <ArrowUpRight className="h-4 w-4 text-rose-500" />
          </div>
          {analyticsLoading ? (
            <Skeleton className="mt-3 h-7 w-28" />
          ) : (
            <p className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums text-rose-600 dark:text-rose-400">
              {formatMoney(summary.monthlyExpense, baseCurrency)}
            </p>
          )}
          <p className="mt-1 font-mono text-[11px] tabular-nums text-muted-foreground">
            Net cashflow: {formatMoney(summary.monthlyNet, baseCurrency)}
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Savings Rate</span>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </div>
          {analyticsLoading ? (
            <Skeleton className="mt-3 h-7 w-16" />
          ) : (
            <p className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums">
              {summary.savingsRate}%
            </p>
          )}
          <p className="mt-1 text-[11px] text-muted-foreground">
            {goals.length} active savings goal{goals.length === 1 ? "" : "s"}
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>6-Month Cashflow</CardTitle>
            <span className="font-mono text-[11px] text-muted-foreground">
              {baseCurrency}
            </span>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics?.cashflowSeries ?? []}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.12} />
                <XAxis dataKey="month" fontSize={11} tickLine={false} />
                <YAxis fontSize={11} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    borderRadius: "6px",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="income"
                  name="Income"
                  stroke="#10B981"
                  fill="#10B981"
                  fillOpacity={0.14}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="expense"
                  name="Expense"
                  stroke="#F43F5E"
                  fill="#F43F5E"
                  fillOpacity={0.12}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Spending by Category</CardTitle>
            <span className="text-[11px] text-muted-foreground">This month</span>
          </CardHeader>
          <CardContent>
            {(analytics?.categoryBreakdown ?? []).length === 0 ? (
              <div className="flex h-60 items-center justify-center text-xs text-muted-foreground">
                No expenses recorded this month yet.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={analytics!.categoryBreakdown}
                        dataKey="amount"
                        nameKey="name"
                        innerRadius={45}
                        outerRadius={70}
                        paddingAngle={2}
                        isAnimationActive={false}
                      >
                        {analytics!.categoryBreakdown.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-1.5">
                  {analytics!.categoryBreakdown.slice(0, 4).map((cat) => (
                    <div
                      key={cat.name}
                      className="flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span>{cat.name}</span>
                      </div>
                      <span className="font-mono tabular-nums text-muted-foreground">
                        {formatMoney(cat.amount, baseCurrency)} ({cat.sharePercent}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Budgets</CardTitle>
            <Link href="/budgets">
              <Button variant="ghost" size="sm" className="text-xs">
                Manage
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            {budgets.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No budgets configured yet.
              </p>
            ) : (
              budgets.slice(0, 4).map((b) => {
                const pct = b.percentUsed ?? 0;
                const over = pct >= 100;
                const warn = !over && pct >= b.alertThresholdPercent;
                return (
                  <div key={b.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{b.name}</span>
                      <span className="font-mono tabular-nums text-muted-foreground">
                        {formatMoney(b.spent ?? 0, b.currency)} /{" "}
                        {formatMoney(b.amount, b.currency)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-sm bg-muted">
                      <div
                        className={cn(
                          "h-full rounded-sm transition-all",
                          over
                            ? "bg-rose-500"
                            : warn
                              ? "bg-amber-500"
                              : "bg-emerald-500"
                        )}
                        style={{ width: `${Math.min(pct, 100)}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Recent Activity</CardTitle>
            <Link href="/transactions">
              <Button variant="ghost" size="sm" className="text-xs">
                See all
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="divide-y divide-border p-0 px-5 pb-4">
            {(txData?.transactions ?? []).slice(0, 5).map((tx) => {
              const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : null;
              const wal = walletMap.get(tx.walletId);
              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
                        tx.type === "income"
                          ? "bg-emerald-500/10 text-emerald-500"
                          : tx.type === "transfer"
                            ? "bg-muted text-muted-foreground"
                            : "bg-rose-500/10 text-rose-500"
                      )}
                    >
                      {tx.type === "income" ? (
                        <ArrowDownLeft className="h-3.5 w-3.5" />
                      ) : tx.type === "transfer" ? (
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">
                        {tx.merchant || cat?.name || tx.type}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {wal?.name ?? "Wallet"} ·{" "}
                        {new Date(tx.occurredAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <span
                    className={cn(
                      "font-mono text-xs font-semibold tabular-nums",
                      tx.type === "income"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-foreground"
                    )}
                  >
                    {tx.type === "income" ? "+" : tx.type === "expense" ? "-" : ""}
                    {formatMoney(tx.amount, tx.currency)}
                  </span>
                </div>
              );
            })}
            {(txData?.transactions ?? []).length === 0 && (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No transactions recorded. Use Add Transaction to create an entry.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
