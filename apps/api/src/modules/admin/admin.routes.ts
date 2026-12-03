import { adminUpdateUserSchema } from "@spendwise/validation";
import { Router } from "express";
import { z } from "zod";
import { requireAdmin, requireAuth } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import {
  adminUpdateUser,
  getAdminOverview,
  listFeatureFlags,
  listPlatformUsers,
  toggleFeatureFlag,
} from "./admin.service.js";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

adminRouter.get("/overview", async (_req, res, next) => {
  try {
    const overview = await getAdminOverview();
    res.json(overview);
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/users", async (_req, res, next) => {
  try {
    const users = await listPlatformUsers();
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch(
  "/users/:userId",
  validateBody(adminUpdateUserSchema),
  async (req, res, next) => {
    try {
      const user = await adminUpdateUser(String(req.params.userId), req.body);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get("/feature-flags", async (_req, res, next) => {
  try {
    const flags = await listFeatureFlags();
    res.json({ flags });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch(
  "/feature-flags/:key",
  validateBody(z.object({ enabled: z.boolean() })),
  async (req, res, next) => {
    try {
      const flag = await toggleFeatureFlag(
        String(req.params.key),
        req.body.enabled
      );
      res.json({ flag });
    } catch (err) {
      next(err);
    }
  }
);
