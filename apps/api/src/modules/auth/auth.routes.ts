import { db, eq, sessions } from "@spendwise/database";
import {
  deleteAccountSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
  verifyEmailSchema,
} from "@spendwise/validation";
import { Router } from "express";
import { env } from "../../config/env.js";
import { hashToken } from "../../lib/crypto.js";
import { extractSessionToken, requireAuth } from "../../middleware/auth.js";
import { rateLimit } from "../../middleware/rateLimit.js";
import { validateBody } from "../../middleware/validate.js";
import {
  deleteUserAccount,
  exportUserData,
  handleGoogleOAuthCallback,
  listUserSessions,
  loginUser,
  registerUser,
  requestPasswordReset,
  resetPassword,
  revokeOtherSessions,
  revokeUserSession,
  updateUserProfile,
  verifyEmailToken,
} from "./auth.service.js";

export const authRouter = Router();

function setSessionCookie(res: import("express").Response, rawToken: string, expiresAt: Date) {
  res.cookie(env.COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    expires: expiresAt,
    path: "/",
  });
}

function getRequestMeta(req: import("express").Request) {
  return {
    userAgent: req.headers["user-agent"] ?? "Unknown",
    ipAddress: req.ip ?? "0.0.0.0",
  };
}

authRouter.post(
  "/register",
  rateLimit({ keyPrefix: "auth_register", windowSeconds: 300, maxRequests: 20 }),
  validateBody(registerSchema),
  async (req, res, next) => {
    try {
      const result = await registerUser(req.body, getRequestMeta(req));
      setSessionCookie(res, result.session.rawToken, result.session.expiresAt);
      res.status(201).json({
        user: result.user,
        verificationPreviewToken: result.verificationPreviewToken,
      });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  "/login",
  rateLimit({ keyPrefix: "auth_login", windowSeconds: 300, maxRequests: 30 }),
  validateBody(loginSchema),
  async (req, res, next) => {
    try {
      const result = await loginUser(req.body, getRequestMeta(req));
      setSessionCookie(res, result.session.rawToken, result.session.expiresAt);
      res.json({ user: result.user });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post("/logout", async (req, res, next) => {
  try {
    const rawToken = extractSessionToken(req);
    if (rawToken) {
      await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(rawToken)));
    }
    res.clearCookie(env.COOKIE_NAME, { path: "/" });
    res.json({ loggedOut: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

authRouter.patch(
  "/profile",
  requireAuth,
  validateBody(updateProfileSchema),
  async (req, res, next) => {
    try {
      const user = await updateUserProfile(req.user!.id, req.body);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  "/verify-email",
  validateBody(verifyEmailSchema),
  async (req, res, next) => {
    try {
      const result = await verifyEmailToken(req.body.token);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  "/forgot-password",
  rateLimit({ keyPrefix: "auth_forgot", windowSeconds: 300, maxRequests: 10 }),
  validateBody(forgotPasswordSchema),
  async (req, res, next) => {
    try {
      const result = await requestPasswordReset(req.body.email);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  "/reset-password",
  validateBody(resetPasswordSchema),
  async (req, res, next) => {
    try {
      const result = await resetPassword(req.body.token, req.body.password);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.get("/sessions", requireAuth, async (req, res, next) => {
  try {
    const list = await listUserSessions(req.user!.id, req.user!.sessionId);
    res.json({ sessions: list });
  } catch (err) {
    next(err);
  }
});

authRouter.delete("/sessions/:sessionId", requireAuth, async (req, res, next) => {
  try {
    await revokeUserSession(req.user!.id, String(req.params.sessionId));
    res.json({ revoked: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/sessions/revoke-others", requireAuth, async (req, res, next) => {
  try {
    await revokeOtherSessions(req.user!.id, req.user!.sessionId);
    res.json({ revokedOthers: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get("/export", requireAuth, async (req, res, next) => {
  try {
    const payload = await exportUserData(req.user!.id);
    res.setHeader("Content-Disposition", 'attachment; filename="spendwise-export.json"');
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

authRouter.delete(
  "/account",
  requireAuth,
  validateBody(deleteAccountSchema),
  async (req, res, next) => {
    try {
      const result = await deleteUserAccount(req.user!.id, req.body.password);
      res.clearCookie(env.COOKIE_NAME, { path: "/" });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.get("/google", (_req, res) => {
  if (!env.GOOGLE_CLIENT_ID) {
    return res.status(501).json({
      error: {
        code: "OAUTH_NOT_CONFIGURED",
        message: "Google OAuth client ID is not configured",
      },
    });
  }
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: env.GOOGLE_REDIRECT_URI,
    response_type: "code",
    scope: "openid email profile",
    access_type: "offline",
  });
  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

authRouter.get("/google/callback", async (req, res, next) => {
  try {
    const code = String(req.query.code ?? "");
    if (!code) {
      return res.redirect(`${env.APP_URL}/login?error=oauth_cancelled`);
    }
    const session = await handleGoogleOAuthCallback(code, getRequestMeta(req));
    setSessionCookie(res, session.rawToken, session.expiresAt);
    return res.redirect(`${env.APP_URL}/dashboard`);
  } catch (err) {
    next(err);
  }
});
