export type WorkspaceType = "personal" | "family";
export type MemberRole = "owner" | "admin" | "editor" | "viewer";
export type WalletType =
  | "cash"
  | "checking"
  | "savings"
  | "credit_card"
  | "investment"
  | "family_shared";
export type TransactionType = "expense" | "income" | "transfer";
export type CategoryType = "expense" | "income";
export type BudgetPeriod = "weekly" | "monthly" | "yearly";
export type RecurringFrequency =
  | "daily"
  | "weekly"
  | "biweekly"
  | "monthly"
  | "yearly";
export type SubscriptionTier = "free" | "pro" | "family_plus";
export type SubscriptionStatus =
  | "active"
  | "trialing"
  | "past_due"
  | "canceled";
export type InvitationStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "revoked"
  | "expired";
export type NotificationType =
  | "budget_threshold"
  | "budget_exceeded"
  | "family_invite"
  | "recurring_posted"
  | "goal_milestone"
  | "subscription_update"
  | "system";
export type SyncEntityType =
  | "wallet"
  | "category"
  | "transaction"
  | "budget"
  | "goal";
export type SyncOperation = "create" | "update" | "delete";

export interface UserDTO {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  baseCurrency: string;
  locale: string;
  timezone: string;
  emailVerified: boolean;
  isSystemAdmin: boolean;
  isSuspended: boolean;
  subscriptionTier: SubscriptionTier;
  createdAt: string;
}

export interface WorkspaceDTO {
  id: string;
  name: string;
  type: WorkspaceType;
  baseCurrency: string;
  ownerId: string;
  role: MemberRole;
  memberCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMemberDTO {
  id: string;
  workspaceId: string;
  userId: string;
  role: MemberRole;
  userName: string;
  userEmail: string;
  avatarUrl: string | null;
  joinedAt: string;
}

export interface InvitationDTO {
  id: string;
  workspaceId: string;
  workspaceName: string;
  inviterName: string;
  email: string;
  role: MemberRole;
  status: InvitationStatus;
  token?: string;
  expiresAt: string;
  createdAt: string;
}

export interface WalletDTO {
  id: string;
  workspaceId: string;
  name: string;
  type: WalletType;
  currency: string;
  balance: string;
  initialBalance: string;
  institution: string | null;
  color: string;
  icon: string;
  isArchived: boolean;
  version: number;
  updatedAt: string;
  deletedAt: string | null;
}

export interface CategoryDTO {
  id: string;
  workspaceId: string;
  name: string;
  type: CategoryType;
  color: string;
  icon: string;
  isDefault: boolean;
  version: number;
  updatedAt: string;
  deletedAt: string | null;
}

export interface TransactionDTO {
  id: string;
  workspaceId: string;
  walletId: string;
  toWalletId: string | null;
  categoryId: string | null;
  createdById: string;
  type: TransactionType;
  amount: string;
  currency: string;
  baseAmount: string;
  fxRate: string;
  merchant: string | null;
  notes: string | null;
  tags: string[];
  occurredAt: string;
  recurringRuleId: string | null;
  attachmentCount?: number;
  version: number;
  updatedAt: string;
  deletedAt: string | null;
}

export interface BudgetDTO {
  id: string;
  workspaceId: string;
  categoryId: string | null;
  name: string;
  amount: string;
  currency: string;
  period: BudgetPeriod;
  alertThresholdPercent: number;
  rollover: boolean;
  spent?: string;
  percentUsed?: number;
  version: number;
  updatedAt: string;
  deletedAt: string | null;
}

export interface SavingsGoalDTO {
  id: string;
  workspaceId: string;
  linkedWalletId: string | null;
  name: string;
  targetAmount: string;
  currentAmount: string;
  currency: string;
  deadline: string | null;
  color: string;
  icon: string;
  isCompleted: boolean;
  version: number;
  updatedAt: string;
  deletedAt: string | null;
}

export interface RecurringRuleDTO {
  id: string;
  workspaceId: string;
  walletId: string;
  toWalletId: string | null;
  categoryId: string | null;
  createdById: string;
  type: TransactionType;
  amount: string;
  currency: string;
  merchant: string | null;
  notes: string | null;
  frequency: RecurringFrequency;
  nextRunAt: string;
  autoPost: boolean;
  isActive: boolean;
  lastRunAt: string | null;
  updatedAt: string;
}

export interface NotificationDTO {
  id: string;
  userId: string;
  workspaceId: string | null;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface AttachmentDTO {
  id: string;
  workspaceId: string;
  transactionId: string;
  uploadedById: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  createdAt: string;
}

export interface SubscriptionDTO {
  id: string;
  userId: string;
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  billingCycle: "monthly" | "yearly";
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  limits: PlanLimits;
}

export interface PlanLimits {
  maxWallets: number;
  maxFamilyWorkspaces: number;
  maxFamilyMembers: number;
  maxBudgets: number;
  maxGoals: number;
  maxAttachmentMb: number;
  csvExport: boolean;
  autoFxSync: boolean;
}

export interface SyncMutation {
  idempotencyKey: string;
  entityType: SyncEntityType;
  entityId: string;
  operation: SyncOperation;
  payload: Record<string, unknown>;
  clientTimestamp: string;
  expectedVersion?: number;
}

export interface SyncPushResult {
  applied: Array<{ idempotencyKey: string; entityId: string; version: number }>;
  conflicts: Array<{
    idempotencyKey: string;
    entityId: string;
    reason: string;
    serverRecord?: unknown;
  }>;
  serverTime: string;
}

export interface SyncPullResponse {
  serverTime: string;
  workspaces: WorkspaceDTO[];
  wallets: WalletDTO[];
  categories: CategoryDTO[];
  transactions: TransactionDTO[];
  budgets: BudgetDTO[];
  goals: SavingsGoalDTO[];
}
