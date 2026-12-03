import { z } from "zod";

export const currencyCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Must be a 3-letter ISO currency code");

export const positiveAmountStringSchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => /^\d+(\.\d{1,4})?$/.test(v) && Number(v) > 0, {
    message: "Amount must be a positive number with up to 4 decimal places",
  });

export const signedAmountStringSchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => /^-?\d+(\.\d{1,4})?$/.test(v) && Number.isFinite(Number(v)), {
    message: "Amount must be a valid decimal number",
  });

// Auth & User Schemas
export const registerSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128),
  name: z.string().trim().min(2).max(80),
  baseCurrency: currencyCodeSchema.default("USD"),
});

export const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(16),
  password: z.string().min(8).max(128),
});

export const verifyEmailSchema = z.object({
  token: z.string().min(16),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  baseCurrency: currencyCodeSchema.optional(),
  locale: z.string().trim().min(2).max(20).optional(),
  timezone: z.string().trim().min(2).max(60).optional(),
  avatarUrl: z.string().url().nullable().optional(),
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1),
});

// Workspace & Family Schemas
export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  type: z.enum(["personal", "family"]).default("family"),
  baseCurrency: currencyCodeSchema.default("USD"),
});

export const updateWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  baseCurrency: currencyCodeSchema.optional(),
});

export const inviteMemberSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  role: z.enum(["admin", "editor", "viewer"]).default("editor"),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(["admin", "editor", "viewer"]),
});

// Wallet Schemas
export const createWalletSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(80),
  type: z.enum([
    "cash",
    "checking",
    "savings",
    "credit_card",
    "investment",
    "family_shared",
  ]),
  currency: currencyCodeSchema.default("USD"),
  initialBalance: signedAmountStringSchema.default("0"),
  institution: z.string().trim().max(80).nullable().optional(),
  color: z.string().trim().max(32).default("#0F172A"),
  icon: z.string().trim().max(40).default("wallet"),
});

export const updateWalletSchema = createWalletSchema.partial().extend({
  isArchived: z.boolean().optional(),
});

// Category Schemas
export const createCategorySchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(60),
  type: z.enum(["expense", "income"]),
  color: z.string().trim().max(32).default("#475569"),
  icon: z.string().trim().max(40).default("tag"),
});

export const updateCategorySchema = createCategorySchema.partial();

const optionalUuidSchema = z.preprocess(
  (v) => (v === "" ? null : v),
  z.string().uuid().nullable().optional()
);

// Transaction Schemas
export const createTransactionSchema = z
  .object({
    id: z.string().uuid().optional(),
    walletId: z.string().uuid(),
    toWalletId: optionalUuidSchema,
    categoryId: optionalUuidSchema,
    type: z.enum(["expense", "income", "transfer"]),
    amount: positiveAmountStringSchema,
    currency: currencyCodeSchema.optional(),
    merchant: z.string().trim().max(120).nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    tags: z.array(z.string().trim().max(32)).max(10).default([]),
    occurredAt: z.string().datetime().optional(),
  })
  .refine(
    (data) => {
      if (data.type === "transfer") {
        return Boolean(data.toWalletId) && data.toWalletId !== data.walletId;
      }
      return true;
    },
    {
      message: "Transfer transactions require a distinct destination wallet",
      path: ["toWalletId"],
    }
  );

export const updateTransactionSchema = z.object({
  walletId: z.string().uuid().optional(),
  toWalletId: z.string().uuid().nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  type: z.enum(["expense", "income", "transfer"]).optional(),
  amount: positiveAmountStringSchema.optional(),
  currency: currencyCodeSchema.optional(),
  merchant: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  tags: z.array(z.string().trim().max(32)).max(10).optional(),
  occurredAt: z.string().datetime().optional(),
});

// Budget Schemas
export const createBudgetSchema = z.object({
  id: z.string().uuid().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1).max(80),
  amount: positiveAmountStringSchema,
  currency: currencyCodeSchema.default("USD"),
  period: z.enum(["weekly", "monthly", "yearly"]).default("monthly"),
  alertThresholdPercent: z.number().int().min(10).max(100).default(80),
  rollover: z.boolean().default(false),
});

export const updateBudgetSchema = createBudgetSchema.partial();

// Savings Goal Schemas
export const createGoalSchema = z.object({
  id: z.string().uuid().optional(),
  linkedWalletId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1).max(80),
  targetAmount: positiveAmountStringSchema,
  currentAmount: signedAmountStringSchema.default("0"),
  currency: currencyCodeSchema.default("USD"),
  deadline: z.string().datetime().nullable().optional(),
  color: z.string().trim().max(32).default("#059669"),
  icon: z.string().trim().max(40).default("target"),
});

export const updateGoalSchema = createGoalSchema.partial().extend({
  isCompleted: z.boolean().optional(),
});

export const contributeGoalSchema = z.object({
  amount: positiveAmountStringSchema,
  sourceWalletId: z.string().uuid().optional(),
  notes: z.string().trim().max(240).optional(),
});

// Recurring Rule Schemas
export const createRecurringSchema = z.object({
  walletId: z.string().uuid(),
  toWalletId: z.string().uuid().nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  type: z.enum(["expense", "income", "transfer"]),
  amount: positiveAmountStringSchema,
  currency: currencyCodeSchema.default("USD"),
  merchant: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  frequency: z.enum(["daily", "weekly", "biweekly", "monthly", "yearly"]),
  nextRunAt: z.string().datetime(),
  autoPost: z.boolean().default(true),
});

export const updateRecurringSchema = createRecurringSchema.partial().extend({
  isActive: z.boolean().optional(),
});

// Offline Sync Schemas
export const syncMutationSchema = z.object({
  idempotencyKey: z.string().min(8).max(128),
  entityType: z.enum(["wallet", "category", "transaction", "budget", "goal"]),
  entityId: z.string().uuid(),
  operation: z.enum(["create", "update", "delete"]),
  payload: z.record(z.unknown()),
  clientTimestamp: z.string().datetime(),
  expectedVersion: z.number().int().positive().optional(),
});

export const syncPushSchema = z.object({
  workspaceId: z.string().uuid(),
  mutations: z.array(syncMutationSchema).max(200),
});

// Subscription Schemas
export const changeSubscriptionSchema = z.object({
  tier: z.enum(["free", "pro", "family_plus"]),
  billingCycle: z.enum(["monthly", "yearly"]).default("monthly"),
});

// Admin Schemas
export const adminUpdateUserSchema = z.object({
  isSuspended: z.boolean().optional(),
  subscriptionTier: z.enum(["free", "pro", "family_plus"]).optional(),
  isSystemAdmin: z.boolean().optional(),
});
