import {
  and,
  authTokens,
  categories,
  db,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  eq,
  gt,
  isNull,
  ne,
  notifications,
  sessions,
  subscriptions,
  transactions,
  users,
  wallets,
  workspaceMembers,
  workspaces,
} from "@spendwise/database";
import { AppError, generateId } from "@spendwise/shared";
import { env } from "../../config/env.js";
import {
  generateToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from "../../lib/crypto.js";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function parseDeviceLabel(userAgent: string): string {
  if (/iphone|ipad/i.test(userAgent)) return "iOS Device";
  if (/android/i.test(userAgent)) return "Android Device";
  if (/macintosh|mac os/i.test(userAgent)) return "macOS Browser";
  if (/windows/i.test(userAgent)) return "Windows Browser";
  if (/linux/i.test(userAgent)) return "Linux Browser";
  return "Web Browser";
}

async function createSessionForUser(
  userId: string,
  meta: { userAgent: string; ipAddress: string }
) {
  const rawToken = generateToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const sessionId = generateId();

  await db.insert(sessions).values({
    id: sessionId,
    userId,
    tokenHash,
    userAgent: meta.userAgent.slice(0, 250),
    ipAddress: meta.ipAddress.slice(0, 64),
    deviceLabel: parseDeviceLabel(meta.userAgent),
    expiresAt,
  });

  return { rawToken, sessionId, expiresAt };
}

export async function registerUser(
  input: {
    email: string;
    password: string;
    name: string;
    baseCurrency: string;
  },
  meta: { userAgent: string; ipAddress: string }
) {
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);

  if (existing.length > 0) {
    throw new AppError(
      "An account with this email already exists",
      409,
      "EMAIL_EXISTS"
    );
  }

  const userId = generateId();
  const personalWorkspaceId = generateId();
  const verifyToken = generateToken(24);
  const passwordHash = hashPassword(input.password);

  await db.transaction(async (tx) => {
    await tx.insert(users).values({
      id: userId,
      email: input.email,
      passwordHash,
      name: input.name,
      baseCurrency: input.baseCurrency,
      emailVerified: false,
      subscriptionTier: "free",
    });

    await tx.insert(subscriptions).values({
      id: generateId(),
      userId,
      tier: "free",
      status: "active",
      billingCycle: "monthly",
    });

    await tx.insert(workspaces).values({
      id: personalWorkspaceId,
      name: `${input.name.split(" ")[0]}'s Personal`,
      type: "personal",
      baseCurrency: input.baseCurrency,
      ownerId: userId,
    });

    await tx.insert(workspaceMembers).values({
      id: generateId(),
      workspaceId: personalWorkspaceId,
      userId,
      role: "owner",
    });

    // Seed default categories + default Cash wallet for immediate onboarding
    await tx.insert(categories).values([
      ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({
        id: generateId(),
        workspaceId: personalWorkspaceId,
        name: c.name,
        type: "expense" as const,
        color: c.color,
        icon: c.icon,
        isDefault: true,
      })),
      ...DEFAULT_INCOME_CATEGORIES.map((c) => ({
        id: generateId(),
        workspaceId: personalWorkspaceId,
        name: c.name,
        type: "income" as const,
        color: c.color,
        icon: c.icon,
        isDefault: true,
      })),
    ]);

    await tx.insert(wallets).values({
      id: generateId(),
      workspaceId: personalWorkspaceId,
      name: "Main Checking",
      type: "checking",
      currency: input.baseCurrency,
      initialBalance: "0.0000",
      balance: "0.0000",
      color: "#0F172A",
      icon: "landmark",
    });

    await tx.insert(authTokens).values({
      id: generateId(),
      userId,
      purpose: "email_verify",
      tokenHash: hashToken(verifyToken),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    await tx.insert(notifications).values({
      id: generateId(),
      userId,
      workspaceId: personalWorkspaceId,
      type: "system",
      title: "Verify your email",
      message:
        "Welcome to SpendWise! Please verify your email address to unlock full security notifications.",
    });
  });

  const session = await createSessionForUser(userId, meta);
  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      avatarUrl: users.avatarUrl,
      baseCurrency: users.baseCurrency,
      locale: users.locale,
      timezone: users.timezone,
      emailVerified: users.emailVerified,
      isSystemAdmin: users.isSystemAdmin,
      isSuspended: users.isSuspended,
      subscriptionTier: users.subscriptionTier,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  return {
    user,
    session,
    verificationPreviewToken:
      env.NODE_ENV !== "production" ? verifyToken : undefined,
  };
}

export async function loginUser(
  input: { email: string; password: string },
  meta: { userAgent: string; ipAddress: string }
) {
  const rows = await db
    .select()
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);

  const user = rows[0];
  if (!user || !user.passwordHash || !verifyPassword(input.password, user.passwordHash)) {
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }

  if (user.isSuspended) {
    throw new AppError(
      "Your account has been suspended",
      403,
      "ACCOUNT_SUSPENDED"
    );
  }

  const session = await createSessionForUser(user.id, meta);

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl,
      baseCurrency: user.baseCurrency,
      locale: user.locale,
      timezone: user.timezone,
      emailVerified: user.emailVerified,
      isSystemAdmin: user.isSystemAdmin,
      isSuspended: user.isSuspended,
      subscriptionTier: user.subscriptionTier,
      createdAt: user.createdAt,
    },
    session,
  };
}

export async function verifyEmailToken(rawToken: string) {
  const tokenHash = hashToken(rawToken);
  const now = new Date();

  const rows = await db
    .select()
    .from(authTokens)
    .where(
      and(
        eq(authTokens.tokenHash, tokenHash),
        eq(authTokens.purpose, "email_verify"),
        isNull(authTokens.consumedAt),
        gt(authTokens.expiresAt, now)
      )
    )
    .limit(1);

  const token = rows[0];
  if (!token) {
    throw new AppError(
      "Verification token is invalid or expired",
      400,
      "INVALID_TOKEN"
    );
  }

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ emailVerified: true, updatedAt: now })
      .where(eq(users.id, token.userId));
    await tx
      .update(authTokens)
      .set({ consumedAt: now })
      .where(eq(authTokens.id, token.id));
  });

  return { verified: true };
}

export async function requestPasswordReset(email: string) {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  const user = rows[0];
  if (!user) {
    // Do not leak email existence
    return { sent: true };
  }

  const resetToken = generateToken(24);
  await db.insert(authTokens).values({
    id: generateId(),
    userId: user.id,
    purpose: "password_reset",
    tokenHash: hashToken(resetToken),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });

  return {
    sent: true,
    resetPreviewToken: env.NODE_ENV !== "production" ? resetToken : undefined,
  };
}

export async function resetPassword(rawToken: string, newPassword: string) {
  const tokenHash = hashToken(rawToken);
  const now = new Date();

  const rows = await db
    .select()
    .from(authTokens)
    .where(
      and(
        eq(authTokens.tokenHash, tokenHash),
        eq(authTokens.purpose, "password_reset"),
        isNull(authTokens.consumedAt),
        gt(authTokens.expiresAt, now)
      )
    )
    .limit(1);

  const token = rows[0];
  if (!token) {
    throw new AppError("Reset token is invalid or expired", 400, "INVALID_TOKEN");
  }

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ passwordHash: hashPassword(newPassword), updatedAt: now })
      .where(eq(users.id, token.userId));
    await tx
      .update(authTokens)
      .set({ consumedAt: now })
      .where(eq(authTokens.id, token.id));
    // Revoke all existing sessions for security
    await tx.delete(sessions).where(eq(sessions.userId, token.userId));
  });

  return { reset: true };
}

export async function updateUserProfile(
  userId: string,
  updates: {
    name?: string;
    baseCurrency?: string;
    locale?: string;
    timezone?: string;
    avatarUrl?: string | null;
  }
) {
  const [updated] = await db
    .update(users)
    .set({ ...updates, updatedAt: new Date() })
    .where(eq(users.id, userId))
    .returning({
      id: users.id,
      email: users.email,
      name: users.name,
      avatarUrl: users.avatarUrl,
      baseCurrency: users.baseCurrency,
      locale: users.locale,
      timezone: users.timezone,
      emailVerified: users.emailVerified,
      isSystemAdmin: users.isSystemAdmin,
      isSuspended: users.isSuspended,
      subscriptionTier: users.subscriptionTier,
      createdAt: users.createdAt,
    });

  return updated;
}

export async function listUserSessions(userId: string, currentSessionId: string) {
  const rows = await db
    .select({
      id: sessions.id,
      deviceLabel: sessions.deviceLabel,
      ipAddress: sessions.ipAddress,
      userAgent: sessions.userAgent,
      lastActiveAt: sessions.lastActiveAt,
      createdAt: sessions.createdAt,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, new Date())));

  return rows.map((s) => ({
    ...s,
    isCurrent: s.id === currentSessionId,
    lastActiveAt: s.lastActiveAt.toISOString(),
    createdAt: s.createdAt.toISOString(),
    expiresAt: s.expiresAt.toISOString(),
  }));
}

export async function revokeUserSession(userId: string, sessionId: string) {
  await db
    .delete(sessions)
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)));
}

export async function revokeOtherSessions(userId: string, currentSessionId: string) {
  await db
    .delete(sessions)
    .where(and(eq(sessions.userId, userId), ne(sessions.id, currentSessionId)));
}

export async function deleteUserAccount(userId: string, password: string) {
  const rows = await db
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  const user = rows[0];
  if (!user) {
    throw new AppError("User not found", 404, "USER_NOT_FOUND");
  }
  if (user.passwordHash && !verifyPassword(password, user.passwordHash)) {
    throw new AppError("Incorrect password", 401, "INVALID_CREDENTIALS");
  }

  await db.delete(users).where(eq(users.id, userId));
  return { deleted: true };
}

export async function exportUserData(userId: string) {
  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      baseCurrency: users.baseCurrency,
      locale: users.locale,
      timezone: users.timezone,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  const userWorkspaces = await db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      type: workspaces.type,
      baseCurrency: workspaces.baseCurrency,
      role: workspaceMembers.role,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(eq(workspaceMembers.userId, userId));

  const userTransactions = await db
    .select()
    .from(transactions)
    .where(eq(transactions.createdById, userId));

  return {
    exportedAt: new Date().toISOString(),
    user,
    workspaces: userWorkspaces,
    transactions: userTransactions,
  };
}

export async function handleGoogleOAuthCallback(
  code: string,
  meta: { userAgent: string; ipAddress: string }
) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    throw new AppError(
      "Google OAuth is not configured on this server",
      501,
      "OAUTH_NOT_CONFIGURED"
    );
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: env.GOOGLE_REDIRECT_URI,
      grant_type: "authorization_code",
    }),
  });

  if (!tokenRes.ok) {
    throw new AppError("Failed to exchange Google OAuth code", 401, "OAUTH_FAILED");
  }

  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) {
    throw new AppError("Missing Google access token", 401, "OAUTH_FAILED");
  }

  const profileRes = await fetch(
    "https://www.googleapis.com/oauth2/v2/userinfo",
    {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    }
  );
  if (!profileRes.ok) {
    throw new AppError("Failed to fetch Google user profile", 401, "OAUTH_FAILED");
  }

  const profile = (await profileRes.json()) as {
    id: string;
    email: string;
    name?: string;
    picture?: string;
  };

  const normalizedEmail = profile.email.toLowerCase();
  const existing = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  let userId: string;
  if (existing[0]) {
    userId = existing[0].id;
    await db
      .update(users)
      .set({
        googleId: profile.id,
        emailVerified: true,
        avatarUrl: existing[0].avatarUrl ?? profile.picture ?? null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));
  } else {
    const reg = await registerUser(
      {
        email: normalizedEmail,
        password: generateToken(24),
        name: profile.name ?? normalizedEmail.split("@")[0] ?? "SpendWise User",
        baseCurrency: "USD",
      },
      meta
    );
    userId = reg.user!.id;
    await db
      .update(users)
      .set({
        googleId: profile.id,
        emailVerified: true,
        avatarUrl: profile.picture ?? null,
      })
      .where(eq(users.id, userId));
  }

  return createSessionForUser(userId, meta);
}
