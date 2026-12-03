"use client";

import { formatMoney } from "@spendwise/shared";
import type { RecurringFrequency, TransactionType } from "@spendwise/types";
import { useQueryClient } from "@tanstack/react-query";
import { Play, Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  useCategories,
  useRecurringRules,
  useWallets,
} from "@/hooks/use-spendwise";
import {
  createRecurringLocal,
  deleteRecurringLocal,
  runDueRecurringLocal,
} from "@/lib/local-service";
import { useAppStore } from "@/stores/app-store";

export default function RecurringPage() {
  const qc = useQueryClient();
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const pushToast = useAppStore((s) => s.pushToast);

  const { data: rules = [] } = useRecurringRules(activeWorkspaceId);
  const { data: wallets = [] } = useWallets(activeWorkspaceId);
  const { data: categories = [] } = useCategories(activeWorkspaceId);

  const [open, setOpen] = React.useState(false);
  const [merchant, setMerchant] = React.useState("");
  const [type, setType] = React.useState<TransactionType>("expense");
  const [amount, setAmount] = React.useState("");
  const [walletId, setWalletId] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [frequency, setFrequency] = React.useState<RecurringFrequency>("monthly");
  const [nextRunDate, setNextRunDate] = React.useState(
    new Date().toISOString().slice(0, 10)
  );

  React.useEffect(() => {
    if (wallets.length > 0 && !walletId) {
      setWalletId(wallets[0]!.id);
    }
  }, [wallets, walletId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId) return;
    const selectedWallet = wallets.find((w) => w.id === walletId);
    await createRecurringLocal(activeWorkspaceId, {
      walletId,
      categoryId: categoryId || null,
      type,
      amount,
      currency: selectedWallet?.currency ?? "USD",
      merchant,
      frequency,
      nextRunAt: new Date(nextRunDate).toISOString(),
    });
    qc.invalidateQueries({ queryKey: ["recurring", activeWorkspaceId] });
    setOpen(false);
    setMerchant("");
    setAmount("");
    pushToast({ title: "Recurring rule scheduled", variant: "success" });
  };

  const handleRunDue = async () => {
    if (!activeWorkspaceId) return;
    const res = await runDueRecurringLocal(activeWorkspaceId);
    qc.invalidateQueries({ queryKey: ["recurring", activeWorkspaceId] });
    qc.invalidateQueries({ queryKey: ["transactions", activeWorkspaceId] });
    qc.invalidateQueries({ queryKey: ["wallets", activeWorkspaceId] });
    pushToast({
      title: `Processed ${res.processed} due rule(s)`,
      variant: "success",
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Recurring Payments & Subscriptions
          </h1>
          <p className="text-xs text-muted-foreground">
            Automate rent, salaries, and recurring bills locally.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleRunDue}>
            <Play className="h-3.5 w-3.5" /> Process Due Now
          </Button>
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Add Schedule
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Scheduled Rules ({rules.length})</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {rules.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              No recurring schedules configured yet.
            </p>
          ) : (
            rules.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium">
                      {r.merchant || r.type}
                    </p>
                    <Badge variant="outline" className="capitalize">
                      {r.frequency}
                    </Badge>
                    <Badge variant={r.isActive ? "success" : "secondary"}>
                      {r.isActive ? "Active" : "Paused"}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Next run: {new Date(r.nextRunAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-semibold tabular-nums">
                    {formatMoney(r.amount, r.currency)}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-rose-500"
                    onClick={async () => {
                      if (!activeWorkspaceId) return;
                      await deleteRecurringLocal(activeWorkspaceId, r.id);
                      qc.invalidateQueries({
                        queryKey: ["recurring", activeWorkspaceId],
                      });
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Recurring Payment</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Merchant / Description</Label>
              <Input
                required
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder="e.g., Apartment Rent or Spotify"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Type</Label>
                <Select
                  value={type}
                  onChange={(e) => setType(e.target.value as TransactionType)}
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Amount</Label>
                <Input
                  type="number"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Wallet</Label>
                <Select
                  value={walletId}
                  onChange={(e) => setWalletId(e.target.value)}
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.currency})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  <option value="">Uncategorized</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Frequency</Label>
                <Select
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Biweekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Next Run Date</Label>
                <Input
                  type="date"
                  value={nextRunDate}
                  onChange={(e) => setNextRunDate(e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Schedule</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
