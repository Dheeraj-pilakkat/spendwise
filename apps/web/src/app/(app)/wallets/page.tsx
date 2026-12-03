"use client";

import { formatMoney, SUPPORTED_CURRENCIES } from "@spendwise/shared";
import type { WalletType } from "@spendwise/types";
import { useQueryClient } from "@tanstack/react-query";
import { Landmark, Plus, Trash2 } from "lucide-react";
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
import { useWallets } from "@/hooks/use-spendwise";
import { createWalletLocal, deleteWalletLocal } from "@/lib/local-service";
import { useAppStore } from "@/stores/app-store";

export default function WalletsPage() {
  const qc = useQueryClient();
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const pushToast = useAppStore((s) => s.pushToast);
  const { data: wallets = [] } = useWallets(activeWorkspaceId);

  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [type, setType] = React.useState<WalletType>("checking");
  const [currency, setCurrency] = React.useState("USD");
  const [initialBalance, setInitialBalance] = React.useState("0");
  const [institution, setInstitution] = React.useState("");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId) return;
    try {
      await createWalletLocal(activeWorkspaceId, {
        name,
        type,
        currency,
        initialBalance,
        institution: institution || null,
      });
      qc.invalidateQueries({ queryKey: ["wallets", activeWorkspaceId] });
      qc.invalidateQueries({ queryKey: ["analytics", activeWorkspaceId] });
      setOpen(false);
      setName("");
      setInitialBalance("0");
      setInstitution("");
      pushToast({ title: "Wallet saved locally", variant: "success" });
    } catch (err) {
      pushToast({
        title: "Cannot create wallet",
        description: err instanceof Error ? err.message : "Error",
        variant: "error",
      });
    }
  };

  const handleDelete = async (walletId: string) => {
    if (!activeWorkspaceId) return;
    try {
      await deleteWalletLocal(activeWorkspaceId, walletId);
      qc.invalidateQueries({ queryKey: ["wallets", activeWorkspaceId] });
      pushToast({ title: "Wallet removed", variant: "success" });
    } catch (err) {
      pushToast({
        title: "Action failed",
        description: err instanceof Error ? err.message : "Permission denied",
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Wallets & Accounts
          </h1>
          <p className="text-xs text-muted-foreground">
            Multi-currency checking, savings, cash, credit, and family shared pools.
          </p>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}>
          <Plus className="h-3.5 w-3.5" /> Add Wallet
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {wallets.map((w) => (
          <Card key={w.id}>
            <CardHeader className="flex-row items-start justify-between space-y-0">
              <div className="flex items-center gap-2.5">
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-white"
                  style={{ backgroundColor: w.color }}
                >
                  <Landmark className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-sm">{w.name}</CardTitle>
                  <CardDescription>
                    {w.institution || w.type.replace("_", " ")}
                  </CardDescription>
                </div>
              </div>
              <Badge variant="outline">{w.currency}</Badge>
            </CardHeader>
            <CardContent className="flex items-end justify-between pt-3">
              <div>
                <p className="text-[11px] text-muted-foreground">Current Balance</p>
                <p className="font-mono text-xl font-bold tabular-nums">
                  {formatMoney(w.balance, w.currency)}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:text-rose-500"
                onClick={() => handleDelete(w.id)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Wallet</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Wallet Name</Label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Wise GBP Account"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Account Type</Label>
                <Select
                  value={type}
                  onChange={(e) => setType(e.target.value as WalletType)}
                >
                  <option value="checking">Checking</option>
                  <option value="savings">Savings</option>
                  <option value="cash">Cash</option>
                  <option value="credit_card">Credit Card</option>
                  <option value="investment">Investment</option>
                  <option value="family_shared">Family Shared</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Currency</Label>
                <Select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol})
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Opening Balance</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={initialBalance}
                  onChange={(e) => setInitialBalance(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Institution (optional)</Label>
                <Input
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  placeholder="Mercury, Chase, Revolut"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Create Wallet</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
