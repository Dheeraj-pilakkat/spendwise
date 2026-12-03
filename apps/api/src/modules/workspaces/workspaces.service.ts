import {
  and,
  auditLogs,
  categories,
  db,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  desc,
  eq,
  gt,
  invitations,
  notifications,
  sql,
  users,
  wallets,
  workspaceMembers,
  workspaces,
} from "@spendwise/database";
import { AppError, generateId, PLAN_LIMITS } from "@spendwise/shared";
import type { MemberRole, SubscriptionTier } from "@spendwise/types";
import { env } from "../../config/env.js";
import { generateToken, hashToken } from "../../lib/crypto.js";

export async function listUserWorkspaces(userId: string) {
  const rows = await db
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

  // Count members per workspace in one query
  const counts = await db
    .select({
      workspaceId: workspaceMembers.workspaceId,
      count: sql<number>`count(*)::int`,
    })
    .from(workspaceMembers)
    .groupBy(workspaceMembers.workspaceId);

  const countMap = new Map(counts.map((c) => [c.workspaceId, c.count]));

  return rows.map((w) => ({
    ...w,
    memberCount: countMap.get(w.id) ?? 1,
    createdAt: w.createdAt.toISOString(),
    updatedAt: w.updatedAt.toISOString(),
  }));
}

export async function createWorkspace(
  userId: string,
  tier: SubscriptionTier,
  input: { name: string; type: "personal" | "family"; baseCurrency: string }
) {
  if (input.type === "family") {
    const ownedFamilies = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(workspaces)
      .where(and(eq(workspaces.ownerId, userId), eq(workspaces.type, "family")));

    const count = ownedFamilies[0]?.count ?? 0;
    const maxAllowed = PLAN_LIMITS[tier].maxFamilyWorkspaces;
    if (count >= maxAllowed) {
      throw new AppError(
        `Your ${tier} plan allows up to ${maxAllowed} family workspace(s). Upgrade to create more.`,
        403,
        "PLAN_LIMIT_REACHED"
      );
    }
  }

  const workspaceId = generateId();
  await db.transaction(async (tx) => {
    await tx.insert(workspaces).values({
      id: workspaceId,
      name: input.name,
      type: input.type,
      baseCurrency: input.baseCurrency,
      ownerId: userId,
    });

    await tx.insert(workspaceMembers).values({
      id: generateId(),
      workspaceId,
      userId,
      role: "owner",
    });

    await tx.insert(categories).values([
      ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({
        id: generateId(),
        workspaceId,
        name: c.name,
        type: "expense" as const,
        color: c.color,
        icon: c.icon,
        isDefault: true,
      })),
      ...DEFAULT_INCOME_CATEGORIES.map((c) => ({
        id: generateId(),
        workspaceId,
        name: c.name,
        type: "income" as const,
        color: c.color,
        icon: c.icon,
        isDefault: true,
      })),
    ]);

    await tx.insert(wallets).values({
      id: generateId(),
      workspaceId,
      name: input.type === "family" ? "Household Shared Pool" : "Main Checking",
      type: input.type === "family" ? "family_shared" : "checking",
      currency: input.baseCurrency,
      initialBalance: "0.0000",
      balance: "0.0000",
      color: "#4F46E5",
      icon: input.type === "family" ? "users" : "landmark",
    });

    await tx.insert(auditLogs).values({
      id: generateId(),
      workspaceId,
      userId,
      action: "workspace.created",
      entityType: "workspace",
      entityId: workspaceId,
      metadata: { name: input.name, type: input.type },
    });
  });

  const [created] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);

  return {
    ...created!,
    role: "owner" as const,
    memberCount: 1,
    createdAt: created!.createdAt.toISOString(),
    updatedAt: created!.updatedAt.toISOString(),
  };
}

export async function updateWorkspace(
  workspaceId: string,
  userId: string,
  input: { name?: string; baseCurrency?: string }
) {
  const [updated] = await db
    .update(workspaces)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(workspaces.id, workspaceId))
    .returning();

  await db.insert(auditLogs).values({
    id: generateId(),
    workspaceId,
    userId,
    action: "workspace.updated",
    entityType: "workspace",
    entityId: workspaceId,
    metadata: input,
  });

  return updated;
}

export async function deleteWorkspace(workspaceId: string, userId: string) {
  const [ws] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);

  if (!ws) throw new AppError("Workspace not found", 404, "NOT_FOUND");
  if (ws.type === "personal") {
    throw new AppError(
      "Personal workspace cannot be deleted directly; delete your account instead.",
      400,
      "CANNOT_DELETE_PERSONAL"
    );
  }
  if (ws.ownerId !== userId) {
    throw new AppError(
      "Only the workspace owner can delete a family workspace",
      403,
      "FORBIDDEN"
    );
  }

  await db.delete(workspaces).where(eq(workspaces.id, workspaceId));
  return { deleted: true };
}

export async function listWorkspaceMembers(workspaceId: string) {
  const rows = await db
    .select({
      id: workspaceMembers.id,
      workspaceId: workspaceMembers.workspaceId,
      userId: workspaceMembers.userId,
      role: workspaceMembers.role,
      userName: users.name,
      userEmail: users.email,
      avatarUrl: users.avatarUrl,
      joinedAt: workspaceMembers.joinedAt,
    })
    .from(workspaceMembers)
    .innerJoin(users, eq(workspaceMembers.userId, users.id))
    .where(eq(workspaceMembers.workspaceId, workspaceId));

  return rows.map((r) => ({
    ...r,
    joinedAt: r.joinedAt.toISOString(),
  }));
}

export async function updateMemberRole(
  workspaceId: string,
  actorId: string,
  targetUserId: string,
  newRole: "admin" | "editor" | "viewer"
) {
  const [ws] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  if (ws?.ownerId === targetUserId) {
    throw new AppError("Cannot change the owner's role", 400, "CANNOT_CHANGE_OWNER");
  }

  const [updated] = await db
    .update(workspaceMembers)
    .set({ role: newRole })
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, targetUserId)
      )
    )
    .returning();

  if (!updated) {
    throw new AppError("Member not found", 404, "MEMBER_NOT_FOUND");
  }

  await db.insert(auditLogs).values({
    id: generateId(),
    workspaceId,
    userId: actorId,
    action: "member.role_updated",
    entityType: "workspace_member",
    entityId: targetUserId,
    metadata: { newRole },
  });

  return updated;
}

export async function removeMember(
  workspaceId: string,
  actorId: string,
  targetUserId: string
) {
  const [ws] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  if (ws?.ownerId === targetUserId) {
    throw new AppError("Cannot remove the workspace owner", 400, "CANNOT_REMOVE_OWNER");
  }

  await db
    .delete(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, targetUserId)
      )
    );

  await db.insert(auditLogs).values({
    id: generateId(),
    workspaceId,
    userId: actorId,
    action: "member.removed",
    entityType: "workspace_member",
    entityId: targetUserId,
  });

  return { removed: true };
}

export async function inviteMember(
  workspaceId: string,
  inviterId: string,
  inviterTier: SubscriptionTier,
  input: { email: string; role: "admin" | "editor" | "viewer" }
) {
  const [ws] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);

  if (!ws) throw new AppError("Workspace not found", 404, "NOT_FOUND");
  if (ws.type !== "family") {
    throw new AppError(
      "Members can only be invited to family workspaces",
      400,
      "PERSONAL_WORKSPACE"
    );
  }

  const membersCount = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.workspaceId, workspaceId));

  const maxMembers = PLAN_LIMITS[inviterTier].maxFamilyMembers;
  if ((membersCount[0]?.count ?? 0) >= maxMembers) {
    throw new AppError(
      `Your ${inviterTier} plan allows up to ${maxMembers} members per family workspace`,
      403,
      "PLAN_LIMIT_REACHED"
    );
  }

  // Check if user already a member
  const [targetUser] = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);

  if (targetUser) {
    const existingMember = await db
      .select({ id: workspaceMembers.id })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.userId, targetUser.id)
        )
      )
      .limit(1);
    if (existingMember.length > 0) {
      throw new AppError(
        "User is already a member of this workspace",
        409,
        "ALREADY_MEMBER"
      );
    }
  }

  const rawToken = generateToken(24);
  const inviteId = generateId();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await db.insert(invitations).values({
    id: inviteId,
    workspaceId,
    invitedById: inviterId,
    email: input.email,
    role: input.role,
    status: "pending",
    tokenHash: hashToken(rawToken),
    expiresAt,
  });

  if (targetUser) {
    await db.insert(notifications).values({
      id: generateId(),
      userId: targetUser.id,
      workspaceId,
      type: "family_invite",
      title: `Invitation to ${ws.name}`,
      message: `You were invited to join "${ws.name}" as ${input.role}.`,
      metadata: { invitationId: inviteId, workspaceId },
    });
  }

  return {
    id: inviteId,
    workspaceId,
    email: input.email,
    role: input.role,
    status: "pending",
    expiresAt: expiresAt.toISOString(),
    invitePreviewToken: env.NODE_ENV !== "production" ? rawToken : undefined,
  };
}

export async function listWorkspaceInvitations(workspaceId: string) {
  const rows = await db
    .select({
      id: invitations.id,
      workspaceId: invitations.workspaceId,
      email: invitations.email,
      role: invitations.role,
      status: invitations.status,
      expiresAt: invitations.expiresAt,
      createdAt: invitations.createdAt,
      inviterName: users.name,
      workspaceName: workspaces.name,
    })
    .from(invitations)
    .innerJoin(users, eq(invitations.invitedById, users.id))
    .innerJoin(workspaces, eq(invitations.workspaceId, workspaces.id))
    .where(eq(invitations.workspaceId, workspaceId))
    .orderBy(desc(invitations.createdAt));

  return rows.map((r) => ({
    ...r,
    expiresAt: r.expiresAt.toISOString(),
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function listPendingInvitationsForUser(userEmail: string) {
  const rows = await db
    .select({
      id: invitations.id,
      workspaceId: invitations.workspaceId,
      workspaceName: workspaces.name,
      inviterName: users.name,
      email: invitations.email,
      role: invitations.role,
      status: invitations.status,
      expiresAt: invitations.expiresAt,
      createdAt: invitations.createdAt,
    })
    .from(invitations)
    .innerJoin(workspaces, eq(invitations.workspaceId, workspaces.id))
    .innerJoin(users, eq(invitations.invitedById, users.id))
    .where(
      and(
        eq(invitations.email, userEmail.toLowerCase()),
        eq(invitations.status, "pending"),
        gt(invitations.expiresAt, new Date())
      )
    )
    .orderBy(desc(invitations.createdAt));

  return rows.map((r) => ({
    ...r,
    expiresAt: r.expiresAt.toISOString(),
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function respondToInvitation(
  invitationId: string,
  userId: string,
  userEmail: string,
  action: "accept" | "reject"
) {
  const [inv] = await db
    .select()
    .from(invitations)
    .where(eq(invitations.id, invitationId))
    .limit(1);

  if (!inv) {
    throw new AppError("Invitation not found", 404, "NOT_FOUND");
  }
  if (inv.email !== userEmail.toLowerCase()) {
    throw new AppError("Invitation belongs to another email", 403, "FORBIDDEN");
  }
  if (inv.status !== "pending" || inv.expiresAt < new Date()) {
    throw new AppError("Invitation is no longer active", 400, "INVITE_EXPIRED");
  }

  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(invitations)
      .set({
        status: action === "accept" ? "accepted" : "rejected",
        respondedAt: now,
      })
      .where(eq(invitations.id, invitationId));

    if (action === "accept") {
      await tx
        .insert(workspaceMembers)
        .values({
          id: generateId(),
          workspaceId: inv.workspaceId,
          userId,
          role: inv.role as MemberRole,
        })
        .onConflictDoNothing();

      await tx.insert(auditLogs).values({
        id: generateId(),
        workspaceId: inv.workspaceId,
        userId,
        action: "member.joined",
        entityType: "workspace_member",
        entityId: userId,
        metadata: { role: inv.role },
      });
    }
  });

  return { status: action === "accept" ? "accepted" : "rejected" };
}

export async function revokeInvitation(workspaceId: string, invitationId: string) {
  await db
    .update(invitations)
    .set({ status: "revoked", respondedAt: new Date() })
    .where(
      and(
        eq(invitations.id, invitationId),
        eq(invitations.workspaceId, workspaceId),
        eq(invitations.status, "pending")
      )
    );
  return { revoked: true };
}

export async function getWorkspaceAuditLogs(workspaceId: string) {
  const rows = await db
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      metadata: auditLogs.metadata,
      createdAt: auditLogs.createdAt,
      userName: users.name,
    })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.userId, users.id))
    .where(eq(auditLogs.workspaceId, workspaceId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(50);

  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
  }));
}
