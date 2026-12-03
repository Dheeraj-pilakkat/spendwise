import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { requireWorkspaceRole } from "../../middleware/workspace.js";
import { getWorkspaceAnalytics } from "./analytics.service.js";

export const analyticsRouter = Router({ mergeParams: true });

analyticsRouter.use(requireAuth);

analyticsRouter.get(
  "/overview",
  requireWorkspaceRole("viewer"),
  async (req, res, next) => {
    try {
      const months = req.query.months ? Number(req.query.months) : 6;
      const data = await getWorkspaceAnalytics(
        req.workspaceId!,
        Math.min(Math.max(months, 1), 24)
      );
      res.json(data);
    } catch (err) {
      next(err);
    }
  }
);
