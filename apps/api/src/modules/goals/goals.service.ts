import {
  and,
  asc,
  db,
  eq,
  goalContributions,
  isNull,
  notifications,
  savingsGoals,
  sql,
} from "@spendwise/database";
import { AppError, generateId, PLAN_LIMITS } from "@spendwise/shared";
import type { SubscriptionTier } from "@spendwise/types";
import { createTransaction } from "../transactions/transactions.service.js";

export async function listGoals(workspaceId: string) {
  const rows = await db
    .select()
    .from(savingsGoals)
    .where(
      and(eq(savingsGoals.workspaceId, workspaceId), isNull(savingsGoals.deletedAt))
    )
    .orderBy(asc(savingsGoals.createdAt));

  return rows.map((g) => ({
    ...g,
    deadline: g.deadline?.toISOString() ?? null,
    createdAt: g.createdAt.toISOString(),
    updatedAt: g.updatedAt.toISOString(),
    deletedAt: null,
  }));
}

export async function createGoal(
  workspaceId: string,
  tier: SubscriptionTier,
  input: {
    id?: string;
    linkedWalletId?: string | null;
    name: string;
    targetAmount: string;
    currentAmount: string;
    currency: string;
    deadline?: string | null;
    color: string;
    icon: string;
  }
) {
  const countRows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(savingsGoals)
    .where(
      and(eq(savingsGoals.workspaceId, workspaceId), isNull(savingsGoals.deletedAt))
    );

  const maxGoals = PLAN_LIMITS[tier].maxGoals;
  if ((countRows[0]?.count ?? 0) >= maxGoals) {
    throw new AppError(
      `Your ${tier} plan supports up to ${maxGoals} savings goals. Upgrade to add more.`,
      403,
      "PLAN_LIMIT_REACHED"
    );
  }

  const target = Number(input.targetAmount);
  const current = Number(input.currentAmount);

  const [created] = await db
    .insert(savingsGoals)
    .values({
      id: input.id ?? generateId(),
      workspaceId,
      linkedWalletId: input.linkedWalletId ?? null,
      name: input.name,
      targetAmount: target.toFixed(4),
      currentAmount: current.toFixed(4),
      currency: input.currency,
      deadline: input.deadline ? new Date(input.deadline) : null,
      color: input.color,
      icon: input.icon,
      isCompleted: current >= target,
    })
    .returning();

  return {
    ...created!,
    deadline: created!.deadline?.toISOString() ?? null,
    createdAt: created!.createdAt.toISOString(),
    updatedAt: created!.updatedAt.toISOString(),
    deletedAt: null,
  };
}

export async function updateGoal(
  workspaceId: string,
  goalId: string,
  input: Partial<{
    linkedWalletId: string | null;
    name: string;
    targetAmount: string;
    currentAmount: string;
    currency: string;
    deadline: string | null;
    color: string;
    icon: string;
    isCompleted: boolean;
  }>
) {
  const [existing] = await db
    .select()
    .from(savingsGoals)
    .where(
      and(
        eq(savingsGoals.id, goalId),
        eq(savingsGoals.workspaceId, workspaceId),
        isNull(savingsGoals.deletedAt)
      )
    )
    .limit(1);

  if (!existing) throw new AppError("Goal not found", 404, "NOT_FOUND");

  const [updated] = await db
    .update(savingsGoals)
    .set({
      ...input,
      targetAmount: input.targetAmount
        ? Number(input.targetAmount).toFixed(4)
        : existing.targetAmount,
      currentAmount: input.currentAmount
        ? Number(input.currentAmount).toFixed(4)
        : existing.currentAmount,
      deadline:
        input.deadline !== undefined
          ? input.deadline
            ? new Date(input.deadline)
            : null
          : existing.deadline,
      version: existing.version + 1,
      updatedAt: new Date(),
    })
    .where(eq(savingsGoals.id, goalId))
    .returning();

  return {
    ...updated!,
    deadline: updated!.deadline?.toISOString() ?? null,
    createdAt: updated!.createdAt.toISOString(),
    updatedAt: updated!.updatedAt.toISOString(),
    deletedAt: null,
  };
}

export async function contributeToGoal(
  workspaceId: string,
  userId: string,
  goalId: string,
  input: { amount: string; sourceWalletId?: string; notes?: string }
) {
  const [goal] = await db
    .select()
    .from(savingsGoals)
    .where(
      and(
        eq(savingsGoals.id, goalId),
        eq(savingsGoals.workspaceId, workspaceId),
        isNull(savingsGoals.deletedAt)
      )
    )
    .limit(1);

  if (!goal) throw new AppError("Goal not found", 404, "NOT_FOUND");

  let linkedTxId: string | null = null;
  if (input.sourceWalletId) {
    const tx = await createTransaction(workspaceId, userId, {
      walletId: input.sourceWalletId,
      toWalletId:
        goal.linkedWalletId && goal.linkedWalletId !== input.sourceWalletId
          ? goal.linkedWalletId
          : undefined,
      type:
        goal.linkedWalletId && goal.linkedWalletId !== input.sourceWalletId
          ? "transfer"
          : "expense",
      amount: input.amount,
      currency: goal.currency,
      merchant: `Goal: ${goal.name}`,
      notes: input.notes ?? "Savings goal contribution",
    });
    linkedTxId = tx.id;
  }

  const nextAmount = Number(goal.currentAmount) + Number(input.amount);
  const reached = nextAmount >= Number(goal.targetAmount);

  const [updated] = await db
    .update(savingsGoals)
    .set({
      currentAmount: nextAmount.toFixed(4),
      isCompleted: reached,
      version: goal.version + 1,
      updatedAt: new Date(),
    })
    .where(eq(savingsGoals.id, goalId))
    .returning();

  await db.insert(goalContributions).values({
    id: generateId(),
    goalId,
    userId,
    transactionId: linkedTxId,
    amount: Number(input.amount).toFixed(4),
    notes: input.notes ?? null,
  });

  if (reached && !goal.isCompleted) {
    await db.insert(notifications).values({
      id: generateId(),
      userId,
      workspaceId,
      type: "goal_milestone",
      title: `Goal reached: ${goal.name}!`,
      message: `Congratulations! You reached your target of ${goal.targetAmount} ${goal.currency}.`,
      metadata: { goalId },
    });
  }

  return {
    ...updated!,
    deadline: updated!.deadline?.toISOString() ?? null,
    createdAt: updated!.createdAt.toISOString(),
    updatedAt: updated!.updatedAt.toISOString(),
    deletedAt: null,
  };
}

export async function deleteGoal(workspaceId: string, goalId: string) {
  const now = new Date();
  const [updated] = await db
    .update(savingsGoals)
    .set({
      deletedAt: now,
      updatedAt: now,
      version: sql`${savingsGoals.version} + 1`,
    })
    .where(
      and(
        eq(savingsGoals.id, goalId),
        eq(savingsGoals.workspaceId, workspaceId),
        isNull(savingsGoals.deletedAt)
      )
    )
    .returning();

  if (!updated) throw new AppError("Goal not found", 404, "NOT_FOUND");
  return { deleted: true, id: goalId };
}
