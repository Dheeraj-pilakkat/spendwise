import {
  and,
  categories,
  db,
  eq,
  gte,
  isNull,
  sql,
  transactions,
  users,
  wallets,
  workspaces,
} from "@spendwise/database";
import { convertCurrency } from "@spendwise/shared";
import { getUsdRatesMap } from "../currency/currency.service.js";

export async function getWorkspaceAnalytics(workspaceId: string, months = 6) {
  const [ws] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  const baseCurrency = ws?.baseCurrency ?? "USD";
  const usdRates = await getUsdRatesMap();

  // 1. Net worth across active wallets converted to baseCurrency
  const walletRows = await db
    .select()
    .from(wallets)
    .where(
      and(
        eq(wallets.workspaceId, workspaceId),
        eq(wallets.isArchived, false),
        isNull(wallets.deletedAt)
      )
    );

  let netWorth = 0;
  const walletDistribution = walletRows.map((w) => {
    const converted = Number(
      convertCurrency(w.balance, w.currency, baseCurrency, usdRates)
        .convertedAmount
    );
    netWorth += converted;
    return {
      id: w.id,
      name: w.name,
      type: w.type,
      currency: w.currency,
      nativeBalance: Number(w.balance),
      baseBalance: Number(converted.toFixed(2)),
      color: w.color,
    };
  });

  // 2. Current month income & expense
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const lookbackStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1)
  );

  const txRows = await db
    .select({
      type: transactions.type,
      baseAmount: transactions.baseAmount,
      occurredAt: transactions.occurredAt,
      categoryId: transactions.categoryId,
      categoryName: categories.name,
      categoryColor: categories.color,
      createdById: transactions.createdById,
      authorName: users.name,
    })
    .from(transactions)
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .leftJoin(users, eq(transactions.createdById, users.id))
    .where(
      and(
        eq(transactions.workspaceId, workspaceId),
        isNull(transactions.deletedAt),
        gte(transactions.occurredAt, lookbackStart)
      )
    );

  let monthlyIncome = 0;
  let monthlyExpense = 0;

  const monthlyMap = new Map<
    string,
    { month: string; income: number; expense: number; net: number }
  >();
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    monthlyMap.set(key, {
      month: d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
      income: 0,
      expense: 0,
      net: 0,
    });
  }

  const categoryTotals = new Map<
    string,
    { name: string; color: string; amount: number }
  >();
  const memberTotals = new Map<
    string,
    { userId: string; name: string; amount: number }
  >();

  for (const row of txRows) {
    const amt = Number(row.baseAmount);
    const key = `${row.occurredAt.getUTCFullYear()}-${String(
      row.occurredAt.getUTCMonth() + 1
    ).padStart(2, "0")}`;
    const bucket = monthlyMap.get(key);

    if (row.type === "income") {
      if (bucket) bucket.income += amt;
      if (row.occurredAt >= monthStart) monthlyIncome += amt;
    } else if (row.type === "expense") {
      if (bucket) bucket.expense += amt;
      if (row.occurredAt >= monthStart) {
        monthlyExpense += amt;

        const catKey = row.categoryId ?? "uncategorized";
        const prevCat = categoryTotals.get(catKey) ?? {
          name: row.categoryName ?? "Uncategorized",
          color: row.categoryColor ?? "#64748B",
          amount: 0,
        };
        prevCat.amount += amt;
        categoryTotals.set(catKey, prevCat);

        const prevMem = memberTotals.get(row.createdById) ?? {
          userId: row.createdById,
          name: row.authorName ?? "Member",
          amount: 0,
        };
        prevMem.amount += amt;
        memberTotals.set(row.createdById, prevMem);
      }
    }
  }

  const cashflowSeries = Array.from(monthlyMap.values()).map((b) => ({
    month: b.month,
    income: Number(b.income.toFixed(2)),
    expense: Number(b.expense.toFixed(2)),
    net: Number((b.income - b.expense).toFixed(2)),
  }));

  const categoryBreakdown = Array.from(categoryTotals.values())
    .sort((a, b) => b.amount - a.amount)
    .map((c) => ({
      name: c.name,
      color: c.color,
      amount: Number(c.amount.toFixed(2)),
      sharePercent:
        monthlyExpense > 0
          ? Number(((c.amount / monthlyExpense) * 100).toFixed(1))
          : 0,
    }));

  const memberBreakdown = Array.from(memberTotals.values())
    .sort((a, b) => b.amount - a.amount)
    .map((m) => ({
      ...m,
      amount: Number(m.amount.toFixed(2)),
    }));

  const savingsRate =
    monthlyIncome > 0
      ? Number((((monthlyIncome - monthlyExpense) / monthlyIncome) * 100).toFixed(1))
      : 0;

  // Daily spending trend for current month
  const dailyRows = await db
    .select({
      day: sql<string>`to_char(${transactions.occurredAt} at time zone 'UTC', 'YYYY-MM-DD')`,
      total: sql<string>`coalesce(sum(${transactions.baseAmount}), 0)::text`,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.workspaceId, workspaceId),
        eq(transactions.type, "expense"),
        isNull(transactions.deletedAt),
        gte(transactions.occurredAt, monthStart)
      )
    )
    .groupBy(sql`to_char(${transactions.occurredAt} at time zone 'UTC', 'YYYY-MM-DD')`)
    .orderBy(sql`to_char(${transactions.occurredAt} at time zone 'UTC', 'YYYY-MM-DD')`);

  return {
    baseCurrency,
    summary: {
      netWorth: Number(netWorth.toFixed(2)),
      monthlyIncome: Number(monthlyIncome.toFixed(2)),
      monthlyExpense: Number(monthlyExpense.toFixed(2)),
      monthlyNet: Number((monthlyIncome - monthlyExpense).toFixed(2)),
      savingsRate,
    },
    cashflowSeries,
    categoryBreakdown,
    memberBreakdown,
    walletDistribution,
    dailySpendTrend: dailyRows.map((d) => ({
      date: d.day,
      amount: Number(Number(d.total).toFixed(2)),
    })),
  };
}
