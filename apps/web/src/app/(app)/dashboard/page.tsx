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
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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

  const { data: analytics } = useAnalytics(activeWorkspaceId, 6);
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
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3.5"
        >
          <div className="flex items-center gap-3">
            <Users className="h-4 w-4 text-primary" />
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Net Worth
            </CardTitle>
            <Wallet className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-bold tabular-nums">
              {formatMoney(summary.netWorth, baseCurrency)}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Across {wallets.length} active wallet{wallets.length === 1 ? "" : "s"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Monthly Income
            </CardTitle>
            <ArrowDownLeft className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-bold tabular-nums text-emerald-500">
              {formatMoney(summary.monthlyIncome, baseCurrency)}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Current calendar month
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Monthly Expenses
            </CardTitle>
            <ArrowUpRight className="h-4 w-4 text-rose-500" />
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-bold tabular-nums text-rose-500">
              {formatMoney(summary.monthlyExpense, baseCurrency)}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Net cashflow: {formatMoney(summary.monthlyNet, baseCurrency)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Savings Rate
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-bold tabular-nums">
              {summary.savingsRate}%
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {goals.length} active savings goal{goals.length === 1 ? "" : "s"}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>6-Month Cashflow</CardTitle>
            <CardDescription>
              Income vs. Expenses in {baseCurrency}
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics?.cashflowSeries ?? []}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="month" fontSize={11} tickLine={false} />
                <YAxis fontSize={11} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="income"
                  name="Income"
                  stroke="#10B981"
                  fill="#10B981"
                  fillOpacity={0.2}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="expense"
                  name="Expense"
                  stroke="#F43F5E"
                  fill="#F43F5E"
                  fillOpacity={0.18}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Spending by Category</CardTitle>
            <CardDescription>This month&apos;s expense mix</CardDescription>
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
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Budgets</CardTitle>
              <CardDescription>Monthly spending guardrails</CardDescription>
            </div>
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
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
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
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Latest transactions in workspace</CardDescription>
            </div>
            <Link href="/transactions">
              <Button variant="ghost" size="sm" className="text-xs">
                See all
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(txData?.transactions ?? []).slice(0, 5).map((tx) => {
              const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : null;
              const wal = walletMap.get(tx.walletId);
              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                        tx.type === "income"
                          ? "bg-emerald-500/10 text-emerald-500"
                          : tx.type === "transfer"
                            ? "bg-blue-500/10 text-blue-500"
                            : "bg-rose-500/10 text-rose-500"
                      )}
                    >
                      {tx.type === "income" ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : tx.type === "transfer" ? (
                        <ArrowLeftRight className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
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
                        ? "text-emerald-500"
                        : tx.type === "expense"
                          ? "text-foreground"
                          : "text-blue-500"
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
                No transactions yet. Click &ldquo;Add Transaction&rdquo; to begin.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
