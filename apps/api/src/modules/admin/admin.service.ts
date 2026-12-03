import {
  attachments,
  db,
  desc,
  eq,
  featureFlags,
  gt,
  isNull,
  sessions,
  sql,
  transactions,
  users,
  workspaces,
} from "@spendwise/database";
import { AppError } from "@spendwise/shared";
import type { SubscriptionTier } from "@spendwise/types";
import { cache } from "../../config/redis.js";
import { getStorageMode } from "../../config/storage.js";

export async function getAdminOverview() {
  const [userCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(users);
  const [wsCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(workspaces);
  const [txCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(transactions)
    .where(isNull(transactions.deletedAt));
  const [activeSessions] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(sessions)
    .where(gt(sessions.expiresAt, new Date()));
  const [storageUsage] = await db
    .select({
      bytes: sql<number>`coalesce(sum(${attachments.sizeBytes}), 0)::int`,
      files: sql<number>`count(*)::int`,
    })
    .from(attachments);

  const tierBreakdown = await db
    .select({
      tier: users.subscriptionTier,
      count: sql<number>`count(*)::int`,
    })
    .from(users)
    .groupBy(users.subscriptionTier);

  const cacheStatus = await cache.ping();

  return {
    metrics: {
      totalUsers: userCount?.count ?? 0,
      totalWorkspaces: wsCount?.count ?? 0,
      totalTransactions: txCount?.count ?? 0,
      activeSessions: activeSessions?.count ?? 0,
      attachmentBytes: storageUsage?.bytes ?? 0,
      attachmentFiles: storageUsage?.files ?? 0,
    },
    tierBreakdown,
    health: {
      database: "connected",
      cache: cacheStatus,
      storage: getStorageMode(),
    },
  };
}

export async function listPlatformUsers() {
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      baseCurrency: users.baseCurrency,
      emailVerified: users.emailVerified,
      isSystemAdmin: users.isSystemAdmin,
      isSuspended: users.isSuspended,
      subscriptionTier: users.subscriptionTier,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt))
    .limit(100);

  return rows.map((u) => ({
    ...u,
    createdAt: u.createdAt.toISOString(),
  }));
}

export async function adminUpdateUser(
  targetUserId: string,
  updates: Partial<{
    isSuspended: boolean;
    subscriptionTier: SubscriptionTier;
    isSystemAdmin: boolean;
  }>
) {
  const [updated] = await db
    .update(users)
    .set({ ...updates, updatedAt: new Date() })
    .where(eq(users.id, targetUserId))
    .returning({
      id: users.id,
      email: users.email,
      name: users.name,
      isSystemAdmin: users.isSystemAdmin,
      isSuspended: users.isSuspended,
      subscriptionTier: users.subscriptionTier,
    });

  if (!updated) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  return updated;
}

export async function listFeatureFlags() {
  return db.select().from(featureFlags);
}

export async function toggleFeatureFlag(key: string, enabled: boolean) {
  const [updated] = await db
    .update(featureFlags)
    .set({ enabled, updatedAt: new Date() })
    .where(eq(featureFlags.key, key))
    .returning();
  if (!updated) throw new AppError("Flag not found", 404, "FLAG_NOT_FOUND");
  return updated;
}
