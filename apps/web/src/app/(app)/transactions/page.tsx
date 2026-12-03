"use client";

import { formatMoney } from "@spendwise/shared";
import { useQueryClient } from "@tanstack/react-query";
import {
  Download,
  Paperclip,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import * as React from "react";
import { QuickTransactionDialog } from "@/components/quick-transaction-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  useCategories,
  useTransactions,
  useWallets,
} from "@/hooks/use-spendwise";
import type { LocalAttachmentRecord } from "@/lib/local-db";
import {
  deleteAttachmentLocal,
  deleteTransactionLocal,
  exportTransactionsCsvLocal,
  listAttachmentsLocal,
  uploadAttachmentLocal,
} from "@/lib/local-service";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";

export default function TransactionsPage() {
  const qc = useQueryClient();
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const pushToast = useAppStore((s) => s.pushToast);

  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState("");
  const [walletFilter, setWalletFilter] = React.useState("");
  const [createOpen, setCreateOpen] = React.useState(false);

  const [attachTxId, setAttachTxId] = React.useState<string | null>(null);
  const [attachments, setAttachments] = React.useState<LocalAttachmentRecord[]>([]);

  const { data: wallets = [] } = useWallets(activeWorkspaceId);
  const { data: categories = [] } = useCategories(activeWorkspaceId);
  const { data: txData, isLoading } = useTransactions(activeWorkspaceId, {
    search: search || undefined,
    type: typeFilter || undefined,
    walletId: walletFilter || undefined,
  });

  const walletMap = new Map(wallets.map((w) => [w.id, w]));
  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  const handleDelete = async (txId: string) => {
    if (!activeWorkspaceId) return;
    await deleteTransactionLocal(activeWorkspaceId, txId);
    qc.invalidateQueries({ queryKey: ["transactions", activeWorkspaceId] });
    qc.invalidateQueries({ queryKey: ["wallets", activeWorkspaceId] });
    qc.invalidateQueries({ queryKey: ["budgets", activeWorkspaceId] });
    qc.invalidateQueries({ queryKey: ["analytics", activeWorkspaceId] });
    pushToast({ title: "Transaction deleted", variant: "success" });
  };

  const handleExportCsv = async () => {
    if (!activeWorkspaceId) return;
    try {
      const csv = await exportTransactionsCsvLocal(activeWorkspaceId);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "spendwise-transactions.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      pushToast({
        title: "Export blocked",
        description: err instanceof Error ? err.message : "Upgrade required",
        variant: "error",
      });
    }
  };

  const openAttachments = async (txId: string) => {
    if (!activeWorkspaceId) return;
    setAttachTxId(txId);
    const list = await listAttachmentsLocal(activeWorkspaceId, txId);
    setAttachments(list);
  };

  const handleUploadReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeWorkspaceId || !attachTxId) return;
    try {
      const attachment = await uploadAttachmentLocal(
        activeWorkspaceId,
        attachTxId,
        file
      );
      setAttachments((prev) => [...prev, attachment]);
      pushToast({ title: "Receipt stored locally in IndexedDB", variant: "success" });
    } catch (err) {
      pushToast({
        title: "Upload failed",
        description: err instanceof Error ? err.message : "Error saving file",
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Transactions</h1>
          <p className="text-xs text-muted-foreground">
            Filter, attach local receipts, export CSV, or record entries 100% offline.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> New Transaction
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search merchant or notes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="">All types</option>
            <option value="expense">Expenses</option>
            <option value="income">Income</option>
            <option value="transfer">Transfers</option>
          </Select>
          <Select
            value={walletFilter}
            onChange={(e) => setWalletFilter(e.target.value)}
          >
            <option value="">All wallets</option>
            {wallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.currency})
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Ledger ({txData?.total ?? 0} total)</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              Loading transactions...
            </p>
          ) : (txData?.transactions ?? []).length === 0 ? (
            <p className="py-10 text-center text-xs text-muted-foreground">
              No transactions match your current filters.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {txData!.transactions.map((tx) => {
                const wallet = walletMap.get(tx.walletId);
                const toWallet = tx.toWalletId
                  ? walletMap.get(tx.toWalletId)
                  : null;
                const cat = tx.categoryId
                  ? categoryMap.get(tx.categoryId)
                  : null;

                return (
                  <div
                    key={tx.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-medium">
                          {tx.merchant || cat?.name || tx.type}
                        </p>
                        <Badge variant="outline" className="text-[10px]">
                          {tx.type}
                        </Badge>
                        {cat && (
                          <Badge variant="secondary" className="text-[10px]">
                            {cat.name}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {wallet?.name ?? "Wallet"}
                        {toWallet ? ` → ${toWallet.name}` : ""} ·{" "}
                        {new Date(tx.occurredAt).toLocaleString()}
                        {tx.notes ? ` · ${tx.notes}` : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          "font-mono text-sm font-semibold tabular-nums",
                          tx.type === "income"
                            ? "text-emerald-500"
                            : tx.type === "transfer"
                              ? "text-blue-500"
                              : "text-foreground"
                        )}
                      >
                        {tx.type === "income"
                          ? "+"
                          : tx.type === "expense"
                            ? "-"
                            : ""}
                        {formatMoney(tx.amount, tx.currency)}
                      </span>

                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => openAttachments(tx.id)}
                        title="Receipts"
                      >
                        <Paperclip className="h-3.5 w-3.5" />
                      </Button>

                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-rose-500 hover:text-rose-600"
                        onClick={() => handleDelete(tx.id)}
                        title="Delete transaction"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <QuickTransactionDialog
        workspaceId={activeWorkspaceId}
        open={createOpen}
        onOpenChange={setCreateOpen}
      />

      <Dialog
        open={Boolean(attachTxId)}
        onOpenChange={(o) => !o && setAttachTxId(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Local Receipt Vault</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground hover:bg-accent/50">
              <Upload className="h-4 w-4" />
              <span>Attach receipt locally (JPG, PNG, WebP, or PDF)</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="hidden"
                onChange={handleUploadReceipt}
              />
            </label>

            <div className="space-y-2">
              {attachments.length === 0 ? (
                <p className="text-center text-xs text-muted-foreground">
                  No receipts saved locally yet.
                </p>
              ) : (
                attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between rounded-lg border p-2.5 text-xs"
                  >
                    <a
                      href={att.dataUrl}
                      download={att.fileName}
                      className="truncate font-medium text-primary hover:underline"
                    >
                      {att.fileName} ({Math.round(att.sizeBytes / 1024)} KB)
                    </a>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-rose-500"
                      onClick={async () => {
                        if (!activeWorkspaceId) return;
                        await deleteAttachmentLocal(activeWorkspaceId, att.id);
                        setAttachments((prev) =>
                          prev.filter((a) => a.id !== att.id)
                        );
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
