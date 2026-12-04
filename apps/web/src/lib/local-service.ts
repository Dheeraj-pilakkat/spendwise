import {
  convertCurrency,
  DEFAULT_FX_RATES_FROM_USD,
  generateId,
  hasMinimumRole,
  PLAN_LIMITS,
  SUPPORTED_CURRENCIES,
} from "@spendwise/shared";
import type {
  AttachmentDTO,
  BudgetDTO,
  BudgetPeriod,
  CategoryDTO,
  CategoryType,
  InvitationDTO,
  MemberRole,
  NotificationDTO,
  RecurringFrequency,
  RecurringRuleDTO,
  SavingsGoalDTO,
  SubscriptionDTO,
  SubscriptionTier,
  TransactionDTO,
  TransactionType,
  UserDTO,
  WalletDTO,
  WalletType,
  WorkspaceDTO,
  WorkspaceMemberDTO,
} from "@spendwise/types";
import { localDb, type LocalAttachmentRecord, type LocalUserRecord } from "./local-db";

const SESSION_KEY = "spendwise_active_session_id";

const DEFAULT_EXPENSE_CATEGORIES = [
  { name: "Groceries", color: "#10B981", icon: "shopping-cart" },
  { name: "Dining & Coffee", color: "#F59E0B", icon: "utensils" },
  { name: "Housing & Rent", color: "#3B82F6", icon: "home" },
  { name: "Utilities & Internet", color: "#6366F1", icon: "zap" },
  { name: "Transportation", color: "#8B5CF6", icon: "car" },
  { name: "Healthcare", color: "#EF4444", icon: "heart-pulse" },
  { name: "Subscriptions", color: "#EC4899", icon: "repeat" },
  { name: "Travel & Leisure", color: "#14B8A6", icon: "plane" },
];

const DEFAULT_INCOME_CATEGORIES = [
  { name: "Salary", color: "#059669", icon: "briefcase" },
  { name: "Freelance", color: "#0EA5E9", icon: "laptop" },
  { name: "Investments", color: "#6366F1", icon: "trending-up" },
  { name: "Refunds & Gifts", color: "#8B5CF6", icon: "gift" },
];

export const PLAN_CATALOG = [
  {
    tier: "free" as const,
    name: "Personal Free",
    monthlyPrice: 0,
    yearlyPrice: 0,
    description: "Essential offline personal expense tracking in IndexedDB.",
    limits: PLAN_LIMITS.free,
  },
  {
    tier: "pro" as const,
    name: "SpendWise Pro",
    monthlyPrice: 9,
    yearlyPrice: 84,
    description:
      "Unlimited wallets, multi-currency FX, receipt vault, and CSV exports.",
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

function getDb() {
  if (!localDb) {
    throw new Error("Local offline database is only available in the browser");
  }
  return localDb;
}

function sha256Fallback(ascii: string): string {
  const rightRotate = (value: number, amount: number) =>
    (value >>> amount) | (value << (32 - amount));
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = "";
  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;
  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;
  const isComposite: Record<number, boolean> = {};
  for (let candidate = 2; primeCounter < 64; candidate += 1) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = true;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      primeCounter += 1;
    }
  }
  let padded = ascii + "\x80";
  while ((padded.length % 64) - 56) padded += "\x00";
  for (let i = 0; i < padded.length; i += 1) {
    const j = padded.charCodeAt(i);
    words[i >> 2] = (words[i >> 2] ?? 0) | (j << (((3 - i) % 4) * 8));
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;
  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);
    for (let i = 0; i < 64; i += 1) {
      const w15 = w[i - 15] ?? 0;
      const w2 = w[i - 2] ?? 0;
      const a = hash[0] ?? 0;
      const e = hash[4] ?? 0;
      const temp1 =
        (hash[7] ?? 0) +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & (hash[5] ?? 0)) ^ (~e & (hash[6] ?? 0))) +
        (k[i] ?? 0) +
        (w[i] =
          i < 16
            ? (w[i] ?? 0)
            : ((w[i - 16] ?? 0) +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                (w[i - 7] ?? 0) +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & (hash[1] ?? 0)) ^ (a & (hash[2] ?? 0)) ^ ((hash[1] ?? 0) & (hash[2] ?? 0)));
      hash.unshift((temp1 + temp2) | 0);
      hash[4] = ((hash[4] ?? 0) + temp1) | 0;
      hash.pop();
    }
    for (let i = 0; i < 8; i += 1) {
      hash[i] = ((hash[i] ?? 0) + (oldHash[i] ?? 0)) | 0;
    }
  }
  for (let i = 0; i < 8; i += 1) {
    for (let j = 3; j + 1; j -= 1) {
      const b = ((hash[i] ?? 0) >> (j * 8)) & 255;
      result += (b < 16 ? "0" : "") + b.toString(16);
    }
  }
  return result;
}

async function hashPasswordLocal(password: string): Promise<string> {
  const input = `spendwise_offline_salt:${password}`;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const data = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return sha256Fallback(input);
}

function stripPassword(user: LocalUserRecord): UserDTO {
  const { passwordHash: _ignored, ...dto } = user;
  return dto;
}

let seedPromise: Promise<void> | null = null;

export async function ensureLocalSeeded(): Promise<void> {
  if (typeof window === "undefined") return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    const db = getDb();
    const nowIso = new Date().toISOString();
    const day = 86400_000;
    const now = Date.now();

    const adminId = generateId();
    const alexId = generateId();
    const mayaId = generateId();

    const [adminHash, alexHash] = await Promise.all([
      hashPasswordLocal("AdminPass123!"),
      hashPasswordLocal("SpendWise123!"),
    ]);

    await db.transaction(
      "rw",
      [
        db.users,
        db.subscriptions,
        db.workspaces,
        db.workspaceMembers,
        db.categories,
        db.wallets,
        db.transactions,
        db.budgets,
        db.goals,
        db.recurringRules,
        db.exchangeRates,
        db.featureFlags,
        db.notifications,
      ],
      async () => {
        const userCount = await db.users.count();
        if (userCount > 0) return;

        await db.users.bulkAdd([
      {
        id: adminId,
        email: "admin@spendwise.app",
        passwordHash: adminHash,
        name: "SpendWise Admin",
        avatarUrl: null,
        baseCurrency: "USD",
        locale: "en-US",
        timezone: "UTC",
        emailVerified: true,
        isSystemAdmin: true,
        isSuspended: false,
        subscriptionTier: "family_plus",
        createdAt: nowIso,
      },
      {
        id: alexId,
        email: "alex@spendwise.app",
        passwordHash: alexHash,
        name: "Alex Morgan",
        avatarUrl: null,
        baseCurrency: "USD",
        locale: "en-US",
        timezone: "UTC",
        emailVerified: true,
        isSystemAdmin: false,
        isSuspended: false,
        subscriptionTier: "pro",
        createdAt: nowIso,
      },
      {
        id: mayaId,
        email: "maya@spendwise.app",
        passwordHash: alexHash,
        name: "Maya Morgan",
        avatarUrl: null,
        baseCurrency: "USD",
        locale: "en-US",
        timezone: "UTC",
        emailVerified: true,
        isSystemAdmin: false,
        isSuspended: false,
        subscriptionTier: "free",
        createdAt: nowIso,
      },
    ]);

    await db.subscriptions.bulkAdd([
      {
        id: generateId(),
        userId: adminId,
        tier: "family_plus",
        status: "active",
        billingCycle: "yearly",
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
      },
      {
        id: generateId(),
        userId: alexId,
        tier: "pro",
        status: "active",
        billingCycle: "monthly",
        currentPeriodEnd: new Date(now + 30 * day).toISOString(),
        cancelAtPeriodEnd: false,
      },
      {
        id: generateId(),
        userId: mayaId,
        tier: "free",
        status: "active",
        billingCycle: "monthly",
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
      },
    ]);

    const adminPersonalWs = generateId();
    const alexPersonalWs = generateId();
    const morganFamilyWs = generateId();
    const mayaPersonalWs = generateId();

    await db.workspaces.bulkAdd([
      {
        id: adminPersonalWs,
        name: "Admin Personal",
        type: "personal",
        baseCurrency: "USD",
        ownerId: adminId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: alexPersonalWs,
        name: "Alex Personal",
        type: "personal",
        baseCurrency: "USD",
        ownerId: alexId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: morganFamilyWs,
        name: "Morgan Household",
        type: "family",
        baseCurrency: "USD",
        ownerId: alexId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: mayaPersonalWs,
        name: "Maya Personal",
        type: "personal",
        baseCurrency: "USD",
        ownerId: mayaId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ]);

    await db.workspaceMembers.bulkAdd([
      { id: generateId(), workspaceId: adminPersonalWs, userId: adminId, role: "owner", joinedAt: nowIso },
      { id: generateId(), workspaceId: alexPersonalWs, userId: alexId, role: "owner", joinedAt: nowIso },
      { id: generateId(), workspaceId: morganFamilyWs, userId: alexId, role: "owner", joinedAt: nowIso },
      { id: generateId(), workspaceId: morganFamilyWs, userId: mayaId, role: "admin", joinedAt: nowIso },
      { id: generateId(), workspaceId: mayaPersonalWs, userId: mayaId, role: "owner", joinedAt: nowIso },
    ]);

    const alexCatIds: Record<string, string> = {};
    const familyCatIds: Record<string, string> = {};
    const catRecords: CategoryDTO[] = [];

    for (const wsId of [adminPersonalWs, alexPersonalWs, morganFamilyWs, mayaPersonalWs]) {
      for (const c of DEFAULT_EXPENSE_CATEGORIES) {
        const id = generateId();
        if (wsId === alexPersonalWs) alexCatIds[c.name] = id;
        if (wsId === morganFamilyWs) familyCatIds[c.name] = id;
        catRecords.push({
          id,
          workspaceId: wsId,
          name: c.name,
          type: "expense",
          color: c.color,
          icon: c.icon,
          isDefault: true,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        });
      }
      for (const c of DEFAULT_INCOME_CATEGORIES) {
        const id = generateId();
        if (wsId === alexPersonalWs) alexCatIds[c.name] = id;
        if (wsId === morganFamilyWs) familyCatIds[c.name] = id;
        catRecords.push({
          id,
          workspaceId: wsId,
          name: c.name,
          type: "income",
          color: c.color,
          icon: c.icon,
          isDefault: true,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        });
      }
    }
    await db.categories.bulkAdd(catRecords);

    const checkingId = generateId();
    const euroCardId = generateId();
    const savingsId = generateId();
    const familyJointId = generateId();
    const familyCashId = generateId();

    await db.wallets.bulkAdd([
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
        isArchived: false,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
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
        isArchived: false,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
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
        isArchived: false,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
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
        isArchived: false,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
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
        isArchived: false,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ]);

    await db.transactions.bulkAdd([
      {
        id: generateId(),
        workspaceId: alexPersonalWs,
        walletId: checkingId,
        toWalletId: null,
        categoryId: alexCatIds["Salary"] ?? null,
        createdById: alexId,
        type: "income",
        amount: "5400.0000",
        currency: "USD",
        baseAmount: "5400.0000",
        fxRate: "1.000000",
        merchant: "Northstar Studio Payroll",
        notes: "Monthly direct deposit",
        tags: ["payroll"],
        occurredAt: new Date(now - 10 * day).toISOString(),
        recurringRuleId: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: generateId(),
        workspaceId: alexPersonalWs,
        walletId: checkingId,
        toWalletId: null,
        categoryId: alexCatIds["Housing & Rent"] ?? null,
        createdById: alexId,
        type: "expense",
        amount: "1850.0000",
        currency: "USD",
        baseAmount: "1850.0000",
        fxRate: "1.000000",
        merchant: "Oakwood Residences",
        notes: "Monthly apartment rent",
        tags: ["rent"],
        occurredAt: new Date(now - 8 * day).toISOString(),
        recurringRuleId: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: generateId(),
        workspaceId: alexPersonalWs,
        walletId: checkingId,
        toWalletId: null,
        categoryId: alexCatIds["Groceries"] ?? null,
        createdById: alexId,
        type: "expense",
        amount: "164.5000",
        currency: "USD",
        baseAmount: "164.5000",
        fxRate: "1.000000",
        merchant: "Whole Foods Market",
        notes: "Weekly produce & pantry",
        tags: ["groceries"],
        occurredAt: new Date(now - 4 * day).toISOString(),
        recurringRuleId: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: generateId(),
        workspaceId: alexPersonalWs,
        walletId: checkingId,
        toWalletId: null,
        categoryId: alexCatIds["Dining & Coffee"] ?? null,
        createdById: alexId,
        type: "expense",
        amount: "42.0000",
        currency: "USD",
        baseAmount: "42.0000",
        fxRate: "1.000000",
        merchant: "Blue Bottle Coffee",
        notes: "Morning coffee",
        tags: ["coffee"],
        occurredAt: new Date(now - 2 * day).toISOString(),
        recurringRuleId: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: generateId(),
        workspaceId: alexPersonalWs,
        walletId: euroCardId,
        toWalletId: null,
        categoryId: alexCatIds["Travel & Leisure"] ?? null,
        createdById: alexId,
        type: "expense",
        amount: "135.0000",
        currency: "EUR",
        baseAmount: "146.7391",
        fxRate: "1.086957",
        merchant: "Eurostar Rail",
        notes: "Weekend train ticket",
        tags: ["travel"],
        occurredAt: new Date(now - 1 * day).toISOString(),
        recurringRuleId: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: generateId(),
        workspaceId: morganFamilyWs,
        walletId: familyJointId,
        toWalletId: null,
        categoryId: familyCatIds["Salary"] ?? null,
        createdById: mayaId,
        type: "income",
        amount: "2200.0000",
        currency: "USD",
        baseAmount: "2200.0000",
        fxRate: "1.000000",
        merchant: "Family Pool Contribution",
        notes: "Monthly household deposit",
        tags: ["family"],
        occurredAt: new Date(now - 7 * day).toISOString(),
        recurringRuleId: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: generateId(),
        workspaceId: morganFamilyWs,
        walletId: familyJointId,
        toWalletId: null,
        categoryId: familyCatIds["Groceries"] ?? null,
        createdById: mayaId,
        type: "expense",
        amount: "245.0000",
        currency: "USD",
        baseAmount: "245.0000",
        fxRate: "1.000000",
        merchant: "Trader Joe's",
        notes: "Family groceries",
        tags: ["household"],
        occurredAt: new Date(now - 3 * day).toISOString(),
        recurringRuleId: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ]);

    await db.budgets.bulkAdd([
      {
        id: generateId(),
        workspaceId: alexPersonalWs,
        categoryId: alexCatIds["Groceries"] ?? null,
        name: "Personal Groceries",
        amount: "450.0000",
        currency: "USD",
        period: "monthly",
        alertThresholdPercent: 80,
        rollover: false,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: generateId(),
        workspaceId: alexPersonalWs,
        categoryId: alexCatIds["Dining & Coffee"] ?? null,
        name: "Dining & Cafes",
        amount: "250.0000",
        currency: "USD",
        period: "monthly",
        alertThresholdPercent: 75,
        rollover: false,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: generateId(),
        workspaceId: morganFamilyWs,
        categoryId: familyCatIds["Groceries"] ?? null,
        name: "Household Food Budget",
        amount: "900.0000",
        currency: "USD",
        period: "monthly",
        alertThresholdPercent: 80,
        rollover: false,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ]);

    await db.goals.bulkAdd([
      {
        id: generateId(),
        workspaceId: alexPersonalWs,
        linkedWalletId: savingsId,
        name: "Emergency Runway (6 Months)",
        targetAmount: "24000.0000",
        currentAmount: "19250.0000",
        currency: "USD",
        deadline: new Date(now + 180 * day).toISOString(),
        color: "#059669",
        icon: "shield-check",
        isCompleted: false,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: generateId(),
        workspaceId: morganFamilyWs,
        linkedWalletId: familyJointId,
        name: "Family Summer Trip",
        targetAmount: "6000.0000",
        currentAmount: "2400.0000",
        currency: "USD",
        deadline: new Date(now + 150 * day).toISOString(),
        color: "#0284C7",
        icon: "plane",
        isCompleted: false,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ]);

    await db.recurringRules.add({
      id: generateId(),
      workspaceId: alexPersonalWs,
      walletId: checkingId,
      toWalletId: null,
      categoryId: alexCatIds["Subscriptions"] ?? null,
      createdById: alexId,
      type: "expense",
      amount: "19.9900",
      currency: "USD",
      merchant: "Cloud & Media Suite",
      notes: "Monthly subscription",
      frequency: "monthly",
      nextRunAt: new Date(now + 5 * day).toISOString(),
      autoPost: true,
      isActive: true,
      lastRunAt: null,
      updatedAt: nowIso,
    });

    await db.exchangeRates.bulkAdd(
      Object.entries(DEFAULT_FX_RATES_FROM_USD).map(([code, rate]) => ({
        code,
        rateFromUsd: rate.toFixed(6),
        source: "offline-bundle",
        updatedAt: nowIso,
      }))
    );

    await db.featureFlags.bulkAdd([
      {
        key: "offline_vault",
        enabled: true,
        description: "100% local IndexedDB storage with zero cloud sync",
      },
      {
        key: "family_collaboration",
        enabled: true,
        description: "Local shared family workspaces, roles, and budgets",
      },
      {
        key: "receipt_vault",
        enabled: true,
        description: "Store receipt attachments locally in IndexedDB",
      },
    ]);

        await db.notifications.add({
          id: generateId(),
          userId: alexId,
          workspaceId: morganFamilyWs,
          type: "system",
          title: "Offline Vault Ready",
          message:
            "SpendWise is running 100% locally in your browser's IndexedDB with zero external sync.",
          isRead: false,
          metadata: null,
          createdAt: nowIso,
        });
      }
    );
  })().catch((err) => {
    seedPromise = null;
    throw err;
  });

  return seedPromise;
}

async function getUsdRatesMapLocal(): Promise<Record<string, number>> {
  const db = getDb();
  const rows = await db.exchangeRates.toArray();
  const map: Record<string, number> = { ...DEFAULT_FX_RATES_FROM_USD };
  for (const r of rows) {
    const val = Number(r.rateFromUsd);
    if (Number.isFinite(val) && val > 0) map[r.code] = val;
  }
  return map;
}

async function createSessionLocal(userId: string): Promise<string> {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const sessionId = generateId();
  await db.sessions.add({
    id: sessionId,
    userId,
    deviceLabel: "Local Offline Browser",
    ipAddress: "127.0.0.1 (Local)",
    lastActiveAt: nowIso,
    createdAt: nowIso,
  });
  localStorage.setItem(SESSION_KEY, sessionId);
  return sessionId;
}

export async function getCurrentUserLocal(): Promise<UserDTO | null> {
  await ensureLocalSeeded();
  const db = getDb();
  const sessionId = localStorage.getItem(SESSION_KEY);
  if (!sessionId) return null;

  const session = await db.sessions.get(sessionId);
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }

  const user = await db.users.get(session.userId);
  if (!user || user.isSuspended) return null;

  await db.sessions.update(sessionId, { lastActiveAt: new Date().toISOString() });
  return stripPassword(user);
}

async function requireSessionUser(): Promise<{ user: LocalUserRecord; sessionId: string }> {
  await ensureLocalSeeded();
  const db = getDb();
  const sessionId = localStorage.getItem(SESSION_KEY);
  if (!sessionId) throw new Error("Authentication required");
  const session = await db.sessions.get(sessionId);
  if (!session) throw new Error("Session expired");
  const user = await db.users.get(session.userId);
  if (!user) throw new Error("User not found");
  return { user, sessionId };
}

async function requireWorkspaceAccess(
  workspaceId: string,
  minRole: MemberRole = "viewer"
): Promise<{ user: LocalUserRecord; role: MemberRole }> {
  const { user } = await requireSessionUser();
  const db = getDb();
  const membership = await db.workspaceMembers
    .where("workspaceId")
    .equals(workspaceId)
    .filter((m) => m.userId === user.id)
    .first();
  if (!membership) throw new Error("You do not have access to this workspace");
  if (!hasMinimumRole(membership.role, minRole)) {
    throw new Error(`Requires at least '${minRole}' role`);
  }
  return { user, role: membership.role };
}

// Auth Service
export async function loginLocal(email: string, password: string): Promise<UserDTO> {
  await ensureLocalSeeded();
  const db = getDb();
  const normalized = email.trim().toLowerCase();
  const user = await db.users.where("email").equals(normalized).first();
  const hash = await hashPasswordLocal(password);
  if (!user || user.passwordHash !== hash) {
    throw new Error("Invalid email or password");
  }
  if (user.isSuspended) {
    throw new Error("Account is suspended");
  }
  await createSessionLocal(user.id);
  return stripPassword(user);
}

export async function registerLocal(input: {
  email: string;
  password: string;
  name: string;
  baseCurrency: string;
}): Promise<UserDTO> {
  await ensureLocalSeeded();
  const db = getDb();
  const normalized = input.email.trim().toLowerCase();
  const existing = await db.users.where("email").equals(normalized).first();
  if (existing) {
    throw new Error("An account with this email already exists");
  }

  const nowIso = new Date().toISOString();
  const userId = generateId();
  const wsId = generateId();
  const passwordHash = await hashPasswordLocal(input.password);

  const newUser: LocalUserRecord = {
    id: userId,
    email: normalized,
    passwordHash,
    name: input.name.trim(),
    avatarUrl: null,
    baseCurrency: input.baseCurrency.toUpperCase(),
    locale: "en-US",
    timezone: "UTC",
    emailVerified: true,
    isSystemAdmin: false,
    isSuspended: false,
    subscriptionTier: "free",
    createdAt: nowIso,
  };

  await db.transaction(
    "rw",
    [db.users, db.subscriptions, db.workspaces, db.workspaceMembers, db.categories, db.wallets],
    async () => {
      await db.users.add(newUser);
      await db.subscriptions.add({
        id: generateId(),
        userId,
        tier: "free",
        status: "active",
        billingCycle: "monthly",
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
      });
      await db.workspaces.add({
        id: wsId,
        name: `${input.name.trim().split(" ")[0]}'s Personal`,
        type: "personal",
        baseCurrency: input.baseCurrency.toUpperCase(),
        ownerId: userId,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      await db.workspaceMembers.add({
        id: generateId(),
        workspaceId: wsId,
        userId,
        role: "owner",
        joinedAt: nowIso,
      });
      await db.categories.bulkAdd([
        ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({
          id: generateId(),
          workspaceId: wsId,
          name: c.name,
          type: "expense" as const,
          color: c.color,
          icon: c.icon,
          isDefault: true,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        })),
        ...DEFAULT_INCOME_CATEGORIES.map((c) => ({
          id: generateId(),
          workspaceId: wsId,
          name: c.name,
          type: "income" as const,
          color: c.color,
          icon: c.icon,
          isDefault: true,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        })),
      ]);
      await db.wallets.add({
        id: generateId(),
        workspaceId: wsId,
        name: "Main Checking",
        type: "checking",
        currency: input.baseCurrency.toUpperCase(),
        initialBalance: "0.0000",
        balance: "0.0000",
        institution: null,
        color: "#0F172A",
        icon: "landmark",
        isArchived: false,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      });
    }
  );

  await createSessionLocal(userId);
  return stripPassword(newUser);
}

export async function logoutLocal(): Promise<void> {
  const db = getDb();
  const sessionId = localStorage.getItem(SESSION_KEY);
  if (sessionId) {
    await db.sessions.delete(sessionId);
    localStorage.removeItem(SESSION_KEY);
  }
}

export async function updateProfileLocal(updates: {
  name?: string;
  baseCurrency?: string;
}): Promise<UserDTO> {
  const { user } = await requireSessionUser();
  const db = getDb();
  await db.users.update(user.id, updates);
  const updated = await db.users.get(user.id);
  return stripPassword(updated!);
}

export async function resetPasswordLocal(email: string, newPassword: string): Promise<void> {
  await ensureLocalSeeded();
  const db = getDb();
  const user = await db.users.where("email").equals(email.trim().toLowerCase()).first();
  if (!user) throw new Error("No local account found for that email");
  const passwordHash = await hashPasswordLocal(newPassword);
  await db.users.update(user.id, { passwordHash });
}

export async function listSessionsLocal() {
  const { user, sessionId } = await requireSessionUser();
  const db = getDb();
  const rows = await db.sessions.where("userId").equals(user.id).toArray();
  return rows.map((s) => ({ ...s, isCurrent: s.id === sessionId }));
}

export async function revokeSessionLocal(targetId: string): Promise<void> {
  const { user } = await requireSessionUser();
  const db = getDb();
  const s = await db.sessions.get(targetId);
  if (s && s.userId === user.id) await db.sessions.delete(targetId);
}

export async function revokeOtherSessionsLocal(): Promise<void> {
  const { user, sessionId } = await requireSessionUser();
  const db = getDb();
  const rows = await db.sessions.where("userId").equals(user.id).toArray();
  for (const s of rows) {
    if (s.id !== sessionId) await db.sessions.delete(s.id);
  }
}

export async function deleteAccountLocal(password: string): Promise<void> {
  const { user } = await requireSessionUser();
  const db = getDb();
  const hash = await hashPasswordLocal(password);
  if (user.passwordHash !== hash) throw new Error("Incorrect password");
  await db.sessions.where("userId").equals(user.id).delete();
  await db.users.delete(user.id);
  localStorage.removeItem(SESSION_KEY);
}

export async function exportFullBackupLocal(): Promise<string> {
  const { user } = await requireSessionUser();
  const db = getDb();
  const workspaces = await listWorkspacesLocal();
  const wsIds = workspaces.map((w) => w.id);
  const [wallets, categories, transactions, budgets, goals] = await Promise.all([
    db.wallets.where("workspaceId").anyOf(wsIds).toArray(),
    db.categories.where("workspaceId").anyOf(wsIds).toArray(),
    db.transactions.where("workspaceId").anyOf(wsIds).toArray(),
    db.budgets.where("workspaceId").anyOf(wsIds).toArray(),
    db.goals.where("workspaceId").anyOf(wsIds).toArray(),
  ]);
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      mode: "spendwise-offline-backup",
      user: stripPassword(user),
      workspaces,
      wallets,
      categories,
      transactions,
      budgets,
      goals,
    },
    null,
    2
  );
}

// Workspaces & Family
export async function listWorkspacesLocal(): Promise<WorkspaceDTO[]> {
  const { user } = await requireSessionUser();
  const db = getDb();
  const memberships = await db.workspaceMembers.where("userId").equals(user.id).toArray();
  const result: WorkspaceDTO[] = [];
  for (const m of memberships) {
    const ws = await db.workspaces.get(m.workspaceId);
    if (!ws) continue;
    const memberCount = await db.workspaceMembers.where("workspaceId").equals(ws.id).count();
    result.push({ ...ws, role: m.role, memberCount });
  }
  return result;
}

export async function createWorkspaceLocal(input: {
  name: string;
  type: "personal" | "family";
  baseCurrency: string;
}): Promise<WorkspaceDTO> {
  const { user } = await requireSessionUser();
  const db = getDb();
  if (input.type === "family") {
    const ownedFamilies = await db.workspaces
      .where("ownerId")
      .equals(user.id)
      .filter((w) => w.type === "family")
      .count();
    const max = PLAN_LIMITS[user.subscriptionTier].maxFamilyWorkspaces;
    if (ownedFamilies >= max) {
      throw new Error(`Your ${user.subscriptionTier} plan allows up to ${max} family workspace(s).`);
    }
  }

  const wsId = generateId();
  const nowIso = new Date().toISOString();
  await db.workspaces.add({
    id: wsId,
    name: input.name,
    type: input.type,
    baseCurrency: input.baseCurrency,
    ownerId: user.id,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  await db.workspaceMembers.add({
    id: generateId(),
    workspaceId: wsId,
    userId: user.id,
    role: "owner",
    joinedAt: nowIso,
  });
  await db.categories.bulkAdd([
    ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({
      id: generateId(),
      workspaceId: wsId,
      name: c.name,
      type: "expense" as const,
      color: c.color,
      icon: c.icon,
      isDefault: true,
      version: 1,
      updatedAt: nowIso,
      deletedAt: null,
    })),
    ...DEFAULT_INCOME_CATEGORIES.map((c) => ({
      id: generateId(),
      workspaceId: wsId,
      name: c.name,
      type: "income" as const,
      color: c.color,
      icon: c.icon,
      isDefault: true,
      version: 1,
      updatedAt: nowIso,
      deletedAt: null,
    })),
  ]);
  await db.wallets.add({
    id: generateId(),
    workspaceId: wsId,
    name: input.type === "family" ? "Household Shared Pool" : "Main Checking",
    type: input.type === "family" ? "family_shared" : "checking",
    currency: input.baseCurrency,
    initialBalance: "0.0000",
    balance: "0.0000",
    institution: null,
    color: "#4F46E5",
    icon: "users",
    isArchived: false,
    version: 1,
    updatedAt: nowIso,
    deletedAt: null,
  });
  await db.auditLogs.add({
    id: generateId(),
    workspaceId: wsId,
    userId: user.id,
    userName: user.name,
    action: "workspace.created",
    entityType: "workspace",
    entityId: wsId,
    createdAt: nowIso,
  });

  const ws = await db.workspaces.get(wsId);
  return { ...ws!, role: "owner", memberCount: 1 };
}

export async function listWorkspaceMembersLocal(workspaceId: string): Promise<WorkspaceMemberDTO[]> {
  await requireWorkspaceAccess(workspaceId, "viewer");
  const db = getDb();
  const rows = await db.workspaceMembers.where("workspaceId").equals(workspaceId).toArray();
  const members: WorkspaceMemberDTO[] = [];
  for (const r of rows) {
    const u = await db.users.get(r.userId);
    if (!u) continue;
    members.push({
      id: r.id,
      workspaceId,
      userId: r.userId,
      role: r.role,
      userName: u.name,
      userEmail: u.email,
      avatarUrl: u.avatarUrl,
      joinedAt: r.joinedAt,
    });
  }
  return members;
}

export async function updateMemberRoleLocal(
  workspaceId: string,
  targetUserId: string,
  newRole: "admin" | "editor" | "viewer"
) {
  const { user } = await requireWorkspaceAccess(workspaceId, "admin");
  const db = getDb();
  const ws = await db.workspaces.get(workspaceId);
  if (ws?.ownerId === targetUserId) throw new Error("Cannot change owner role");
  const m = await db.workspaceMembers
    .where("workspaceId")
    .equals(workspaceId)
    .filter((row) => row.userId === targetUserId)
    .first();
  if (!m) throw new Error("Member not found");
  await db.workspaceMembers.update(m.id, { role: newRole });
  await db.auditLogs.add({
    id: generateId(),
    workspaceId,
    userId: user.id,
    userName: user.name,
    action: `member.role_updated (${newRole})`,
    entityType: "workspace_member",
    entityId: targetUserId,
    createdAt: new Date().toISOString(),
  });
}

export async function removeMemberLocal(workspaceId: string, targetUserId: string) {
  const { user } = await requireWorkspaceAccess(workspaceId, "admin");
  const db = getDb();
  const ws = await db.workspaces.get(workspaceId);
  if (ws?.ownerId === targetUserId) throw new Error("Cannot remove owner");
  const m = await db.workspaceMembers
    .where("workspaceId")
    .equals(workspaceId)
    .filter((row) => row.userId === targetUserId)
    .first();
  if (m) await db.workspaceMembers.delete(m.id);
  await db.auditLogs.add({
    id: generateId(),
    workspaceId,
    userId: user.id,
    userName: user.name,
    action: "member.removed",
    entityType: "workspace_member",
    entityId: targetUserId,
    createdAt: new Date().toISOString(),
  });
}

export async function inviteMemberLocal(
  workspaceId: string,
  email: string,
  role: "admin" | "editor" | "viewer"
): Promise<InvitationDTO> {
  const { user } = await requireWorkspaceAccess(workspaceId, "admin");
  const db = getDb();
  const ws = await db.workspaces.get(workspaceId);
  if (!ws || ws.type !== "family") throw new Error("Invites only work for family workspaces");
  const count = await db.workspaceMembers.where("workspaceId").equals(workspaceId).count();
  const max = PLAN_LIMITS[user.subscriptionTier].maxFamilyMembers;
  if (count >= max) {
    throw new Error(`Your ${user.subscriptionTier} plan allows up to ${max} members.`);
  }

  const nowIso = new Date().toISOString();
  const inv: InvitationDTO = {
    id: generateId(),
    workspaceId,
    workspaceName: ws.name,
    inviterName: user.name,
    email: email.trim().toLowerCase(),
    role,
    status: "pending",
    expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
    createdAt: nowIso,
  };
  await db.invitations.add(inv);

  const targetUser = await db.users.where("email").equals(inv.email).first();
  if (targetUser) {
    await db.notifications.add({
      id: generateId(),
      userId: targetUser.id,
      workspaceId,
      type: "family_invite",
      title: `Invitation to ${ws.name}`,
      message: `${user.name} invited you as ${role}.`,
      isRead: false,
      metadata: { invitationId: inv.id },
      createdAt: nowIso,
    });
  }
  return inv;
}

export async function listWorkspaceInvitationsLocal(workspaceId: string) {
  await requireWorkspaceAccess(workspaceId, "admin");
  const db = getDb();
  return db.invitations.where("workspaceId").equals(workspaceId).toArray();
}

export async function listMyInvitationsLocal(): Promise<InvitationDTO[]> {
  const { user } = await requireSessionUser();
  const db = getDb();
  return db.invitations
    .where("email")
    .equals(user.email)
    .filter((i) => i.status === "pending")
    .toArray();
}

export async function respondInvitationLocal(invitationId: string, action: "accept" | "reject") {
  const { user } = await requireSessionUser();
  const db = getDb();
  const inv = await db.invitations.get(invitationId);
  if (!inv || inv.email !== user.email) throw new Error("Invitation not found");
  await db.invitations.update(invitationId, {
    status: action === "accept" ? "accepted" : "rejected",
  });
  if (action === "accept") {
    const existing = await db.workspaceMembers
      .where("workspaceId")
      .equals(inv.workspaceId)
      .filter((row) => row.userId === user.id)
      .first();
    if (!existing) {
      await db.workspaceMembers.add({
        id: generateId(),
        workspaceId: inv.workspaceId,
        userId: user.id,
        role: inv.role,
        joinedAt: new Date().toISOString(),
      });
    }
  }
}

export async function listAuditLogsLocal(workspaceId: string) {
  await requireWorkspaceAccess(workspaceId, "admin");
  const db = getDb();
  return db.auditLogs
    .where("workspaceId")
    .equals(workspaceId)
    .reverse()
    .sortBy("createdAt");
}

// Wallets & Categories
export async function listWalletsLocal(workspaceId: string): Promise<WalletDTO[]> {
  await requireWorkspaceAccess(workspaceId, "viewer");
  const db = getDb();
  return db.wallets
    .where("workspaceId")
    .equals(workspaceId)
    .filter((w) => !w.deletedAt)
    .toArray();
}

export async function createWalletLocal(
  workspaceId: string,
  input: {
    name: string;
    type: WalletType;
    currency: string;
    initialBalance: string;
    institution?: string | null;
  }
): Promise<WalletDTO> {
  const { user } = await requireWorkspaceAccess(workspaceId, "editor");
  const db = getDb();
  const count = await db.wallets
    .where("workspaceId")
    .equals(workspaceId)
    .filter((w) => !w.deletedAt)
    .count();
  const max = PLAN_LIMITS[user.subscriptionTier].maxWallets;
  if (count >= max) {
    throw new Error(`Your ${user.subscriptionTier} plan supports up to ${max} wallets.`);
  }

  const bal = Number(input.initialBalance || 0).toFixed(4);
  const wallet: WalletDTO = {
    id: generateId(),
    workspaceId,
    name: input.name,
    type: input.type,
    currency: input.currency.toUpperCase(),
    initialBalance: bal,
    balance: bal,
    institution: input.institution ?? null,
    color: "#0F172A",
    icon: "landmark",
    isArchived: false,
    version: 1,
    updatedAt: new Date().toISOString(),
    deletedAt: null,
  };
  await db.wallets.add(wallet);
  return wallet;
}

export async function deleteWalletLocal(workspaceId: string, walletId: string) {
  await requireWorkspaceAccess(workspaceId, "admin");
  const db = getDb();
  await db.wallets.delete(walletId);
}

export async function listCategoriesLocal(workspaceId: string): Promise<CategoryDTO[]> {
  await requireWorkspaceAccess(workspaceId, "viewer");
  const db = getDb();
  return db.categories
    .where("workspaceId")
    .equals(workspaceId)
    .filter((c) => !c.deletedAt)
    .toArray();
}

// Transactions
export async function listTransactionsLocal(
  workspaceId: string,
  filters: {
    walletId?: string;
    categoryId?: string;
    type?: string;
    search?: string;
  } = {}
): Promise<{ total: number; transactions: TransactionDTO[] }> {
  await requireWorkspaceAccess(workspaceId, "viewer");
  const db = getDb();
  const all = await db.transactions
    .where("workspaceId")
    .equals(workspaceId)
    .filter((t) => !t.deletedAt)
    .reverse()
    .sortBy("occurredAt");

  const filtered = all.filter((t) => {
    if (filters.walletId && t.walletId !== filters.walletId && t.toWalletId !== filters.walletId) {
      return false;
    }
    if (filters.categoryId && t.categoryId !== filters.categoryId) return false;
    if (filters.type && t.type !== filters.type) return false;
    if (
      filters.search &&
      !`${t.merchant ?? ""} ${t.notes ?? ""}`
        .toLowerCase()
        .includes(filters.search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return { total: filtered.length, transactions: filtered };
}

export async function createTransactionLocal(
  workspaceId: string,
  input: {
    walletId: string;
    toWalletId?: string | null;
    categoryId?: string | null;
    type: TransactionType;
    amount: string;
    currency?: string;
    merchant?: string | null;
    notes?: string | null;
    occurredAt?: string;
    recurringRuleId?: string | null;
  }
): Promise<TransactionDTO> {
  const { user } = await requireWorkspaceAccess(workspaceId, "editor");
  const db = getDb();
  const ws = await db.workspaces.get(workspaceId);
  if (!ws) throw new Error("Workspace not found");

  const src = await db.wallets.get(input.walletId);
  if (!src) throw new Error("Source wallet not found");
  const dst =
    input.type === "transfer" && input.toWalletId
      ? await db.wallets.get(input.toWalletId)
      : undefined;
  if (input.type === "transfer" && (!dst || dst.id === src.id)) {
    throw new Error("Transfer requires a distinct destination wallet");
  }

  const usdRates = await getUsdRatesMapLocal();
  const txCurrency = (input.currency ?? src.currency).toUpperCase();
  const amtNum = Number(input.amount);
  const { convertedAmount: baseAmount, fxRate } = convertCurrency(
    amtNum,
    txCurrency,
    ws.baseCurrency,
    usdRates
  );

  const srcDelta = Number(
    convertCurrency(amtNum, txCurrency, src.currency, usdRates).convertedAmount
  );
  if (input.type === "expense") {
    await db.wallets.update(src.id, {
      balance: (Number(src.balance) - srcDelta).toFixed(4),
      updatedAt: new Date().toISOString(),
    });
  } else if (input.type === "income") {
    await db.wallets.update(src.id, {
      balance: (Number(src.balance) + srcDelta).toFixed(4),
      updatedAt: new Date().toISOString(),
    });
  } else if (dst) {
    const dstDelta = Number(
      convertCurrency(amtNum, txCurrency, dst.currency, usdRates).convertedAmount
    );
    await db.wallets.update(src.id, {
      balance: (Number(src.balance) - srcDelta).toFixed(4),
      updatedAt: new Date().toISOString(),
    });
    await db.wallets.update(dst.id, {
      balance: (Number(dst.balance) + dstDelta).toFixed(4),
      updatedAt: new Date().toISOString(),
    });
  }

  const nowIso = new Date().toISOString();
  const txRecord: TransactionDTO = {
    id: generateId(),
    workspaceId,
    walletId: input.walletId,
    toWalletId: input.type === "transfer" ? input.toWalletId ?? null : null,
    categoryId: input.type === "transfer" ? null : input.categoryId ?? null,
    createdById: user.id,
    type: input.type,
    amount: amtNum.toFixed(4),
    currency: txCurrency,
    baseAmount,
    fxRate,
    merchant: input.merchant ?? null,
    notes: input.notes ?? null,
    tags: [],
    occurredAt: input.occurredAt ?? nowIso,
    recurringRuleId: input.recurringRuleId ?? null,
    version: 1,
    updatedAt: nowIso,
    deletedAt: null,
  };

  await db.transactions.add(txRecord);

  // Evaluate local budget alerts
  if (txRecord.type === "expense") {
    const budgetsList = await listBudgetsLocal(workspaceId);
    for (const b of budgetsList) {
      if ((b.percentUsed ?? 0) >= 100) {
        await db.notifications.add({
          id: generateId(),
          userId: user.id,
          workspaceId,
          type: "budget_exceeded",
          title: `Budget exceeded: ${b.name}`,
          message: `Spending reached ${b.percentUsed}% of your ${b.amount} ${b.currency} budget.`,
          isRead: false,
          metadata: { budgetId: b.id },
          createdAt: nowIso,
        });
      } else if ((b.percentUsed ?? 0) >= b.alertThresholdPercent) {
        await db.notifications.add({
          id: generateId(),
          userId: user.id,
          workspaceId,
          type: "budget_threshold",
          title: `Budget alert: ${b.name}`,
          message: `You've used ${b.percentUsed}% of your ${b.name} budget.`,
          isRead: false,
          metadata: { budgetId: b.id },
          createdAt: nowIso,
        });
      }
    }
  }

  return txRecord;
}

export async function deleteTransactionLocal(workspaceId: string, txId: string) {
  await requireWorkspaceAccess(workspaceId, "editor");
  const db = getDb();
  const tx = await db.transactions.get(txId);
  if (!tx || tx.workspaceId !== workspaceId) return;

  const usdRates = await getUsdRatesMapLocal();
  const src = await db.wallets.get(tx.walletId);
  const dst = tx.toWalletId ? await db.wallets.get(tx.toWalletId) : undefined;
  const amt = Number(tx.amount);

  if (src) {
    const srcDelta = Number(
      convertCurrency(amt, tx.currency, src.currency, usdRates).convertedAmount
    );
    if (tx.type === "expense") {
      await db.wallets.update(src.id, {
        balance: (Number(src.balance) + srcDelta).toFixed(4),
      });
    } else if (tx.type === "income") {
      await db.wallets.update(src.id, {
        balance: (Number(src.balance) - srcDelta).toFixed(4),
      });
    } else if (dst) {
      const dstDelta = Number(
        convertCurrency(amt, tx.currency, dst.currency, usdRates).convertedAmount
      );
      await db.wallets.update(src.id, {
        balance: (Number(src.balance) + srcDelta).toFixed(4),
      });
      await db.wallets.update(dst.id, {
        balance: (Number(dst.balance) - dstDelta).toFixed(4),
      });
    }
  }

  await db.transactions.delete(txId);
}

export async function exportTransactionsCsvLocal(workspaceId: string): Promise<string> {
  const { user } = await requireWorkspaceAccess(workspaceId, "viewer");
  if (!PLAN_LIMITS[user.subscriptionTier].csvExport) {
    throw new Error("CSV export requires a Pro or Family+ plan.");
  }
  const db = getDb();
  const txs = await db.transactions
    .where("workspaceId")
    .equals(workspaceId)
    .filter((t) => !t.deletedAt)
    .reverse()
    .sortBy("occurredAt");
  const walletsMap = new Map(
    (await db.wallets.where("workspaceId").equals(workspaceId).toArray()).map((w) => [
      w.id,
      w.name,
    ])
  );
  const catMap = new Map(
    (await db.categories.where("workspaceId").equals(workspaceId).toArray()).map((c) => [
      c.id,
      c.name,
    ])
  );

  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = txs.map((t) =>
    [
      esc(t.occurredAt),
      esc(t.type),
      esc(walletsMap.get(t.walletId) ?? ""),
      esc(t.categoryId ? catMap.get(t.categoryId) ?? "Uncategorized" : "Uncategorized"),
      esc(t.merchant ?? ""),
      esc(t.amount),
      esc(t.currency),
      esc(t.baseAmount),
      esc(t.notes ?? ""),
    ].join(",")
  );
  return [
    "Date,Type,Wallet,Category,Merchant,Amount,Currency,BaseAmount,Notes",
    ...lines,
  ].join("\n");
}

// Attachments (stored offline in IndexedDB as Data URLs)
export async function listAttachmentsLocal(
  workspaceId: string,
  transactionId: string
): Promise<LocalAttachmentRecord[]> {
  await requireWorkspaceAccess(workspaceId, "viewer");
  const db = getDb();
  return db.attachments
    .where("transactionId")
    .equals(transactionId)
    .filter((a) => a.workspaceId === workspaceId)
    .toArray();
}

export async function uploadAttachmentLocal(
  workspaceId: string,
  transactionId: string,
  file: File
): Promise<LocalAttachmentRecord> {
  const { user } = await requireWorkspaceAccess(workspaceId, "editor");
  const db = getDb();

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });

  const record: LocalAttachmentRecord = {
    id: generateId(),
    workspaceId,
    transactionId,
    uploadedById: user.id,
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: file.size,
    storageKey: `indexeddb://${transactionId}/${file.name}`,
    dataUrl,
    createdAt: new Date().toISOString(),
  };
  await db.attachments.add(record);
  return record;
}

export async function deleteAttachmentLocal(workspaceId: string, attachmentId: string) {
  await requireWorkspaceAccess(workspaceId, "editor");
  const db = getDb();
  await db.attachments.delete(attachmentId);
}

// Budgets
function getPeriodStart(period: BudgetPeriod): number {
  const now = new Date();
  if (period === "weekly") {
    const day = now.getUTCDay();
    const diff = now.getUTCDate() - day + (day === 0 ? -6 : 1);
    return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), diff);
  }
  if (period === "yearly") {
    return Date.UTC(now.getUTCFullYear(), 0, 1);
  }
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
}

export async function listBudgetsLocal(workspaceId: string): Promise<BudgetDTO[]> {
  await requireWorkspaceAccess(workspaceId, "viewer");
  const db = getDb();
  const ws = await db.workspaces.get(workspaceId);
  const wsBase = ws?.baseCurrency ?? "USD";
  const usdRates = await getUsdRatesMapLocal();

  const rows = await db.budgets
    .where("workspaceId")
    .equals(workspaceId)
    .filter((b) => !b.deletedAt)
    .toArray();

  const txs = await db.transactions
    .where("workspaceId")
    .equals(workspaceId)
    .filter((t) => !t.deletedAt && t.type === "expense")
    .toArray();

  return rows.map((b) => {
    const startMs = getPeriodStart(b.period);
    const spentWsBase = txs
      .filter(
        (t) =>
          new Date(t.occurredAt).getTime() >= startMs &&
          (!b.categoryId || t.categoryId === b.categoryId)
      )
      .reduce((acc, t) => acc + Number(t.baseAmount), 0);

    const spent = convertCurrency(spentWsBase, wsBase, b.currency, usdRates).convertedAmount;
    const limit = Number(b.amount);
    const percentUsed = limit > 0 ? Math.round((Number(spent) / limit) * 100) : 0;
    return { ...b, spent: Number(spent).toFixed(2), percentUsed };
  });
}

export async function createBudgetLocal(
  workspaceId: string,
  input: {
    name: string;
    amount: string;
    currency: string;
    categoryId?: string | null;
    period: BudgetPeriod;
    alertThresholdPercent: number;
  }
): Promise<BudgetDTO> {
  const { user } = await requireWorkspaceAccess(workspaceId, "editor");
  const db = getDb();
  const count = await db.budgets.where("workspaceId").equals(workspaceId).count();
  const max = PLAN_LIMITS[user.subscriptionTier].maxBudgets;
  if (count >= max) {
    throw new Error(`Your ${user.subscriptionTier} plan supports up to ${max} budgets.`);
  }
  const record: BudgetDTO = {
    id: generateId(),
    workspaceId,
    categoryId: input.categoryId ?? null,
    name: input.name,
    amount: Number(input.amount).toFixed(4),
    currency: input.currency.toUpperCase(),
    period: input.period,
    alertThresholdPercent: input.alertThresholdPercent,
    rollover: false,
    spent: "0.00",
    percentUsed: 0,
    version: 1,
    updatedAt: new Date().toISOString(),
    deletedAt: null,
  };
  await db.budgets.add(record);
  return record;
}

export async function deleteBudgetLocal(workspaceId: string, budgetId: string) {
  await requireWorkspaceAccess(workspaceId, "admin");
  const db = getDb();
  await db.budgets.delete(budgetId);
}

// Goals
export async function listGoalsLocal(workspaceId: string): Promise<SavingsGoalDTO[]> {
  await requireWorkspaceAccess(workspaceId, "viewer");
  const db = getDb();
  return db.goals
    .where("workspaceId")
    .equals(workspaceId)
    .filter((g) => !g.deletedAt)
    .toArray();
}

export async function createGoalLocal(
  workspaceId: string,
  input: {
    name: string;
    targetAmount: string;
    currentAmount: string;
    currency: string;
    linkedWalletId?: string | null;
  }
): Promise<SavingsGoalDTO> {
  const { user } = await requireWorkspaceAccess(workspaceId, "editor");
  const db = getDb();
  const count = await db.goals.where("workspaceId").equals(workspaceId).count();
  const max = PLAN_LIMITS[user.subscriptionTier].maxGoals;
  if (count >= max) {
    throw new Error(`Your ${user.subscriptionTier} plan supports up to ${max} goals.`);
  }
  const target = Number(input.targetAmount);
  const current = Number(input.currentAmount || 0);
  const record: SavingsGoalDTO = {
    id: generateId(),
    workspaceId,
    linkedWalletId: input.linkedWalletId ?? null,
    name: input.name,
    targetAmount: target.toFixed(4),
    currentAmount: current.toFixed(4),
    currency: input.currency.toUpperCase(),
    deadline: null,
    color: "#059669",
    icon: "target",
    isCompleted: current >= target,
    version: 1,
    updatedAt: new Date().toISOString(),
    deletedAt: null,
  };
  await db.goals.add(record);
  return record;
}

export async function contributeGoalLocal(
  workspaceId: string,
  goalId: string,
  input: { amount: string; sourceWalletId?: string }
) {
  const { user } = await requireWorkspaceAccess(workspaceId, "editor");
  const db = getDb();
  const goal = await db.goals.get(goalId);
  if (!goal) throw new Error("Goal not found");

  if (input.sourceWalletId) {
    await createTransactionLocal(workspaceId, {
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
      notes: "Savings goal contribution",
    });
  }

  const next = Number(goal.currentAmount) + Number(input.amount);
  const reached = next >= Number(goal.targetAmount);
  await db.goals.update(goalId, {
    currentAmount: next.toFixed(4),
    isCompleted: reached,
    updatedAt: new Date().toISOString(),
  });
  await db.goalContributions.add({
    id: generateId(),
    goalId,
    userId: user.id,
    amount: Number(input.amount).toFixed(4),
    notes: null,
    createdAt: new Date().toISOString(),
  });
}

export async function deleteGoalLocal(workspaceId: string, goalId: string) {
  await requireWorkspaceAccess(workspaceId, "admin");
  const db = getDb();
  await db.goals.delete(goalId);
}

// Recurring Rules
function computeNextRun(currentIso: string, freq: RecurringFrequency): string {
  const d = new Date(currentIso);
  if (freq === "daily") d.setUTCDate(d.getUTCDate() + 1);
  if (freq === "weekly") d.setUTCDate(d.getUTCDate() + 7);
  if (freq === "biweekly") d.setUTCDate(d.getUTCDate() + 14);
  if (freq === "monthly") d.setUTCMonth(d.getUTCMonth() + 1);
  if (freq === "yearly") d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.toISOString();
}

export async function listRecurringLocal(workspaceId: string): Promise<RecurringRuleDTO[]> {
  await requireWorkspaceAccess(workspaceId, "viewer");
  const db = getDb();
  return db.recurringRules.where("workspaceId").equals(workspaceId).sortBy("nextRunAt");
}

export async function createRecurringLocal(
  workspaceId: string,
  input: {
    walletId: string;
    categoryId?: string | null;
    type: TransactionType;
    amount: string;
    currency: string;
    merchant?: string | null;
    frequency: RecurringFrequency;
    nextRunAt: string;
  }
) {
  const { user } = await requireWorkspaceAccess(workspaceId, "editor");
  const db = getDb();
  const rule: RecurringRuleDTO = {
    id: generateId(),
    workspaceId,
    walletId: input.walletId,
    toWalletId: null,
    categoryId: input.categoryId ?? null,
    createdById: user.id,
    type: input.type,
    amount: Number(input.amount).toFixed(4),
    currency: input.currency,
    merchant: input.merchant ?? null,
    notes: null,
    frequency: input.frequency,
    nextRunAt: input.nextRunAt,
    autoPost: true,
    isActive: true,
    lastRunAt: null,
    updatedAt: new Date().toISOString(),
  };
  await db.recurringRules.add(rule);
  return rule;
}

export async function runDueRecurringLocal(workspaceId: string): Promise<{ processed: number }> {
  await requireWorkspaceAccess(workspaceId, "editor");
  const db = getDb();
  const nowIso = new Date().toISOString();
  const rules = await db.recurringRules
    .where("workspaceId")
    .equals(workspaceId)
    .filter((r) => r.isActive && r.autoPost && r.nextRunAt <= nowIso)
    .toArray();

  for (const r of rules) {
    await createTransactionLocal(workspaceId, {
      walletId: r.walletId,
      toWalletId: r.toWalletId,
      categoryId: r.categoryId,
      type: r.type,
      amount: r.amount,
      currency: r.currency,
      merchant: r.merchant ?? "Recurring Payment",
      notes: `Auto-posted (${r.frequency})`,
      occurredAt: r.nextRunAt,
      recurringRuleId: r.id,
    });
    await db.recurringRules.update(r.id, {
      lastRunAt: nowIso,
      nextRunAt: computeNextRun(r.nextRunAt, r.frequency),
      updatedAt: nowIso,
    });
  }
  return { processed: rules.length };
}

export async function deleteRecurringLocal(workspaceId: string, ruleId: string) {
  await requireWorkspaceAccess(workspaceId, "admin");
  const db = getDb();
  await db.recurringRules.delete(ruleId);
}

// Analytics & Offline FX
export async function getAnalyticsLocal(workspaceId: string, months = 6) {
  await requireWorkspaceAccess(workspaceId, "viewer");
  const db = getDb();
  const ws = await db.workspaces.get(workspaceId);
  const baseCurrency = ws?.baseCurrency ?? "USD";
  const usdRates = await getUsdRatesMapLocal();

  const walletsList = await db.wallets
    .where("workspaceId")
    .equals(workspaceId)
    .filter((w) => !w.deletedAt && !w.isArchived)
    .toArray();

  let netWorth = 0;
  const walletDistribution = walletsList.map((w) => {
    const baseBalance = Number(
      convertCurrency(w.balance, w.currency, baseCurrency, usdRates).convertedAmount
    );
    netWorth += baseBalance;
    return {
      id: w.id,
      name: w.name,
      type: w.type,
      currency: w.currency,
      nativeBalance: Number(w.balance),
      baseBalance: Number(baseBalance.toFixed(2)),
      color: w.color,
    };
  });

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const lookbackStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1)
  );

  const [txs, cats, allUsers] = await Promise.all([
    db.transactions
      .where("workspaceId")
      .equals(workspaceId)
      .filter((t) => !t.deletedAt && new Date(t.occurredAt) >= lookbackStart)
      .toArray(),
    db.categories.where("workspaceId").equals(workspaceId).toArray(),
    db.users.toArray(),
  ]);

  const catMap = new Map(cats.map((c) => [c.id, c]));
  const userMap = new Map(allUsers.map((u) => [u.id, u.name]));

  const monthlyMap = new Map<
    string,
    { month: string; income: number; expense: number }
  >();
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    monthlyMap.set(key, {
      month: d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
      income: 0,
      expense: 0,
    });
  }

  let monthlyIncome = 0;
  let monthlyExpense = 0;
  const categoryTotals = new Map<string, { name: string; color: string; amount: number }>();
  const memberTotals = new Map<string, { userId: string; name: string; amount: number }>();
  const dailyTotals = new Map<string, number>();

  for (const t of txs) {
    const dt = new Date(t.occurredAt);
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
    const amt = Number(t.baseAmount);
    const bucket = monthlyMap.get(key);

    if (t.type === "income") {
      if (bucket) bucket.income += amt;
      if (dt >= monthStart) monthlyIncome += amt;
    } else if (t.type === "expense") {
      if (bucket) bucket.expense += amt;
      if (dt >= monthStart) {
        monthlyExpense += amt;
        const cat = t.categoryId ? catMap.get(t.categoryId) : null;
        const catKey = t.categoryId ?? "uncategorized";
        const prevCat = categoryTotals.get(catKey) ?? {
          name: cat?.name ?? "Uncategorized",
          color: cat?.color ?? "#64748B",
          amount: 0,
        };
        prevCat.amount += amt;
        categoryTotals.set(catKey, prevCat);

        const prevMem = memberTotals.get(t.createdById) ?? {
          userId: t.createdById,
          name: userMap.get(t.createdById) ?? "Member",
          amount: 0,
        };
        prevMem.amount += amt;
        memberTotals.set(t.createdById, prevMem);

        const dayKey = t.occurredAt.slice(0, 10);
        dailyTotals.set(dayKey, (dailyTotals.get(dayKey) ?? 0) + amt);
      }
    }
  }

  return {
    baseCurrency,
    summary: {
      netWorth: Number(netWorth.toFixed(2)),
      monthlyIncome: Number(monthlyIncome.toFixed(2)),
      monthlyExpense: Number(monthlyExpense.toFixed(2)),
      monthlyNet: Number((monthlyIncome - monthlyExpense).toFixed(2)),
      savingsRate:
        monthlyIncome > 0
          ? Number((((monthlyIncome - monthlyExpense) / monthlyIncome) * 100).toFixed(1))
          : 0,
    },
    cashflowSeries: Array.from(monthlyMap.values()).map((b) => ({
      month: b.month,
      income: Number(b.income.toFixed(2)),
      expense: Number(b.expense.toFixed(2)),
      net: Number((b.income - b.expense).toFixed(2)),
    })),
    categoryBreakdown: Array.from(categoryTotals.values())
      .sort((a, b) => b.amount - a.amount)
      .map((c) => ({
        ...c,
        amount: Number(c.amount.toFixed(2)),
        sharePercent:
          monthlyExpense > 0
            ? Number(((c.amount / monthlyExpense) * 100).toFixed(1))
            : 0,
      })),
    memberBreakdown: Array.from(memberTotals.values()).map((m) => ({
      ...m,
      amount: Number(m.amount.toFixed(2)),
    })),
    walletDistribution,
    dailySpendTrend: Array.from(dailyTotals.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, amount]) => ({ date, amount: Number(amount.toFixed(2)) })),
  };
}

export async function listFxRatesLocal() {
  await ensureLocalSeeded();
  const db = getDb();
  const rates = await db.exchangeRates.toArray();
  return { supportedCurrencies: SUPPORTED_CURRENCIES, rates };
}

export async function convertCurrencyLocal(
  amount: string,
  from: string,
  to: string
) {
  const rates = await getUsdRatesMapLocal();
  return convertCurrency(amount, from, to, rates);
}

export async function overrideFxRateLocal(code: string, rateFromUsd: number) {
  const db = getDb();
  await db.exchangeRates.put({
    code: code.toUpperCase(),
    rateFromUsd: rateFromUsd.toFixed(6),
    source: "manual-offline",
    updatedAt: new Date().toISOString(),
  });
}

// Notifications & Subscriptions
export async function listNotificationsLocal(): Promise<{
  unreadCount: number;
  notifications: NotificationDTO[];
}> {
  const { user } = await requireSessionUser();
  const db = getDb();
  const list = await db.notifications
    .where("userId")
    .equals(user.id)
    .reverse()
    .sortBy("createdAt");
  return {
    unreadCount: list.filter((n) => !n.isRead).length,
    notifications: list,
  };
}

export async function markAllNotificationsReadLocal() {
  const { user } = await requireSessionUser();
  const db = getDb();
  const list = await db.notifications.where("userId").equals(user.id).toArray();
  for (const n of list) {
    if (!n.isRead) await db.notifications.update(n.id, { isRead: true });
  }
}

export async function getSubscriptionLocal(): Promise<{
  subscription: SubscriptionDTO;
  catalog: typeof PLAN_CATALOG;
}> {
  const { user } = await requireSessionUser();
  const db = getDb();
  const sub = await db.subscriptions.where("userId").equals(user.id).first();
  const tier = sub?.tier ?? user.subscriptionTier;
  return {
    subscription: {
      id: sub?.id ?? generateId(),
      userId: user.id,
      tier,
      status: sub?.status ?? "active",
      billingCycle: sub?.billingCycle ?? "monthly",
      currentPeriodEnd: sub?.currentPeriodEnd ?? null,
      cancelAtPeriodEnd: sub?.cancelAtPeriodEnd ?? false,
      limits: PLAN_LIMITS[tier],
    },
    catalog: PLAN_CATALOG,
  };
}

export async function changeSubscriptionLocal(
  tier: SubscriptionTier,
  billingCycle: "monthly" | "yearly"
) {
  const { user } = await requireSessionUser();
  const db = getDb();
  await db.users.update(user.id, { subscriptionTier: tier });
  const sub = await db.subscriptions.where("userId").equals(user.id).first();
  if (sub) {
    await db.subscriptions.update(sub.id, { tier, billingCycle });
  }
  return getSubscriptionLocal();
}

// Admin
export async function getAdminOverviewLocal() {
  const { user } = await requireSessionUser();
  if (!user.isSystemAdmin) throw new Error("Admin privileges required");
  const db = getDb();
  const [usersList, workspacesCount, txCount, sessionsCount, attList, flags] =
    await Promise.all([
      db.users.toArray(),
      db.workspaces.count(),
      db.transactions.count(),
      db.sessions.count(),
      db.attachments.toArray(),
      db.featureFlags.toArray(),
    ]);

  return {
    metrics: {
      totalUsers: usersList.length,
      totalWorkspaces: workspacesCount,
      totalTransactions: txCount,
      activeSessions: sessionsCount,
      attachmentBytes: attList.reduce((a, b) => a + b.sizeBytes, 0),
      attachmentFiles: attList.length,
    },
    health: {
      database: "IndexedDB (Local)",
      cache: "In-Memory",
      storage: "Local Blob Vault",
    },
    users: usersList.map(stripPassword),
    flags,
  };
}

export async function adminUpdateUserLocal(
  targetUserId: string,
  updates: Partial<{ isSuspended: boolean; subscriptionTier: SubscriptionTier }>
) {
  const { user } = await requireSessionUser();
  if (!user.isSystemAdmin) throw new Error("Admin privileges required");
  const db = getDb();
  await db.users.update(targetUserId, updates);
  if (updates.subscriptionTier) {
    const sub = await db.subscriptions.where("userId").equals(targetUserId).first();
    if (sub) await db.subscriptions.update(sub.id, { tier: updates.subscriptionTier });
  }
}

export async function toggleFeatureFlagLocal(key: string, enabled: boolean) {
  const { user } = await requireSessionUser();
  if (!user.isSystemAdmin) throw new Error("Admin privileges required");
  const db = getDb();
  await db.featureFlags.update(key, { enabled });
}
