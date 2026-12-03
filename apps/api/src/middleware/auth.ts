import { and, db, eq, gt, sessions, users } from "@spendwise/database";
import { AppError } from "@spendwise/shared";
import type { SubscriptionTier } from "@spendwise/types";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { hashToken } from "../lib/crypto.js";

export interface AuthenticatedUser {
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
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      workspaceRole?: "owner" | "admin" | "editor" | "viewer";
      workspaceId?: string;
    }
  }
}

export function extractSessionToken(req: Request): string | null {
  const cookieToken = req.cookies?.[env.COOKIE_NAME] as string | undefined;
  if (cookieToken) return cookieToken;

  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  try {
    const rawToken = extractSessionToken(req);
    if (!rawToken) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const tokenHash = hashToken(rawToken);
    const now = new Date();

    const rows = await db
      .select({
        sessionId: sessions.id,
        userId: users.id,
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
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
      .limit(1);

    const match = rows[0];
    if (!match) {
      throw new AppError("Invalid or expired session", 401, "SESSION_EXPIRED");
    }

    if (match.isSuspended) {
      throw new AppError(
        "Your account has been suspended. Contact support.",
        403,
        "ACCOUNT_SUSPENDED"
      );
    }

    req.user = {
      id: match.userId,
      email: match.email,
      name: match.name,
      avatarUrl: match.avatarUrl,
      baseCurrency: match.baseCurrency,
      locale: match.locale,
      timezone: match.timezone,
      emailVerified: match.emailVerified,
      isSystemAdmin: match.isSystemAdmin,
      isSuspended: match.isSuspended,
      subscriptionTier: match.subscriptionTier,
      sessionId: match.sessionId,
    };

    // Update lastActiveAt asynchronously without blocking request latency
    db.update(sessions)
      .set({ lastActiveAt: now })
      .where(eq(sessions.id, match.sessionId))
      .catch(() => undefined);

    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) {
    return next(new AppError("Authentication required", 401, "UNAUTHORIZED"));
  }
  if (!req.user.isSystemAdmin) {
    return next(new AppError("Admin access required", 403, "FORBIDDEN"));
  }
  return next();
}
