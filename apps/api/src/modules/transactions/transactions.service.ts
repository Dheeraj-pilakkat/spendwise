import {
  and,
  attachments,
  budgets,
  categories,
  db,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  notifications,
  or,
  sql,
  transactions,
  users,
  wallets,
  workspaceMembers,
  workspaces,
} from "@spendwise/database";
import {
  AppError,
  convertCurrency,
  generateId,
  PLAN_LIMITS,
} from "@spendwise/shared";
import type { SubscriptionTier, TransactionType } from "@spendwise/types";
import { getUsdRatesMap } from "../currency/currency.service.js";

function getPeriodStart(period: "weekly" | "monthly" | "yearly"): Date {
  const now = new Date();
  if (period === "weekly") {
    const day = now.getUTCDay();
    const diff = now.getUTCDate() - day + (day === 0 ? -6 : 1);
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), diff));
  }
  if (period === "yearly") {
    return new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  }
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

async function evaluateBudgetAlerts(
  workspaceId: string,
  categoryId: string | null | undefined,
  usdRates: Record<string, number>
) {
  const activeBudgets = await db
    .select()
    .from(budgets)
    .where(and(eq(budgets.workspaceId, workspaceId), isNull(budgets.deletedAt)));

  const relevant = activeBudgets.filter(
    (b) => b.categoryId === null || b.categoryId === categoryId
  );
  if (relevant.length === 0) return;

  const [ws] = await db
    .select({ baseCurrency: workspaces.baseCurrency })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  const wsBase = ws?.baseCurrency ?? "USD";

  const members = await db
    .select({ userId: workspaceMembers.userId })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.workspaceId, workspaceId));

  for (const budget of relevant) {
    const start = getPeriodStart(budget.period);
    const conditions = [
      eq(transactions.workspaceId, workspaceId),
      eq(transactions.type, "expense"),
      isNull(transactions.deletedAt),
      gte(transactions.occurredAt, start),
    ];
    if (budget.categoryId) {
      conditions.push(eq(transactions.categoryId, budget.categoryId));
    }

    const [sumRow] = await db
      .select({
        totalBase: sql<string>`coalesce(sum(${transactions.baseAmount}), 0)::text`,
      })
      .from(transactions)
      .where(and(...conditions));

    const spentInWsBase = Number(sumRow?.totalBase ?? 0);
    const spentInBudgetCurrency = Number(
      convertCurrency(spentInWsBase, wsBase, budget.currency, usdRates)
        .convertedAmount
    );
    const limit = Number(budget.amount);
    if (limit <= 0) continue;

    const pct = (spentInBudgetCurrency / limit) * 100;
    if (pct >= 100) {
      for (const m of members) {
        await db.insert(notifications).values({
          id: generateId(),
          userId: m.userId,
          workspaceId,
          type: "budget_exceeded",
          title: `Budget exceeded: ${budget.name}`,
          message: `Spending has reached ${pct.toFixed(0)}% of your ${budget.amount} ${budget.currency} budget.`,
          metadata: { budgetId: budget.id, percentUsed: Math.round(pct) },
        });
      }
    } else if (pct >= budget.alertThresholdPercent) {
      for (const m of members) {
        await db.insert(notifications).values({
          id: generateId(),
          userId: m.userId,
          workspaceId,
          type: "budget_threshold",
          title: `Budget alert: ${budget.name}`,
          message: `You've used ${pct.toFixed(0)}% of your ${budget.name} budget.`,
          metadata: { budgetId: budget.id, percentUsed: Math.round(pct) },
        });
      }
    }
  }
}

export async function listTransactions(
  workspaceId: string,
  filters: {
    walletId?: string;
    categoryId?: string;
    type?: TransactionType;
    search?: string;
    from?: string;
    to?: string;
    limit?: number;
    offset?: number;
  }
) {
  const conditions = [
    eq(transactions.workspaceId, workspaceId),
    isNull(transactions.deletedAt),
  ];

  if (filters.walletId) {
    conditions.push(
      or(
        eq(transactions.walletId, filters.walletId),
        eq(transactions.toWalletId, filters.walletId)
      )!
    );
  }
  if (filters.categoryId) {
    conditions.push(eq(transactions.categoryId, filters.categoryId));
  }
  if (filters.type) {
    conditions.push(eq(transactions.type, filters.type));
  }
  if (filters.search) {
    const q = `%${filters.search}%`;
    conditions.push(
      or(ilike(transactions.merchant, q), ilike(transactions.notes, q))!
    );
  }
  if (filters.from) {
    conditions.push(gte(transactions.occurredAt, new Date(filters.from)));
  }
  if (filters.to) {
    conditions.push(lte(transactions.occurredAt, new Date(filters.to)));
  }

  const limit = Math.min(filters.limit ?? 50, 200);
  const offset = Math.max(filters.offset ?? 0, 0);

  const rows = await db
    .select()
    .from(transactions)
    .where(and(...conditions))
    .orderBy(desc(transactions.occurredAt), desc(transactions.createdAt))
    .limit(limit)
    .offset(offset);

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(transactions)
    .where(and(...conditions));

  // Count attachments per transaction
  const txIds = rows.map((r) => r.id);
  const attachMap = new Map<string, number>();
  if (txIds.length > 0) {
    const attCounts = await db
      .select({
        transactionId: attachments.transactionId,
        count: sql<number>`count(*)::int`,
      })
      .from(attachments)
      .where(inArray(attachments.transactionId, txIds))
      .groupBy(attachments.transactionId);
    for (const ac of attCounts) {
      attachMap.set(ac.transactionId, ac.count);
    }
  }

  return {
    total: countRow?.count ?? 0,
    transactions: rows.map((t) => ({
      ...t,
      attachmentCount: attachMap.get(t.id) ?? 0,
      occurredAt: t.occurredAt.toISOString(),
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
      deletedAt: t.deletedAt?.toISOString() ?? null,
    })),
  };
}

function computeBalanceDeltas(
  type: TransactionType,
  amountNum: number,
  sourceCurrency: string,
  destCurrency: string | null,
  txCurrency: string,
  usdRates: Record<string, number>
): { sourceDelta: number; destDelta: number } {
  const amtInSource = Number(
    convertCurrency(amountNum, txCurrency, sourceCurrency, usdRates)
      .convertedAmount
  );

  if (type === "expense") {
    return { sourceDelta: -amtInSource, destDelta: 0 };
  }
  if (type === "income") {
    return { sourceDelta: amtInSource, destDelta: 0 };
  }
  // transfer
  const amtInDest = Number(
    convertCurrency(
      amountNum,
      txCurrency,
      destCurrency ?? sourceCurrency,
      usdRates
    ).convertedAmount
  );
  return { sourceDelta: -amtInSource, destDelta: amtInDest };
}

export async function createTransaction(
  workspaceId: string,
  userId: string,
  input: {
    id?: string;
    walletId: string;
    toWalletId?: string | null;
    categoryId?: string | null;
    type: TransactionType;
    amount: string;
    currency?: string;
    merchant?: string | null;
    notes?: string | null;
    tags?: string[];
    occurredAt?: string;
    recurringRuleId?: string | null;
  }
) {
  const usdRates = await getUsdRatesMap();

  const created = await db.transaction(async (tx) => {
    const [ws] = await tx
      .select({ baseCurrency: workspaces.baseCurrency })
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId))
      .limit(1);

    if (!ws) throw new AppError("Workspace not found", 404, "NOT_FOUND");

    // Lock wallets in deterministic ID order to prevent deadlocks
    const walletIds = [input.walletId];
    if (input.type === "transfer" && input.toWalletId) {
      walletIds.push(input.toWalletId);
    }
    const sortedWalletIds = [...new Set(walletIds)].sort();

    const lockedWallets = await tx
      .select()
      .from(wallets)
      .where(
        and(
          eq(wallets.workspaceId, workspaceId),
          inArray(wallets.id, sortedWalletIds),
          isNull(wallets.deletedAt)
        )
      )
      .orderBy(wallets.id)
      .for("update");

    const sourceWallet = lockedWallets.find((w) => w.id === input.walletId);
    if (!sourceWallet) {
      throw new AppError("Source wallet not found", 404, "WALLET_NOT_FOUND");
    }

    const destWallet =
      input.type === "transfer" && input.toWalletId
        ? lockedWallets.find((w) => w.id === input.toWalletId)
        : undefined;

    if (input.type === "transfer" && !destWallet) {
      throw new AppError(
        "Destination wallet not found",
        404,
        "DEST_WALLET_NOT_FOUND"
      );
    }

    const txCurrency = (input.currency ?? sourceWallet.currency).toUpperCase();
    const amountNum = Number(input.amount);
    const { convertedAmount: baseAmount, fxRate } = convertCurrency(
      amountNum,
      txCurrency,
      ws.baseCurrency,
      usdRates
    );

    const { sourceDelta, destDelta } = computeBalanceDeltas(
      input.type,
      amountNum,
      sourceWallet.currency,
      destWallet?.currency ?? null,
      txCurrency,
      usdRates
    );

    const nextSourceBal = (Number(sourceWallet.balance) + sourceDelta).toFixed(4);
    await tx
      .update(wallets)
      .set({
        balance: nextSourceBal,
        version: sourceWallet.version + 1,
        updatedAt: new Date(),
      })
      .where(eq(wallets.id, sourceWallet.id));

    if (destWallet && destDelta !== 0) {
      const nextDestBal = (Number(destWallet.balance) + destDelta).toFixed(4);
      await tx
        .update(wallets)
        .set({
          balance: nextDestBal,
          version: destWallet.version + 1,
          updatedAt: new Date(),
        })
        .where(eq(wallets.id, destWallet.id));
    }

    const txId = input.id ?? generateId();
    const [row] = await tx
      .insert(transactions)
      .values({
        id: txId,
        workspaceId,
        walletId: input.walletId,
        toWalletId: input.type === "transfer" ? input.toWalletId ?? null : null,
        categoryId: input.categoryId ?? null,
        createdById: userId,
        recurringRuleId: input.recurringRuleId ?? null,
        type: input.type,
        amount: amountNum.toFixed(4),
        currency: txCurrency,
        baseAmount,
        fxRate,
        merchant: input.merchant ?? null,
        notes: input.notes ?? null,
        tags: input.tags ?? [],
        occurredAt: input.occurredAt ? new Date(input.occurredAt) : new Date(),
      })
      .returning();

    return row!;
  });

  if (created.type === "expense") {
    evaluateBudgetAlerts(workspaceId, created.categoryId, usdRates).catch(
      () => undefined
    );
  }

  return {
    ...created,
    attachmentCount: 0,
    occurredAt: created.occurredAt.toISOString(),
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
    deletedAt: null,
  };
}

export async function updateTransaction(
  workspaceId: string,
  txId: string,
  input: Partial<{
    walletId: string;
    toWalletId: string | null;
    categoryId: string | null;
    type: TransactionType;
    amount: string;
    currency: string;
    merchant: string | null;
    notes: string | null;
    tags: string[];
    occurredAt: string;
  }>
) {
  const usdRates = await getUsdRatesMap();

  const updated = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.id, txId),
          eq(transactions.workspaceId, workspaceId),
          isNull(transactions.deletedAt)
        )
      )
      .limit(1);

    if (!existing) {
      throw new AppError("Transaction not found", 404, "TRANSACTION_NOT_FOUND");
    }

    const [ws] = await tx
      .select({ baseCurrency: workspaces.baseCurrency })
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId))
      .limit(1);

    const nextWalletId = input.walletId ?? existing.walletId;
    const nextType = input.type ?? existing.type;
    const nextToWalletId =
      nextType === "transfer"
        ? input.toWalletId !== undefined
          ? input.toWalletId
          : existing.toWalletId
        : null;

    if (nextType === "transfer" && (!nextToWalletId || nextToWalletId === nextWalletId)) {
      throw new AppError(
        "Transfer requires a distinct destination wallet",
        400,
        "INVALID_TRANSFER"
      );
    }

    const allWalletIds = [
      existing.walletId,
      existing.toWalletId,
      nextWalletId,
      nextToWalletId,
    ].filter((id): id is string => Boolean(id));

    const lockedWallets = await tx
      .select()
      .from(wallets)
      .where(
        and(
          eq(wallets.workspaceId, workspaceId),
          inArray(wallets.id, [...new Set(allWalletIds)].sort())
        )
      )
      .orderBy(wallets.id)
      .for("update");

    const walletMap = new Map(lockedWallets.map((w) => [w.id, { ...w }]));

    // Reverse old transaction effect
    const oldSrc = walletMap.get(existing.walletId);
    const oldDst = existing.toWalletId ? walletMap.get(existing.toWalletId) : undefined;
    if (oldSrc) {
      const oldDelta = computeBalanceDeltas(
        existing.type,
        Number(existing.amount),
        oldSrc.currency,
        oldDst?.currency ?? null,
        existing.currency,
        usdRates
      );
      oldSrc.balance = (Number(oldSrc.balance) - oldDelta.sourceDelta).toFixed(4);
      if (oldDst && oldDelta.destDelta !== 0) {
        oldDst.balance = (Number(oldDst.balance) - oldDelta.destDelta).toFixed(4);
      }
    }

    // Apply new transaction effect
    const newSrc = walletMap.get(nextWalletId);
    if (!newSrc) throw new AppError("Wallet not found", 404, "WALLET_NOT_FOUND");
    const newDst = nextToWalletId ? walletMap.get(nextToWalletId) : undefined;

    const nextAmountNum = Number(input.amount ?? existing.amount);
    const nextCurrency = (input.currency ?? existing.currency).toUpperCase();
    const { convertedAmount: baseAmount, fxRate } = convertCurrency(
      nextAmountNum,
      nextCurrency,
      ws?.baseCurrency ?? "USD",
      usdRates
    );

    const newDelta = computeBalanceDeltas(
      nextType,
      nextAmountNum,
      newSrc.currency,
      newDst?.currency ?? null,
      nextCurrency,
      usdRates
    );
    newSrc.balance = (Number(newSrc.balance) + newDelta.sourceDelta).toFixed(4);
    if (newDst && newDelta.destDelta !== 0) {
      newDst.balance = (Number(newDst.balance) + newDelta.destDelta).toFixed(4);
    }

    const now = new Date();
    for (const w of walletMap.values()) {
      await tx
        .update(wallets)
        .set({ balance: w.balance, version: w.version + 1, updatedAt: now })
        .where(eq(wallets.id, w.id));
    }

    const [row] = await tx
      .update(transactions)
      .set({
        walletId: nextWalletId,
        toWalletId: nextToWalletId,
        categoryId:
          input.categoryId !== undefined ? input.categoryId : existing.categoryId,
        type: nextType,
        amount: nextAmountNum.toFixed(4),
        currency: nextCurrency,
        baseAmount,
        fxRate,
        merchant: input.merchant !== undefined ? input.merchant : existing.merchant,
        notes: input.notes !== undefined ? input.notes : existing.notes,
        tags: input.tags !== undefined ? input.tags : existing.tags,
        occurredAt: input.occurredAt ? new Date(input.occurredAt) : existing.occurredAt,
        version: existing.version + 1,
        updatedAt: now,
      })
      .where(eq(transactions.id, txId))
      .returning();

    return row!;
  });

  return {
    ...updated,
    occurredAt: updated.occurredAt.toISOString(),
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
    deletedAt: null,
  };
}

export async function deleteTransaction(workspaceId: string, txId: string) {
  const usdRates = await getUsdRatesMap();

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.id, txId),
          eq(transactions.workspaceId, workspaceId),
          isNull(transactions.deletedAt)
        )
      )
      .limit(1);

    if (!existing) {
      throw new AppError("Transaction not found", 404, "TRANSACTION_NOT_FOUND");
    }

    const walletIds = [existing.walletId, existing.toWalletId]
      .filter((id): id is string => Boolean(id))
      .sort();

    const lockedWallets = await tx
      .select()
      .from(wallets)
      .where(inArray(wallets.id, walletIds))
      .orderBy(wallets.id)
      .for("update");

    const src = lockedWallets.find((w) => w.id === existing.walletId);
    const dst = existing.toWalletId
      ? lockedWallets.find((w) => w.id === existing.toWalletId)
      : undefined;

    const now = new Date();
    if (src) {
      const deltas = computeBalanceDeltas(
        existing.type,
        Number(existing.amount),
        src.currency,
        dst?.currency ?? null,
        existing.currency,
        usdRates
      );
      await tx
        .update(wallets)
        .set({
          balance: (Number(src.balance) - deltas.sourceDelta).toFixed(4),
          version: src.version + 1,
          updatedAt: now,
        })
        .where(eq(wallets.id, src.id));

      if (dst && deltas.destDelta !== 0) {
        await tx
          .update(wallets)
          .set({
            balance: (Number(dst.balance) - deltas.destDelta).toFixed(4),
            version: dst.version + 1,
            updatedAt: now,
          })
          .where(eq(wallets.id, dst.id));
      }
    }

    await tx
      .update(transactions)
      .set({
        deletedAt: now,
        updatedAt: now,
        version: existing.version + 1,
      })
      .where(eq(transactions.id, txId));
  });

  return { deleted: true, id: txId };
}

export async function exportTransactionsCsv(
  workspaceId: string,
  tier: SubscriptionTier
): Promise<string> {
  if (!PLAN_LIMITS[tier].csvExport) {
    throw new AppError(
      "CSV export requires a Pro or Family+ subscription",
      403,
      "PLAN_LIMIT_REACHED"
    );
  }

  const rows = await db
    .select({
      occurredAt: transactions.occurredAt,
      type: transactions.type,
      amount: transactions.amount,
      currency: transactions.currency,
      baseAmount: transactions.baseAmount,
      merchant: transactions.merchant,
      notes: transactions.notes,
      walletName: wallets.name,
      categoryName: categories.name,
      authorName: users.name,
    })
    .from(transactions)
    .leftJoin(wallets, eq(transactions.walletId, wallets.id))
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .leftJoin(users, eq(transactions.createdById, users.id))
    .where(
      and(
        eq(transactions.workspaceId, workspaceId),
        isNull(transactions.deletedAt)
      )
    )
    .orderBy(desc(transactions.occurredAt));

  const escapeCsv = (val: unknown) => {
    const s = String(val ?? "");
    return `"${s.replace(/"/g, '""')}"`;
  };

  const header = [
    "Date",
    "Type",
    "Wallet",
    "Category",
    "Merchant",
    "Amount",
    "Currency",
    "BaseAmount",
    "Author",
    "Notes",
  ].join(",");

  const lines = rows.map((r) =>
    [
      escapeCsv(r.occurredAt.toISOString()),
      escapeCsv(r.type),
      escapeCsv(r.walletName),
      escapeCsv(r.categoryName ?? "Uncategorized"),
      escapeCsv(r.merchant ?? ""),
      escapeCsv(r.amount),
      escapeCsv(r.currency),
      escapeCsv(r.baseAmount),
      escapeCsv(r.authorName ?? ""),
      escapeCsv(r.notes ?? ""),
    ].join(",")
  );

  return [header, ...lines].join("\n");
}
