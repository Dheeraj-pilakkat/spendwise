import type {
  AttachmentDTO,
  BudgetDTO,
  CategoryDTO,
  InvitationDTO,
  MemberRole,
  NotificationDTO,
  RecurringRuleDTO,
  SavingsGoalDTO,
  SubscriptionTier,
  TransactionDTO,
  UserDTO,
  WalletDTO,
  WorkspaceDTO,
  WorkspaceMemberDTO,
} from "@spendwise/types";
import Dexie, { type Table } from "dexie";

export interface LocalUserRecord extends UserDTO {
  passwordHash: string;
}

export interface LocalSessionRecord {
  id: string;
  userId: string;
  deviceLabel: string;
  ipAddress: string;
  lastActiveAt: string;
  createdAt: string;
}

export interface LocalWorkspaceRecord extends Omit<WorkspaceDTO, "role" | "memberCount"> {}

export interface LocalWorkspaceMemberRecord {
  id: string;
  workspaceId: string;
  userId: string;
  role: MemberRole;
  joinedAt: string;
}

export interface LocalExchangeRateRecord {
  code: string;
  rateFromUsd: string;
  source: string;
  updatedAt: string;
}

export interface LocalAttachmentRecord extends AttachmentDTO {
  dataUrl: string;
}

export interface LocalAuditLogRecord {
  id: string;
  workspaceId: string;
  userId: string;
  userName: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
}

export interface LocalFeatureFlagRecord {
  key: string;
  enabled: boolean;
  description: string;
}

export interface LocalSubscriptionRecord {
  id: string;
  userId: string;
  tier: SubscriptionTier;
  status: "active" | "trialing" | "past_due" | "canceled";
  billingCycle: "monthly" | "yearly";
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
}

export interface LocalGoalContributionRecord {
  id: string;
  goalId: string;
  userId: string;
  amount: string;
  notes: string | null;
  createdAt: string;
}

export class SpendWiseLocalDB extends Dexie {
  users!: Table<LocalUserRecord, string>;
  sessions!: Table<LocalSessionRecord, string>;
  workspaces!: Table<LocalWorkspaceRecord, string>;
  workspaceMembers!: Table<LocalWorkspaceMemberRecord, string>;
  invitations!: Table<InvitationDTO, string>;
  wallets!: Table<WalletDTO, string>;
  categories!: Table<CategoryDTO, string>;
  transactions!: Table<TransactionDTO, string>;
  budgets!: Table<BudgetDTO, string>;
  goals!: Table<SavingsGoalDTO, string>;
  goalContributions!: Table<LocalGoalContributionRecord, string>;
  recurringRules!: Table<RecurringRuleDTO, string>;
  exchangeRates!: Table<LocalExchangeRateRecord, string>;
  notifications!: Table<NotificationDTO, string>;
  attachments!: Table<LocalAttachmentRecord, string>;
  auditLogs!: Table<LocalAuditLogRecord, string>;
  subscriptions!: Table<LocalSubscriptionRecord, string>;
  featureFlags!: Table<LocalFeatureFlagRecord, string>;

  constructor() {
    super("spendwise_fully_offline_v1");
    this.version(1).stores({
      users: "id, email",
      sessions: "id, userId",
      workspaces: "id, type, ownerId",
      workspaceMembers: "id, workspaceId, userId, [workspaceId+userId]",
      invitations: "id, workspaceId, email, status",
      wallets: "id, workspaceId",
      categories: "id, workspaceId, type",
      transactions: "id, workspaceId, walletId, categoryId, occurredAt",
      budgets: "id, workspaceId, categoryId",
      goals: "id, workspaceId",
      goalContributions: "id, goalId",
      recurringRules: "id, workspaceId, nextRunAt",
      exchangeRates: "code",
      notifications: "id, userId, isRead, createdAt",
      attachments: "id, workspaceId, transactionId",
      auditLogs: "id, workspaceId, createdAt",
      subscriptions: "id, userId",
      featureFlags: "key",
    });
  }
}

export const localDb =
  typeof window !== "undefined" ? new SpendWiseLocalDB() : null;
