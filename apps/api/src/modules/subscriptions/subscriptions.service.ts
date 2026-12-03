import {
  db,
  eq,
  notifications,
  subscriptions,
  users,
} from "@spendwise/database";
import { generateId, PLAN_LIMITS } from "@spendwise/shared";
import type { SubscriptionTier } from "@spendwise/types";

export const PLAN_CATALOG = [
  {
    tier: "free" as const,
    name: "Personal Free",
    monthlyPrice: 0,
    yearlyPrice: 0,
    description: "Essential personal expense tracking and offline PWA access.",
    limits: PLAN_LIMITS.free,
  },
  {
    tier: "pro" as const,
    name: "SpendWise Pro",
    monthlyPrice: 9,
    yearlyPrice: 84,
    description:
      "Unlimited wallets, automated FX rates, receipt storage, and CSV exports.",
    limits: PLAN_LIMITS.pro,
  },
  {
    tier: "family_plus" as const,
    name: "Family+",
    monthlyPrice: 16,
    yearlyPrice: 149,
    description:
      "Collaborative household finance for up to 12 family members and shared goals.",
    limits: PLAN_LIMITS.family_plus,
  },
];

export async function getUserSubscription(userId: string) {
  const [sub] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .limit(1);

  const tier: SubscriptionTier = sub?.tier ?? "free";
  return {
    subscription: sub
      ? {
          id: sub.id,
          userId: sub.userId,
          tier: sub.tier,
          status: sub.status,
          billingCycle: sub.billingCycle as "monthly" | "yearly",
          currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
          cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
          limits: PLAN_LIMITS[tier],
        }
      : {
          id: generateId(),
          userId,
          tier: "free" as const,
          status: "active" as const,
          billingCycle: "monthly" as const,
          currentPeriodEnd: null,
          cancelAtPeriodEnd: false,
          limits: PLAN_LIMITS.free,
        },
    catalog: PLAN_CATALOG,
  };
}

export async function changeSubscriptionPlan(
  userId: string,
  input: { tier: SubscriptionTier; billingCycle: "monthly" | "yearly" }
) {
  const now = new Date();
  const periodDays = input.billingCycle === "yearly" ? 365 : 30;
  const periodEnd =
    input.tier === "free"
      ? null
      : new Date(now.getTime() + periodDays * 86400_000);

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ subscriptionTier: input.tier, updatedAt: now })
      .where(eq(users.id, userId));

    await tx
      .insert(subscriptions)
      .values({
        id: generateId(),
        userId,
        tier: input.tier,
        status: "active",
        billingCycle: input.billingCycle,
        currentPeriodEnd: periodEnd,
        cancelAtPeriodEnd: false,
      })
      .onConflictDoUpdate({
        target: subscriptions.userId,
        set: {
          tier: input.tier,
          status: "active",
          billingCycle: input.billingCycle,
          currentPeriodEnd: periodEnd,
          cancelAtPeriodEnd: false,
          updatedAt: now,
        },
      });

    await tx.insert(notifications).values({
      id: generateId(),
      userId,
      type: "subscription_update",
      title: `Subscription updated to ${input.tier.toUpperCase()}`,
      message: `Your plan is now active (${input.billingCycle} billing).`,
      metadata: { tier: input.tier, billingCycle: input.billingCycle },
    });
  });

  return getUserSubscription(userId);
}

export async function cancelSubscriptionRenewal(userId: string) {
  await db
    .update(subscriptions)
    .set({ cancelAtPeriodEnd: true, updatedAt: new Date() })
    .where(eq(subscriptions.userId, userId));
  return getUserSubscription(userId);
}
