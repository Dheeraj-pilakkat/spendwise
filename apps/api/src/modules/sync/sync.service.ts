import {
  and,
  budgets,
  categories,
  db,
  eq,
  gt,
  savingsGoals,
  syncIdempotency,
  transactions,
  wallets,
  workspaceMembers,
  workspaces,
} from "@spendwise/database";
import { AppError, generateId, hasMinimumRole } from "@spendwise/shared";
import type {
  MemberRole,
  SubscriptionTier,
  SyncMutation,
  SyncPushResult,
} from "@spendwise/types";
import {
  createBudgetSchema,
  createCategorySchema,
  createGoalSchema,
  createTransactionSchema,
  createWalletSchema,
  updateBudgetSchema,
  updateCategorySchema,
  updateGoalSchema,
  updateTransactionSchema,
  updateWalletSchema,
} from "@spendwise/validation";
import {
  createBudget,
  deleteBudget,
  updateBudget,
} from "../budgets/budgets.service.js";
import {
  createCategory,
  deleteCategory,
  updateCategory,
} from "../categories/categories.service.js";
import { createGoal, deleteGoal, updateGoal } from "../goals/goals.service.js";
import {
  createTransaction,
  deleteTransaction,
  updateTransaction,
} from "../transactions/transactions.service.js";
import {
  createWallet,
  deleteWallet,
  updateWallet,
} from "../wallets/wallets.service.js";

export async function pullSyncDelta(
  userId: string,
  workspaceId: string,
  sinceIso?: string
) {
  const since = sinceIso ? new Date(sinceIso) : new Date(0);
  const serverTime = new Date().toISOString();

  const userWorkspaces = await db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      type: workspaces.type,
      baseCurrency: workspaces.baseCurrency,
      ownerId: workspaces.ownerId,
      role: workspaceMembers.role,
      createdAt: workspaces.createdAt,
      updatedAt: workspaces.updatedAt,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(eq(workspaceMembers.userId, userId));

  const [wsWallets, wsCategories, wsTransactions, wsBudgets, wsGoals] =
    await Promise.all([
      db
        .select()
        .from(wallets)
        .where(
          and(eq(wallets.workspaceId, workspaceId), gt(wallets.updatedAt, since))
        ),
      db
        .select()
        .from(categories)
        .where(
          and(
            eq(categories.workspaceId, workspaceId),
            gt(categories.updatedAt, since)
          )
        ),
      db
        .select()
        .from(transactions)
        .where(
          and(
            eq(transactions.workspaceId, workspaceId),
            gt(transactions.updatedAt, since)
          )
        ),
      db
        .select()
        .from(budgets)
        .where(
          and(eq(budgets.workspaceId, workspaceId), gt(budgets.updatedAt, since))
        ),
      db
        .select()
        .from(savingsGoals)
        .where(
          and(
            eq(savingsGoals.workspaceId, workspaceId),
            gt(savingsGoals.updatedAt, since)
          )
        ),
    ]);

  return {
    serverTime,
    workspaces: userWorkspaces.map((w) => ({
      ...w,
      createdAt: w.createdAt.toISOString(),
      updatedAt: w.updatedAt.toISOString(),
    })),
    wallets: wsWallets.map((w) => ({
      ...w,
      createdAt: w.createdAt.toISOString(),
      updatedAt: w.updatedAt.toISOString(),
      deletedAt: w.deletedAt?.toISOString() ?? null,
    })),
    categories: wsCategories.map((c) => ({
      ...c,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
      deletedAt: c.deletedAt?.toISOString() ?? null,
    })),
    transactions: wsTransactions.map((t) => ({
      ...t,
      occurredAt: t.occurredAt.toISOString(),
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
      deletedAt: t.deletedAt?.toISOString() ?? null,
    })),
    budgets: wsBudgets.map((b) => ({
      ...b,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
      deletedAt: b.deletedAt?.toISOString() ?? null,
    })),
    goals: wsGoals.map((g) => ({
      ...g,
      deadline: g.deadline?.toISOString() ?? null,
      createdAt: g.createdAt.toISOString(),
      updatedAt: g.updatedAt.toISOString(),
      deletedAt: g.deletedAt?.toISOString() ?? null,
    })),
  };
}

export async function pushSyncMutations(
  userId: string,
  workspaceId: string,
  tier: SubscriptionTier,
  role: MemberRole,
  mutations: SyncMutation[]
): Promise<SyncPushResult> {
  if (!hasMinimumRole(role, "editor")) {
    throw new AppError(
      "Editor role or higher required to sync mutations",
      403,
      "INSUFFICIENT_ROLE"
    );
  }

  const applied: SyncPushResult["applied"] = [];
  const conflicts: SyncPushResult["conflicts"] = [];

  for (const m of mutations) {
    // Check idempotency
    const existingKey = await db
      .select()
      .from(syncIdempotency)
      .where(
        and(
          eq(syncIdempotency.workspaceId, workspaceId),
          eq(syncIdempotency.idempotencyKey, m.idempotencyKey)
        )
      )
      .limit(1);

    if (existingKey[0]) {
      applied.push({
        idempotencyKey: m.idempotencyKey,
        entityId: existingKey[0].entityId,
        version: existingKey[0].resultVersion,
      });
      continue;
    }

    try {
      let resultVersion = 1;

      if (m.entityType === "wallet") {
        if (m.operation === "create") {
          const parsed = createWalletSchema.parse({ ...m.payload, id: m.entityId });
          const res = await createWallet(workspaceId, tier, parsed);
          resultVersion = res.version;
        } else if (m.operation === "update") {
          const parsed = updateWalletSchema.parse(m.payload);
          const res = await updateWallet(workspaceId, m.entityId, parsed);
          resultVersion = res.version;
        } else {
          await deleteWallet(workspaceId, m.entityId);
        }
      } else if (m.entityType === "category") {
        if (m.operation === "create") {
          const parsed = createCategorySchema.parse({
            ...m.payload,
            id: m.entityId,
          });
          const res = await createCategory(workspaceId, parsed);
          resultVersion = res.version;
        } else if (m.operation === "update") {
          const parsed = updateCategorySchema.parse(m.payload);
          const res = await updateCategory(workspaceId, m.entityId, parsed);
          resultVersion = res.version;
        } else {
          await deleteCategory(workspaceId, m.entityId);
        }
      } else if (m.entityType === "transaction") {
        if (m.operation === "create") {
          const parsed = createTransactionSchema.parse({
            ...m.payload,
            id: m.entityId,
          });
          const res = await createTransaction(workspaceId, userId, parsed);
          resultVersion = res.version;
        } else if (m.operation === "update") {
          const parsed = updateTransactionSchema.parse(m.payload);
          const res = await updateTransaction(workspaceId, m.entityId, parsed);
          resultVersion = res.version;
        } else {
          await deleteTransaction(workspaceId, m.entityId);
        }
      } else if (m.entityType === "budget") {
        if (m.operation === "create") {
          const parsed = createBudgetSchema.parse({ ...m.payload, id: m.entityId });
          const res = await createBudget(workspaceId, tier, parsed);
          resultVersion = res.version;
        } else if (m.operation === "update") {
          const parsed = updateBudgetSchema.parse(m.payload);
          const res = await updateBudget(workspaceId, m.entityId, parsed);
          resultVersion = res.version;
        } else {
          await deleteBudget(workspaceId, m.entityId);
        }
      } else if (m.entityType === "goal") {
        if (m.operation === "create") {
          const parsed = createGoalSchema.parse({ ...m.payload, id: m.entityId });
          const res = await createGoal(workspaceId, tier, parsed);
          resultVersion = res.version;
        } else if (m.operation === "update") {
          const parsed = updateGoalSchema.parse(m.payload);
          const res = await updateGoal(workspaceId, m.entityId, parsed);
          resultVersion = res.version;
        } else {
          await deleteGoal(workspaceId, m.entityId);
        }
      }

      await db.insert(syncIdempotency).values({
        id: generateId(),
        workspaceId,
        idempotencyKey: m.idempotencyKey,
        entityType: m.entityType,
        entityId: m.entityId,
        resultVersion,
      });

      applied.push({
        idempotencyKey: m.idempotencyKey,
        entityId: m.entityId,
        version: resultVersion,
      });
    } catch (err) {
      conflicts.push({
        idempotencyKey: m.idempotencyKey,
        entityId: m.entityId,
        reason: err instanceof Error ? err.message : "Sync mutation failed",
      });
    }
  }

  return {
    applied,
    conflicts,
    serverTime: new Date().toISOString(),
  };
}
