import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Enums
export const workspaceTypeEnum = pgEnum("workspace_type", [
  "personal",
  "family",
]);
export const memberRoleEnum = pgEnum("member_role", [
  "owner",
  "admin",
  "editor",
  "viewer",
]);
export const walletTypeEnum = pgEnum("wallet_type", [
  "cash",
  "checking",
  "savings",
  "credit_card",
  "investment",
  "family_shared",
]);
export const transactionTypeEnum = pgEnum("transaction_type", [
  "expense",
  "income",
  "transfer",
]);
export const categoryTypeEnum = pgEnum("category_type", ["expense", "income"]);
export const budgetPeriodEnum = pgEnum("budget_period", [
  "weekly",
  "monthly",
  "yearly",
]);
export const recurringFrequencyEnum = pgEnum("recurring_frequency", [
  "daily",
  "weekly",
  "biweekly",
  "monthly",
  "yearly",
]);
export const subscriptionTierEnum = pgEnum("subscription_tier", [
  "free",
  "pro",
  "family_plus",
]);
export const subscriptionStatusEnum = pgEnum("subscription_status", [
  "active",
  "trialing",
  "past_due",
  "canceled",
]);
export const invitationStatusEnum = pgEnum("invitation_status", [
  "pending",
  "accepted",
  "rejected",
  "revoked",
  "expired",
]);
export const notificationTypeEnum = pgEnum("notification_type", [
  "budget_threshold",
  "budget_exceeded",
  "family_invite",
  "recurring_posted",
  "goal_milestone",
  "subscription_update",
  "system",
]);

// Users
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey(),
    email: text("email").notNull(),
    passwordHash: text("password_hash"),
    googleId: text("google_id"),
    name: text("name").notNull(),
    avatarUrl: text("avatar_url"),
    baseCurrency: text("base_currency").notNull().default("USD"),
    locale: text("locale").notNull().default("en-US"),
    timezone: text("timezone").notNull().default("UTC"),
    emailVerified: boolean("email_verified").notNull().default(false),
    isSystemAdmin: boolean("is_system_admin").notNull().default(false),
    isSuspended: boolean("is_suspended").notNull().default(false),
    subscriptionTier: subscriptionTierEnum("subscription_tier")
      .notNull()
      .default("free"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("users_email_unique_idx").on(table.email),
    uniqueIndex("users_google_id_unique_idx").on(table.googleId),
  ]
);

// Sessions (Device/session management + HTTP-only session tokens)
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    userAgent: text("user_agent").notNull().default("Unknown"),
    ipAddress: text("ip_address").notNull().default("0.0.0.0"),
    deviceLabel: text("device_label").notNull().default("Web Browser"),
    lastActiveAt: timestamp("last_active_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("sessions_token_hash_idx").on(table.tokenHash),
    index("sessions_user_id_idx").on(table.userId),
    index("sessions_expires_at_idx").on(table.expiresAt),
  ]
);

// Auth tokens (email verification & password reset)
export const authTokens = pgTable(
  "auth_tokens",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: text("purpose").notNull(), // "email_verify" | "password_reset"
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("auth_tokens_hash_idx").on(table.tokenHash),
    index("auth_tokens_user_id_idx").on(table.userId),
  ]
);

// Subscriptions
export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tier: subscriptionTierEnum("tier").notNull().default("free"),
    status: subscriptionStatusEnum("status").notNull().default("active"),
    billingCycle: text("billing_cycle").notNull().default("monthly"),
    stripeCustomerId: text("stripe_customer_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex("subscriptions_user_id_idx").on(table.userId)]
);

// Workspaces (Personal & Family)
export const workspaces = pgTable(
  "workspaces",
  {
    id: uuid("id").primaryKey(),
    name: text("name").notNull(),
    type: workspaceTypeEnum("type").notNull(),
    baseCurrency: text("base_currency").notNull().default("USD"),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("workspaces_owner_id_idx").on(table.ownerId)]
);

// Workspace Members
export const workspaceMembers = pgTable(
  "workspace_members",
  {
    id: uuid("id").primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: memberRoleEnum("role").notNull().default("editor"),
    joinedAt: timestamp("joined_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("workspace_members_ws_user_idx").on(
      table.workspaceId,
      table.userId
    ),
    index("workspace_members_user_id_idx").on(table.userId),
  ]
);

// Family Invitations
export const invitations = pgTable(
  "invitations",
  {
    id: uuid("id").primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    invitedById: uuid("invited_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: memberRoleEnum("role").notNull().default("editor"),
    status: invitationStatusEnum("status").notNull().default("pending"),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("invitations_token_hash_idx").on(table.tokenHash),
    index("invitations_workspace_id_idx").on(table.workspaceId),
    index("invitations_email_status_idx").on(table.email, table.status),
    index("invitations_invited_by_idx").on(table.invitedById),
  ]
);

// Wallets
export const wallets = pgTable(
  "wallets",
  {
    id: uuid("id").primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: walletTypeEnum("type").notNull(),
    currency: text("currency").notNull().default("USD"),
    initialBalance: numeric("initial_balance", { precision: 19, scale: 4 })
      .notNull()
      .default("0.0000"),
    balance: numeric("balance", { precision: 19, scale: 4 })
      .notNull()
      .default("0.0000"),
    institution: text("institution"),
    color: text("color").notNull().default("#0F172A"),
    icon: text("icon").notNull().default("wallet"),
    isArchived: boolean("is_archived").notNull().default(false),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("wallets_workspace_id_idx").on(table.workspaceId),
    index("wallets_ws_updated_idx").on(table.workspaceId, table.updatedAt),
  ]
);

// Categories
export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: categoryTypeEnum("type").notNull(),
    color: text("color").notNull().default("#475569"),
    icon: text("icon").notNull().default("tag"),
    isDefault: boolean("is_default").notNull().default(false),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("categories_workspace_id_idx").on(table.workspaceId),
    index("categories_ws_updated_idx").on(table.workspaceId, table.updatedAt),
  ]
);

// Recurring Rules
export const recurringRules = pgTable(
  "recurring_rules",
  {
    id: uuid("id").primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    walletId: uuid("wallet_id")
      .notNull()
      .references(() => wallets.id, { onDelete: "cascade" }),
    toWalletId: uuid("to_wallet_id").references(() => wallets.id, {
      onDelete: "set null",
    }),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    createdById: uuid("created_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: transactionTypeEnum("type").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    currency: text("currency").notNull().default("USD"),
    merchant: text("merchant"),
    notes: text("notes"),
    frequency: recurringFrequencyEnum("frequency").notNull(),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }).notNull(),
    autoPost: boolean("auto_post").notNull().default(true),
    isActive: boolean("is_active").notNull().default(true),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("recurring_workspace_id_idx").on(table.workspaceId),
    index("recurring_due_idx").on(table.isActive, table.nextRunAt),
    index("recurring_wallet_id_idx").on(table.walletId),
    index("recurring_to_wallet_id_idx").on(table.toWalletId),
    index("recurring_category_id_idx").on(table.categoryId),
    index("recurring_created_by_idx").on(table.createdById),
  ]
);

// Transactions
export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    walletId: uuid("wallet_id")
      .notNull()
      .references(() => wallets.id, { onDelete: "cascade" }),
    toWalletId: uuid("to_wallet_id").references(() => wallets.id, {
      onDelete: "set null",
    }),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    createdById: uuid("created_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    recurringRuleId: uuid("recurring_rule_id").references(
      () => recurringRules.id,
      { onDelete: "set null" }
    ),
    type: transactionTypeEnum("type").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    currency: text("currency").notNull(),
    baseAmount: numeric("base_amount", { precision: 19, scale: 4 }).notNull(),
    fxRate: numeric("fx_rate", { precision: 19, scale: 6 })
      .notNull()
      .default("1.000000"),
    merchant: text("merchant"),
    notes: text("notes"),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("transactions_ws_occurred_idx").on(
      table.workspaceId,
      table.occurredAt
    ),
    index("transactions_ws_updated_idx").on(table.workspaceId, table.updatedAt),
    index("transactions_wallet_id_idx").on(table.walletId),
    index("transactions_to_wallet_id_idx").on(table.toWalletId),
    index("transactions_category_id_idx").on(table.categoryId),
    index("transactions_created_by_idx").on(table.createdById),
    index("transactions_recurring_rule_idx").on(table.recurringRuleId),
  ]
);

// Budgets
export const budgets = pgTable(
  "budgets",
  {
    id: uuid("id").primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    currency: text("currency").notNull().default("USD"),
    period: budgetPeriodEnum("period").notNull().default("monthly"),
    alertThresholdPercent: integer("alert_threshold_percent")
      .notNull()
      .default(80),
    rollover: boolean("rollover").notNull().default(false),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("budgets_workspace_id_idx").on(table.workspaceId),
    index("budgets_category_id_idx").on(table.categoryId),
    index("budgets_ws_updated_idx").on(table.workspaceId, table.updatedAt),
  ]
);

// Savings Goals
export const savingsGoals = pgTable(
  "savings_goals",
  {
    id: uuid("id").primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    linkedWalletId: uuid("linked_wallet_id").references(() => wallets.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    targetAmount: numeric("target_amount", { precision: 19, scale: 4 }).notNull(),
    currentAmount: numeric("current_amount", { precision: 19, scale: 4 })
      .notNull()
      .default("0.0000"),
    currency: text("currency").notNull().default("USD"),
    deadline: timestamp("deadline", { withTimezone: true }),
    color: text("color").notNull().default("#059669"),
    icon: text("icon").notNull().default("target"),
    isCompleted: boolean("is_completed").notNull().default(false),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("savings_goals_workspace_id_idx").on(table.workspaceId),
    index("savings_goals_linked_wallet_idx").on(table.linkedWalletId),
    index("savings_goals_ws_updated_idx").on(table.workspaceId, table.updatedAt),
  ]
);

// Goal Contributions
export const goalContributions = pgTable(
  "goal_contributions",
  {
    id: uuid("id").primaryKey(),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => savingsGoals.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    transactionId: uuid("transaction_id").references(() => transactions.id, {
      onDelete: "set null",
    }),
    amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("goal_contributions_goal_id_idx").on(table.goalId),
    index("goal_contributions_user_id_idx").on(table.userId),
    index("goal_contributions_tx_id_idx").on(table.transactionId),
  ]
);

// Exchange Rates (1 USD = rate units of target currency)
export const exchangeRates = pgTable(
  "exchange_rates",
  {
    code: text("code").primaryKey(),
    rateFromUsd: numeric("rate_from_usd", { precision: 19, scale: 6 }).notNull(),
    source: text("source").notNull().default("seed"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  }
);

// Notifications
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    workspaceId: uuid("workspace_id").references(() => workspaces.id, {
      onDelete: "cascade",
    }),
    type: notificationTypeEnum("type").notNull(),
    title: text("title").notNull(),
    message: text("message").notNull(),
    isRead: boolean("is_read").notNull().default(false),
    metadata: jsonb("metadata").$type<Record<string, unknown> | null>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("notifications_user_read_created_idx").on(
      table.userId,
      table.isRead,
      table.createdAt
    ),
    index("notifications_workspace_id_idx").on(table.workspaceId),
  ]
);

// Attachments (Receipt uploads)
export const attachments = pgTable(
  "attachments",
  {
    id: uuid("id").primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    uploadedById: uuid("uploaded_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    storageKey: text("storage_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("attachments_workspace_id_idx").on(table.workspaceId),
    index("attachments_transaction_id_idx").on(table.transactionId),
    index("attachments_uploaded_by_idx").on(table.uploadedById),
  ]
);

// Sync Idempotency Log
export const syncIdempotency = pgTable(
  "sync_idempotency",
  {
    id: uuid("id").primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    idempotencyKey: text("idempotency_key").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    resultVersion: integer("result_version").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("sync_idempotency_ws_key_idx").on(
      table.workspaceId,
      table.idempotencyKey
    ),
  ]
);

// Audit Logs
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey(),
    workspaceId: uuid("workspace_id").references(() => workspaces.id, {
      onDelete: "cascade",
    }),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown> | null>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("audit_logs_ws_created_idx").on(table.workspaceId, table.createdAt),
    index("audit_logs_user_id_idx").on(table.userId),
  ]
);

// System Feature Flags (Admin)
export const featureFlags = pgTable("feature_flags", {
  key: text("key").primaryKey(),
  enabled: boolean("enabled").notNull().default(true),
  description: text("description").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
