import {
  and,
  budgets,
  db,
  eq,
  gte,
  isNull,
  sql,
  transactions,
  workspaces,
} from "@spendwise/database";
import {
  AppError,
  convertCurrency,
  generateId,
  PLAN_LIMITS,
} from "@spendwise/shared";
import type { BudgetPeriod, SubscriptionTier } from "@spendwise/types";
import { getUsdRatesMap } from "../currency/currency.service.js";

function getPeriodStart(period: BudgetPeriod): Date {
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

export async function listBudgets(workspaceId: string) {
  const [ws] = await db
    .select({ baseCurrency: workspaces.baseCurrency })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  const wsBase = ws?.baseCurrency ?? "USD";
  const usdRates = await getUsdRatesMap();

  const rows = await db
    .select()
    .from(budgets)
    .where(and(eq(budgets.workspaceId, workspaceId), isNull(budgets.deletedAt)));

  const enriched = await Promise.all(
    rows.map(async (b) => {
      const start = getPeriodStart(b.period);
      const conditions = [
        eq(transactions.workspaceId, workspaceId),
        eq(transactions.type, "expense"),
        isNull(transactions.deletedAt),
        gte(transactions.occurredAt, start),
      ];
      if (b.categoryId) {
        conditions.push(eq(transactions.categoryId, b.categoryId));
      }

      const [sumRow] = await db
        .select({
          totalBase: sql<string>`coalesce(sum(${transactions.baseAmount}), 0)::text`,
        })
        .from(transactions)
        .where(and(...conditions));

      const spentInWsBase = Number(sumRow?.totalBase ?? 0);
      const spent = convertCurrency(
        spentInWsBase,
        wsBase,
        b.currency,
        usdRates
      ).convertedAmount;
      const limit = Number(b.amount);
      const percentUsed = limit > 0 ? Math.round((Number(spent) / limit) * 100) : 0;

      return {
        ...b,
        spent: Number(spent).toFixed(2),
        percentUsed,
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString(),
        deletedAt: null,
      };
    })
  );

  return enriched;
}

export async function createBudget(
  workspaceId: string,
  tier: SubscriptionTier,
  input: {
    id?: string;
    categoryId?: string | null;
    name: string;
    amount: string;
    currency: string;
    period: BudgetPeriod;
    alertThresholdPercent: number;
    rollover: boolean;
  }
) {
  const countRows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(budgets)
    .where(and(eq(budgets.workspaceId, workspaceId), isNull(budgets.deletedAt)));

  const maxBudgets = PLAN_LIMITS[tier].maxBudgets;
  if ((countRows[0]?.count ?? 0) >= maxBudgets) {
    throw new AppError(
      `Your ${tier} plan supports up to ${maxBudgets} budgets per workspace. Upgrade to add more.`,
      403,
      "PLAN_LIMIT_REACHED"
    );
  }

  const [created] = await db
    .insert(budgets)
    .values({
      id: input.id ?? generateId(),
      workspaceId,
      categoryId: input.categoryId ?? null,
      name: input.name,
      amount: Number(input.amount).toFixed(4),
      currency: input.currency,
      period: input.period,
      alertThresholdPercent: input.alertThresholdPercent,
      rollover: input.rollover,
    })
    .returning();

  return {
    ...created!,
    spent: "0.00",
    percentUsed: 0,
    createdAt: created!.createdAt.toISOString(),
    updatedAt: created!.updatedAt.toISOString(),
    deletedAt: null,
  };
}

export async function updateBudget(
  workspaceId: string,
  budgetId: string,
  input: Partial<{
    categoryId: string | null;
    name: string;
    amount: string;
    currency: string;
    period: BudgetPeriod;
    alertThresholdPercent: number;
    rollover: boolean;
  }>
) {
  const [existing] = await db
    .select()
    .from(budgets)
    .where(
      and(
        eq(budgets.id, budgetId),
        eq(budgets.workspaceId, workspaceId),
        isNull(budgets.deletedAt)
      )
    )
    .limit(1);

  if (!existing) throw new AppError("Budget not found", 404, "NOT_FOUND");

  const [updated] = await db
    .update(budgets)
    .set({
      ...input,
      amount: input.amount ? Number(input.amount).toFixed(4) : existing.amount,
      version: existing.version + 1,
      updatedAt: new Date(),
    })
    .where(eq(budgets.id, budgetId))
    .returning();

  return {
    ...updated!,
    createdAt: updated!.createdAt.toISOString(),
    updatedAt: updated!.updatedAt.toISOString(),
    deletedAt: null,
  };
}

export async function deleteBudget(workspaceId: string, budgetId: string) {
  const now = new Date();
  const [updated] = await db
    .update(budgets)
    .set({
      deletedAt: now,
      updatedAt: now,
      version: sql`${budgets.version} + 1`,
    })
    .where(
      and(
        eq(budgets.id, budgetId),
        eq(budgets.workspaceId, workspaceId),
        isNull(budgets.deletedAt)
      )
    )
    .returning();

  if (!updated) throw new AppError("Budget not found", 404, "NOT_FOUND");
  return { deleted: true, id: budgetId };
}
