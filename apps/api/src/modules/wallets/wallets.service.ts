import { and, asc, db, eq, isNull, sql, wallets } from "@spendwise/database";
import { AppError, generateId, PLAN_LIMITS } from "@spendwise/shared";
import type { SubscriptionTier, WalletType } from "@spendwise/types";

export async function listWallets(workspaceId: string) {
  const rows = await db
    .select()
    .from(wallets)
    .where(and(eq(wallets.workspaceId, workspaceId), isNull(wallets.deletedAt)))
    .orderBy(asc(wallets.createdAt));

  return rows.map((w) => ({
    ...w,
    createdAt: w.createdAt.toISOString(),
    updatedAt: w.updatedAt.toISOString(),
    deletedAt: w.deletedAt?.toISOString() ?? null,
  }));
}

export async function createWallet(
  workspaceId: string,
  tier: SubscriptionTier,
  input: {
    id?: string;
    name: string;
    type: WalletType;
    currency: string;
    initialBalance: string;
    institution?: string | null;
    color: string;
    icon: string;
  }
) {
  const existing = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(wallets)
    .where(and(eq(wallets.workspaceId, workspaceId), isNull(wallets.deletedAt)));

  const maxWallets = PLAN_LIMITS[tier].maxWallets;
  if ((existing[0]?.count ?? 0) >= maxWallets) {
    throw new AppError(
      `Your ${tier} plan supports up to ${maxWallets} wallets per workspace. Upgrade to add more.`,
      403,
      "PLAN_LIMIT_REACHED"
    );
  }

  const walletId = input.id ?? generateId();
  const initialBal = Number(input.initialBalance).toFixed(4);
  const [created] = await db
    .insert(wallets)
    .values({
      id: walletId,
      workspaceId,
      name: input.name,
      type: input.type,
      currency: input.currency,
      initialBalance: initialBal,
      balance: initialBal,
      institution: input.institution ?? null,
      color: input.color,
      icon: input.icon,
    })
    .returning();

  return {
    ...created!,
    createdAt: created!.createdAt.toISOString(),
    updatedAt: created!.updatedAt.toISOString(),
    deletedAt: null,
  };
}

export async function updateWallet(
  workspaceId: string,
  walletId: string,
  input: Partial<{
    name: string;
    type: WalletType;
    currency: string;
    institution: string | null;
    color: string;
    icon: string;
    isArchived: boolean;
  }>
) {
  const [existing] = await db
    .select()
    .from(wallets)
    .where(
      and(
        eq(wallets.id, walletId),
        eq(wallets.workspaceId, workspaceId),
        isNull(wallets.deletedAt)
      )
    )
    .limit(1);

  if (!existing) {
    throw new AppError("Wallet not found", 404, "WALLET_NOT_FOUND");
  }

  const [updated] = await db
    .update(wallets)
    .set({
      ...input,
      version: existing.version + 1,
      updatedAt: new Date(),
    })
    .where(eq(wallets.id, walletId))
    .returning();

  return {
    ...updated!,
    createdAt: updated!.createdAt.toISOString(),
    updatedAt: updated!.updatedAt.toISOString(),
    deletedAt: updated!.deletedAt?.toISOString() ?? null,
  };
}

export async function deleteWallet(workspaceId: string, walletId: string) {
  const now = new Date();
  const [updated] = await db
    .update(wallets)
    .set({
      deletedAt: now,
      updatedAt: now,
      version: sql`${wallets.version} + 1`,
    })
    .where(
      and(
        eq(wallets.id, walletId),
        eq(wallets.workspaceId, workspaceId),
        isNull(wallets.deletedAt)
      )
    )
    .returning();

  if (!updated) {
    throw new AppError("Wallet not found", 404, "WALLET_NOT_FOUND");
  }
  return { deleted: true, id: walletId };
}
