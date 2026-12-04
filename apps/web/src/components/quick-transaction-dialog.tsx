"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { SUPPORTED_CURRENCIES } from "@spendwise/shared";
import { createTransactionSchema } from "@spendwise/validation";
import { ArrowLeftRight, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import * as React from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  useCategories,
  useCreateTransaction,
  useWallets,
} from "@/hooks/use-spendwise";
import { cn } from "@/lib/utils";

type FormValues = z.infer<typeof createTransactionSchema>;

export function QuickTransactionDialog({
  workspaceId,
  open,
  onOpenChange,
}: {
  workspaceId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: wallets = [] } = useWallets(workspaceId);
  const { data: categories = [] } = useCategories(workspaceId);
  const createTx = useCreateTransaction(workspaceId);

  const form = useForm<FormValues>({
    resolver: zodResolver(createTransactionSchema),
    defaultValues: {
      type: "expense",
      walletId: "",
      toWalletId: null,
      categoryId: null,
      amount: "",
      currency: "USD",
      merchant: "",
      notes: "",
      tags: [],
    },
  });

  const txType = form.watch("type");
  const selectedWalletId = form.watch("walletId") || wallets[0]?.id || "";

  React.useEffect(() => {
    if (open && wallets.length > 0 && !form.getValues("walletId")) {
      const first = wallets[0]!;
      form.setValue("walletId", first.id, { shouldValidate: true, shouldDirty: true });
      form.setValue("currency", first.currency);
    }
  }, [open, wallets, form]);

  React.useEffect(() => {
    const w = wallets.find((item) => item.id === selectedWalletId);
    if (w) {
      form.setValue("currency", w.currency);
    }
  }, [selectedWalletId, wallets, form]);

  const filteredCategories = categories.filter((c) =>
    txType === "income" ? c.type === "income" : c.type === "expense"
  );

  const onSubmit = async (values: FormValues) => {
    await createTx.mutateAsync({
      walletId: values.walletId,
      toWalletId: values.type === "transfer" ? values.toWalletId : null,
      categoryId: values.type === "transfer" ? null : values.categoryId || null,
      type: values.type,
      amount: String(values.amount),
      currency: values.currency,
      merchant: values.merchant || null,
      notes: values.notes || null,
    });
    form.reset({
      type: "expense",
      walletId: wallets[0]?.id ?? "",
      toWalletId: null,
      categoryId: null,
      amount: "",
      currency: wallets[0]?.currency ?? "USD",
      merchant: "",
      notes: "",
      tags: [],
    });
    onOpenChange(false);
  };

  const errorEntries = Object.entries(form.formState.errors);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record Transaction</DialogTitle>
          <DialogDescription>
            Log an expense, income, or cross-currency wallet transfer. Works offline.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {errorEntries.length > 0 && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-500"
            >
              {errorEntries.map(([field, err]) => (
                <div key={field}>
                  {field}: {String((err as { message?: string })?.message ?? "Invalid")}
                </div>
              ))}
            </div>
          )}
          {/* Type segmented control */}
          <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-muted p-1">
            {(
              [
                { value: "expense", label: "Expense", icon: ArrowUpRight },
                { value: "income", label: "Income", icon: ArrowDownLeft },
                { value: "transfer", label: "Transfer", icon: ArrowLeftRight },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = txType === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => form.setValue("type", opt.value)}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-all",
                    active
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="tx-amount">Amount</Label>
              <Input
                id="tx-amount"
                type="number"
                step="0.01"
                placeholder="0.00"
                className="font-mono tabular-nums"
                {...form.register("amount")}
              />
              {form.formState.errors.amount && (
                <p className="text-xs text-rose-500">
                  {form.formState.errors.amount.message}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tx-currency">Currency</Label>
              <Select
                id="tx-currency"
                value={form.watch("currency") ?? "USD"}
                onChange={(e) => form.setValue("currency", e.target.value)}
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tx-wallet">
                {txType === "transfer" ? "From Wallet" : "Wallet"}
              </Label>
              <Select
                id="tx-wallet"
                value={selectedWalletId}
                onChange={(e) =>
                  form.setValue("walletId", e.target.value, {
                    shouldValidate: true,
                  })
                }
              >
                <option value="">Select wallet</option>
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.currency})
                  </option>
                ))}
              </Select>
              {form.formState.errors.walletId && (
                <p className="text-xs text-rose-500">Select a wallet</p>
              )}
            </div>

            {txType === "transfer" ? (
              <div className="space-y-1.5">
                <Label htmlFor="tx-to-wallet">Destination Wallet</Label>
                <Select
                  id="tx-to-wallet"
                  {...form.register("toWalletId")}
                >
                  <option value="">Select destination</option>
                  {wallets
                    .filter((w) => w.id !== selectedWalletId)
                    .map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.currency})
                      </option>
                    ))}
                </Select>
                {form.formState.errors.toWalletId && (
                  <p className="text-xs text-rose-500">
                    {form.formState.errors.toWalletId.message}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="tx-category">Category</Label>
                <Select
                  id="tx-category"
                  {...form.register("categoryId", {
                    setValueAs: (v) => (v === "" ? null : v),
                  })}
                >
                  <option value="">Uncategorized</option>
                  {filteredCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tx-merchant">Merchant / Title</Label>
            <Input
              id="tx-merchant"
              placeholder={
                txType === "income"
                  ? "e.g., Northstar Studio Payroll"
                  : txType === "transfer"
                    ? "e.g., Monthly Savings Transfer"
                    : "e.g., Whole Foods Market"
              }
              {...form.register("merchant")}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tx-notes">Notes (optional)</Label>
            <Input
              id="tx-notes"
              placeholder="Add context or split details"
              {...form.register("notes")}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={createTx.isPending}>
              {createTx.isPending ? "Saving..." : "Save Transaction"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
