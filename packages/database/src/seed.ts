import { randomBytes, scryptSync } from "node:crypto";
import { DEFAULT_FX_RATES_FROM_USD, generateId } from "@spendwise/shared";
import { eq } from "drizzle-orm";
import { createDbConnection } from "./client.js";
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
} from "./seed-constants.js";
import {
  budgets,
  categories,
  exchangeRates,
  featureFlags,
  notifications,
  recurringRules,
  savingsGoals,
  subscriptions,
  transactions,
  users,
  wallets,
  workspaceMembers,
  workspaces,
} from "./schema.js";

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

async function seed() {
  const { db, sql } = createDbConnection();

  try {
    // 1. Seed exchange rates
    for (const [code, rate] of Object.entries(DEFAULT_FX_RATES_FROM_USD)) {
      await db
        .insert(exchangeRates)
        .values({
          code,
          rateFromUsd: rate.toFixed(6),
          source: "seed",
        })
        .onConflictDoUpdate({
          target: exchangeRates.code,
          set: { rateFromUsd: rate.toFixed(6), updatedAt: new Date() },
        });
    }

    // 2. Seed feature flags
    const flags = [
      {
        key: "offline_sync",
        enabled: true,
        description: "IndexedDB + Dexie offline mutation queue and delta sync",
      },
      {
        key: "live_fx_sync",
        enabled: true,
        description: "Automatic daily multi-currency exchange rate updates",
      },
      {
        key: "family_collaboration",
        enabled: true,
        description: "Shared family workspaces, roles, and budgets",
      },
      {
        key: "receipt_attachments",
        enabled: true,
        description: "Upload receipt images and PDFs to transactions",
      },
    ];
    for (const flag of flags) {
      await db
        .insert(featureFlags)
        .values(flag)
        .onConflictDoNothing();
    }

    // 3. Check if demo user already exists
    const existingDemo = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, "alex@spendwise.app"))
      .limit(1);

    if (existingDemo.length > 0) {
      console.log("Seed data already present; exchange rates & flags updated.");
      return;
    }

    const adminId = generateId();
    const alexId = generateId();
    const mayaId = generateId();

    await db.insert(users).values([
      {
        id: adminId,
        email: "admin@spendwise.app",
        passwordHash: hashPassword("AdminPass123!"),
        name: "SpendWise Admin",
        baseCurrency: "USD",
        emailVerified: true,
        isSystemAdmin: true,
        subscriptionTier: "family_plus",
      },
      {
        id: alexId,
        email: "alex@spendwise.app",
        passwordHash: hashPassword("SpendWise123!"),
        name: "Alex Morgan",
        baseCurrency: "USD",
        emailVerified: true,
        isSystemAdmin: false,
        subscriptionTier: "pro",
      },
      {
        id: mayaId,
        email: "maya@spendwise.app",
        passwordHash: hashPassword("SpendWise123!"),
        name: "Maya Morgan",
        baseCurrency: "USD",
        emailVerified: true,
        isSystemAdmin: false,
        subscriptionTier: "free",
      },
    ]);

    await db.insert(subscriptions).values([
      {
        id: generateId(),
        userId: adminId,
        tier: "family_plus",
        status: "active",
        billingCycle: "yearly",
      },
      {
        id: generateId(),
        userId: alexId,
        tier: "pro",
        status: "active",
        billingCycle: "monthly",
        currentPeriodEnd: new Date(Date.now() + 30 * 86400_000),
      },
      {
        id: generateId(),
        userId: mayaId,
        tier: "free",
        status: "active",
        billingCycle: "monthly",
      },
    ]);

    const adminPersonalWs = generateId();
    const alexPersonalWs = generateId();
    const morganFamilyWs = generateId();
    const mayaPersonalWs = generateId();

    await db.insert(workspaces).values([
      {
        id: adminPersonalWs,
        name: "Admin Personal",
        type: "personal",
        baseCurrency: "USD",
        ownerId: adminId,
      },
      {
        id: alexPersonalWs,
        name: "Alex Personal",
        type: "personal",
        baseCurrency: "USD",
        ownerId: alexId,
      },
      {
        id: morganFamilyWs,
        name: "Morgan Household",
        type: "family",
        baseCurrency: "USD",
        ownerId: alexId,
      },
      {
        id: mayaPersonalWs,
        name: "Maya Personal",
        type: "personal",
        baseCurrency: "USD",
        ownerId: mayaId,
      },
    ]);

    await db.insert(workspaceMembers).values([
      { id: generateId(), workspaceId: adminPersonalWs, userId: adminId, role: "owner" },
      { id: generateId(), workspaceId: alexPersonalWs, userId: alexId, role: "owner" },
      { id: generateId(), workspaceId: morganFamilyWs, userId: alexId, role: "owner" },
      { id: generateId(), workspaceId: morganFamilyWs, userId: mayaId, role: "admin" },
      { id: generateId(), workspaceId: mayaPersonalWs, userId: mayaId, role: "owner" },
    ]);

    // Seed categories for Alex Personal and Morgan Family
    const alexCatIds: Record<string, string> = {};
    const familyCatIds: Record<string, string> = {};
    for (const wsId of [adminPersonalWs, alexPersonalWs, morganFamilyWs, mayaPersonalWs]) {
      const catValues = [
        ...DEFAULT_EXPENSE_CATEGORIES.map((c) => {
          const id = generateId();
          if (wsId === alexPersonalWs) alexCatIds[c.name] = id;
          if (wsId === morganFamilyWs) familyCatIds[c.name] = id;
          return {
            id,
            workspaceId: wsId,
            name: c.name,
            type: "expense" as const,
            color: c.color,
            icon: c.icon,
            isDefault: true,
          };
        }),
        ...DEFAULT_INCOME_CATEGORIES.map((c) => {
          const id = generateId();
          if (wsId === alexPersonalWs) alexCatIds[c.name] = id;
          if (wsId === morganFamilyWs) familyCatIds[c.name] = id;
          return {
            id,
            workspaceId: wsId,
            name: c.name,
            type: "income" as const,
            color: c.color,
            icon: c.icon,
            isDefault: true,
          };
        }),
      ];
      await db.insert(categories).values(catValues);
    }

    // Wallets for Alex Personal & Morgan Family
    const checkingId = generateId();
    const euroCardId = generateId();
    const savingsId = generateId();
    const familyJointId = generateId();
    const familyCashId = generateId();

    await db.insert(wallets).values([
      {
        id: checkingId,
        workspaceId: alexPersonalWs,
        name: "Mercury Checking",
        type: "checking",
        currency: "USD",
        initialBalance: "6450.0000",
        balance: "8920.5000",
        institution: "Mercury",
        color: "#0F172A",
        icon: "landmark",
      },
      {
        id: euroCardId,
        workspaceId: alexPersonalWs,
        name: "Wise EUR Travel",
        type: "checking",
        currency: "EUR",
        initialBalance: "1500.0000",
        balance: "1365.0000",
        institution: "Wise",
        color: "#0284C7",
        icon: "globe",
      },
      {
        id: savingsId,
        workspaceId: alexPersonalWs,
        name: "High-Yield Vault",
        type: "savings",
        currency: "USD",
        initialBalance: "18000.0000",
        balance: "19250.0000",
        institution: "Ally Bank",
        color: "#059669",
        icon: "piggy-bank",
      },
      {
        id: familyJointId,
        workspaceId: morganFamilyWs,
        name: "Household Joint",
        type: "family_shared",
        currency: "USD",
        initialBalance: "5000.0000",
        balance: "6185.0000",
        institution: "Chase",
        color: "#4F46E5",
        icon: "users",
      },
      {
        id: familyCashId,
        workspaceId: morganFamilyWs,
        name: "Home Cash Envelope",
        type: "cash",
        currency: "USD",
        initialBalance: "400.0000",
        balance: "320.0000",
        institution: null,
        color: "#D97706",
        icon: "banknote",
      },
    ]);

    const now = Date.now();
    const day = 86400_000;

    // Transactions
    await db.insert(transactions).values([
      {
        id: generateId(),
        workspaceId: alexPersonalWs,
        walletId: checkingId,
        categoryId: alexCatIds["Salary"],
        createdById: alexId,
        type: "income",
        amount: "5400.0000",
        currency: "USD",
        baseAmount: "5400.0000",
        fxRate: "1.000000",
        merchant: "Acme Corp Payroll",
        notes: "Monthly direct deposit",
        tags: ["payroll", "monthly"],
        occurredAt: new Date(now - 10 * day),
      },
      {
        id: generateId(),
        workspaceId: alexPersonalWs,
        walletId: checkingId,
        categoryId: alexCatIds["Housing & Rent"],
        createdById: alexId,
        type: "expense",
        amount: "1850.0000",
        currency: "USD",
        baseAmount: "1850.0000",
        fxRate: "1.000000",
        merchant: "Oakwood Residences",
        notes: "Monthly apartment rent",
        tags: ["rent"],
        occurredAt: new Date(now - 8 * day),
      },
      {
        id: generateId(),
        workspaceId: alexPersonalWs,
        walletId: checkingId,
        categoryId: alexCatIds["Groceries"],
        createdById: alexId,
        type: "expense",
        amount: "164.5000",
        currency: "USD",
        baseAmount: "164.5000",
        fxRate: "1.000000",
        merchant: "Whole Foods Market",
        notes: "Weekly produce & pantry",
        tags: ["groceries"],
        occurredAt: new Date(now - 4 * day),
      },
      {
        id: generateId(),
        workspaceId: alexPersonalWs,
        walletId: checkingId,
        categoryId: alexCatIds["Dining & Coffee"],
        createdById: alexId,
        type: "expense",
        amount: "42.0000",
        currency: "USD",
        baseAmount: "42.0000",
        fxRate: "1.000000",
        merchant: "Blue Bottle Coffee & Bakery",
        notes: "Morning meeting",
        tags: ["coffee"],
        occurredAt: new Date(now - 2 * day),
      },
      {
        id: generateId(),
        workspaceId: alexPersonalWs,
        walletId: euroCardId,
        categoryId: alexCatIds["Travel & Leisure"],
        createdById: alexId,
        type: "expense",
        amount: "135.0000",
        currency: "EUR",
        baseAmount: "146.7391",
        fxRate: "1.086957",
        merchant: "Eurostar Rail",
        notes: "Weekend train ticket",
        tags: ["travel"],
        occurredAt: new Date(now - 1 * day),
      },
      {
        id: generateId(),
        workspaceId: morganFamilyWs,
        walletId: familyJointId,
        categoryId: familyCatIds["Salary"],
        createdById: mayaId,
        type: "income",
        amount: "2200.0000",
        currency: "USD",
        baseAmount: "2200.0000",
        fxRate: "1.000000",
        merchant: "Family Pool Contribution",
        notes: "Monthly household budget deposit",
        tags: ["family"],
        occurredAt: new Date(now - 7 * day),
      },
      {
        id: generateId(),
        workspaceId: morganFamilyWs,
        walletId: familyJointId,
        categoryId: familyCatIds["Groceries"],
        createdById: mayaId,
        type: "expense",
        amount: "245.0000",
        currency: "USD",
        baseAmount: "245.0000",
        fxRate: "1.000000",
        merchant: "Trader Joe's",
        notes: "Family groceries",
        tags: ["household"],
        occurredAt: new Date(now - 3 * day),
      },
      {
        id: generateId(),
        workspaceId: morganFamilyWs,
        walletId: familyJointId,
        categoryId: familyCatIds["Utilities & Internet"],
        createdById: alexId,
        type: "expense",
        amount: "120.0000",
        currency: "USD",
        baseAmount: "120.0000",
        fxRate: "1.000000",
        merchant: "FiberNet & Power",
        notes: "Monthly utilities",
        tags: ["bills"],
        occurredAt: new Date(now - 2 * day),
      },
    ]);

    // Budgets
    await db.insert(budgets).values([
      {
        id: generateId(),
        workspaceId: alexPersonalWs,
        categoryId: alexCatIds["Groceries"],
        name: "Personal Groceries",
        amount: "450.0000",
        currency: "USD",
        period: "monthly",
        alertThresholdPercent: 80,
      },
      {
        id: generateId(),
        workspaceId: alexPersonalWs,
        categoryId: alexCatIds["Dining & Coffee"],
        name: "Dining & Cafes",
        amount: "250.0000",
        currency: "USD",
        period: "monthly",
        alertThresholdPercent: 75,
      },
      {
        id: generateId(),
        workspaceId: morganFamilyWs,
        categoryId: familyCatIds["Groceries"],
        name: "Household Food Budget",
        amount: "900.0000",
        currency: "USD",
        period: "monthly",
        alertThresholdPercent: 80,
      },
    ]);

    // Savings Goals
    await db.insert(savingsGoals).values([
      {
        id: generateId(),
        workspaceId: alexPersonalWs,
        linkedWalletId: savingsId,
        name: "Emergency Runway (6 Months)",
        targetAmount: "24000.0000",
        currentAmount: "19250.0000",
        currency: "USD",
        deadline: new Date(now + 180 * day),
        color: "#059669",
        icon: "shield-check",
      },
      {
        id: generateId(),
        workspaceId: morganFamilyWs,
        linkedWalletId: familyJointId,
        name: "Family Summer Trip",
        targetAmount: "6000.0000",
        currentAmount: "2400.0000",
        currency: "USD",
        deadline: new Date(now + 150 * day),
        color: "#0284C7",
        icon: "plane",
      },
    ]);

    // Recurring Rules
    await db.insert(recurringRules).values([
      {
        id: generateId(),
        workspaceId: alexPersonalWs,
        walletId: checkingId,
        categoryId: alexCatIds["Subscriptions"],
        createdById: alexId,
        type: "expense",
        amount: "19.9900",
        currency: "USD",
        merchant: "Cloud & Media Suite",
        notes: "Monthly subscription",
        frequency: "monthly",
        nextRunAt: new Date(now + 5 * day),
        autoPost: true,
        isActive: true,
      },
    ]);

    // Welcome notification
    await db.insert(notifications).values({
      id: generateId(),
      userId: alexId,
      workspaceId: morganFamilyWs,
      type: "system",
      title: "Welcome to SpendWise",
      message:
        "Your personal and Morgan Household workspaces are synced and offline-ready.",
    });

    console.log("SpendWise seed completed successfully.");
  } finally {
    await sql.end();
  }
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
