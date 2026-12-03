"use client";

import { formatMoney, SUPPORTED_CURRENCIES } from "@spendwise/shared";
import type { BudgetPeriod } from "@spendwise/types";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import * as React from "react";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useBudgets, useCategories } from "@/hooks/use-spendwise";
import { createBudgetLocal, deleteBudgetLocal } from "@/lib/local-service";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";

export default function BudgetsPage() {
  const qc = useQueryClient();
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const pushToast = useAppStore((s) => s.pushToast);

  const { data: budgets = [] } = useBudgets(activeWorkspaceId);
  const { data: categories = [] } = useCategories(activeWorkspaceId);

  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [currency, setCurrency] = React.useState("USD");
  const [categoryId, setCategoryId] = React.useState("");
  const [period, setPeriod] = React.useState<BudgetPeriod>("monthly");
  const [threshold, setThreshold] = React.useState("80");

  const expenseCategories = categories.filter((c) => c.type === "expense");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId) return;
    try {
      await createBudgetLocal(activeWorkspaceId, {
        name,
        amount,
        currency,
        categoryId: categoryId || null,
        period,
        alertThresholdPercent: Number(threshold),
      });
      qc.invalidateQueries({ queryKey: ["budgets", activeWorkspaceId] });
      setOpen(false);
      setName("");
      setAmount("");
      pushToast({ title: "Budget saved locally", variant: "success" });
    } catch (err) {
      pushToast({
        title: "Cannot create budget",
        description: err instanceof Error ? err.message : "Error",
        variant: "error",
      });
    }
  };

  const handleDelete = async (budgetId: string) => {
    if (!activeWorkspaceId) return;
    await deleteBudgetLocal(activeWorkspaceId, budgetId);
    qc.invalidateQueries({ queryKey: ["budgets", activeWorkspaceId] });
    pushToast({ title: "Budget deleted", variant: "success" });
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Budgets</h1>
          <p className="text-xs text-muted-foreground">
            Track category limits with automatic local threshold notifications.
          </p>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}>
          <Plus className="h-3.5 w-3.5" /> New Budget
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {budgets.map((b) => {
          const pct = b.percentUsed ?? 0;
          const over = pct >= 100;
          const warn = !over && pct >= b.alertThresholdPercent;
          return (
            <Card key={b.id}>
              <CardHeader className="flex-row items-start justify-between space-y-0">
                <div>
                  <CardTitle>{b.name}</CardTitle>
                  <CardDescription className="capitalize">
                    {b.period} · Alert at {b.alertThresholdPercent}%
                  </CardDescription>
                </div>
                <div className="flex items-center gap-1">
                  <Badge variant={over ? "destructive" : warn ? "warning" : "success"}>
                    {pct}%
                  </Badge>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-rose-500"
                    onClick={() => handleDelete(b.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5">
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-lg font-bold tabular-nums">
                    {formatMoney(b.spent ?? 0, b.currency)}
                  </span>
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    of {formatMoney(b.amount, b.currency)}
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
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Budget</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Budget Name</Label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Monthly Dining Out"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Limit Amount</Label>
                <Input
                  type="number"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Currency</Label>
                <Select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  <option value="">All Expenses</option>
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Period</Label>
                <Select
                  value={period}
                  onChange={(e) => setPeriod(e.target.value as BudgetPeriod)}
                >
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Alert Threshold (%)</Label>
              <Input
                type="number"
                min={10}
                max={100}
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Create Budget</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
