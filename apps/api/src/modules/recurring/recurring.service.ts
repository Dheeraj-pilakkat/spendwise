import {
  and,
  asc,
  db,
  eq,
  lte,
  notifications,
  recurringRules,
} from "@spendwise/database";
import { AppError, generateId } from "@spendwise/shared";
import type { RecurringFrequency, TransactionType } from "@spendwise/types";
import { createTransaction } from "../transactions/transactions.service.js";

function computeNextDate(current: Date, freq: RecurringFrequency): Date {
  const next = new Date(current.getTime());
  switch (freq) {
    case "daily":
      next.setUTCDate(next.getUTCDate() + 1);
      break;
    case "weekly":
      next.setUTCDate(next.getUTCDate() + 7);
      break;
    case "biweekly":
      next.setUTCDate(next.getUTCDate() + 14);
      break;
    case "monthly":
      next.setUTCMonth(next.getUTCMonth() + 1);
      break;
    case "yearly":
      next.setUTCFullYear(next.getUTCFullYear() + 1);
      break;
  }
  return next;
}

export async function listRecurringRules(workspaceId: string) {
  const rows = await db
    .select()
    .from(recurringRules)
    .where(eq(recurringRules.workspaceId, workspaceId))
    .orderBy(asc(recurringRules.nextRunAt));

  return rows.map((r) => ({
    ...r,
    nextRunAt: r.nextRunAt.toISOString(),
    lastRunAt: r.lastRunAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function createRecurringRule(
  workspaceId: string,
  userId: string,
  input: {
    walletId: string;
    toWalletId?: string | null;
    categoryId?: string | null;
    type: TransactionType;
    amount: string;
    currency: string;
    merchant?: string | null;
    notes?: string | null;
    frequency: RecurringFrequency;
    nextRunAt: string;
    autoPost: boolean;
  }
) {
  const [created] = await db
    .insert(recurringRules)
    .values({
      id: generateId(),
      workspaceId,
      walletId: input.walletId,
      toWalletId: input.toWalletId ?? null,
      categoryId: input.categoryId ?? null,
      createdById: userId,
      type: input.type,
      amount: Number(input.amount).toFixed(4),
      currency: input.currency,
      merchant: input.merchant ?? null,
      notes: input.notes ?? null,
      frequency: input.frequency,
      nextRunAt: new Date(input.nextRunAt),
      autoPost: input.autoPost,
      isActive: true,
    })
    .returning();

  return {
    ...created!,
    nextRunAt: created!.nextRunAt.toISOString(),
    lastRunAt: null,
    createdAt: created!.createdAt.toISOString(),
    updatedAt: created!.updatedAt.toISOString(),
  };
}

export async function updateRecurringRule(
  workspaceId: string,
  ruleId: string,
  input: Partial<{
    walletId: string;
    toWalletId: string | null;
    categoryId: string | null;
    type: TransactionType;
    amount: string;
    currency: string;
    merchant: string | null;
    notes: string | null;
    frequency: RecurringFrequency;
    nextRunAt: string;
    autoPost: boolean;
    isActive: boolean;
  }>
) {
  const [existing] = await db
    .select()
    .from(recurringRules)
    .where(
      and(
        eq(recurringRules.id, ruleId),
        eq(recurringRules.workspaceId, workspaceId)
      )
    )
    .limit(1);

  if (!existing) throw new AppError("Recurring rule not found", 404, "NOT_FOUND");

  const [updated] = await db
    .update(recurringRules)
    .set({
      ...input,
      amount: input.amount ? Number(input.amount).toFixed(4) : existing.amount,
      nextRunAt: input.nextRunAt ? new Date(input.nextRunAt) : existing.nextRunAt,
      updatedAt: new Date(),
    })
    .where(eq(recurringRules.id, ruleId))
    .returning();

  return {
    ...updated!,
    nextRunAt: updated!.nextRunAt.toISOString(),
    lastRunAt: updated!.lastRunAt?.toISOString() ?? null,
    createdAt: updated!.createdAt.toISOString(),
    updatedAt: updated!.updatedAt.toISOString(),
  };
}

export async function deleteRecurringRule(workspaceId: string, ruleId: string) {
  await db
    .delete(recurringRules)
    .where(
      and(
        eq(recurringRules.id, ruleId),
        eq(recurringRules.workspaceId, workspaceId)
      )
    );
  return { deleted: true, id: ruleId };
}

export async function processDueRecurringRules(workspaceId?: string) {
  const now = new Date();
  const conditions = [
    eq(recurringRules.isActive, true),
    eq(recurringRules.autoPost, true),
    lte(recurringRules.nextRunAt, now),
  ];
  if (workspaceId) {
    conditions.push(eq(recurringRules.workspaceId, workspaceId));
  }

  const dueRules = await db
    .select()
    .from(recurringRules)
    .where(and(...conditions));

  let processed = 0;
  for (const rule of dueRules) {
    try {
      await createTransaction(rule.workspaceId, rule.createdById, {
        walletId: rule.walletId,
        toWalletId: rule.toWalletId,
        categoryId: rule.categoryId,
        type: rule.type,
        amount: rule.amount,
        currency: rule.currency,
        merchant: rule.merchant ?? "Recurring Payment",
        notes: rule.notes ?? `Auto-posted (${rule.frequency})`,
        occurredAt: rule.nextRunAt.toISOString(),
        recurringRuleId: rule.id,
      });

      const nextRunAt = computeNextDate(rule.nextRunAt, rule.frequency);
      await db
        .update(recurringRules)
        .set({
          lastRunAt: now,
          nextRunAt,
          updatedAt: now,
        })
        .where(eq(recurringRules.id, rule.id));

      await db.insert(notifications).values({
        id: generateId(),
        userId: rule.createdById,
        workspaceId: rule.workspaceId,
        type: "recurring_posted",
        title: `Recurring posted: ${rule.merchant ?? rule.type}`,
        message: `${rule.amount} ${rule.currency} has been automatically recorded.`,
        metadata: { recurringRuleId: rule.id },
      });

      processed += 1;
    } catch (err) {
      console.error("Failed processing recurring rule", rule.id, err);
    }
  }

  return { processed };
}
