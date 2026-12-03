"use client";

import type { TransactionType } from "@spendwise/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createTransactionLocal,
  getAnalyticsLocal,
  getCurrentUserLocal,
  getSubscriptionLocal,
  listBudgetsLocal,
  listCategoriesLocal,
  listGoalsLocal,
  listNotificationsLocal,
  listRecurringLocal,
  listTransactionsLocal,
  listWalletsLocal,
  listWorkspacesLocal,
} from "@/lib/local-service";
import { useAppStore } from "@/stores/app-store";

export function useCurrentUser() {
  return useQuery({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      const user = await getCurrentUserLocal();
      if (!user) throw new Error("Not authenticated");
      return user;
    },
    retry: false,
  });
}

export function useWorkspaces(enabled = true) {
  return useQuery({
    queryKey: ["workspaces"],
    enabled,
    queryFn: () => listWorkspacesLocal(),
  });
}

export function useWallets(workspaceId: string | null) {
  return useQuery({
    queryKey: ["wallets", workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: () => (workspaceId ? listWalletsLocal(workspaceId) : []),
  });
}

export function useCategories(workspaceId: string | null) {
  return useQuery({
    queryKey: ["categories", workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: () => (workspaceId ? listCategoriesLocal(workspaceId) : []),
  });
}

export function useTransactions(
  workspaceId: string | null,
  filters: {
    walletId?: string;
    categoryId?: string;
    type?: string;
    search?: string;
  } = {}
) {
  return useQuery({
    queryKey: ["transactions", workspaceId, filters],
    enabled: Boolean(workspaceId),
    queryFn: () =>
      workspaceId
        ? listTransactionsLocal(workspaceId, filters)
        : { total: 0, transactions: [] },
  });
}

export function useCreateTransaction(workspaceId: string | null) {
  const qc = useQueryClient();
  const pushToast = useAppStore((s) => s.pushToast);

  return useMutation({
    mutationFn: async (input: {
      walletId: string;
      toWalletId?: string | null;
      categoryId?: string | null;
      type: TransactionType;
      amount: string;
      currency?: string;
      merchant?: string | null;
      notes?: string | null;
      occurredAt?: string;
    }) => {
      if (!workspaceId) throw new Error("No active workspace");
      return createTransactionLocal(workspaceId, input);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["transactions", workspaceId] });
      qc.invalidateQueries({ queryKey: ["wallets", workspaceId] });
      qc.invalidateQueries({ queryKey: ["budgets", workspaceId] });
      qc.invalidateQueries({ queryKey: ["analytics", workspaceId] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
      pushToast({ title: "Saved to offline vault", variant: "success" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not save transaction",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "error",
      });
    },
  });
}

export function useBudgets(workspaceId: string | null) {
  return useQuery({
    queryKey: ["budgets", workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: () => (workspaceId ? listBudgetsLocal(workspaceId) : []),
  });
}

export function useGoals(workspaceId: string | null) {
  return useQuery({
    queryKey: ["goals", workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: () => (workspaceId ? listGoalsLocal(workspaceId) : []),
  });
}

export function useRecurringRules(workspaceId: string | null) {
  return useQuery({
    queryKey: ["recurring", workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: () => (workspaceId ? listRecurringLocal(workspaceId) : []),
  });
}

export type AnalyticsOverview = Awaited<ReturnType<typeof getAnalyticsLocal>>;

export function useAnalytics(workspaceId: string | null, months = 6) {
  return useQuery({
    queryKey: ["analytics", workspaceId, months],
    enabled: Boolean(workspaceId),
    queryFn: () => getAnalyticsLocal(workspaceId!, months),
  });
}

export function useNotifications(enabled = true) {
  return useQuery({
    queryKey: ["notifications"],
    enabled,
    queryFn: () => listNotificationsLocal(),
  });
}

export function useSubscription(enabled = true) {
  return useQuery({
    queryKey: ["subscription"],
    enabled,
    queryFn: () => getSubscriptionLocal(),
  });
}
