"use client";

import { formatMoney, SUPPORTED_CURRENCIES } from "@spendwise/shared";
import { useQueryClient } from "@tanstack/react-query";
import { PiggyBank, Plus, Trash2 } from "lucide-react";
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
import { useGoals, useWallets } from "@/hooks/use-spendwise";
import {
  contributeGoalLocal,
  createGoalLocal,
  deleteGoalLocal,
} from "@/lib/local-service";
import { useAppStore } from "@/stores/app-store";

export default function GoalsPage() {
  const qc = useQueryClient();
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const pushToast = useAppStore((s) => s.pushToast);

  const { data: goals = [] } = useGoals(activeWorkspaceId);
  const { data: wallets = [] } = useWallets(activeWorkspaceId);

  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [targetAmount, setTargetAmount] = React.useState("");
  const [currentAmount, setCurrentAmount] = React.useState("0");
  const [currency, setCurrency] = React.useState("USD");
  const [linkedWalletId, setLinkedWalletId] = React.useState("");

  const [contributeGoalId, setContributeGoalId] = React.useState<string | null>(
    null
  );
  const [contribAmount, setContribAmount] = React.useState("");
  const [sourceWalletId, setSourceWalletId] = React.useState("");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId) return;
    try {
      await createGoalLocal(activeWorkspaceId, {
        name,
        targetAmount,
        currentAmount,
        currency,
        linkedWalletId: linkedWalletId || null,
      });
      qc.invalidateQueries({ queryKey: ["goals", activeWorkspaceId] });
      setOpen(false);
      setName("");
      setTargetAmount("");
      pushToast({ title: "Savings goal saved locally", variant: "success" });
    } catch (err) {
      pushToast({
        title: "Cannot create goal",
        description: err instanceof Error ? err.message : "Error",
        variant: "error",
      });
    }
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !contributeGoalId) return;
    try {
      await contributeGoalLocal(activeWorkspaceId, contributeGoalId, {
        amount: contribAmount,
        sourceWalletId: sourceWalletId || undefined,
      });
      qc.invalidateQueries({ queryKey: ["goals", activeWorkspaceId] });
      qc.invalidateQueries({ queryKey: ["wallets", activeWorkspaceId] });
      qc.invalidateQueries({ queryKey: ["transactions", activeWorkspaceId] });
      setContributeGoalId(null);
      setContribAmount("");
      pushToast({ title: "Contribution added!", variant: "success" });
    } catch (err) {
      pushToast({
        title: "Contribution failed",
        description: err instanceof Error ? err.message : "Error",
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Savings Goals</h1>
          <p className="text-xs text-muted-foreground">
            Personal and family milestones with direct local wallet contributions.
          </p>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}>
          <Plus className="h-3.5 w-3.5" /> New Goal
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {goals.map((g) => {
          const current = Number(g.currentAmount);
          const target = Number(g.targetAmount);
          const pct = target > 0 ? Math.min(Math.round((current / target) * 100), 100) : 0;
          return (
            <Card key={g.id}>
              <CardHeader className="flex-row items-start justify-between space-y-0">
                <div>
                  <CardTitle>{g.name}</CardTitle>
                  <CardDescription>
                    {g.deadline
                      ? `Target date: ${new Date(g.deadline).toLocaleDateString()}`
                      : "Open-ended milestone"}
                  </CardDescription>
                </div>
                <Badge variant={g.isCompleted ? "success" : "default"}>
                  {pct}%
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-lg font-bold tabular-nums">
                    {formatMoney(g.currentAmount, g.currency)}
                  </span>
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    / {formatMoney(g.targetAmount, g.currency)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1.5 text-xs"
                    onClick={() => setContributeGoalId(g.id)}
                  >
                    <PiggyBank className="h-3.5 w-3.5" /> Contribute
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-rose-500"
                    onClick={async () => {
                      if (!activeWorkspaceId) return;
                      await deleteGoalLocal(activeWorkspaceId, g.id);
                      qc.invalidateQueries({ queryKey: ["goals", activeWorkspaceId] });
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Savings Goal</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Goal Name</Label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Home Downpayment"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Target</Label>
                <Input
                  type="number"
                  step="0.01"
                  required
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Starting</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={currentAmount}
                  onChange={(e) => setCurrentAmount(e.target.value)}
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
            <div className="space-y-1.5">
              <Label>Linked Savings Wallet (optional)</Label>
              <Select
                value={linkedWalletId}
                onChange={(e) => setLinkedWalletId(e.target.value)}
              >
                <option value="">None</option>
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.currency})
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Create Goal</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(contributeGoalId)}
        onOpenChange={(o) => !o && setContributeGoalId(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Contribute to Goal</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleContribute} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Contribution Amount</Label>
              <Input
                type="number"
                step="0.01"
                required
                value={contribAmount}
                onChange={(e) => setContribAmount(e.target.value)}
                placeholder="250.00"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Deduct from Wallet (optional)</Label>
              <Select
                value={sourceWalletId}
                onChange={(e) => setSourceWalletId(e.target.value)}
              >
                <option value="">Manual progress only (no wallet debit)</option>
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({formatMoney(w.balance, w.currency)})
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setContributeGoalId(null)}
              >
                Cancel
              </Button>
              <Button type="submit">Add Contribution</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
